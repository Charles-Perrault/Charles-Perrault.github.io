import { mat4FromAxisAngle, mat4Mul, vAdd, vNorm, vScale, vSub } from './math3d.mjs';

function isFiniteVec3(v) {
  return Array.isArray(v) && v.length === 3 && Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]);
}

function isFiniteMat4(m) {
  if (!m || m.length < 16) return false;
  for (let i = 0; i < 16; i++) {
    if (!Number.isFinite(m[i])) return false;
  }
  return true;
}

/**
 * Native WebXR Immersive-VR Session & Viewing/Console Interaction Controller
 * Supports:
 *  - Conservative Quest 2 (72Hz) & Adaptive Quest 3 (90Hz) XRWebGLLayer scaling + fixedFoveation
 *  - Touch controllers + native XRHand pinch console clicks
 *  - 6-DoF stereo viewing with NaN/null pose guards
 *  - Hand-tracking drop & reacquire resilience (zero stuck grabs or lost UI focus)
 */
export class WebXRController {
  constructor({ renderer, qualityManager, onPanelAction, onLayerTurn, onStatusChange, onSessionChange, onBeforeFrame }) {
    this.renderer = renderer;
    this.qualityManager = qualityManager || null;
    this.onPanelAction = onPanelAction;
    this.onLayerTurn = onLayerTurn;
    this.onStatusChange = onStatusChange;
    this.onSessionChange = onSessionChange;
    this.onBeforeFrame = onBeforeFrame;

    this.session = null;
    this.refSpace = null;
    this.supported = false;
    this.frameCount = 0;
    this.lastViewCount = 0;
    this.appliedFramebufferScale = null;
    this.appliedFixedFoveation = null;
    this.appliedTargetFrameRate = null;
    this.lastRenderWorkMs = 0;

    this.selectDrags = new Map();
    this.gripDrags = new Map();
    this.handPinchStates = new Map();
    this.lastConsoleClickAt = new Map();
    this.handPinchCount = 0;
    this.handSourcesDetected = 0;

    this.hadTrackedHand = false;
    this.handDropRecoveries = 0;
    this.handReacquisitions = 0;
    this.nanOrNullPosesDropped = 0;
    this.headPose6DofDeltas = 0;
    this.lastHeadPos = null;
    this.lastFrameTimestamp = 0;
  }

  async checkSupport() {
    if (typeof navigator === 'undefined' || !navigator.xr || typeof navigator.xr.isSessionSupported !== 'function') {
      this.supported = false;
      return false;
    }
    try {
      this.supported = Boolean(await navigator.xr.isSessionSupported('immersive-vr'));
    } catch {
      this.supported = false;
    }
    return this.supported;
  }

  async enterVR() {
    if (this.session) return this.session;
    if (!navigator.xr) throw new Error('WebXR API (navigator.xr) is not available in this browser.');

    const gl = this.renderer.gl;
    if (typeof gl.makeXRCompatible === 'function') {
      try {
        await Promise.race([
          gl.makeXRCompatible(),
          new Promise((resolve) => setTimeout(resolve, 600)),
        ]);
      } catch {
        // Proceed if software WebGL reports no hardware XR adapter
      }
    }

    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
    });
    this.session = session;
    this.frameCount = 0;
    this.lastViewCount = 0;
    this.lastFrameTimestamp = 0;
    this.lastHeadPos = null;
    this.headPose6DofDeltas = 0;
    this.nanOrNullPosesDropped = 0;
    this.handDropRecoveries = 0;
    this.handReacquisitions = 0;
    this.hadTrackedHand = false;

    const qProfile = this.qualityManager?.getProfile?.();
    const scaleFactor = this.qualityManager?.getNextSessionScale?.() ?? qProfile?.baseFramebufferScale ?? 0.85;
    const xrLayer = new XRWebGLLayer(session, gl, { framebufferScaleFactor: scaleFactor });
    this.appliedFramebufferScale = scaleFactor;
    this.appliedFixedFoveation = null;
    const initialFoveation = this.qualityManager?.targetFixedFoveation ?? qProfile?.fixedFoveation;
    if (typeof initialFoveation === 'number' && typeof xrLayer.fixedFoveation === 'number') {
      try {
        xrLayer.fixedFoveation = initialFoveation;
        this.appliedFixedFoveation = xrLayer.fixedFoveation;
      } catch {}
    }
    session.updateRenderState({ baseLayer: xrLayer });

    this.appliedTargetFrameRate = null;
    if (qProfile?.targetHz && typeof session.updateTargetFrameRate === 'function' && session.supportedFrameRates?.length) {
      try {
        const rates = Array.from(session.supportedFrameRates);
        const bestHz = rates.includes(qProfile.targetHz) ? qProfile.targetHz : (rates.includes(72) ? 72 : rates[0]);
        await session.updateTargetFrameRate(bestHz);
        this.appliedTargetFrameRate = bestHz;
      } catch {}
    }
    this.qualityManager?.onSessionStart?.({
      appliedScale: this.appliedFramebufferScale,
      appliedFoveation: this.appliedFixedFoveation,
    });

    try {
      this.refSpace = await session.requestReferenceSpace('local-floor');
    } catch {
      this.refSpace = await session.requestReferenceSpace('local');
    }

    session.addEventListener('end', () => {
      this.session = null;
      this.refSpace = null;
      this.appliedFramebufferScale = null;
      this.appliedFixedFoveation = null;
      this.appliedTargetFrameRate = null;
      this.qualityManager?.onSessionEnd?.();
      this.selectDrags.clear();
      this.gripDrags.clear();
      this.handPinchStates.clear();
      this.lastConsoleClickAt.clear();
      this.handSourcesDetected = 0;
      this.hadTrackedHand = false;
      this.renderer.controllers = [];
      this.renderer.hoveredStickerId = -1;
      this.renderer.hoveredPanelBtn = null;
      this.renderer.consoleDirty = true;
      this.onSessionChange?.(false);
      this.onStatusChange?.('Exited WebXR session — desktop parity active.');
    });

    session.addEventListener('selectstart', (ev) => this._onSelectStart(ev));
    session.addEventListener('selectend', (ev) => this._onSelectEnd(ev));
    session.addEventListener('squeezestart', (ev) => this._onSqueezeStart(ev));
    session.addEventListener('squeezeend', (ev) => this._onSqueezeEnd(ev));

    this.onSessionChange?.(true);
    this.onStatusChange?.(`WebXR immersive-vr active (${qProfile?.label || 'Quest 2'}, scale ${scaleFactor.toFixed(2)}x).`);
    session.requestAnimationFrame((t, frame) => this._onXRFrame(t, frame));
    return session;
  }

  async exitVR() {
    if (this.session) {
      await this.session.end();
    }
  }

  /**
   * Synchronizes quality settings that genuinely apply inside an active WebXR session:
   * - Updates XRWebGLLayer.fixedFoveation and 3D console/room LOD immediately.
   * - Does NOT claim to resize XRWebGLLayer.framebufferScaleFactor mid-session
   *   (any target scale change remains honestly 'deferred_to_next_session').
   */
  syncInSessionQuality() {
    if (!this.session || !this.qualityManager) return false;
    const baseLayer = this.session.renderState?.baseLayer;
    const targetFov = this.qualityManager.targetFixedFoveation;
    if (baseLayer && typeof targetFov === 'number' && typeof baseLayer.fixedFoveation === 'number') {
      if (Math.abs(baseLayer.fixedFoveation - targetFov) > 1e-4) {
        try {
          baseLayer.fixedFoveation = targetFov;
          this.appliedFixedFoveation = baseLayer.fixedFoveation;
          this.qualityManager.setAppliedFoveation?.(this.appliedFixedFoveation);
        } catch {}
      }
    }
    const prof = this.qualityManager.getProfile?.();
    if (prof && this.renderer?.applyQualityProfile) {
      this.renderer.applyQualityProfile(prof);
    }
    return true;
  }

  _clearSourceState(source) {
    this.selectDrags.delete(source);
    this.gripDrags.delete(source);
    this.handPinchStates.delete(source);
  }

  _getHandPinchState(frame, source) {
    if (!this.refSpace || !source.hand || typeof frame.getJointPose !== 'function') return null;
    const thumbJoint = source.hand.get('thumb-tip');
    const indexJoint = source.hand.get('index-finger-tip');
    if (!thumbJoint || !indexJoint) return null;
    const thumbPose = frame.getJointPose(thumbJoint, this.refSpace);
    const indexPose = frame.getJointPose(indexJoint, this.refSpace);
    if (!thumbPose?.transform?.position || !indexPose?.transform?.position) {
      this.nanOrNullPosesDropped++;
      return null;
    }

    const tp = thumbPose.transform.position;
    const ip = indexPose.transform.position;
    const thumbPos = [tp.x, tp.y, tp.z];
    const indexPos = [ip.x, ip.y, ip.z];
    if (!isFiniteVec3(thumbPos) || !isFiniteVec3(indexPos)) {
      this.nanOrNullPosesDropped++;
      return null;
    }

    const pinchDist = Math.hypot(thumbPos[0] - indexPos[0], thumbPos[1] - indexPos[1], thumbPos[2] - indexPos[2]);
    const pinchMid = [
      (thumbPos[0] + indexPos[0]) * 0.5,
      (thumbPos[1] + indexPos[1]) * 0.5,
      (thumbPos[2] + indexPos[2]) * 0.5,
    ];

    let fallbackRay = null;
    const wristJoint = source.hand.get('wrist');
    const wristPose = wristJoint ? frame.getJointPose(wristJoint, this.refSpace) : null;
    if (wristPose?.transform?.position) {
      const wp = wristPose.transform.position;
      const wristPos = [wp.x, wp.y, wp.z];
      if (isFiniteVec3(wristPos)) {
        const rawDir = vSub(indexPos, wristPos);
        if (Math.hypot(...rawDir) > 1e-4) {
          fallbackRay = { origin: pinchMid, dir: vNorm(rawDir), gripPos: pinchMid };
        }
      }
    }

    const prev = this.handPinchStates.get(source) || { pinched: false };
    let pinched = prev.pinched;
    let justPinched = false;
    if (!prev.pinched && pinchDist <= 0.022) {
      pinched = true;
      justPinched = true;
    } else if (prev.pinched && pinchDist >= 0.036) {
      pinched = false;
    }
    this.handPinchStates.set(source, { pinched, pinchDist, pinchMid });
    return { pinched, justPinched, pinchDist, pinchMid, fallbackRay };
  }

  _triggerConsoleClick(source, btnId, originTag) {
    if (source.hand) {
      const now = performance.now();
      const last = this.lastConsoleClickAt.get(source) || 0;
      if (now - last < 260) return false;
      this.lastConsoleClickAt.set(source, now);
    }
    this.onPanelAction?.(btnId, originTag);
    return true;
  }

  _getInputRay(frame, source) {
    if (!this.refSpace) return null;
    const rayPose = source.targetRaySpace ? frame.getPose(source.targetRaySpace, this.refSpace) : null;
    const gripPose = source.gripSpace ? frame.getPose(source.gripSpace, this.refSpace) : null;
    if (!rayPose && !gripPose) return null;
    const m = (rayPose || gripPose).transform?.matrix;
    if (!isFiniteMat4(m)) {
      this.nanOrNullPosesDropped++;
      return null;
    }
    const origin = [m[12], m[13], m[14]];
    const dir = vNorm([-m[8], -m[9], -m[10]]);
    if (!isFiniteVec3(origin) || !isFiniteVec3(dir) || Math.hypot(...dir) < 0.5) {
      this.nanOrNullPosesDropped++;
      return null;
    }
    let gripPos = origin;
    if (gripPose?.transform?.matrix && isFiniteMat4(gripPose.transform.matrix)) {
      const gm = gripPose.transform.matrix;
      gripPos = [gm[12], gm[13], gm[14]];
    }
    return { origin, dir, gripPos };
  }

  _onSelectStart(ev) {
    const { frame, inputSource } = ev;
    const handState = this._getHandPinchState(frame, inputSource);
    const ray = this._getInputRay(frame, inputSource) || handState?.fallbackRay;
    if (!ray) return;

    const btnHit = this.renderer.pickPanelButton(ray.origin, ray.dir);
    if (btnHit) {
      const tag = inputSource.hand ? 'webxr-hand-pinch' : 'webxr-panel';
      if (this._triggerConsoleClick(inputSource, btnHit.id, tag) && inputSource.hand) {
        this.handPinchCount++;
      }
      return;
    }

    const nearHit = this.renderer.pickNearestStickerToPoint(ray.gripPos, 0.22);
    const rayHit = this.renderer.pickPuzzle(ray.origin, ray.dir);
    const hit = nearHit || rayHit;
    if (hit) {
      this.selectDrags.set(inputSource, {
        stickerId: hit.stickerId,
        localNormal: hit.localNormal,
        startWorldPos: nearHit ? ray.gripPos : hit.worldHit,
        useGripPos: Boolean(nearHit),
        triggered: false,
      });
    }
  }

  _onSelectEnd(ev) {
    const { frame, inputSource } = ev;
    const drag = this.selectDrags.get(inputSource);
    this.selectDrags.delete(inputSource);
    if (!drag || drag.triggered) return;

    const ray = this._getInputRay(frame, inputSource);
    if (!ray) return;
    const currentPos = drag.useGripPos
      ? ray.gripPos
      : vAdd(ray.origin, vScale(ray.dir, Math.max(0.25, Math.hypot(...vSub(drag.startWorldPos, ray.origin)))));
    const delta = vSub(currentPos, drag.startWorldPos);
    if (Math.hypot(...delta) >= 0.015) {
      const localDrag = this.renderer.worldDirToPuzzleLocal(delta);
      this.onLayerTurn?.(drag.stickerId, drag.startWorldPos, drag.localNormal, localDrag, 'webxr');
    }
  }

  _onSqueezeStart(ev) {
    const { frame, inputSource } = ev;
    const ray = this._getInputRay(frame, inputSource);
    if (!ray) return;
    this.gripDrags.set(inputSource, { lastPos: ray.gripPos });
  }

  _onSqueezeEnd(ev) {
    this.gripDrags.delete(ev.inputSource);
  }

  _onXRFrame(time, frame) {
    const session = frame.session;
    if (!this.session || session !== this.session) return;
    session.requestAnimationFrame((t, f) => this._onXRFrame(t, f));

    if (this.lastFrameTimestamp > 0) {
      this.qualityManager?.recordFrameMs(time - this.lastFrameTimestamp, { allowAdaptation: true });
      this.syncInSessionQuality();
    }
    this.lastFrameTimestamp = time;

    this.onBeforeFrame?.(time);

    const pose = frame.getViewerPose(this.refSpace);
    if (!pose || !Array.isArray(pose.views) || pose.views.length === 0) {
      this.nanOrNullPosesDropped++;
      return;
    }

    const firstViewPos = pose.views[0]?.transform?.position;
    if (firstViewPos) {
      const hp = [firstViewPos.x, firstViewPos.y, firstViewPos.z];
      if (isFiniteVec3(hp)) {
        if (this.lastHeadPos && Math.hypot(hp[0] - this.lastHeadPos[0], hp[1] - this.lastHeadPos[1], hp[2] - this.lastHeadPos[2]) > 0.01) {
          this.headPose6DofDeltas++;
        }
        this.lastHeadPos = hp;
      } else {
        this.nanOrNullPosesDropped++;
      }
    }

    const activeSources = new Set(session.inputSources);
    for (const src of [...this.selectDrags.keys()]) {
      if (!activeSources.has(src)) this._clearSourceState(src);
    }
    for (const src of [...this.gripDrags.keys()]) {
      if (!activeSources.has(src)) this._clearSourceState(src);
    }
    for (const src of [...this.handPinchStates.keys()]) {
      if (!activeSources.has(src)) this._clearSourceState(src);
    }

    const ctrlVisuals = [];
    let hoveredSticker = -1;
    let hoveredBtn = null;
    let detectedHands = 0;

    for (const source of session.inputSources) {
      const axes = source.gamepad?.axes;
      if (axes && axes.length >= 4) {
        const sx = Number.isFinite(axes[2]) && Math.abs(axes[2]) > 0.15 ? axes[2] : 0;
        const sy = Number.isFinite(axes[3]) && Math.abs(axes[3]) > 0.15 ? axes[3] : 0;
        if (source.handedness === 'right' || !source.handedness) {
          if (sx) this.renderer.puzzleRot = mat4Mul(mat4FromAxisAngle([0, 1, 0], sx * 0.035), this.renderer.puzzleRot);
          if (sy) this.renderer.puzzleRot = mat4Mul(mat4FromAxisAngle([1, 0, 0], sy * 0.035), this.renderer.puzzleRot);
        } else if (source.handedness === 'left') {
          if (sy) this.renderer.puzzleScale = Math.max(0.14, Math.min(0.45, this.renderer.puzzleScale - sy * 0.004));
          if (sx) this.renderer.puzzlePos[0] = Math.max(-0.8, Math.min(0.8, this.renderer.puzzlePos[0] + sx * 0.01));
        }
      }

      const handState = this._getHandPinchState(frame, source);
      if (source.hand && !handState) {
        this._clearSourceState(source);
        continue;
      }
      if (handState) detectedHands++;

      const ray = this._getInputRay(frame, source) || handState?.fallbackRay;
      if (!ray) {
        this._clearSourceState(source);
        continue;
      }

      const grip = this.gripDrags.get(source);
      if (grip) {
        const d = vSub(ray.gripPos, grip.lastPos);
        if (isFiniteVec3(d)) {
          this.renderer.puzzlePos = vAdd(this.renderer.puzzlePos, d);
          if (Math.abs(d[0]) > 1e-4) {
            this.renderer.puzzleRot = mat4Mul(mat4FromAxisAngle([0, 1, 0], d[0] * 3.5), this.renderer.puzzleRot);
          }
          grip.lastPos = ray.gripPos;
        }
      }

      const drag = this.selectDrags.get(source);
      if (drag && !drag.triggered) {
        const curPos = drag.useGripPos
          ? ray.gripPos
          : vAdd(ray.origin, vScale(ray.dir, Math.max(0.25, Math.hypot(...vSub(drag.startWorldPos, ray.origin)))));
        const delta = vSub(curPos, drag.startWorldPos);
        if (isFiniteVec3(delta) && Math.hypot(...delta) >= 0.032) {
          drag.triggered = true;
          const localDrag = this.renderer.worldDirToPuzzleLocal(delta);
          this.onLayerTurn?.(drag.stickerId, drag.startWorldPos, drag.localNormal, localDrag, 'webxr');
        }
      }

      const btnHit = this.renderer.pickPanelButton(ray.origin, ray.dir);
      if (handState?.justPinched && btnHit) {
        if (this._triggerConsoleClick(source, btnHit.id, 'webxr-hand-pinch')) {
          this.handPinchCount++;
        }
      }
      const puzzleHit = btnHit ? null : (this.renderer.pickNearestStickerToPoint(ray.gripPos, 0.22) || this.renderer.pickPuzzle(ray.origin, ray.dir));
      if (btnHit) hoveredBtn = btnHit.id;
      else if (puzzleHit) hoveredSticker = puzzleHit.stickerId;

      ctrlVisuals.push({
        origin: ray.origin,
        dir: ray.dir,
        gripPos: handState ? handState.pinchMid : ray.gripPos,
        hitPoint: btnHit?.worldHit || puzzleHit?.worldHit || null,
        active: Boolean(drag || grip || handState?.pinched),
        handedness: source.handedness || 'none',
      });
    }

    if (this.hadTrackedHand && detectedHands === 0) {
      this.handDropRecoveries++;
      this.hadTrackedHand = false;
    } else if (!this.hadTrackedHand && detectedHands > 0) {
      if (this.handDropRecoveries > 0) this.handReacquisitions++;
      this.hadTrackedHand = true;
    }
    this.handSourcesDetected = detectedHands;

    this.renderer.controllers = ctrlVisuals;
    this.renderer.hoveredStickerId = hoveredSticker;
    if (this.renderer.hoveredPanelBtn !== hoveredBtn) {
      this.renderer.hoveredPanelBtn = hoveredBtn;
      this.renderer.consoleDirty = true;
    }

    const gl = this.renderer.gl;
    const baseLayer = session.renderState.baseLayer;
    const tWork0 = performance.now();
    gl.bindFramebuffer(gl.FRAMEBUFFER, baseLayer.framebuffer);
    this.renderer.clearFrame();

    let validViews = 0;
    for (const view of pose.views) {
      if (!isFiniteMat4(view.projectionMatrix) || !isFiniteMat4(view.transform?.inverse?.matrix)) {
        this.nanOrNullPosesDropped++;
        continue;
      }
      const vp = baseLayer.getViewport(view);
      const viewMat = view.transform.inverse.matrix;
      const pos = view.transform.position;
      if (!isFiniteVec3([pos.x, pos.y, pos.z])) {
        this.nanOrNullPosesDropped++;
        continue;
      }
      this.renderer.renderView(view.projectionMatrix, viewMat, [pos.x, pos.y, pos.z], vp);
      validViews++;
    }
    this.lastViewCount = validViews;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.lastRenderWorkMs = performance.now() - tWork0;
    this.qualityManager?.recordRenderWorkMs?.(this.lastRenderWorkMs);
    this.frameCount++;
  }
}
