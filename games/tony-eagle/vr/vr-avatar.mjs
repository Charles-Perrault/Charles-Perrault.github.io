// 3-point Head + Hands Inverse Kinematics (IK) Full-Body Skate Avatar
// IMPORTANT: On Meta Quest 2 / standard WebXR, only 3 points are tracked (Head HMD + Left/Right Hands).
// Pelvis, torso, knees, elbows, and board-aligned feet are procedurally approximated via analytic 2-bone IK.
import * as T from './vendor/three.module.js';

export const BOARD_TOP_Y = -0.678; // Exact top surface of Unity node 378 Board (y=-0.749, thickness=0.142)

export const DEFAULT_AVATAR_CONFIG = Object.freeze({
  heightM: 1.78,
  stance: 'regular', // 'regular' (left foot forward) | 'goofy' (right foot forward)
  jacketColor: '#2c6e7a',
  pantsColor: '#2a3340',
  shoeColor: '#d9d3c7',
  skinTone: '#d8ad8b',
  showHeadInFirstPerson: false
});

// Pre-allocated scratch temporaries (0 per-frame heap allocations in update())
const _a = new T.Vector3();
const _b = new T.Vector3();
const _c = new T.Vector3();
const _d = new T.Vector3();
const _torsoRight = new T.Vector3();
const _torsoFwd = new T.Vector3();
const _leftKneePole = new T.Vector3();
const _rightKneePole = new T.Vector3();
const _shoulderCenter = new T.Vector3();
const _leftElbowPole = new T.Vector3();
const _rightElbowPole = new T.Vector3();
const _spineDir = new T.Vector3();
const _spineNorm = new T.Vector3();
const _up = new T.Vector3(0, 1, 0);
const _yAxis = new T.Vector3(0, 1, 0);
const _qTorso = new T.Quaternion();
const _qTilt = new T.Quaternion();
const _eulerTmp = new T.Euler(0, 0, 0, 'YXZ');

// Reusable proportions object to avoid per-frame object allocations
const _props = {
  heightM: 1.78,
  eyeHeight: 1.78 * 0.935,
  headRadius: 1.78 * 0.062,
  neckLen: 1.78 * 0.065,
  torsoLen: 1.78 * 0.295,
  shoulderHalfWidth: 1.78 * 0.118,
  hipHalfWidth: 1.78 * 0.068,
  upperArmLen: 1.78 * 0.168,
  forearmLen: 1.78 * 0.155,
  thighLen: 1.78 * 0.245,
  shinLen: 1.78 * 0.240,
  footHeight: 1.78 * 0.048
};

/**
 * Analytic 2-bone IK solver using the Law of Cosines.
 * Pure math (usable in Node unit tests and browser).
 */
export function solveTwoBoneIK(root, target, poleDir, len1, len2, outMid = new T.Vector3(), outEnd = new T.Vector3()) {
  const maxReach = Math.max(0.001, (len1 + len2) * 0.996);
  const minReach = Math.max(0.02, Math.abs(len1 - len2) + 0.02);

  _a.subVectors(target, root);
  const rawDist = _a.length();
  const clampedDist = Math.min(maxReach, Math.max(minReach, rawDist));
  if (rawDist > 1e-5) {
    _a.multiplyScalar(1 / rawDist);
  } else {
    _a.set(0, -1, 0);
  }
  outEnd.copy(root).addScaledVector(_a, clampedDist);

  _b.copy(poleDir);
  const proj = _b.dot(_a);
  _b.addScaledVector(_a, -proj);
  if (_b.lengthSq() < 1e-6) {
    _b.set(0, 0, -1).addScaledVector(_a, -_a.z);
    if (_b.lengthSq() < 1e-6) _b.set(1, 0, 0);
  }
  _b.normalize();

  const cosAngle = Math.max(-1, Math.min(1, (len1 * len1 + clampedDist * clampedDist - len2 * len2) / (2 * len1 * clampedDist)));
  const along = len1 * cosAngle;
  const perp = len1 * Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));

  outMid.copy(root).addScaledVector(_a, along).addScaledVector(_b, perp);
  return { mid: outMid, end: outEnd, reachRatio: rawDist / maxReach };
}

function fillProportions(heightM, out) {
  const h = Math.max(1.4, Math.min(2.1, Number(heightM) || 1.78));
  out.heightM = h;
  out.eyeHeight = h * 0.935;
  out.headRadius = h * 0.062;
  out.neckLen = h * 0.065;
  out.torsoLen = h * 0.295;
  out.shoulderHalfWidth = h * 0.118;
  out.hipHalfWidth = h * 0.068;
  out.upperArmLen = h * 0.168;
  out.forearmLen = h * 0.155;
  out.thighLen = h * 0.245;
  out.shinLen = h * 0.240;
  out.footHeight = h * 0.048;
  return out;
}

/**
 * Computes anatomical proportions from total avatar height (meters).
 */
export function computeProportions(heightM = 1.78) {
  return fillProportions(heightM, {});
}

function orientLimbSegment(mesh, from, to, radius = 1) {
  _c.subVectors(to, from);
  const len = Math.max(0.001, _c.length());
  mesh.position.copy(from).addScaledVector(_c, 0.5);
  _d.copy(_c).multiplyScalar(1 / len);
  mesh.quaternion.setFromUnitVectors(_yAxis, _d);
  mesh.scale.set(radius, len, radius);
}

/**
 * Builds a clean, generic, adjustable full-body skate avatar in board-body local space
 * (origin y=0 is the top of the skateboard deck, -Z is riding forward).
 */
export function createSkateAvatar(initialConfig = {}) {
  const config = { ...DEFAULT_AVATAR_CONFIG, ...initialConfig };
  const root = new T.Group();
  root.name = 'VRSkateAvatar';

  const mats = {
    jacket: new T.MeshLambertMaterial({ color: config.jacketColor }),
    pants: new T.MeshLambertMaterial({ color: config.pantsColor }),
    shoe: new T.MeshLambertMaterial({ color: config.shoeColor }),
    sole: new T.MeshLambertMaterial({ color: '#1b1d20' }),
    skin: new T.MeshLambertMaterial({ color: config.skinTone }),
    joint: new T.MeshLambertMaterial({ color: '#222831' }),
    helmet: new T.MeshLambertMaterial({ color: '#242933' }),
    stripe: new T.MeshLambertMaterial({ color: '#e6b84c' })
  };

  const cylGeo = new T.CylinderGeometry(1, 0.88, 1, 10);
  const sphGeo = new T.SphereGeometry(1, 10, 8);
  const boxGeo = new T.BoxGeometry(1, 1, 1);

  const mkMesh = (geo, mat, name) => {
    const m = new T.Mesh(geo, mat);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  const pelvis = mkMesh(boxGeo, mats.pants, 'Pelvis');
  const torso = mkMesh(boxGeo, mats.jacket, 'Torso');
  const collar = mkMesh(cylGeo, mats.stripe, 'Collar');
  const neck = mkMesh(cylGeo, mats.skin, 'Neck');

  const headGroup = new T.Group();
  headGroup.name = 'AvatarHead';
  const cranium = mkMesh(sphGeo, mats.skin, 'Cranium');
  const helmet = mkMesh(sphGeo, mats.helmet, 'Helmet');
  helmet.position.set(0, 0.025, 0.01);
  helmet.scale.set(1.12, 0.92, 1.15);
  const visor = mkMesh(boxGeo, mats.stripe, 'Visor');
  visor.position.set(0, 0.02, -0.095);
  visor.scale.set(0.14, 0.035, 0.06);
  headGroup.add(cranium, helmet, visor);

  const leftShoulder = mkMesh(sphGeo, mats.jacket, 'LeftShoulder');
  const rightShoulder = mkMesh(sphGeo, mats.jacket, 'RightShoulder');
  const leftUpperArm = mkMesh(cylGeo, mats.jacket, 'LeftUpperArm');
  const rightUpperArm = mkMesh(cylGeo, mats.jacket, 'RightUpperArm');
  const leftElbow = mkMesh(sphGeo, mats.jacket, 'LeftElbow');
  const rightElbow = mkMesh(sphGeo, mats.jacket, 'RightElbow');
  const leftForearm = mkMesh(cylGeo, mats.jacket, 'LeftForearm');
  const rightForearm = mkMesh(cylGeo, mats.jacket, 'RightForearm');

  function buildHand(side) {
    const g = new T.Group();
    g.name = side + 'Hand';
    const palm = mkMesh(boxGeo, mats.skin, side + 'Palm');
    palm.scale.set(0.082, 0.032, 0.098);
    const cuff = mkMesh(cylGeo, mats.joint, side + 'Cuff');
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0, 0.055);
    cuff.scale.set(0.036, 0.035, 0.036);
    const thumb = mkMesh(boxGeo, mats.skin, side + 'Thumb');
    thumb.position.set(side === 'Left' ? 0.048 : -0.048, -0.005, -0.01);
    thumb.scale.set(0.026, 0.022, 0.052);
    g.add(palm, cuff, thumb);
    return g;
  }
  const leftHand = buildHand('Left');
  const rightHand = buildHand('Right');

  const leftHip = mkMesh(sphGeo, mats.pants, 'LeftHip');
  const rightHip = mkMesh(sphGeo, mats.pants, 'RightHip');
  const leftThigh = mkMesh(cylGeo, mats.pants, 'LeftThigh');
  const rightThigh = mkMesh(cylGeo, mats.pants, 'RightThigh');
  const leftKnee = mkMesh(sphGeo, mats.joint, 'LeftKnee');
  const rightKnee = mkMesh(sphGeo, mats.joint, 'RightKnee');
  const leftShin = mkMesh(cylGeo, mats.pants, 'LeftShin');
  const rightShin = mkMesh(cylGeo, mats.pants, 'RightShin');

  function buildShoe(side) {
    const g = new T.Group();
    g.name = side + 'Shoe';
    const upper = mkMesh(boxGeo, mats.shoe, side + 'ShoeUpper');
    upper.position.set(0, 0.042, -0.035);
    upper.scale.set(0.105, 0.068, 0.255);
    const sole = mkMesh(boxGeo, mats.sole, side + 'ShoeSole');
    sole.position.set(0, 0.011, -0.035);
    sole.scale.set(0.112, 0.022, 0.268);
    g.add(upper, sole);
    return g;
  }
  const leftShoe = buildShoe('Left');
  const rightShoe = buildShoe('Right');

  root.add(
    pelvis, torso, collar, neck, headGroup,
    leftShoulder, rightShoulder, leftUpperArm, rightUpperArm,
    leftElbow, rightElbow, leftForearm, rightForearm, leftHand, rightHand,
    leftHip, rightHip, leftThigh, rightThigh, leftKnee, rightKnee, leftShin, rightShin,
    leftShoe, rightShoe
  );

  const joints = {
    headPos: new T.Vector3(),
    neckPos: new T.Vector3(),
    chestPos: new T.Vector3(),
    pelvisPos: new T.Vector3(),
    leftShoulderPos: new T.Vector3(),
    rightShoulderPos: new T.Vector3(),
    leftElbowPos: new T.Vector3(),
    rightElbowPos: new T.Vector3(),
    leftHandPos: new T.Vector3(),
    rightHandPos: new T.Vector3(),
    leftHipPos: new T.Vector3(),
    rightHipPos: new T.Vector3(),
    leftKneePos: new T.Vector3(),
    rightKneePos: new T.Vector3(),
    leftAnklePos: new T.Vector3(),
    rightAnklePos: new T.Vector3(),
    torsoYaw: 0,
    stanceSign: 1,
    trackingModel: '3-point-head-hands-ik'
  };

  let pushPhase = 0;

  function setConfig(patch = {}) {
    Object.assign(config, patch);
    if (patch.jacketColor) mats.jacket.color.set(patch.jacketColor);
    if (patch.pantsColor) mats.pants.color.set(patch.pantsColor);
    if (patch.shoeColor) mats.shoe.color.set(patch.shoeColor);
    if (patch.skinTone) mats.skin.color.set(patch.skinTone);
  }

  /**
   * Updates the 3-point IK full-body avatar in board-body local space.
   * Zero per-frame heap allocations.
   */
  function update(pose) {
    const p = fillProportions(config.heightM, _props);
    const stanceSign = config.stance === 'goofy' ? -1 : 1;
    joints.stanceSign = stanceSign;
    const dt = Math.min(0.05, Math.max(0.001, pose.dt ?? 0.016));

    // 1. Head pose (in board-body local space)
    const hp = joints.headPos.copy(pose.headPos);
    const hq = pose.headQuat;
    _eulerTmp.setFromQuaternion(hq, 'YXZ');
    const headYaw = _eulerTmp.y;

    const naturalStanceYaw = -stanceSign * 0.72;
    const yawDiff = Math.atan2(Math.sin(headYaw - naturalStanceYaw), Math.cos(headYaw - naturalStanceYaw));
    const maxNeckTwist = 0.95;
    let torsoYaw = naturalStanceYaw;
    if (Math.abs(yawDiff) > maxNeckTwist) {
      torsoYaw += Math.sign(yawDiff) * (Math.abs(yawDiff) - maxNeckTwist);
    } else {
      torsoYaw += yawDiff * 0.22;
    }
    joints.torsoYaw = torsoYaw;

    const sinT = Math.sin(torsoYaw), cosT = Math.cos(torsoYaw);
    _torsoRight.set(cosT, 0, -sinT);
    _torsoFwd.set(-sinT, 0, -cosT);

    // 2. Neck, Chest, and Pelvis placement from head height (3-point IK spine approximation)
    const crouchExtra = Math.min(0.28, Math.max(0, (pose.charge || 0) * 0.045));
    const headY = Math.max(0.85, Math.min(p.eyeHeight + 0.12, hp.y - crouchExtra));
    joints.neckPos.set(hp.x, headY - p.headRadius - p.neckLen * 0.6, hp.z);
    joints.chestPos.set(hp.x, joints.neckPos.y - p.torsoLen * 0.35, hp.z);

    // Clamp pelvis height using 3D leg reach across the skate stance spread so both feet stay planted on the deck
    const legReach = (p.thighLen + p.shinLen) * 0.97;
    const stanceSpread = 0.46;
    const maxStanceDy = Math.sqrt(Math.max(0.12, legReach * legReach - stanceSpread * stanceSpread));
    const maxPelvisY = p.footHeight + maxStanceDy;
    const minPelvisY = p.footHeight + maxStanceDy * 0.52;
    const rawPelvisY = joints.neckPos.y - p.torsoLen;
    const pelvisY = Math.max(minPelvisY, Math.min(maxPelvisY, rawPelvisY));

    const steerLean = Math.max(-0.18, Math.min(0.18, -(pose.steer || 0) * 0.11));
    joints.pelvisPos.set(
      hp.x * 0.45 + steerLean * 0.25,
      pelvisY,
      hp.z * 0.35
    );

    // 3. Board-aligned feet targets (y = p.footHeight when sole sits on y = 0 deck)
    const frontZ = -0.45;
    const backZ = 0.43;
    const airTuck = pose.grounded === false ? 0.09 : 0;

    const isPushing = pose.grounded !== false && (pose.pushing || 0) > 0.05;
    if (isPushing) {
      pushPhase += dt * Math.min(11, 4.5 + (pose.speed || 0) * 0.4);
    } else {
      pushPhase = 0;
    }
    const pushSwing = isPushing ? Math.sin(pushPhase) : 0;

    const leftIsFront = stanceSign > 0;
    if (leftIsFront) {
      joints.leftAnklePos.set(-0.02, p.footHeight + airTuck, frontZ);
      joints.rightAnklePos.set(
        0.03 + (isPushing ? 0.14 : 0),
        p.footHeight + airTuck + (isPushing ? Math.max(0, -pushSwing) * 0.08 : 0),
        backZ + (isPushing ? pushSwing * 0.11 : 0)
      );
    } else {
      joints.rightAnklePos.set(0.02, p.footHeight + airTuck, frontZ);
      joints.leftAnklePos.set(
        -0.03 - (isPushing ? 0.14 : 0),
        p.footHeight + airTuck + (isPushing ? Math.max(0, -pushSwing) * 0.08 : 0),
        backZ + (isPushing ? pushSwing * 0.11 : 0)
      );
    }

    // 4. Hips & 2-bone Leg IK
    joints.leftHipPos.copy(joints.pelvisPos).addScaledVector(_torsoRight, -p.hipHalfWidth);
    joints.rightHipPos.copy(joints.pelvisPos).addScaledVector(_torsoRight, p.hipHalfWidth);

    _leftKneePole.copy(_torsoFwd).addScaledVector(_torsoRight, -0.35).normalize();
    _rightKneePole.copy(_torsoFwd).addScaledVector(_torsoRight, 0.35).normalize();
    solveTwoBoneIK(joints.leftHipPos, joints.leftAnklePos, _leftKneePole, p.thighLen, p.shinLen, joints.leftKneePos, joints.leftAnklePos);
    solveTwoBoneIK(joints.rightHipPos, joints.rightAnklePos, _rightKneePole, p.thighLen, p.shinLen, joints.rightKneePos, joints.rightAnklePos);

    // 5. Shoulders & 2-bone Arm IK (driven by tracked Left/Right WebXR hands)
    const shoulderY = joints.neckPos.y - p.torsoLen * 0.12;
    _shoulderCenter.set(joints.chestPos.x, shoulderY, joints.chestPos.z);
    joints.leftShoulderPos.copy(_shoulderCenter).addScaledVector(_torsoRight, -p.shoulderHalfWidth);
    joints.rightShoulderPos.copy(_shoulderCenter).addScaledVector(_torsoRight, p.shoulderHalfWidth);

    const balanceSway = Math.sin((pose.speed || 0) * 0.4) * 0.04;
    if (pose.leftTracked && pose.leftHandPos) {
      joints.leftHandPos.copy(pose.leftHandPos);
    } else {
      joints.leftHandPos.copy(joints.leftShoulderPos)
        .addScaledVector(_torsoRight, -0.22)
        .addScaledVector(_torsoFwd, 0.14);
      joints.leftHandPos.y += -0.22 + balanceSway;
    }
    if (pose.rightTracked && pose.rightHandPos) {
      joints.rightHandPos.copy(pose.rightHandPos);
    } else {
      joints.rightHandPos.copy(joints.rightShoulderPos)
        .addScaledVector(_torsoRight, 0.22)
        .addScaledVector(_torsoFwd, 0.14);
      joints.rightHandPos.y += -0.22 - balanceSway;
    }

    _leftElbowPole.copy(_torsoRight).multiplyScalar(-0.75).addScaledVector(_torsoFwd, -0.55);
    _leftElbowPole.y -= 0.45;
    _leftElbowPole.normalize();
    _rightElbowPole.copy(_torsoRight).multiplyScalar(0.75).addScaledVector(_torsoFwd, -0.55);
    _rightElbowPole.y -= 0.45;
    _rightElbowPole.normalize();
    solveTwoBoneIK(joints.leftShoulderPos, joints.leftHandPos, _leftElbowPole, p.upperArmLen, p.forearmLen, joints.leftElbowPos, joints.leftHandPos);
    solveTwoBoneIK(joints.rightShoulderPos, joints.rightHandPos, _rightElbowPole, p.upperArmLen, p.forearmLen, joints.rightElbowPos, joints.rightHandPos);

    // 6. Apply transforms to meshes
    _spineDir.subVectors(joints.neckPos, joints.pelvisPos);
    const spineLen = Math.max(0.18, _spineDir.length());
    _spineNorm.copy(_spineDir).multiplyScalar(1 / spineLen);
    _qTorso.setFromAxisAngle(_up, torsoYaw);
    _qTilt.setFromUnitVectors(_up, _spineNorm);
    _qTilt.multiply(_qTorso); // _qTilt now holds bodyQ

    pelvis.position.copy(joints.pelvisPos);
    pelvis.quaternion.copy(_qTilt);
    pelvis.scale.set(p.hipHalfWidth * 2.35, p.torsoLen * 0.24, p.hipHalfWidth * 1.65);

    torso.position.copy(joints.pelvisPos).addScaledVector(_spineDir, 0.56);
    torso.quaternion.copy(_qTilt);
    torso.scale.set(p.shoulderHalfWidth * 1.95, spineLen * 0.72, p.hipHalfWidth * 1.55);

    collar.position.set(joints.neckPos.x, joints.neckPos.y - 0.02, joints.neckPos.z);
    collar.quaternion.copy(_qTilt);
    collar.scale.set(p.headRadius * 0.85, 0.04, p.headRadius * 0.85);

    orientLimbSegment(neck, joints.neckPos, hp, p.headRadius * 0.45);

    headGroup.visible = !(pose.firstPerson && !config.showHeadInFirstPerson);
    headGroup.position.copy(hp);
    headGroup.quaternion.copy(hq);
    cranium.scale.setScalar(p.headRadius);

    const armR = p.heightM * 0.024;
    const legR = p.heightM * 0.036;

    leftShoulder.position.copy(joints.leftShoulderPos); leftShoulder.scale.setScalar(armR * 1.25);
    rightShoulder.position.copy(joints.rightShoulderPos); rightShoulder.scale.setScalar(armR * 1.25);
    orientLimbSegment(leftUpperArm, joints.leftShoulderPos, joints.leftElbowPos, armR);
    orientLimbSegment(rightUpperArm, joints.rightShoulderPos, joints.rightElbowPos, armR);
    leftElbow.position.copy(joints.leftElbowPos); leftElbow.scale.setScalar(armR * 1.05);
    rightElbow.position.copy(joints.rightElbowPos); rightElbow.scale.setScalar(armR * 1.05);
    orientLimbSegment(leftForearm, joints.leftElbowPos, joints.leftHandPos, armR * 0.88);
    orientLimbSegment(rightForearm, joints.rightElbowPos, joints.rightHandPos, armR * 0.88);

    leftHand.position.copy(joints.leftHandPos);
    if (pose.leftTracked && pose.leftHandQuat) leftHand.quaternion.copy(pose.leftHandQuat);
    else leftHand.quaternion.copy(_qTilt);
    rightHand.position.copy(joints.rightHandPos);
    if (pose.rightTracked && pose.rightHandQuat) rightHand.quaternion.copy(pose.rightHandQuat);
    else rightHand.quaternion.copy(_qTilt);

    leftHip.position.copy(joints.leftHipPos); leftHip.scale.setScalar(legR * 1.1);
    rightHip.position.copy(joints.rightHipPos); rightHip.scale.setScalar(legR * 1.1);
    orientLimbSegment(leftThigh, joints.leftHipPos, joints.leftKneePos, legR);
    orientLimbSegment(rightThigh, joints.rightHipPos, joints.rightKneePos, legR);
    leftKnee.position.copy(joints.leftKneePos); leftKnee.scale.setScalar(legR * 0.92);
    rightKnee.position.copy(joints.rightKneePos); rightKnee.scale.setScalar(legR * 0.92);
    orientLimbSegment(leftShin, joints.leftKneePos, joints.leftAnklePos, legR * 0.82);
    orientLimbSegment(rightShin, joints.rightKneePos, joints.rightAnklePos, legR * 0.82);

    leftShoe.position.set(joints.leftAnklePos.x, Math.max(0, joints.leftAnklePos.y - p.footHeight), joints.leftAnklePos.z);
    rightShoe.position.set(joints.rightAnklePos.x, Math.max(0, joints.rightAnklePos.y - p.footHeight), joints.rightAnklePos.z);
    if (leftIsFront) {
      leftShoe.rotation.set(0, -0.45, 0);
      rightShoe.rotation.set(isPushing ? pushSwing * 0.25 : 0, -1.25, 0);
    } else {
      rightShoe.rotation.set(0, 0.45, 0);
      leftShoe.rotation.set(isPushing ? pushSwing * 0.25 : 0, 1.25, 0);
    }

    return joints;
  }

  return { root, config, joints, leftShoe, rightShoe, setConfig, update };
}
