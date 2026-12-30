// VR Comfort System: Dynamic Tunnel Vignette, Horizon-Lock Filter, and Snap-Turn Controller
import * as T from './vendor/three.module.js';

export const DEFAULT_COMFORT_CONFIG = Object.freeze({
  vignetteStrength: 'medium', // 'off' | 'low' | 'medium' | 'high'
  snapTurnDeg: 30,            // 0 (smooth/off) | 15 | 30 | 45
  horizonLock: 'full'         // 'full' | 'gentle' | 'board'
});

const VIGNETTE_PARAMS = {
  off:    { maxOpacity: 0.0,  minInner: 0.95 },
  low:    { maxOpacity: 0.48, minInner: 0.46 },
  medium: { maxOpacity: 0.72, minInner: 0.34 },
  high:   { maxOpacity: 0.88, minInner: 0.24 }
};

const _up = new T.Vector3(0, 1, 0);
const _qYaw = new T.Quaternion();
const _qTilt = new T.Quaternion();
const _surfUp = new T.Vector3();
const _smoothUp = new T.Vector3(0, 1, 0);

/**
 * Pure horizon-lock rig orientation computation.
 * - 'full': Keeps VR rig strictly level with world up [0,1,0], rotating only by yaw + user snapOffset.
 *           Prevents VR sickness during high-rate 217.8 deg/s flips & rolls.
 * - 'gentle': Follows gentle slope pitch/roll (clamped to ~18 deg) while grounded, locks horizon in air.
 * - 'board': Full 6-DOF lock to skateboard quaternion (for VR veterans).
 */
export function computeComfortRigQuat({
  horizonLock = 'full',
  boardQuat,
  boardYaw = 0,
  snapYawOffset = 0,
  grounded = true,
  groundGx = 0,
  groundGz = 0,
  dt = 0.016,
  outQuat = new T.Quaternion()
}) {
  if (horizonLock === 'board' && boardQuat) {
    _qYaw.setFromAxisAngle(_up, snapYawOffset);
    return outQuat.copy(boardQuat).multiply(_qYaw);
  }
  const totalYaw = boardYaw + snapYawOffset;
  _qYaw.setFromAxisAngle(_up, totalYaw);
  if (horizonLock === 'gentle' && grounded) {
    // Clamp slope tilt to ~18 degrees (tan(18 deg) ~ 0.325)
    const gx = Math.max(-0.325, Math.min(0.325, groundGx * 0.55));
    const gz = Math.max(-0.325, Math.min(0.325, groundGz * 0.55));
    _surfUp.set(-gx, 1, -gz).normalize();
    _smoothUp.lerp(_surfUp, 1 - Math.exp(-6 * Math.min(0.05, dt))).normalize();
    _qTilt.setFromUnitVectors(_up, _smoothUp);
    return outQuat.copy(_qTilt).multiply(_qYaw);
  }
  // 'full' horizon-lock (default)
  _smoothUp.lerp(_up, 1 - Math.exp(-8 * Math.min(0.05, dt))).normalize();
  return outQuat.copy(_qYaw);
}

/**
 * Pure snap-turn state machine with hysteresis deadzone.
 */
export function createSnapTurnState() {
  let armed = true;
  let yawOffset = 0;
  let lastSnapPulse = 0;

  return {
    get yawOffset() { return yawOffset; },
    get lastSnapPulse() { return lastSnapPulse; },
    reset() { armed = true; yawOffset = 0; lastSnapPulse = 0; },
    /**
     * @param {number} stickX - Right thumbstick X in [-1, 1]
     * @param {number} snapTurnDeg - 0 for smooth, or 15/30/45 for discrete snap
     * @param {number} dt - frame delta seconds
     * @returns {{ snapped: boolean, deltaRad: number, yawOffset: number }}
     */
    update(stickX, snapTurnDeg, dt = 0.016) {
      lastSnapPulse = Math.max(0, lastSnapPulse - dt * 4.5);
      const x = Number.isFinite(stickX) ? stickX : 0;
      if (!snapTurnDeg || snapTurnDeg <= 0) {
        // Smooth turn when snap-turn is disabled
        if (Math.abs(x) > 0.15) {
          const delta = -x * 1.9 * dt;
          yawOffset = Math.atan2(Math.sin(yawOffset + delta), Math.cos(yawOffset + delta));
          return { snapped: false, deltaRad: delta, yawOffset };
        }
        return { snapped: false, deltaRad: 0, yawOffset };
      }
      if (Math.abs(x) < 0.25) {
        armed = true;
        return { snapped: false, deltaRad: 0, yawOffset };
      }
      if (armed && Math.abs(x) >= 0.65) {
        armed = false;
        const delta = -Math.sign(x) * (snapTurnDeg * Math.PI / 180);
        yawOffset = Math.atan2(Math.sin(yawOffset + delta), Math.cos(yawOffset + delta));
        lastSnapPulse = 1.0;
        return { snapped: true, deltaRad: delta, yawOffset };
      }
      return { snapped: false, deltaRad: 0, yawOffset };
    }
  };
}

/**
 * Creates a camera-space radial comfort vignette shader mesh.
 * Attach to the active camera at z = -0.35 (just beyond near=0.3).
 */
export function createComfortVignette() {
  const uniforms = {
    uIntensity: { value: 0.0 },
    uInnerRadius: { value: 0.65 },
    uOuterRadius: { value: 0.96 }
  };
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      uniform float uInnerRadius;
      uniform float uOuterRadius;
      varying vec2 vUv;
      void main() {
        float d = distance(vUv, vec2(0.5)) * 1.41421356;
        float mask = smoothstep(uInnerRadius, uOuterRadius, d);
        gl_FragColor = vec4(0.03, 0.04, 0.05, mask * uIntensity);
      }
    `
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(1.1, 1.1), mat);
  mesh.name = 'VRComfortVignette';
  mesh.position.set(0, 0, -0.34);
  mesh.renderOrder = 999;
  mesh.frustumCulled = false;
  mesh.visible = false;

  let currentIntensity = 0;

  function update({ strength = 'medium', angularSpeed = 0, speed = 0, snapPulse = 0, airborne = false, dt = 0.016 }) {
    const preset = VIGNETTE_PARAMS[strength] || VIGNETTE_PARAMS.medium;
    if (preset.maxOpacity <= 0.001) {
      currentIntensity = 0;
      mesh.visible = false;
      return 0;
    }
    const motionFactor = Math.min(1,
      Math.max(0, (Math.abs(angularSpeed) - 0.5) * 0.42) +
      Math.max(0, (speed - 11) * 0.035) +
      (airborne ? 0.25 : 0) +
      snapPulse * 0.85
    );
    const target = motionFactor * preset.maxOpacity;
    const rate = target > currentIntensity ? 14 : 5;
    currentIntensity += (target - currentIntensity) * (1 - Math.exp(-rate * Math.min(0.05, dt)));
    uniforms.uIntensity.value = currentIntensity;
    uniforms.uInnerRadius.value = 0.78 - (0.78 - preset.minInner) * motionFactor;
    mesh.visible = currentIntensity > 0.01;
    return currentIntensity;
  }

  return { mesh, uniforms, update, get intensity() { return currentIntensity; } };
}
