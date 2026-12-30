// WebXR Immersive-VR Rig & First-Person Rider Orchestrator
// Tracking Honesty: Uses 3-point tracking (Head HMD + Left/Right Hand controllers) on Quest 2
// with procedural 2-bone IK for pelvis, torso, elbows, knees, and board-aligned feet.
import * as T from './vendor/three.module.js';
import { createSkateAvatar, BOARD_TOP_Y, computeProportions, DEFAULT_AVATAR_CONFIG } from './vr-avatar.mjs';
import { createComfortVignette, computeComfortRigQuat, createSnapTurnState, DEFAULT_COMFORT_CONFIG } from './vr-comfort.mjs';
import { createXRControls } from './vr-controls.mjs';
import { createWristHUD } from './vr-hud.mjs';

const STORAGE_KEY = 'tony_eagle_vr_prefs_v1';

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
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

export function createVRRig({ renderer, scene, camera, camPivot, player, legacyDude, onToggleBot }) {
  const saved = loadPrefs();
  const comfortConfig = { ...DEFAULT_COMFORT_CONFIG, ...(saved.comfort || {}) };
  const avatarConfig = { ...DEFAULT_AVATAR_CONFIG, ...(saved.avatar || {}) };

  // Root rig positioned at the skateboard deck surface in world space
  const vrRig = new T.Group();
  vrRig.name = 'TonyEagleVRRig';
  vrRig.visible = false;
  scene.add(vrRig);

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
  let activeSession = null;
  let refSpaceTypeUsed = 'none';
  let heightOffsetY = 0; // calibration offset applied to HMD/hands so eye height matches avatar
  let previewLookYaw = 0;
  let previewLookPitch = -0.18; // gentle downward angle so rider sees nose of board & park ahead
  let lastBoardYaw = 0;
  let lastXRStatus = 'Checking WebXR support...';
  let lastTracking = { headTracked: false, leftTracked: false, rightTracked: false, leftMode: 'none', rightMode: 'none', leftPinch: false, rightPinch: false };

  const _deckLocal = new T.Vector3(0, BOARD_TOP_Y, 0);
  const _deckWorld = new T.Vector3();
  const _headPos = new T.Vector3();
  const _headQuat = new T.Quaternion();
  const _rigQuat = new T.Quaternion();
  const _boardQuat = new T.Quaternion();
  const _euler = new T.Euler(0, 0, 0, 'YXZ');

  const listeners = new Set();
  function notify() {
    const st = getState();
    for (const fn of listeners) fn(st);
  }

  function persist() {
    savePrefs({ comfort: comfortConfig, avatar: { ...avatar.config } });
  }

  function attachCameraForFirstPerson() {
    if (camera.parent !== vrRig) {
      vrRig.add(camera);
    }
    if (legacyDude) legacyDude.visible = false;
    vrRig.visible = true;
    if (xrActive) {
      camera.position.set(0, 0, 0);
      camera.quaternion.identity();
    } else {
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

  async function enterVR() {
    if (!navigator.xr || typeof navigator.xr.requestSession !== 'function') {
      lastXRStatus = 'WebXR API unavailable in this browser';
      notify();
      return false;
    }
    if (activeSession) return true;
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
      await renderer.xr.setSession(session);
      xrActive = true;
      firstPersonPreview = false;
      heightOffsetY = 0;
      snapTurn.reset();
      attachCameraForFirstPerson();
      lastXRStatus = `In WebXR immersive-vr (${refSpaceTypeUsed} · 3-point Head+Hands IK)`;
      notify();
      return true;
    } catch (err) {
      lastXRStatus = 'VR entry failed: ' + (err?.message || String(err));
      notify();
      return false;
    }
  }

  function handleSessionEnd() {
    activeSession = null;
    xrActive = false;
    lastTracking = { headTracked: false, leftTracked: false, rightTracked: false, leftMode: 'none', rightMode: 'none', leftPinch: false, rightPinch: false };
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
    if (activeSession) { await activeSession.end(); }
  }

  function setFirstPersonPreview(enabled) {
    firstPersonPreview = Boolean(enabled);
    if (!xrActive) {
      if (firstPersonPreview) {
        snapTurn.reset();
        attachCameraForFirstPerson();
      } else {
        restoreDesktopCamera();
      }
    }
    notify();
  }

  function recenter() {
    snapTurn.reset();
    previewLookYaw = 0;
    previewLookPitch = -0.18;
    // Calibrate eye height if currently in XR
    if (xrActive && _headPos.y > 0.3) {
      const targetEye = computeProportions(avatar.config.heightM).eyeHeight;
      const rawEye = _headPos.y - heightOffsetY;
      heightOffsetY = Math.max(-0.5, Math.min(0.6, targetEye - rawEye));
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

  /**
   * Polls WebXR controller inputs for the physics step.
   * Returns null when not in VR or no VR inputs are active.
   */
  function pollInputs(xrFrame, dt) {
    if (!xrActive || !activeSession) return null;
    const refSpace = renderer.xr.getReferenceSpace?.() || null;
    const res = xrControls.poll(activeSession, xrFrame, refSpace, heightOffsetY);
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

  /**
   * Updates the VR rig transform, 3-point IK avatar, comfort vignette, and wrist HUD each render frame.
   */
  function updateFrame({ run, botEnabled, dt, xrFrame, polledXR }) {
    const inFirstPerson = xrActive || firstPersonPreview;
    if (!inFirstPerson || !run) return;

    // Compute exact world position of the top of the skateboard deck
    player.updateMatrixWorld(true);
    _deckWorld.copy(_deckLocal).applyMatrix4(player.matrixWorld);
    vrRig.position.copy(_deckWorld);

    _boardQuat.copy(player.quaternion);
    const boardYaw = (run.yaw || 0) + (run.hasQuat ? 0 : (run.stanceYaw || 0));
    computeComfortRigQuat({
      horizonLock: comfortConfig.horizonLock,
      boardQuat: _boardQuat,
      boardYaw,
      snapYawOffset: snapTurn.yawOffset,
      grounded: Boolean(run.grounded),
      groundGx: run.ground?.gx || 0,
      groundGz: run.ground?.gz || 0,
      dt,
      outQuat: _rigQuat
    });
    vrRig.quaternion.copy(_rigQuat);

    // Read HMD head pose (or simulated first-person head pose in desktop preview)
    const p = computeProportions(avatar.config.heightM);
    if (xrActive) {
      const refSpace = renderer.xr.getReferenceSpace?.() || null;
      let viewerPose = null;
      if (xrFrame && refSpace) {
        try { viewerPose = xrFrame.getViewerPose(refSpace); } catch { viewerPose = null; }
      }
      if (viewerPose?.transform) {
        const vp = viewerPose.transform.position;
        const vo = viewerPose.transform.orientation;
        _headPos.set(vp.x, vp.y + heightOffsetY, vp.z);
        _headQuat.set(vo.x, vo.y, vo.z, vo.w);
        lastTracking.headTracked = true;
      } else {
        const xrCam = renderer.xr.getCamera?.();
        if (xrCam && xrCam.position.lengthSq() > 0.001) {
          _headPos.copy(xrCam.position); _headPos.y += heightOffsetY;
          _headQuat.copy(xrCam.quaternion);
          lastTracking.headTracked = true;
        } else {
          _headPos.set(0, p.eyeHeight, 0);
          _headQuat.identity();
          lastTracking.headTracked = false;
        }
      }
    } else {
      // Desktop 1st-Person Preview
      _headPos.set(0, p.eyeHeight, 0);
      _euler.set(previewLookPitch, previewLookYaw, 0, 'YXZ');
      _headQuat.setFromEuler(_euler);
      camera.position.copy(_headPos);
      camera.quaternion.copy(_headQuat);
      lastTracking.headTracked = false;
    }

    // Update 3-point Head + Hands IK Avatar
    avatar.update({
      headPos: _headPos,
      headQuat: _headQuat,
      leftHandPos: polledXR?.leftPos,
      leftHandQuat: polledXR?.leftQuat,
      leftTracked: Boolean(polledXR?.leftTracked),
      rightHandPos: polledXR?.rightPos,
      rightHandQuat: polledXR?.rightQuat,
      rightTracked: Boolean(polledXR?.rightTracked),
      firstPerson: true,
      steer: run.steer || 0,
      charge: run.charge || 0,
      pushing: run.pushing || 0,
      grounded: Boolean(run.grounded),
      speed: run.v || 0,
      dt
    });

    // Dynamic comfort vignette driven by yaw rate, speed, airborne state, and snap turns
    const dyaw = Math.atan2(Math.sin(boardYaw - lastBoardYaw), Math.cos(boardYaw - lastBoardYaw));
    lastBoardYaw = boardYaw;
    const angularSpeed = dt > 1e-4 ? dyaw / dt : 0;
    vignette.update({
      strength: comfortConfig.vignetteStrength,
      angularSpeed,
      speed: run.v || 0,
      snapPulse: snapTurn.lastSnapPulse,
      airborne: !run.grounded,
      dt
    });

    // Update diegetic left-wrist HUD
    const lastEv = run.notableEvents?.length ? run.notableEvents[run.notableEvents.length - 1]?.tag || '' : '';
    wristHud.update({
      visible: xrActive || firstPersonPreview,
      score: run.score || 0,
      speed: run.v || 0,
      botEnabled,
      lastTrick: lastEv,
      horizonLock: comfortConfig.horizonLock,
      handPos: avatar.joints.leftHandPos,
      handQuat: polledXR?.leftTracked ? polledXR.leftQuat : _headQuat
    });
  }

  function getState() {
    return {
      xrSupported,
      xrActive,
      firstPersonPreview,
      refSpaceTypeUsed,
      status: lastXRStatus,
      trackingModel: '3-point-head-hands-ik (Quest 2 approximation; no native lower-body trackers)',
      tracking: { ...lastTracking },
      comfort: { ...comfortConfig },
      avatar: { ...avatar.config },
      snapYawOffset: snapTurn.yawOffset,
      vignetteIntensity: vignette.intensity,
      rigPosition: vrRig.position.toArray(),
      joints: {
        head: avatar.joints.headPos.toArray(),
        pelvis: avatar.joints.pelvisPos.toArray(),
        leftHand: avatar.joints.leftHandPos.toArray(),
        rightHand: avatar.joints.rightHandPos.toArray(),
        leftAnkle: avatar.joints.leftAnklePos.toArray(),
        rightAnkle: avatar.joints.rightAnklePos.toArray(),
        leftKnee: avatar.joints.leftKneePos.toArray(),
        rightKnee: avatar.joints.rightKneePos.toArray()
      }
    };
  }

  return {
    vrRig,
    avatar,
    vignette,
    checkSupport,
    enterVR,
    exitVR,
    setFirstPersonPreview,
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
