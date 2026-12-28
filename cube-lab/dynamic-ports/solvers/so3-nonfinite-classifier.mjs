// Static Pose-Group Rigidity & Klein SO(3) Nonfinite Classifier
// Purely static determination of finite vs infinite SO(3)/SE(3) pose groups
// and regular home-slot subgroups without random walks or scramble history.

import { createDynamicSimulator } from '../sim/dynamic-simulator.mjs';
import {
  IDENTITY_MAT4,
  TAU,
  cross3,
  dot3,
  mulMat4,
  rotationMat4,
  transformDirMat4,
  transformPointMat4,
  unit3,
} from '../sim/math3d.mjs';
import {
  closeFinitePoseGroup,
  mat4Key,
  quantVec,
  snapRationalAngle,
} from './rc59-imported-state-codec.mjs';
import { canonicalPrincipalMoves } from './rc59-dynamic-constructive-solver.mjs';

function isRationalTurnMultiple(radians, maxDenom = 72, tol = 2.5e-4) {
  const abs = Math.abs(radians);
  if (abs < tol) return true;
  for (let n = 1; n <= maxDenom; n++) {
    const k = Math.round((abs * n) / TAU);
    if (Math.abs(abs - (TAU * k) / n) < tol) return true;
  }
  return false;
}

export function classifyPoseGroupRigidity(rawSpec) {
  const spec = rawSpec?.spec ?? rawSpec;
  const sim = createDynamicSimulator(spec);
  const pg = closeFinitePoseGroup(sim, 240);
  if (pg) {
    return {
      isFinitePoseGroup: true,
      poseGroupOrder: pg.G,
      classification: 'finite-pose-group',
      kleinBoundExceeded: false,
      nonConcurrentAxes: false,
      witnessIrrationalTurnRatio: null,
      regularSlotMoveCount: null,
      jumblingOffSlotMoveCount: null,
    };
  }

  const enabledAxes = sim.axes.filter(a => a.enabled);
  const nonConcurrentAxes = enabledAxes.some(a => {
    const u = unit3(a.normal);
    const perp = cross3(a.base, u);
    return Math.hypot(perp[0], perp[1], perp[2]) > 1e-5;
  });

  // Linear SO(3) closure at origin: by Klein's classification of finite subgroups of SO(3),
  // any non-coaxial, non-dihedral finite subgroup of SO(3) has order in {12 (T), 24 (O), 60 (I)}.
  const linGens = [];
  for (const ax of enabledAxes) {
    for (const l of ax.layers) {
      if (l.fixed) continue;
      for (const a of l.availableAngles) {
        if (Math.abs(a) > 1e-4) {
          const sa = snapRationalAngle(a, TAU);
          linGens.push({ axis: unit3(ax.normal), angle: sa, mat: rotationMat4([0, 0, 0], ax.normal, sa) });
          linGens.push({ axis: unit3(ax.normal), angle: -sa, mat: rotationMat4([0, 0, 0], ax.normal, -sa) });
        }
      }
    }
  }

  const linGrp = [IDENTITY_MAT4.slice()];
  const seenLin = new Set([mat4Key(linGrp[0])]);
  let witnessIrrationalTurnRatio = null;
  for (let i = 0; i < linGrp.length && linGrp.length <= 240; i++) {
    for (const g of linGens) {
      const nxt = mulMat4(g.mat, linGrp[i]);
      const k = mat4Key(nxt);
      if (!seenLin.has(k)) {
        seenLin.add(k);
        linGrp.push(nxt);
        if (witnessIrrationalTurnRatio === null) {
          const tr = nxt[0] + nxt[5] + nxt[10];
          const cosTheta = Math.max(-1, Math.min(1, (tr - 1) * 0.5));
          const theta = Math.acos(cosTheta);
          if (!isRationalTurnMultiple(theta, 72)) {
            witnessIrrationalTurnRatio = +(theta / TAU).toFixed(6);
          }
        }
      }
    }
  }

  // Check if axes are coaxial or dihedral (1 primary axis + perpendicular 2-fold axes)
  const uniqueLines = [];
  for (const ax of enabledAxes) {
    const u = unit3(ax.normal);
    if (!uniqueLines.some(v => Math.abs(Math.abs(dot3(u, v)) - 1) < 1e-4)) uniqueLines.push(u);
  }
  const higherOrderLines = [];
  for (const g of linGens) {
    if (Math.abs(Math.abs(g.angle) - Math.PI) > 1e-3) {
      if (!higherOrderLines.some(v => Math.abs(Math.abs(dot3(g.axis, v)) - 1) < 1e-4)) {
        higherOrderLines.push(g.axis);
      }
    }
  }
  const potentiallyDihedralOrCyclic = uniqueLines.length <= 1 || higherOrderLines.length <= 1;
  const kleinBoundExceeded = !potentiallyDihedralOrCyclic && linGrp.length > 60;

  // Partition canonical principal moves at home into home-slot-preserving vs off-slot jumbling
  let maxRad = 0.2;
  for (const p of sim.parts) for (const v of p.vertices) maxRad = Math.max(maxRad, Math.hypot(v[0], v[1], v[2]));
  const cScale = 400 / maxRad;
  const hasMovingAxes = enabledAxes.some(a => a.turnAxesWithLayer !== -1 || a.turnAxesWithPartNo !== -1);
  const homePP = sim.getPartPoses();
  const slotSet = new Set(
    sim.stickers.map(t => {
      const pose = hasMovingAxes ? homePP[t.part] : sim.poseFor(t);
      const wc = transformPointMat4(pose, t.center);
      const wn = unit3(transformDirMat4(pose, t.normal));
      return `${quantVec(wc, cScale)}|${quantVec(wn, 200)}`;
    })
  );
  const homeCanon = canonicalPrincipalMoves(sim);
  let regularSlotMoveCount = 0;
  let jumblingOffSlotMoveCount = 0;
  for (const cm of homeCanon) {
    sim.reset();
    try { sim.turn(cm, 1); } catch { jumblingOffSlotMoveCount++; continue; }
    const pp = hasMovingAxes ? sim.getPartPoses() : null;
    const ok = sim.stickers.every(t => {
      const pose = pp ? pp[t.part] : sim.poseFor(t);
      const wc = transformPointMat4(pose, t.center);
      const wn = unit3(transformDirMat4(pose, t.normal));
      return slotSet.has(`${quantVec(wc, cScale)}|${quantVec(wn, 200)}`);
    });
    if (ok) regularSlotMoveCount++;
    else jumblingOffSlotMoveCount++;
  }
  sim.reset();

  let classification = 'infinite-so3-pure-jumbling';
  if (jumblingOffSlotMoveCount === 0 && regularSlotMoveCount > 0) {
    classification = 'infinite-so3-unbandaged-slot-group';
  } else if (regularSlotMoveCount >= 2) {
    classification = 'infinite-so3-with-regular-subgroup';
  }

  return {
    isFinitePoseGroup: false,
    poseGroupOrder: null,
    classification,
    kleinBoundExceeded,
    nonConcurrentAxes,
    witnessIrrationalTurnRatio,
    regularSlotMoveCount,
    jumblingOffSlotMoveCount,
  };
}
