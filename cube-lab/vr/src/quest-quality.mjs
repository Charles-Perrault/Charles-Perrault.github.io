// Quest 2 (Conservative 72Hz) & Quest 3 (Adaptive) Quality Profile Manager
// WebXR Honesty Contract:
// - XRWebGLLayer framebufferScaleFactor is immutable after layer creation at session start.
// - Mid-session adaptive steps or profile changes update fixedFoveation & console/geometry budgets
//   live in-session, while any framebufferScaleFactor change is explicitly recorded as
//   'deferred_to_next_session' (appliedFramebufferScale vs nextSessionFramebufferScale).

export const QUALITY_PROFILES = Object.freeze({
  quest2: Object.freeze({
    id: 'quest2',
    label: 'Quest 2 (72Hz Conservative)',
    targetHz: 72,
    frameBudgetMs: 13.89,
    baseFramebufferScale: 0.85,
    minFramebufferScale: 0.70,
    maxFramebufferScale: 0.90,
    fixedFoveation: 0.50,
    maxFixedFoveation: 0.75,
    maxDesktopDpr: 1.5,
    consoleWidth: 768,
    consoleHeight: 435,
    cylinderSegments: 20,
    consoleMinRedrawMs: 80,
    adaptive: false,
  }),
  quest3: Object.freeze({
    id: 'quest3',
    label: 'Quest 3 (90Hz Adaptive)',
    targetHz: 90,
    frameBudgetMs: 11.11,
    baseFramebufferScale: 1.15,
    minFramebufferScale: 0.88,
    maxFramebufferScale: 1.20,
    fixedFoveation: 0.25,
    maxFixedFoveation: 0.65,
    maxDesktopDpr: 2.0,
    consoleWidth: 1024,
    consoleHeight: 580,
    cylinderSegments: 36,
    consoleMinRedrawMs: 33,
    adaptive: true,
  }),
});

export function detectHardwareTier(glRenderer = '', userAgent = (typeof navigator !== 'undefined' ? navigator.userAgent : '')) {
  const ua = String(userAgent || '');
  const gpu = String(glRenderer || '');
  if (/Quest 3/i.test(ua) || /Adreno.*740/i.test(gpu)) return 'quest3';
  if (/Quest 2|Quest|OculusBrowser/i.test(ua) || /Adreno.*650/i.test(gpu)) return 'quest2';
  return 'quest3';
}

export class QuestQualityManager {
  constructor() {
    this.requestedMode = 'auto'; // 'auto' | 'quest2' | 'quest3'
    this.activeTier = 'quest2';
    this.glRenderer = 'unknown';
    this.glVendor = 'unknown';

    this.inXRSession = false;
    this.appliedFramebufferScale = null;
    this.targetFramebufferScale = QUALITY_PROFILES.quest2.baseFramebufferScale;
    this.appliedFixedFoveation = null;
    this.targetFixedFoveation = QUALITY_PROFILES.quest2.fixedFoveation;

    this.adaptiveStep = 0; // 0 = nominal, negative = stepped down for headroom, positive = stepped up
    this.ewmaFrameMs = 0;
    this.frameSamples = [];
    this.renderWorkSamples = [];
    this.overBudgetStreak = 0;
    this.underBudgetStreak = 0;
    this.adaptationCount = 0;
  }

  /**
   * Returns the currently active framebuffer scale when presenting in XR,
   * or the configured next-session scale when not in XR.
   */
  get effectiveScale() {
    if (this.inXRSession && this.appliedFramebufferScale !== null) {
      return this.appliedFramebufferScale;
    }
    return this.targetFramebufferScale;
  }

  getNextSessionScale() {
    return this.targetFramebufferScale;
  }

  getFramebufferScaleStatus() {
    if (!this.inXRSession || this.appliedFramebufferScale === null) {
      return 'not_in_session';
    }
    if (Math.abs(this.targetFramebufferScale - this.appliedFramebufferScale) >= 1e-4) {
      return 'deferred_to_next_session';
    }
    return 'applied_at_session_start';
  }

  onSessionStart({ appliedScale, appliedFoveation = null } = {}) {
    this.inXRSession = true;
    this.appliedFramebufferScale = typeof appliedScale === 'number' ? Math.round(appliedScale * 100) / 100 : this.targetFramebufferScale;
    this.appliedFixedFoveation = typeof appliedFoveation === 'number' ? Math.round(appliedFoveation * 100) / 100 : null;
    this.ewmaFrameMs = 0;
    this.frameSamples = [];
    this.renderWorkSamples = [];
    this.overBudgetStreak = 0;
    this.underBudgetStreak = 0;
  }

  onSessionEnd() {
    this.inXRSession = false;
    this.appliedFramebufferScale = null;
    this.appliedFixedFoveation = null;
    this.overBudgetStreak = 0;
    this.underBudgetStreak = 0;
  }

  setAppliedFoveation(foveation) {
    if (typeof foveation === 'number' && Number.isFinite(foveation)) {
      this.appliedFixedFoveation = Math.round(foveation * 100) / 100;
    }
  }

  initFromGL(gl) {
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        this.glRenderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || 'unknown';
        this.glVendor = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || 'unknown';
      } else {
        this.glRenderer = gl.getParameter(gl.RENDERER) || 'unknown';
        this.glVendor = gl.getParameter(gl.VENDOR) || 'unknown';
      }
    } catch {
      this.glRenderer = 'unknown';
    }
    this.setMode(this.requestedMode);
  }

  setMode(mode = 'auto') {
    const normalized = mode === 'quest2' || mode === 'quest3' ? mode : 'auto';
    this.requestedMode = normalized;
    this.activeTier = normalized === 'auto' ? detectHardwareTier(this.glRenderer) : normalized;
    const profile = this.getProfile();
    this.targetFramebufferScale = profile.baseFramebufferScale;
    this.targetFixedFoveation = profile.fixedFoveation;
    this.adaptiveStep = 0;
    this.ewmaFrameMs = 0;
    this.frameSamples = [];
    this.renderWorkSamples = [];
    this.overBudgetStreak = 0;
    this.underBudgetStreak = 0;
    return profile;
  }

  getProfile() {
    return QUALITY_PROFILES[this.activeTier] || QUALITY_PROFILES.quest2;
  }

  recordRenderWorkMs(workMs) {
    if (!Number.isFinite(workMs) || workMs < 0 || workMs > 250) return;
    this.renderWorkSamples.push(workMs);
    if (this.renderWorkSamples.length > 120) this.renderWorkSamples.shift();
  }

  recordFrameMs(frameMs, { allowAdaptation = true } = {}) {
    if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) return;
    this.ewmaFrameMs = this.ewmaFrameMs === 0 ? frameMs : (this.ewmaFrameMs * 0.88 + frameMs * 0.12);
    this.frameSamples.push(frameMs);
    if (this.frameSamples.length > 120) this.frameSamples.shift();

    if (!allowAdaptation) return;
    const p = this.getProfile();
    if (!p.adaptive) return;

    // Adaptive Quest 3 tiering:
    // - targetFixedFoveation updates live in-session on XRWebGLLayer.fixedFoveation.
    // - targetFramebufferScale is queued for next XRWebGLLayer creation ('deferred_to_next_session' if inXRSession).
    if (this.ewmaFrameMs > p.frameBudgetMs * 0.94) {
      this.overBudgetStreak++;
      this.underBudgetStreak = 0;
      if (this.overBudgetStreak >= 8 && this.targetFramebufferScale > p.minFramebufferScale + 1e-3) {
        this.targetFramebufferScale = Math.max(p.minFramebufferScale, Math.round((this.targetFramebufferScale - 0.08) * 100) / 100);
        this.adaptiveStep--;
        this.targetFixedFoveation = Math.min(
          p.maxFixedFoveation,
          Math.round((p.fixedFoveation + Math.max(0, -this.adaptiveStep) * 0.15) * 100) / 100,
        );
        this.adaptationCount++;
        this.overBudgetStreak = 0;
      }
    } else if (this.ewmaFrameMs < p.frameBudgetMs * 0.68) {
      this.underBudgetStreak++;
      this.overBudgetStreak = 0;
      if (this.underBudgetStreak >= 12 && this.targetFramebufferScale < p.maxFramebufferScale - 1e-3) {
        this.targetFramebufferScale = Math.min(p.maxFramebufferScale, Math.round((this.targetFramebufferScale + 0.05) * 100) / 100);
        this.adaptiveStep++;
        this.targetFixedFoveation = Math.max(
          0.15,
          Math.min(p.maxFixedFoveation, Math.round((p.fixedFoveation + Math.max(0, -this.adaptiveStep) * 0.15) * 100) / 100),
        );
        this.adaptationCount++;
        this.underBudgetStreak = 0;
      }
    } else {
      this.overBudgetStreak = 0;
      this.underBudgetStreak = 0;
    }
  }

  getTelemetry() {
    const p = this.getProfile();
    const sorted = [...this.frameSamples].sort((a, b) => a - b);
    const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
    const avg = sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0;

    const rSorted = [...this.renderWorkSamples].sort((a, b) => a - b);
    const rP95 = rSorted.length ? rSorted[Math.min(rSorted.length - 1, Math.floor(rSorted.length * 0.95))] : 0;
    const rAvg = rSorted.length ? rSorted.reduce((a, b) => a + b, 0) / rSorted.length : 0;

    const scaleStatus = this.getFramebufferScaleStatus();
    return {
      requestedMode: this.requestedMode,
      activeTier: this.activeTier,
      label: p.label,
      targetHz: p.targetHz,
      frameBudgetMs: p.frameBudgetMs,
      inXRSession: this.inXRSession,
      framebufferScaleFactor: this.effectiveScale,
      appliedFramebufferScale: this.appliedFramebufferScale,
      targetFramebufferScale: this.targetFramebufferScale,
      nextSessionFramebufferScale: this.targetFramebufferScale,
      framebufferScaleStatus: scaleStatus,
      fixedFoveation: this.inXRSession && this.appliedFixedFoveation !== null ? this.appliedFixedFoveation : this.targetFixedFoveation,
      appliedFixedFoveation: this.appliedFixedFoveation,
      targetFixedFoveation: this.targetFixedFoveation,
      adaptive: p.adaptive,
      adaptiveStep: this.adaptiveStep,
      adaptationCount: this.adaptationCount,
      ewmaFrameMs: Math.round(this.ewmaFrameMs * 100) / 100,
      avgFrameMs: Math.round(avg * 100) / 100,
      p95FrameMs: Math.round(p95 * 100) / 100,
      pacedAvgFrameMs: Math.round(avg * 100) / 100,
      pacedP95FrameMs: Math.round(p95 * 100) / 100,
      pacedCadenceFps: avg > 0 ? Math.round((1000 / avg) * 10) / 10 : 0,
      estimatedFps: avg > 0 ? Math.round((1000 / avg) * 10) / 10 : 0,
      avgRenderWorkMs: Math.round(rAvg * 1000) / 1000,
      p95RenderWorkMs: Math.round(rP95 * 1000) / 1000,
      renderWorkSampleCount: rSorted.length,
      sampleCount: sorted.length,
      glRenderer: this.glRenderer,
      glVendor: this.glVendor,
    };
  }
}
