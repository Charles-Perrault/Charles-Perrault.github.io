// WebXR Immersive-VR Rig & First-Person Rider Orchestrator
// Tracking Honesty: Uses 3-point tracking (Head HMD + Left/Right Hands via Touch controllers or XRHand)
// on Meta Quest 2, with procedural 2-bone IK for pelvis, torso, elbows, knees, and board-aligned feet.
import * as T from './vendor/three.module.js';
import { createSkateAvatar, BOARD_TOP_Y, computeProportions, DEFAULT_AVATAR_CONFIG } from './vr-avatar.mjs';
import { createComfortVignette, computeComfortRigQuat, createSnapTurnState, isFullFlipMode, DEFAULT_COMFORT_CONFIG } from './vr-comfort.mjs';
import { createXRControls } from './vr-controls.mjs';
import { createWristHUD } from './vr-hud.mjs';

const STORAGE_KEY = 'tony_eagle_vr_prefs_v2';
const LEGACY_STORAGE_KEY = 'tony_eagle_vr_prefs_v1';

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
    // Migrate avatar & non-horizonLock comfort prefs from v1 while adopting Full-Flip default
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      const comfort = { ...(legacy.comfort || {}) };
      delete comfort.horizonLock;
      return { comfort, avatar: legacy.avatar || {} };
    }
    return {};
  } catch {
    return {};
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota / private mode errors
  }
}

export function createVRRig({
  renderer, scene, camera, camPivot, player, legacyDude,
  onToggleBot, onXRVisibilityPause, onXRStateChange, onUnpause
}) {
  const saved = loadPrefs();
  const comfortConfig = { ...DEFAULT_COMFORT_CONFIG, ...(saved.comfort || {}) };
  const avatarConfig = { ...DEFAULT_AVATAR_CONFIG, ...(saved.avatar || {}) };

  // CRIT-R1-03: Split rig into board-aligned body root (vrRig) and snap-turn viewer sub-group.
  // - vrRig stays aligned with boardYaw (no snapYawOffset) so avatar shoes stay planted on 378:Board.
  // - viewerTurnGroup rotates by snapTurn.yawOffset around local +Y.
  // - calibrationGroup (CRIT-R1-04) applies seated height & XZ recenter offset to camera + tracked poses
  //   in one unified coordinate frame so WebXRManager stereo eyes, hands, and IK head never desync.
  const vrRig = new T.Group();
  vrRig.name = 'TonyEagleVRRig';
  vrRig.visible = false;
  scene.add(vrRig);

  const viewerTurnGroup = new T.Group();
  viewerTurnGroup.name = 'VRViewerTurnGroup';
  vrRig.add(viewerTurnGroup);

  const calibrationGroup = new T.Group();
  calibrationGroup.name = 'VRCalibrationGroup';
  viewerTurnGroup.add(calibrationGroup);

  const avatar = createSkateAvatar(avatarConfig);
  vrRig.add(avatar.root);

  const wristHud = createWristHUD();
  vrRig.add(wristHud.mesh);

  const vignette = createComfortVignette();
  camera.add(vignette.mesh);

  const xrControls = createXRControls();
  const snapTurn = createSnapTurnState();

  // Preserve exact desktop 3rd-person camera local transform on camPivot
  const desktopCamPos = camera.position.clone();
  const desktopCamQuat = camera.quaternion.clone();
  const desktopCamFov = camera.fov;

  let xrSupported = false;
  let xrActive = false;
  let firstPersonPreview = false;
  let preVRFirstPersonPreview = false;
  let activeSession = null;
  let enteringPromise = null; // CRIT-R1-08: mutex preventing concurrent requestSession() races
  let refSpaceTypeUsed = 'none';
  let calibOffsetX = 0;
  let calibOffsetY = 0;
  let calibOffsetZ = 0;
  let previewLookYaw = 0;
  let previewLookPitch = -0.18;
  let lastTotalYaw = 0;
  let wasCool = false;
  let prevHorizonLock = comfortConfig.horizonLock;
  let recoveryBlend = 0;
  let lastXRStatus = 'Checking WebXR support...';
  let lastTracking = {
    headTracked: false, leftTracked: false, rightTracked: false,
    leftMode: 'none', rightMode: 'none', leftPinch: false, rightPinch: false
  };

  // Pre-allocated scratch objects
  const _up = new T.Vector3(0, 1, 0);
  const _deckLocal = new T.Vector3(0, BOARD_TOP_Y, 0);
  const _deckWorld = new T.Vector3();
  const _rawHeadRefPos = new T.Vector3(0, 1.66, 0);
  const _rawHeadRefQuat = new T.Quaternion();
  const _headBodyPos = new T.Vector3();
  const _headBodyQuat = new T.Quaternion();
  const _leftHandBodyPos = new T.Vector3();
  const _leftHandBodyQuat = new T.Quaternion();
  const _rightHandBodyPos = new T.Vector3();
  const _rightHandBodyQuat = new T.Quaternion();
  const _rigQuat = new T.Quaternion();
  const _lastRigQuat = new T.Quaternion();
  const _recoveryStartQuat = new T.Quaternion();
  const _snapQuat = new T.Quaternion();
  const _boardQuat = new T.Quaternion();
  const _euler = new T.Euler(0, 0, 0, 'YXZ');
  const _wHead = new T.Vector3();
  const _wLeftHand = new T.Vector3();
  const _wRightHand = new T.Vector3();
  const _wLeftShoe = new T.Vector3();
  const _wRightShoe = new T.Vector3();
  const _wStereoEye = new T.Vector3();
  const _wStereoQuat = new T.Quaternion();
  const _wCalibQuat = new T.Quaternion();

  const listeners = new Set();
  function notify() {
    const st = getState();
    for (const fn of listeners) fn(st);
  }

  function persist() {
    savePrefs({ comfort: comfortConfig, avatar: { ...avatar.config } });
  }

  function applyCalibrationTransform() {
    calibrationGroup.position.set(calibOffsetX, calibOffsetY, calibOffsetZ);
  }

  function attachCameraForFirstPerson() {
    if (camera.parent !== calibrationGroup) {
      calibrationGroup.add(camera);
    }
    if (legacyDude) legacyDude.visible = false;
    vrRig.visible = true;
    applyCalibrationTransform();
    if (xrActive) {
      camera.position.set(0, 0, 0);
      camera.quaternion.identity();
    } else {
      calibOffsetX = calibOffsetY = calibOffsetZ = 0;
      applyCalibrationTransform();
      const p = computeProportions(avatar.config.heightM);
      camera.position.set(0, p.eyeHeight, 0);
      _euler.set(previewLookPitch, previewLookYaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(_euler);
      camera.fov = 74;
      camera.updateProjectionMatrix();
    }
  }

  function restoreDesktopCamera() {
    if (camera.parent !== camPivot) {
      camPivot.add(camera);
    }
    camera.position.copy(desktopCamPos);
    camera.quaternion.copy(desktopCamQuat);
    camera.fov = desktopCamFov;
    camera.updateProjectionMatrix();
    vignette.mesh.visible = false;
    wristHud.mesh.visible = false;
    vrRig.visible = false;
    if (legacyDude) legacyDude.visible = true;
  }

  async function checkSupport() {
    if (typeof navigator !== 'undefined' && navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
      try {
        xrSupported = await navigator.xr.isSessionSupported('immersive-vr');
        lastXRStatus = xrSupported
          ? 'WebXR immersive-vr ready (3-point Head+Hands IK)'
          : 'WebXR available, no immersive-vr device detected';
      } catch (err) {
        xrSupported = false;
        lastXRStatus = 'WebXR check error: ' + (err?.message || String(err));
      }
    } else {
      xrSupported = false;
      lastXRStatus = 'WebXR not supported in this browser (Desktop + 1st-Person Preview available)';
    }
    notify();
    return xrSupported;
  }

  function handleXRVisibilityChange() {
    if (!activeSession || typeof onXRVisibilityPause !== 'function') return;
    const vis = activeSession.visibilityState;
    onXRVisibilityPause(vis !== 'visible');
  }

  // CRIT-R1-08: Guard enterVR() with an in-flight promise lock so concurrent calls spawn at most 1 XRSession
  function enterVR() {
    if (activeSession) return Promise.resolve(true);
    if (enteringPromise) return enteringPromise;
    if (!navigator.xr || typeof navigator.xr.requestSession !== 'function') {
      lastXRStatus = 'WebXR API unavailable in this browser';
      notify();
      return Promise.resolve(false);
    }
    enteringPromise = (async () => {
      try {
        renderer.xr.enabled = true;
        renderer.xr.setReferenceSpaceType('local-floor');
        refSpaceTypeUsed = 'local-floor';
        let session;
        try {
          session = await navigator.xr.requestSession('immersive-vr', {
            optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
          });
        } catch {
          renderer.xr.setReferenceSpaceType('local');
          refSpaceTypeUsed = 'local';
          session = await navigator.xr.requestSession('immersive-vr');
        }
        activeSession = session;
        session.addEventListener('end', handleSessionEnd, { once: true });
        session.addEventListener('visibilitychange', handleXRVisibilityChange);
        await renderer.xr.setSession(session);
        preVRFirstPersonPreview = firstPersonPreview;
        xrActive = true;
        calibOffsetX = calibOffsetY = calibOffsetZ = 0;
        snapTurn.reset();
        attachCameraForFirstPerson();
        if (typeof onXRStateChange === 'function') onXRStateChange(true);
        if (typeof onUnpause === 'function') onUnpause();
        lastXRStatus = `In WebXR immersive-vr (${refSpaceTypeUsed} · 3-point Head+Hands IK)`;
        notify();
        return true;
      } catch (err) {
        lastXRStatus = 'VR entry failed: ' + (err?.message || String(err));
        notify();
        return false;
      } finally {
        enteringPromise = null;
      }
    })();
    return enteringPromise;
  }

  function handleSessionEnd() {
    if (activeSession) {
      activeSession.removeEventListener('visibilitychange', handleXRVisibilityChange);
    }
    activeSession = null;
    xrActive = false;
    calibOffsetX = calibOffsetY = calibOffsetZ = 0;
    applyCalibrationTransform();
    lastTracking = {
      headTracked: false, leftTracked: false, rightTracked: false,
      leftMode: 'none', rightMode: 'none', leftPinch: false, rightPinch: false
    };
    if (typeof onXRStateChange === 'function') onXRStateChange(false);
    // CRIT-R1-08: Restore pre-VR firstPersonPreview state on exit
    firstPersonPreview = preVRFirstPersonPreview;
    if (firstPersonPreview) {
      attachCameraForFirstPerson();
    } else {
      restoreDesktopCamera();
    }
    lastXRStatus = xrSupported
      ? 'Exited VR · WebXR immersive-vr ready'
      : 'Exited VR';
    notify();
  }

  async function exitVR() {
    if (enteringPromise) await enteringPromise;
    if (activeSession) { await activeSession.end(); }
  }

  function setFirstPersonPreview(enabled) {
    // CRIT-R1-08: Ignore preview toggles while immersive-vr is active
    if (xrActive) return;
    firstPersonPreview = Boolean(enabled);
    if (firstPersonPreview) {
      snapTurn.reset();
      attachCameraForFirstPerson();
    } else {
      restoreDesktopCamera();
    }
    notify();
  }

  function setPreviewLook(pitch, yaw) {
    if (Number.isFinite(pitch)) previewLookPitch = Math.max(-1.45, Math.min(1.2, pitch));
    if (Number.isFinite(yaw)) previewLookYaw = yaw;
  }

  // CRIT-R1-04: Calibrate height & horizontal XZ on calibrationGroup so stereo eyes, hands, and avatar head
  // share one exact world coordinate frame.
  function recenter() {
    snapTurn.reset();
    viewerTurnGroup.quaternion.identity();
    previewLookYaw = 0;
    previewLookPitch = -0.18;
    if (xrActive && _rawHeadRefPos.y > 0.25) {
      const targetEye = computeProportions(avatar.config.heightM).eyeHeight;
      calibOffsetY = Math.max(-0.5, Math.min(0.8, targetEye - _rawHeadRefPos.y));
      calibOffsetX = Math.max(-1.5, Math.min(1.5, -_rawHeadRefPos.x));
      calibOffsetZ = Math.max(-1.5, Math.min(1.5, -_rawHeadRefPos.z));
      applyCalibrationTransform();
    }
    notify();
  }

  function setComfort(patch = {}) {
    Object.assign(comfortConfig, patch);
    persist();
    notify();
  }

  function setAvatarConfig(patch = {}) {
    avatar.setConfig(patch);
    if (firstPersonPreview && !xrActive) {
      attachCameraForFirstPerson();
    }
    persist();
    notify();
  }

  function readRawHeadPose(xrFrame) {
    const p = computeProportions(avatar.config.heightM);
    const refSpace = renderer.xr.getReferenceSpace?.() || null;
    let viewerPose = null;
    if (xrFrame && refSpace) {
      try { viewerPose = xrFrame.getViewerPose(refSpace); } catch { viewerPose = null; }
    }
    if (viewerPose?.transform) {
      const vp = viewerPose.transform.position;
      const vo = viewerPose.transform.orientation;
      _rawHeadRefPos.set(vp.x, vp.y, vp.z);
      _rawHeadRefQuat.set(vo.x, vo.y, vo.z, vo.w);
      lastTracking.headTracked = true;
      return true;
    }
    const xrCam = renderer.xr.getCamera?.();
    if (xrCam && xrCam.position.lengthSq() > 0.001) {
      _rawHeadRefPos.copy(xrCam.position);
      _rawHeadRefQuat.copy(xrCam.quaternion);
      lastTracking.headTracked = true;
      return true;
    }
    _rawHeadRefPos.set(0, p.eyeHeight, 0);
    _rawHeadRefQuat.identity();
    lastTracking.headTracked = false;
    return false;
  }

  /**
   * Polls WebXR controller / XRHand inputs for the physics step.
   */
  function pollInputs(xrFrame, dt, run, botEnabled) {
    if (!xrActive || !activeSession) return null;
    readRawHeadPose(xrFrame);
    const refSpace = renderer.xr.getReferenceSpace?.() || null;
    const res = xrControls.poll(activeSession, xrFrame, refSpace, {
      dt,
      grounded: run ? Boolean(run.grounded) : true,
      physics: run?.physics || 'unity',
      speed: run?.v || 0,
      forwardAccel: run?.acceleration || 0,
      botEnabled: Boolean(botEnabled),
      handBalanceEnabled: Boolean(comfortConfig.handBalanceControl),
      headRefPos: _rawHeadRefPos
    });
    if (res.anyButtonOrPinchActive && typeof onUnpause === 'function') {
      onUnpause();
    }
    if (res.toggleBotPressed && typeof onToggleBot === 'function') {
      onToggleBot();
    }
    if (res.recenterPressed) {
      recenter();
    }
    snapTurn.update(res.rightStickX, comfortConfig.snapTurnDeg, dt);
    lastTracking.leftTracked = res.leftTracked;
    lastTracking.rightTracked = res.rightTracked;
    lastTracking.leftMode = res.leftMode;
    lastTracking.rightMode = res.rightMode;
    lastTracking.leftPinch = Boolean(res.leftPinch?.indexPinch);
    lastTracking.rightPinch = Boolean(res.rightPinch?.indexPinch);
    return res;
  }

  function refPoseToBodySpace(refPos, refQuat, outPos, outQuat) {
    // Transform from XR reference space -> calibrationGroup -> viewerTurnGroup -> vrRig (board-body space)
    outPos.set(refPos.x + calibOffsetX, refPos.y + calibOffsetY, refPos.z + calibOffsetZ);
    outPos.applyQuaternion(_snapQuat);
    outQuat.copy(_snapQuat).multiply(refQuat);
  }

  /**
   * Updates the VR rig transform, 3-point IK avatar, comfort vignette, and wrist HUD each render frame.
   */
  function updateFrame({ run, botEnabled, dt, xrFrame, polledXR }) {
    const inFirstPerson = xrActive || firstPersonPreview;
    if (!inFirstPerson || !run) return;

    player.updateMatrixWorld(true);
    _boardQuat.copy(player.quaternion);
    const boardYaw = (run.yaw || 0) + (run.hasQuat ? 0 : (run.stanceYaw || 0));
    const fullFlip = isFullFlipMode(comfortConfig.horizonLock);

    // Detect bail recovery (cool -> 0) or comfort mode switch to smoothly return upright without snapping.
    // During active tricks in Full-Flip Immersive Mode, recoveryBlend stays 0 (zero inertial horizon lag).
    const isCoolNow = (run.cool || 0) > 0;
    if ((wasCool && !isCoolNow) || prevHorizonLock !== comfortConfig.horizonLock) {
      _recoveryStartQuat.copy(vrRig.quaternion);
      recoveryBlend = 1.0;
    }
    wasCool = isCoolNow;
    prevHorizonLock = comfortConfig.horizonLock;

    // Embodied Full-Flip Immersive Mode ('board'/'full-flip'): anchor vrRig rigidly at _deckLocal in player
    // space so shoes stay glued to 378:Board and the head somersaults cleanly 360 deg around player.position.
    // Horizon-Level Comfort Modes ('full'/'gentle'): world-up-stabilized deck height (zero vertical heave).
    if (fullFlip) {
      _deckWorld.copy(_deckLocal).applyMatrix4(player.matrixWorld);
      vrRig.position.copy(_deckWorld);
    } else {
      vrRig.position.set(player.position.x, player.position.y + BOARD_TOP_Y, player.position.z);
    }

    // CRIT-R1-03: vrRig holds board-aligned body (snapYawOffset = 0), while viewerTurnGroup holds snapYawOffset.
    computeComfortRigQuat({
      horizonLock: comfortConfig.horizonLock,
      boardQuat: _boardQuat,
      boardYaw,
      snapYawOffset: 0,
      grounded: Boolean(run.grounded),
      groundGx: run.ground?.gx || 0,
      groundGz: run.ground?.gz || 0,
      dt,
      prevQuat: _lastRigQuat,
      outQuat: _rigQuat
    });
    if (recoveryBlend > 0) {
      recoveryBlend = Math.max(0, recoveryBlend - dt * 4.5);
      const t = 1 - recoveryBlend * recoveryBlend;
      if (_recoveryStartQuat.dot(_rigQuat) < 0) {
        _recoveryStartQuat.set(-_recoveryStartQuat.x, -_recoveryStartQuat.y, -_recoveryStartQuat.z, -_recoveryStartQuat.w);
      }
      _rigQuat.slerpQuaternions(_recoveryStartQuat, _rigQuat, t).normalize();
    }
    _lastRigQuat.copy(_rigQuat);
    vrRig.quaternion.copy(_rigQuat);

    _snapQuat.setFromAxisAngle(_up, snapTurn.yawOffset);
    viewerTurnGroup.quaternion.copy(_snapQuat);
    applyCalibrationTransform();

    // Read HMD head pose (or simulated 1st-person preview pose) into board-body space
    const p = computeProportions(avatar.config.heightM);
    if (xrActive) {
      readRawHeadPose(xrFrame);
      refPoseToBodySpace(_rawHeadRefPos, _rawHeadRefQuat, _headBodyPos, _headBodyQuat);
    } else {
      _headBodyPos.set(0, p.eyeHeight, 0);
      _euler.set(previewLookPitch, previewLookYaw, 0, 'YXZ');
      _headBodyQuat.setFromEuler(_euler);
      camera.position.copy(_headBodyPos);
      camera.quaternion.copy(_headBodyQuat);
      lastTracking.headTracked = false;
    }

    // Transform tracked hand poses from XR reference space into board-body space
    const leftTracked = Boolean(polledXR?.leftTracked);
    const rightTracked = Boolean(polledXR?.rightTracked);
    if (leftTracked) {
      refPoseToBodySpace(polledXR.leftPos, polledXR.leftQuat, _leftHandBodyPos, _leftHandBodyQuat);
    }
    if (rightTracked) {
      refPoseToBodySpace(polledXR.rightPos, polledXR.rightQuat, _rightHandBodyPos, _rightHandBodyQuat);
    }

    avatar.update({
      headPos: _headBodyPos,
      headQuat: _headBodyQuat,
      leftHandPos: leftTracked ? _leftHandBodyPos : null,
      leftHandQuat: leftTracked ? _leftHandBodyQuat : null,
      leftTracked,
      rightHandPos: rightTracked ? _rightHandBodyPos : null,
      rightHandQuat: rightTracked ? _rightHandBodyQuat : null,
      rightTracked,
      firstPerson: true,
      steer: run.steer || 0,
      charge: run.charge || 0,
      pushing: run.pushing || 0,
      grounded: Boolean(run.grounded),
      speed: run.v || 0,
      dt
    });

    // CRIT-R1-07: Include snapTurn.yawOffset in total yaw so smooth-turning (snapTurnDeg=0) drives vignette
    const totalYaw = boardYaw + snapTurn.yawOffset;
    const dyaw = Math.atan2(Math.sin(totalYaw - lastTotalYaw), Math.cos(totalYaw - lastTotalYaw));
    lastTotalYaw = totalYaw;
    const angularSpeed = dt > 1e-4 ? dyaw / dt : 0;
    vignette.update({
      strength: comfortConfig.vignetteStrength,
      angularSpeed,
      speed: run.v || 0,
      snapPulse: snapTurn.lastSnapPulse,
      airborne: !run.grounded,
      dt
    });

    const lastEv = run.notableEvents?.length ? run.notableEvents[run.notableEvents.length - 1]?.tag || '' : '';
    wristHud.update({
      visible: xrActive || firstPersonPreview,
      score: run.score || 0,
      speed: run.v || 0,
      botEnabled,
      lastTrick: lastEv,
      horizonLock: comfortConfig.horizonLock,
      handPos: avatar.joints.leftHandPos,
      handQuat: leftTracked ? _leftHandBodyQuat : _headBodyQuat,
      handMode: lastTracking.leftMode === 'hand' ? 'hand' : 'controller'
    });

    vrRig.updateMatrixWorld(true);
  }

  function getState() {
    vrRig.updateMatrixWorld(true);
    _wHead.copy(avatar.joints.headPos).applyMatrix4(vrRig.matrixWorld);
    _wLeftHand.copy(avatar.joints.leftHandPos).applyMatrix4(vrRig.matrixWorld);
    _wRightHand.copy(avatar.joints.rightHandPos).applyMatrix4(vrRig.matrixWorld);
    avatar.leftShoe.getWorldPosition(_wLeftShoe);
    avatar.rightShoe.getWorldPosition(_wRightShoe);
    // Stereo eye world pose = calibrationGroup.matrixWorld * _rawHeadRefPose (exact WebXRManager composition: rigQuat * snapQuat * xrHeadPose)
    if (xrActive) {
      _wStereoEye.copy(_rawHeadRefPos).applyMatrix4(calibrationGroup.matrixWorld);
      calibrationGroup.getWorldQuaternion(_wCalibQuat);
      _wStereoQuat.copy(_wCalibQuat).multiply(_rawHeadRefQuat).normalize();
    } else {
      camera.getWorldPosition(_wStereoEye);
      camera.getWorldQuaternion(_wStereoQuat);
    }
    return {
      xrSupported,
      xrActive,
      firstPersonPreview,
      refSpaceTypeUsed,
      status: lastXRStatus,
      fullFlipActive: isFullFlipMode(comfortConfig.horizonLock),
      trackingModel: '3-point-head-hands-ik (Quest 2 approximation; no native lower-body trackers)',
      tracking: { ...lastTracking },
      comfort: { ...comfortConfig },
      avatar: { ...avatar.config },
      snapYawOffset: snapTurn.yawOffset,
      calibrationOffset: [calibOffsetX, calibOffsetY, calibOffsetZ],
      vignetteIntensity: vignette.intensity,
      vignetteClipSpace: Boolean(vignette.mesh.userData.clipSpaceOverlay),
      rigPosition: vrRig.position.toArray(),
      rigQuaternion: vrRig.quaternion.toArray(),
      stereoEyeWorldQuat: _wStereoQuat.toArray(),
      joints: {
        head: avatar.joints.headPos.toArray(),
        pelvis: avatar.joints.pelvisPos.toArray(),
        leftHand: avatar.joints.leftHandPos.toArray(),
        rightHand: avatar.joints.rightHandPos.toArray(),
        leftAnkle: avatar.joints.leftAnklePos.toArray(),
        rightAnkle: avatar.joints.rightAnklePos.toArray(),
        leftKnee: avatar.joints.leftKneePos.toArray(),
        rightKnee: avatar.joints.rightKneePos.toArray()
      },
      worldPositions: {
        stereoEye: _wStereoEye.toArray(),
        head: _wHead.toArray(),
        leftHand: _wLeftHand.toArray(),
        rightHand: _wRightHand.toArray(),
        leftShoe: _wLeftShoe.toArray(),
        rightShoe: _wRightShoe.toArray()
      }
    };
  }

  return {
    vrRig,
    viewerTurnGroup,
    calibrationGroup,
    avatar,
    vignette,
    checkSupport,
    enterVR,
    exitVR,
    setFirstPersonPreview,
    setPreviewLook,
    recenter,
    setComfort,
    setAvatarConfig,
    pollInputs,
    updateFrame,
    getState,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get isFirstPerson() { return xrActive || firstPersonPreview; },
    get isXRActive() { return xrActive; },
    get isFirstPersonPreview() { return firstPersonPreview; }
  };
}
