// Pure Static-Axis Polyhedral Twisty Simulator Mechanism (Batch 2).
//
// Scope & Invariants:
// - Fixed world-space cut axes and fixed-core (`FixedLayers`) rotors only
//   (no coupled layers, no dynamic moving axes, no solver).
// - Cut-plane legality check rejects any turn if a rigid piece straddles
//   an active cut boundary.
// - Source-correct visual solved goal (`isSolved`): checks that every exterior
//   painted sticker polygon lies flush on its home face plane `(unitNorm_f, dist_f)`
//   with outward normal `unitNorm_f`, matching pCubes' exact visual coplanar-color
//   solved condition (including shape-shifting silhouette restoration and
//   indistinguishable same-face single-color petals).

import {
  IDENT_MAT3,
  applyRigidOriginTurn,
  transformDirection,
  transformPoint,
  vDot,
  vLen,
  vNorm,
  vSub,
} from './math3d.mjs';

const BANDAGE_TOL = 1e-5;

export function parseHexRgb01(hex) {
  if (!hex) return null;
  const clean = String(hex).trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

export class StaticPolyhedralSimulator {
  constructor(spec) {
    if (!spec?.parts?.length) throw new Error('StaticPolyhedralSimulator requires parts.');
    if (!spec?.homeFacePlanes?.size) throw new Error('StaticPolyhedralSimulator requires homeFacePlanes for source-correct solved goal.');

    this.meta = {
      id: spec.id,
      name: spec.name,
      shardIndex: spec.shardIndex,
      sourcePath: spec.sourcePath,
      sourceSha256: spec.sourceSha256,
      inventor: spec.inventor ?? '',
      museumUrl: spec.museumUrl ?? '',
      dedupNote: spec.dedupNote ?? '',
    };

    this.homeFacePlanes = spec.homeFacePlanes;

    this.homeParts = spec.parts.map((part, id) => {
      const faces = part.faces.map((f) => ({
        points: f.points.map((p) => [p[0], p[1], p[2]]),
        normal: [...f.normal],
        area: f.area,
        colorHex: f.color ? f.color.toUpperCase() : null,
        rgb: parseHexRgb01(f.color),
      }));
      return {
        id,
        vertices: part.vertices.map((v) => [v[0], v[1], v[2]]),
        center: [...part.center],
        faces,
        painted: faces.some((f) => f.rgb != null),
      };
    });

    let maxR = 0.1;
    for (const p of this.homeParts) {
      for (const v of p.vertices) {
        const r = vLen(v);
        if (r > maxR) maxR = r;
      }
    }
    this.boundingRadius = maxR;

    this.axes = [];
    this.rotors = [];
    for (let i = 0; i < spec.axes.length; i++) {
      const raw = spec.axes[i];
      const norm = vNorm(raw.norm);
      const planes = [...raw.planeDistances].sort((a, b) => a - b);
      const layerCount = planes.length + 1;
      const fixedSet = new Set(raw.fixedLayers ?? []);
      const stepAngle = Math.abs(raw.turningAngle);
      const axisName = raw.name ?? `A${i + 1}`;

      this.axes.push({
        index: i,
        name: axisName,
        norm,
        planeDistances: planes,
        layerCount,
        fixedLayers: [...fixedSet],
      });

      for (let layer = 0; layer < layerCount; layer++) {
        if (fixedSet.has(layer) || stepAngle < 1e-8) continue;
        this.rotors.push({
          rotorId: this.rotors.length,
          axisIndex: i,
          axisName,
          layer,
          stepAngle,
          labelBase: `${axisName}:L${layer}`,
        });
      }
    }

    this.reset();
  }

  reset() {
    this.poses = this.homeParts.map(() => ({ R: [...IDENT_MAT3], t: [0, 0, 0] }));
    this.history = [];
    this.redoStack = [];
  }

  cloneState() {
    return this.poses.map((p) => ({ R: [...p.R], t: [...p.t] }));
  }

  classifyRotorParts(rotorId, tol = BANDAGE_TOL) {
    const rotor = this.rotors[rotorId];
    if (!rotor) return { blocked: true, movingMask: new Uint8Array(this.homeParts.length), movingCount: 0 };
    const axis = this.axes[rotor.axisIndex];
    const { norm, planeDistances: planes } = axis;
    const m = planes.length;
    const movingMask = new Uint8Array(this.homeParts.length);

    let movingCount = 0;
    for (let pid = 0; pid < this.homeParts.length; pid++) {
      const part = this.homeParts[pid];
      const pose = this.poses[pid];
      let minD = Infinity;
      let maxD = -Infinity;
      for (const lv of part.vertices) {
        const d = vDot(transformPoint(pose, lv), norm);
        if (d < minD) minD = d;
        if (d > maxD) maxD = d;
      }

      let inMoving = false;
      let inStationary = false;
      for (let l = 0; l <= m; l++) {
        const lo = l === 0 ? -Infinity : planes[l - 1];
        const hi = l === m ? Infinity : planes[l];
        if (maxD > lo + tol && minD < hi - tol) {
          if (l === rotor.layer) inMoving = true;
          else inStationary = true;
        }
      }
      if (inMoving && inStationary) {
        return { blocked: true, movingMask, movingCount: 0 };
      }
      if (inMoving) {
        movingMask[pid] = 1;
        movingCount++;
      }
    }

    return { blocked: movingCount === 0, movingMask, movingCount };
  }

  legalMoves() {
    const out = [];
    for (let rid = 0; rid < this.rotors.length; rid++) {
      const rotor = this.rotors[rid];
      const { blocked, movingCount } = this.classifyRotorParts(rid);
      if (blocked) continue;
      const deg = Math.round((rotor.stepAngle * 180) / Math.PI);
      for (const direction of [1, -1]) {
        const angle = direction * rotor.stepAngle;
        out.push({
          rotorId: rid,
          axisIndex: rotor.axisIndex,
          layer: rotor.layer,
          direction,
          angle,
          movingCount,
          label: `${rotor.labelBase}${direction > 0 ? '+' : '-'}${deg}°`,
        });
      }
    }
    return out;
  }

  invertMove(move) {
    const rotor = this.rotors[move.rotorId];
    const deg = Math.round((rotor.stepAngle * 180) / Math.PI);
    const nextDir = -move.direction;
    return {
      ...move,
      direction: nextDir,
      angle: -move.angle,
      label: `${rotor.labelBase}${nextDir > 0 ? '+' : '-'}${deg}°`,
    };
  }

  applyMove(move, { recordHistory = true } = {}) {
    if (!move || !Number.isInteger(move.rotorId) || !Number.isFinite(move.angle)) return false;
    const rotor = this.rotors[move.rotorId];
    if (!rotor) return false;

    const { blocked, movingMask } = this.classifyRotorParts(move.rotorId);
    if (blocked) return false;

    const norm = this.axes[rotor.axisIndex].norm;
    for (let pid = 0; pid < this.poses.length; pid++) {
      if (movingMask[pid]) {
        this.poses[pid] = applyRigidOriginTurn(this.poses[pid], norm, move.angle);
      }
    }

    if (recordHistory) {
      this.history.push({ ...move });
      this.redoStack.length = 0;
    }
    return true;
  }

  undo() {
    if (!this.history.length) return null;
    const last = this.history.pop();
    const inv = this.invertMove(last);
    if (!this.applyMove(inv, { recordHistory: false })) {
      this.history.push(last);
      return null;
    }
    this.redoStack.push(last);
    return inv;
  }

  redo() {
    if (!this.redoStack.length) return null;
    const next = this.redoStack.pop();
    if (!this.applyMove(next, { recordHistory: false })) {
      this.redoStack.push(next);
      return null;
    }
    this.history.push(next);
    return next;
  }

  scramble(steps = 20, rng = Math.random) {
    const applied = [];
    let prevRotor = -1;
    let prevDir = 0;
    for (let i = 0; i < steps; i++) {
      const legal = this.legalMoves();
      if (!legal.length) break;
      const pool = legal.filter((m) => !(m.rotorId === prevRotor && m.direction === -prevDir));
      const choices = pool.length ? pool : legal;
      const pick = choices[Math.floor(rng() * choices.length)];
      if (this.applyMove(pick)) {
        applied.push(pick);
        prevRotor = pick.rotorId;
        prevDir = pick.direction;
      }
    }
    return applied;
  }

  // Source-correct visual solved goal (pCubes coplanar-color criterion with fixed core):
  // Every painted sticker polygon must lie flush on the unique exterior face plane
  // `(unitNorm, dist)` of its colorHex with outward normal `unitNorm`.
  // Indistinguishable single-color petals swapped within the same face remain Solved,
  // whereas any displaced color or shape-shifted (non-coplanar) sticker is Scrambled.
  isSolved(tol = 1e-5) {
    for (let pid = 0; pid < this.homeParts.length; pid++) {
      const part = this.homeParts[pid];
      if (!part.painted) continue;
      const pose = this.poses[pid];
      for (const f of part.faces) {
        if (!f.colorHex) continue;
        const targetPlane = this.homeFacePlanes.get(f.colorHex);
        if (!targetPlane) return false;
        const wn = transformDirection(pose, f.normal);
        if (Math.abs(vDot(wn, targetPlane.unitNorm) - 1) > tol) return false;
        const wp0 = transformPoint(pose, f.points[0]);
        if (Math.abs(vDot(wp0, targetPlane.unitNorm) - targetPlane.dist) > tol) return false;
      }
    }
    return true;
  }

  // Strict tagged-piece pose check (used for exact move/inverse identity verification).
  isIdentityPose(tol = 1e-8) {
    for (let pid = 0; pid < this.poses.length; pid++) {
      const pose = this.poses[pid];
      for (let k = 0; k < 9; k++) {
        if (Math.abs(pose.R[k] - IDENT_MAT3[k]) > tol) return false;
      }
      for (let k = 0; k < 3; k++) {
        if (Math.abs(pose.t[k]) > tol) return false;
      }
    }
    return true;
  }

  maxWorldVertexErrorFromHome() {
    let maxErr = 0;
    for (let pid = 0; pid < this.homeParts.length; pid++) {
      const part = this.homeParts[pid];
      const pose = this.poses[pid];
      for (const v of part.vertices) {
        const err = vLen(vSub(transformPoint(pose, v), v));
        if (err > maxErr) maxErr = err;
      }
    }
    return maxErr;
  }

  maxWorldVertexErrorFromSnapshot(snapshot) {
    let maxErr = 0;
    for (let pid = 0; pid < this.homeParts.length; pid++) {
      const part = this.homeParts[pid];
      const cp = this.poses[pid];
      const rp = snapshot[pid];
      for (const v of part.vertices) {
        const err = vLen(vSub(transformPoint(cp, v), transformPoint(rp, v)));
        if (err > maxErr) maxErr = err;
      }
    }
    return maxErr;
  }
}
