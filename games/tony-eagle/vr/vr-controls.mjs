// WebXR Controller & Native XRHand Input Mapper + Pose Extractor (Meta Quest 2)
// Supports:
//   1. xr-standard Touch controllers (6-DOF gripSpace/targetRaySpace + thumbsticks/triggers/buttons)
//   2. Native WebXR XRHand joint tracking (hand-tracking optional feature) with pinch gestures
//      and graceful fallback to Touch controllers.
// Honest Control Limitations in XRHand-only mode:
//   - Bare hands provide 6-DOF wrist/palm tracking + pinch-to-ollie (right index), pinch-to-brake
//     (left index), pinch-to-toggle-bot (left middle), and pinch-to-recenter (right middle).
//   - Bare hands do NOT provide analog thumbstick carving/pushing or discrete snap-turn.
//     Use Quest 2 Touch controllers for full manual stick carving, or keep Bot Co-Op ON in hand mode.
//   - Still 3-point Head + Hands IK only (no Quest 2 lower-body tracking).
import * as T from './vendor/three.module.js';

const DEADZONE = 0.14;
const PINCH_ON_M = 0.025;
const PINCH_OFF_M = 0.036;

const applyDeadzone = v => (Math.abs(v) < DEADZONE ? 0 : (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE));

function readStick(gamepad) {
  if (!gamepad || !gamepad.axes) return { x: 0, y: 0 };
  const hasThumb = gamepad.axes.length >= 4;
  const x = hasThumb ? (gamepad.axes[2] || 0) : (gamepad.axes[0] || 0);
  const y = hasThumb ? (gamepad.axes[3] || 0) : (gamepad.axes[1] || 0);
  return { x: applyDeadzone(x), y: applyDeadzone(y) };
}

function buttonPressed(gamepad, idx) {
  const b = gamepad?.buttons?.[idx];
  if (!b) return false;
  return Boolean(b.pressed || (typeof b.value === 'number' && b.value > 0.5));
}

function dist3(a, b) {
  if (!a || !b) return Infinity;
  return Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0), (a.z || 0) - (b.z || 0));
}

/**
 * Pure pinch gesture detector with hysteresis (exported for unit tests).
 * @param {{x:number,y:number,z:number}|null} thumbTip
 * @param {{x:number,y:number,z:number}|null} indexTip
 * @param {{x:number,y:number,z:number}|null} middleTip
 * @param {{indexPinch?:boolean,middlePinch?:boolean}} [prevState]
 */
export function detectPinchState(thumbTip, indexTip, middleTip, prevState = {}) {
  const dIndex = dist3(thumbTip, indexTip);
  const dMiddle = dist3(thumbTip, middleTip);
  const indexPinch = prevState.indexPinch ? (dIndex < PINCH_OFF_M) : (dIndex < PINCH_ON_M);
  const middlePinch = prevState.middlePinch ? (dMiddle < PINCH_OFF_M) : (dMiddle < PINCH_ON_M);
  return { indexPinch, middlePinch, indexDistM: dIndex, middleDistM: dMiddle };
}

/**
 * Pure mapping from normalized left/right controller OR XRHand pinch states
 * to Tony Eagle's 6-channel action vector.
 */
export function mapXRControllersToAction(left, right, out = new Float64Array(6)) {
  const lx = left?.stickX || 0;
  const ly = left?.stickY || 0; // forward is negative Y on standard gamepads
  const ry = right?.stickY || 0;

  const power = Math.max(-1, Math.min(1, -ly));
  const turn = Math.max(-1, Math.min(1, -lx)); // left is +1 in watch.mjs
  const jump = Boolean(right?.trigger || right?.buttonA || right?.indexPinch);
  const brakeMod = Boolean(left?.trigger || left?.grip || left?.indexPinch);
  const pitch = Math.max(-1, Math.min(1, -ry));

  const active = Math.abs(power) > 0.01 || Math.abs(turn) > 0.01 || jump || brakeMod || Math.abs(pitch) > 0.01;
  if (!active) return null;

  out[0] = power;
  out[1] = turn;
  out[2] = jump ? 1 : 0;
  out[3] = turn * 0.85;
  out[4] = pitch * 0.75;
  out[5] = brakeMod ? 0.85 : 0;
  return out;
}

function getJointPos(xrFrame, hand, jointName, refSpace) {
  if (!hand || typeof hand.get !== 'function' || typeof xrFrame?.getJointPose !== 'function') return null;
  const jointSpace = hand.get(jointName);
  if (!jointSpace) return null;
  try {
    const jp = xrFrame.getJointPose(jointSpace, refSpace);
    return jp?.transform ? jp.transform : null;
  } catch {
    return null;
  }
}

export function createXRControls() {
  const vec = new Float64Array(6);
  const leftPos = new T.Vector3();
  const leftQuat = new T.Quaternion();
  const rightPos = new T.Vector3();
  const rightQuat = new T.Quaternion();
  let prevLeftX = false;
  let prevRightB = false;
  let prevLeftPinch = { indexPinch: false, middlePinch: false };
  let prevRightPinch = { indexPinch: false, middlePinch: false };

  return {
    /**
     * Polls WebXR session inputSources for both xr-standard controllers and native XRHand joints.
     */
    poll(session, xrFrame, refSpace, rigYOffset = 0) {
      const result = {
        leftTracked: false,
        rightTracked: false,
        leftMode: 'none',  // 'none' | 'controller' | 'hand'
        rightMode: 'none', // 'none' | 'controller' | 'hand'
        leftPos,
        leftQuat,
        rightPos,
        rightQuat,
        rightStickX: 0,
        toggleBotPressed: false,
        recenterPressed: false,
        leftPinch: { indexPinch: false, middlePinch: false },
        rightPinch: { indexPinch: false, middlePinch: false },
        actionVec: null
      };
      if (!session) return result;

      let leftCtrl = null;
      let rightCtrl = null;

      for (const src of session.inputSources || []) {
        const hand = src.handedness;
        if (hand !== 'left' && hand !== 'right') continue;
        const isLeft = hand === 'left';
        const targetPos = isLeft ? leftPos : rightPos;
        const targetQuat = isLeft ? leftQuat : rightQuat;

        // 1. Check native WebXR XRHand joint tracking first when src.hand is present
        const hasXRHand = Boolean(src.hand && typeof xrFrame?.getJointPose === 'function' && refSpace);
        let usedXRHand = false;
        let pinch = { indexPinch: false, middlePinch: false };

        if (hasXRHand) {
          const wrist = getJointPos(xrFrame, src.hand, 'wrist', refSpace);
          const palm = getJointPos(xrFrame, src.hand, 'middle-finger-metacarpal', refSpace);
          const anchor = palm || wrist;
          if (anchor?.position && anchor?.orientation) {
            targetPos.set(anchor.position.x, anchor.position.y + rigYOffset, anchor.position.z);
            targetQuat.set(anchor.orientation.x, anchor.orientation.y, anchor.orientation.z, anchor.orientation.w);
            usedXRHand = true;
            const thumbTip = getJointPos(xrFrame, src.hand, 'thumb-tip', refSpace)?.position || null;
            const indexTip = getJointPos(xrFrame, src.hand, 'index-finger-tip', refSpace)?.position || null;
            const middleTip = getJointPos(xrFrame, src.hand, 'middle-finger-tip', refSpace)?.position || null;
            pinch = detectPinchState(thumbTip, indexTip, middleTip, isLeft ? prevLeftPinch : prevRightPinch);
          }
        }

        // 2. Controller gamepad + gripSpace/targetRaySpace (or graceful fallback if XRHand had no wrist pose)
        const gp = src.gamepad;
        const stick = readStick(gp);
        const ctrlState = {
          stickX: stick.x,
          stickY: stick.y,
          trigger: buttonPressed(gp, 0),
          grip: buttonPressed(gp, 1),
          buttonA: buttonPressed(gp, 4),
          buttonB: buttonPressed(gp, 5),
          indexPinch: pinch.indexPinch,
          middlePinch: pinch.middlePinch
        };

        let usedControllerPose = false;
        if (!usedXRHand) {
          const space = src.gripSpace || src.targetRaySpace;
          let pose = null;
          if (xrFrame && refSpace && space) {
            try { pose = xrFrame.getPose(space, refSpace); } catch { pose = null; }
          }
          if (pose?.transform) {
            const p = pose.transform.position;
            const o = pose.transform.orientation;
            targetPos.set(p.x, p.y + rigYOffset, p.z);
            targetQuat.set(o.x, o.y, o.z, o.w);
            usedControllerPose = true;
          }
        }

        if (isLeft) {
          leftCtrl = ctrlState;
          result.leftPinch = pinch;
          if (usedXRHand) { result.leftTracked = true; result.leftMode = 'hand'; }
          else if (usedControllerPose) { result.leftTracked = true; result.leftMode = 'controller'; }
        } else {
          rightCtrl = ctrlState;
          result.rightPinch = pinch;
          result.rightStickX = stick.x;
          if (usedXRHand) { result.rightTracked = true; result.rightMode = 'hand'; }
          else if (usedControllerPose) { result.rightTracked = true; result.rightMode = 'controller'; }
        }
      }

      const leftXNow = Boolean(leftCtrl?.buttonA || result.leftPinch.middlePinch);
      const rightBNow = Boolean(rightCtrl?.buttonB || result.rightPinch.middlePinch);
      if (leftXNow && !prevLeftX) result.toggleBotPressed = true;
      if (rightBNow && !prevRightB) result.recenterPressed = true;
      prevLeftX = leftXNow;
      prevRightB = rightBNow;
      prevLeftPinch = result.leftPinch;
      prevRightPinch = result.rightPinch;

      result.actionVec = mapXRControllersToAction(leftCtrl, rightCtrl, vec);
      return result;
    }
  };
}
