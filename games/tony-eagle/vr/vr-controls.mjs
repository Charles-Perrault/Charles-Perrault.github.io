// WebXR Controller & Native XRHand Input Mapper + Pose Extractor (Meta Quest 2)
// Supports:
//   1. xr-standard Touch controllers (6-DOF gripSpace/targetRaySpace + thumbsticks/triggers/buttons)
//   2. Native WebXR XRHand joint tracking (hand-tracking optional feature) with debounced pinch gestures,
//      opt-in 3-point Hand-Balance carving/push in Solo mode, and graceful fallback to Touch controllers.
// Honest Tracking & Control Scope:
//   - Meta Quest 2 provides 3-point tracking only (Head HMD + Left/Right Hands); zero lower-body trackers.
//   - Bare-hand Hand-Balance mode derives carve/push solely from tracked HMD + hand 3D positions.
import * as T from './vendor/three.module.js';

const DEADZONE = 0.14;
const PINCH_ON_M = 0.025;
const PINCH_OFF_M = 0.036;
export const MIDDLE_PINCH_HOLD_SEC = 0.30;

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
 */
export function detectPinchState(thumbTip, indexTip, middleTip, prevState = {}) {
  const dIndex = dist3(thumbTip, indexTip);
  const dMiddle = dist3(thumbTip, middleTip);
  const indexPinch = prevState.indexPinch ? (dIndex < PINCH_OFF_M) : (dIndex < PINCH_ON_M);
  const middlePinch = prevState.middlePinch ? (dMiddle < PINCH_OFF_M) : (dMiddle < PINCH_ON_M);
  return { indexPinch, middlePinch, indexDistM: dIndex, middleDistM: dMiddle };
}

/**
 * Pure 3-point Hand-Balance Steering & Push estimator (bare-hand Solo mode).
 * Uses only tracked HMD head pose and Left/Right XRHand positions (zero lower-body tracking).
 * - Lateral dual-hand offset (meanHandX - headX): deadzone +/-0.06 m, full scale +/-0.24 m -> turn.
 * - Forward dual-hand reach (headZ - meanHandZ > 0.36 m): analog push [0..1].
 */
export function computeHandBalanceInput(headPos, leftHandPos, rightHandPos) {
  if (!headPos || !leftHandPos || !rightHandPos) return { power: 0, turn: 0 };
  const meanX = (leftHandPos.x + rightHandPos.x) * 0.5;
  const meanZ = (leftHandPos.z + rightHandPos.z) * 0.5;

  const dx = meanX - headPos.x;
  const deadX = 0.06;
  const fullX = 0.24;
  let turn = 0;
  if (Math.abs(dx) > deadX) {
    const mag = Math.min(1, (Math.abs(dx) - deadX) / (fullX - deadX));
    // Leaning hands left (-X) turns left (+1 in Tony Eagle action[1])
    turn = -Math.sign(dx) * mag;
  }

  // Forward is -Z in rig space; reaching hands > 0.36 m ahead of head pushes forward
  const fwdReach = headPos.z - meanZ;
  let power = 0;
  if (fwdReach > 0.36) {
    power = Math.min(1, (fwdReach - 0.36) / 0.20);
  }
  return { power, turn };
}

/**
 * Pure mapping from normalized left/right controller OR XRHand states
 * to Tony Eagle's 6-channel action vector.
 * Context-aware for 100Hz Unity physics (moveUnity consumes action[0..2] only):
 *  - Grounded brake (Left Trigger/Grip/IndexPinch) routes into action[0] opposing velocity
 *    while preserving action[5] for legacy v2-v5 footbrake bots.
 *  - Airborne Right Stick Y routes into action[0] for constant 217.8 deg/s aerial flips
 *    without Left Stick push/flip conflict.
 */
export function mapXRControllersToAction(left, right, out = new Float64Array(6), context = {}) {
  const grounded = context.grounded !== false;
  const isUnity = (context.physics ?? 'unity') === 'unity';
  const speed = Number(context.speed) || 0;
  const forwardAccel = Number(context.forwardAccel) || 0;
  const handBalance = context.handBalance || null;

  const lx = left?.stickX || 0;
  const ly = left?.stickY || 0; // forward is negative Y on standard gamepads
  const ry = right?.stickY || 0;

  const stickPower = Math.max(-1, Math.min(1, -ly));
  const stickTurn = Math.max(-1, Math.min(1, -lx)); // left is +1 in watch.mjs
  const jump = Boolean(right?.trigger || right?.buttonA || right?.indexPinch);
  const brakeMod = Boolean(left?.trigger || left?.grip || left?.indexPinch);
  const pitch = Math.max(-1, Math.min(1, -ry));

  let power = stickPower;
  let turn = stickTurn;

  // Apply opt-in 3-point Hand-Balance when no thumbstick input is present
  if (handBalance && Math.abs(stickPower) < 0.01 && Math.abs(stickTurn) < 0.01) {
    power = handBalance.power || 0;
    turn = handBalance.turn || 0;
  }

  if (isUnity) {
    if (grounded) {
      // CRIT-R1-01: Route grounded VR brake into action[0] opposing motion so moveUnity actually brakes
      if (brakeMod) {
        if (forwardAccel > 0.02 || (forwardAccel >= -0.02 && speed > 0.25)) {
          power = -1;
        } else if (forwardAccel < -0.02) {
          power = 1;
        } else {
          power = 0;
        }
      }
    } else {
      // CRIT-R1-01: When airborne in Unity physics, Right Stick Y drives 217.8 deg/s aerial flips
      // without Left Stick forward push causing unintended flips.
      power = Math.abs(pitch) > 0.01 ? pitch : 0;
    }
  }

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

function hasActiveGamepadInput(ctrl) {
  if (!ctrl) return false;
  return Math.abs(ctrl.stickX) > 0.01 || Math.abs(ctrl.stickY) > 0.01 ||
    ctrl.trigger || ctrl.grip || ctrl.buttonA || ctrl.buttonB;
}

export function createXRControls() {
  const vec = new Float64Array(6);
  const leftPos = new T.Vector3();
  const leftQuat = new T.Quaternion();
  const rightPos = new T.Vector3();
  const rightQuat = new T.Quaternion();
  let prevLeftBtnA = false;
  let prevRightBtnB = false;
  let prevLeftPinch = { indexPinch: false, middlePinch: false };
  let prevRightPinch = { indexPinch: false, middlePinch: false };
  let leftMidHoldSec = 0;
  let rightMidHoldSec = 0;
  let leftMidFired = false;
  let rightMidFired = false;

  return {
    /**
     * Polls WebXR session inputSources for both xr-standard controllers and native XRHand joints.
     * Returns raw reference-space hand poses; vr-rig transforms them into board-body space.
     */
    poll(session, xrFrame, refSpace, options = {}) {
      const dt = Math.min(0.1, Math.max(0.001, Number(options.dt) || 0.016));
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
        anyButtonOrPinchActive: false,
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
            targetPos.set(anchor.position.x, anchor.position.y, anchor.position.z);
            targetQuat.set(anchor.orientation.x, anchor.orientation.y, anchor.orientation.z, anchor.orientation.w);
            usedXRHand = true;
            const thumbTip = getJointPos(xrFrame, src.hand, 'thumb-tip', refSpace)?.position || null;
            const indexTip = getJointPos(xrFrame, src.hand, 'index-finger-tip', refSpace)?.position || null;
            const middleTip = getJointPos(xrFrame, src.hand, 'middle-finger-tip', refSpace)?.position || null;
            pinch = detectPinchState(thumbTip, indexTip, middleTip, isLeft ? prevLeftPinch : prevRightPinch);
          }
        }

        // 2. Controller gamepad + gripSpace/targetRaySpace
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
            targetPos.set(p.x, p.y, p.z);
            targetQuat.set(o.x, o.y, o.z, o.w);
            usedControllerPose = true;
          }
        }

        // CRIT-R1-05: Never let an unposed/empty secondary inputSource overwrite an already-tracked source!
        const sourceValid = usedXRHand || usedControllerPose || hasActiveGamepadInput(ctrlState);
        if (!sourceValid) continue;

        if (isLeft) {
          if (!result.leftTracked || usedXRHand || usedControllerPose || !leftCtrl) {
            leftCtrl = ctrlState;
          }
          if (usedXRHand) {
            result.leftPinch = pinch;
            result.leftTracked = true;
            result.leftMode = 'hand';
          } else if (usedControllerPose) {
            result.leftTracked = true;
            result.leftMode = 'controller';
          }
        } else {
          if (!result.rightTracked || usedXRHand || usedControllerPose || !rightCtrl) {
            rightCtrl = ctrlState;
            if (usedControllerPose || hasActiveGamepadInput(ctrlState)) {
              result.rightStickX = stick.x;
            }
          }
          if (usedXRHand) {
            result.rightPinch = pinch;
            result.rightTracked = true;
            result.rightMode = 'hand';
          } else if (usedControllerPose) {
            result.rightTracked = true;
            result.rightMode = 'controller';
          }
        }
      }

      // Controller X / B buttons: crisp rising-edge
      const leftBtnANow = Boolean(leftCtrl?.buttonA);
      const rightBtnBNow = Boolean(rightCtrl?.buttonB);
      if (leftBtnANow && !prevLeftBtnA) result.toggleBotPressed = true;
      if (rightBtnBNow && !prevRightBtnB) result.recenterPressed = true;
      prevLeftBtnA = leftBtnANow;
      prevRightBtnB = rightBtnBNow;

      // CRIT-R1-09: >= 300 ms hold debounce on Left/Right Middle Pinch mode actions
      if (result.leftPinch.middlePinch) {
        leftMidHoldSec += dt;
        if (leftMidHoldSec >= MIDDLE_PINCH_HOLD_SEC && !leftMidFired) {
          result.toggleBotPressed = true;
          leftMidFired = true;
        }
      } else {
        leftMidHoldSec = 0;
        leftMidFired = false;
      }

      if (result.rightPinch.middlePinch) {
        rightMidHoldSec += dt;
        if (rightMidHoldSec >= MIDDLE_PINCH_HOLD_SEC && !rightMidFired) {
          result.recenterPressed = true;
          rightMidFired = true;
        }
      } else {
        rightMidHoldSec = 0;
        rightMidFired = false;
      }

      prevLeftPinch = result.leftPinch;
      prevRightPinch = result.rightPinch;

      // Opt-in 3-point Hand-Balance Steering/Push in bare-hand Solo mode (CRIT-R1-09)
      let handBalance = null;
      if (options.handBalanceEnabled && !options.botEnabled &&
          result.leftMode === 'hand' && result.rightMode === 'hand' &&
          options.headRefPos) {
        handBalance = computeHandBalanceInput(options.headRefPos, leftPos, rightPos);
      }

      result.anyButtonOrPinchActive = Boolean(
        leftCtrl?.trigger || rightCtrl?.trigger || leftCtrl?.buttonA || rightCtrl?.buttonA ||
        result.leftPinch.indexPinch || result.rightPinch.indexPinch ||
        result.toggleBotPressed || result.recenterPressed
      );

      result.actionVec = mapXRControllersToAction(leftCtrl, rightCtrl, vec, {
        grounded: options.grounded,
        physics: options.physics,
        speed: options.speed,
        forwardAccel: options.forwardAccel,
        handBalance
      });
      return result;
    }
  };
}
