// RC59 Arbitrary Imported-State Codec, Anti-History Guard & Exact-Inverse Verifier
// Pure state-only normalization and verification for dynamic-ports & standalone engines.

import { createDynamicSimulator } from '../sim/dynamic-simulator.mjs';
import {
  ANGLE_DELTA,
  IDENTITY_MAT4,
  LAYER_DELTA,
  TAU,
  cross3,
  dot3,
  mulMat4,
  polygonCentroid,
  polygonNormal,
  rotationMat4,
  sub3,
  transformDirMat4,
  transformPointMat4,
  unit3,
  wrapPi,
} from '../sim/math3d.mjs';

export const FORBIDDEN_HISTORY_KEYS = Object.freeze([
  'history',
  'undoStack',
  'redoStack',
  'sequence',
  'scramble',
  'moveHistory',
  'scrambleHistory',
  'solveHistory',
  'appliedMoves',
  'scrambleMoves',
  'tape',
  'moves',
]);

export function assertNoHistoryPayload(input, label = 'RC59 state input') {
  if (!input || typeof input !== 'object') {
    throw new TypeError(`${label}: expected a state object.`);
  }
  if (Array.isArray(input) || ArrayBuffer.isView(input)) {
    throw new Error(`${label}: refusing raw array move/history payload.`);
  }
  const checkObj = (obj, pathLabel, depth) => {
    for (const key of FORBIDDEN_HISTORY_KEYS) {
      if (key in obj) {
        throw new Error(`${pathLabel}: refusing payload containing forbidden '${key}' field.`);
      }
    }
    if (depth >= 4) return;
    for (const [k, val] of Object.entries(obj)) {
      if (val && typeof val === 'object' && !Array.isArray(val) && !ArrayBuffer.isView(val)) {
        checkObj(val, `${pathLabel}.${k}`, depth + 1);
      }
    }
  };
  checkObj(input, label, 0);
}

export function snapRationalAngle(a, tau = TAU) {
  const sgn = Math.sign(a) || 1;
  const abs = Math.abs(a);
  for (let n = 2; n <= 72; n++) {
    for (let k = 1; k < n; k++) {
      const cand = (tau * k) / n;
      if (Math.abs(abs - cand) < 2.5e-4) return sgn * cand;
    }
  }
  return a;
}

export function quantVec(v, scale = 500) {
  const q = x => {
    const r = Math.round(x * scale);
    return r === 0 ? 0 : r;
  };
  return `${q(v[0])},${q(v[1])},${q(v[2])}`;
}

export function mat4Key(m, scale = 500) {
  let s = '';
  for (let i = 0; i < 16; i++) {
    const r = Math.round(m[i] * scale);
    s += (i ? ',' : '') + (r === 0 ? 0 : r);
  }
  return s;
}

export function isRigidSO3Mat4(m, tol = 2e-3) {
  if (!Array.isArray(m) && !(m instanceof Float64Array) && !(m instanceof Float32Array)) return false;
  if (m.length !== 16) return false;
  for (let i = 0; i < 16; i++) if (!Number.isFinite(m[i])) return false;
  // Column-major upper-left 3x3 orthonormality + det = +1
  const c0 = [m[0], m[1], m[2]];
  const c1 = [m[4], m[5], m[6]];
  const c2 = [m[8], m[9], m[10]];
  if (Math.abs(dot3(c0, c0) - 1) > tol) return false;
  if (Math.abs(dot3(c1, c1) - 1) > tol) return false;
  if (Math.abs(dot3(c2, c2) - 1) > tol) return false;
  if (Math.abs(dot3(c0, c1)) > tol) return false;
  if (Math.abs(dot3(c0, c2)) > tol) return false;
  if (Math.abs(dot3(c1, c2)) > tol) return false;
  const det =
    c0[0] * (c1[1] * c2[2] - c1[2] * c2[1]) -
    c1[0] * (c0[1] * c2[2] - c0[2] * c2[1]) +
    c2[0] * (c0[1] * c1[2] - c0[2] * c1[1]);
  return Math.abs(det - 1) <= tol && Math.abs(m[15] - 1) <= tol;
}

export function invertRigidMat4(m) {
  // R^T and -R^T * t for row-major rigid mat4 [r00,r01,r02,tx, r10,r11,r12,ty, r20,r21,r22,tz, 0,0,0,1]
  const r00 = m[0], r01 = m[1], r02 = m[2], tx = m[3];
  const r10 = m[4], r11 = m[5], r12 = m[6], ty = m[7];
  const r20 = m[8], r21 = m[9], r22 = m[10], tz = m[11];
  return [
    r00, r10, r20, -(r00 * tx + r10 * ty + r20 * tz),
    r01, r11, r21, -(r01 * tx + r11 * ty + r21 * tz),
    r02, r12, r22, -(r02 * tx + r12 * ty + r22 * tz),
    0, 0, 0, 1,
  ];
}

export function maxMat4Diff(a, b) {
  let mx = 0;
  for (let i = 0; i < 16; i++) {
    const d = Math.abs(a[i] - b[i]);
    if (d > mx) mx = d;
  }
  return mx;
}

export function closeFinitePoseGroup(sim, maxOrder = 240, moveSubset = null) {
  const genMats = [];
  if (Array.isArray(moveSubset) && moveSubset.length > 0) {
    for (const mv of moveSubset) {
      const ax = sim.axes[mv.axisNo];
      if (!ax || !ax.enabled || !(Math.abs(mv.angle) > 1e-4)) continue;
      const sa = snapRationalAngle(mv.angle, TAU);
      genMats.push(rotationMat4(ax.base, ax.normal, sa));
      genMats.push(rotationMat4(ax.base, ax.normal, -sa));
    }
  } else {
    for (const ax of sim.axes) {
      if (!ax.enabled) continue;
      for (const l of ax.layers) {
        if (l.fixed) continue;
        for (const a of l.availableAngles) {
          if (Math.abs(a) > 1e-4) {
            const sa = snapRationalAngle(a, TAU);
            genMats.push(rotationMat4(ax.base, ax.normal, sa));
            genMats.push(rotationMat4(ax.base, ax.normal, -sa));
          }
        }
      }
    }
  }
  const grp = [IDENTITY_MAT4.slice()];
  const seenG = new Map([[mat4Key(grp[0]), 0]]);
  for (let i = 0; i < grp.length; i++) {
    for (const gm of genMats) {
      const nxt = mulMat4(gm, grp[i]);
      const k = mat4Key(nxt);
      if (!seenG.has(k)) {
        if (grp.length >= maxOrder) return null;
        seenG.set(k, grp.length);
        grp.push(nxt);
      }
    }
  }
  const G = grp.length;
  const lookupPose = mat => {
    const fast = seenG.get(mat4Key(mat));
    if (fast !== undefined) return fast;
    let bestIdx = -1, bestDist = 1e-2;
    for (let g = 0; g < G; g++) {
      const ref = grp[g];
      let d = 0;
      for (let q = 0; q < 16; q++) {
        const diff = mat[q] - ref[q];
        d += diff * diff;
      }
      if (d < bestDist) { bestDist = d; bestIdx = g; }
    }
    return bestIdx >= 0 ? bestIdx : undefined;
  };
  const mul = Array.from({ length: G }, () => new Int16Array(G));
  const invG = new Int16Array(G);
  for (let a = 0; a < G; a++) {
    for (let b = 0; b < G; b++) {
      const idx = lookupPose(mulMat4(grp[a], grp[b]));
      if (idx === undefined) return null;
      mul[a][b] = idx;
      if (idx === 0) invG[a] = b;
    }
  }
  return { grp, seenG, lookupPose, mul, invG, G };
}

export function worldPolygonKey(poly, pose, scale = 400) {
  const pts = poly.map(p => {
    const wp = pose ? transformPointMat4(pose, p) : p;
    return quantVec(wp, scale);
  }).sort();
  return pts.join(';');
}

export function exportAnonymousWorldStickers(sim, shuffleSeed = null) {
  const stickers = sim.stickers.map(t => {
    const wp = sim.poseFor(t);
    return {
      color: sim.state[t.id],
      polygon: t.polygon.map(pt => transformPointMat4(wp, pt)),
    };
  });
  if (shuffleSeed !== null) {
    let s = (shuffleSeed >>> 0) || 0x12345678;
    const rng = n => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s % n; };
    for (let i = stickers.length - 1; i > 0; i--) {
      const j = rng(i + 1);
      const tmp = stickers[i]; stickers[i] = stickers[j]; stickers[j] = tmp;
    }
  }
  return { worldStickers: stickers };
}

// Reconstruct { framePose, partPoses } purely from an unordered cloud of worldStickers [{ color, polygon }]
export function reconstructSnapshotFromWorldStickers(spec, worldStickers) {
  if (!Array.isArray(worldStickers) || !worldStickers.length) {
    throw new Error('Expected non-empty worldStickers array.');
  }
  const probe = createDynamicSimulator(spec);
  if (worldStickers.length !== probe.stickers.length) {
    throw new Error(`Sticker count mismatch: got ${worldStickers.length}, expected ${probe.stickers.length}.`);
  }
  let maxRad = 0.2;
  for (const p of probe.parts) for (const v of p.vertices) maxRad = Math.max(maxRad, Math.hypot(v[0], v[1], v[2]));
  const pScale = 350 / maxRad;

  // Group home stickers by part
  const stickersByPart = Array.from({ length: probe.parts.length }, () => []);
  for (const t of probe.stickers) {
    if (!t.fixedLayer) stickersByPart[t.part].push(t);
  }

  let candMatsByPart = null;
  const pg = closeFinitePoseGroup(probe, 240);
  if (pg) {
    candMatsByPart = probe.parts.map(() => pg.grp);
  } else {
    // Closed-form SO(3)/SE(3) triad extraction directly from local-to-world polygon vertex frames!
    // Handles arbitrary offset-axis polyhedra (e.g. Bifrustum) and jumbling geometries with zero random walks.
    candMatsByPart = probe.parts.map((_, p) => {
      const pStickers = stickersByPart[p];
      if (!pStickers.length) return [IDENTITY_MAT4.slice()];
      const t0 = pStickers[0];
      const wantColor = probe.home[t0.id];
      const m = t0.polygon.length;
      const u0 = t0.polygon[0], u1 = t0.polygon[1];
      const du = sub3(u1, u0);
      const lenU = Math.hypot(du[0], du[1], du[2]);
      if (!(lenU > 1e-7)) return [IDENTITY_MAT4.slice()];
      const e1 = unit3(du);
      const e3 = unit3(polygonNormal(t0.polygon));
      const e2 = unit3(cross3(e3, e1));
      const map = new Map();
      for (const ws of worldStickers) {
        if (ws.color !== wantColor || ws.polygon.length !== m) continue;
        const f3 = unit3(polygonNormal(ws.polygon));
        for (let sh = 0; sh < m; sh++) {
          const w0 = ws.polygon[sh], w1 = ws.polygon[(sh + 1) % m];
          const dw = sub3(w1, w0);
          const lenW = Math.hypot(dw[0], dw[1], dw[2]);
          if (Math.abs(lenW - lenU) > 2e-2) continue;
          const f1 = unit3(dw);
          const f2 = unit3(cross3(f3, f1));
          const r00 = f1[0] * e1[0] + f2[0] * e2[0] + f3[0] * e3[0];
          const r01 = f1[0] * e1[1] + f2[0] * e2[1] + f3[0] * e3[1];
          const r02 = f1[0] * e1[2] + f2[0] * e2[2] + f3[0] * e3[2];
          const r10 = f1[1] * e1[0] + f2[1] * e2[0] + f3[1] * e3[0];
          const r11 = f1[1] * e1[1] + f2[1] * e2[1] + f3[1] * e3[1];
          const r12 = f1[1] * e1[2] + f2[1] * e2[2] + f3[1] * e3[2];
          const r20 = f1[2] * e1[0] + f2[2] * e2[0] + f3[2] * e3[0];
          const r21 = f1[2] * e1[1] + f2[2] * e2[1] + f3[2] * e3[1];
          const r22 = f1[2] * e1[2] + f2[2] * e2[2] + f3[2] * e3[2];
          const tx = w0[0] - (r00 * u0[0] + r01 * u0[1] + r02 * u0[2]);
          const ty = w0[1] - (r10 * u0[0] + r11 * u0[1] + r12 * u0[2]);
          const tz = w0[2] - (r20 * u0[0] + r21 * u0[1] + r22 * u0[2]);
          const mat = [r00, r01, r02, tx, r10, r11, r12, ty, r20, r21, r22, tz, 0, 0, 0, 1];
          const mk = mat4Key(mat);
          if (!map.has(mk)) map.set(mk, mat);
        }
      }
      return map.size ? [...map.values()] : [IDENTITY_MAT4.slice()];
    });
  }

  // Build multiset of incoming world sticker keys: color + polygon points + normal
  const incomingCounts = new Map();
  for (const ws of worldStickers) {
    if (!Array.isArray(ws.polygon) || ws.polygon.length < 3 || !Number.isInteger(ws.color)) {
      throw new Error('Malformed worldSticker entry.');
    }
    const wn = unit3(polygonNormal(ws.polygon));
    const k = `${ws.color}|${quantVec(wn, 150)}|${worldPolygonKey(ws.polygon, null, pScale)}`;
    incomingCounts.set(k, (incomingCounts.get(k) ?? 0) + 1);
  }

  const partPoses = probe.parts.map(() => IDENTITY_MAT4.slice());
  // Group movable sticker-bearing parts by their candidate match sets
  const activeParts = [];
  for (let p = 0; p < probe.parts.length; p++) {
    if (stickersByPart[p].length > 0) activeParts.push(p);
  }

  // Precompute sticker keys for each (part p, g in G)
  const candsByPart = new Map();
  for (const p of activeParts) {
    const pStickers = stickersByPart[p];
    const pMats = candMatsByPart[p];
    const validGs = [];
    const seenBundle = new Set();
    for (let g = 0; g < pMats.length; g++) {
      const mat = pMats[g];
      const keys = [];
      let ok = true;
      for (const t of pStickers) {
        const wn = unit3(transformDirMat4(mat, polygonNormal(t.polygon)));
        const k = `${probe.home[t.id]}|${quantVec(wn, 150)}|${worldPolygonKey(t.polygon, mat, pScale)}`;
        if (!incomingCounts.has(k)) { ok = false; break; }
        keys.push(k);
      }
      if (ok) {
        const bundleKey = keys.slice().sort().join('||');
        if (!seenBundle.has(bundleKey)) {
          seenBundle.add(bundleKey);
          validGs.push({ mat, keys, bundleKey });
        }
      }
    }
    if (!validGs.length) {
      throw new Error(`Unreachable or corrupted worldStickers: part ${p} matches no reachable pose.`);
    }
    candsByPart.set(p, validGs);
  }

  // Backtrack with fewest-candidates-first ordering to consume exact incoming sticker multiset
  activeParts.sort((a, b) => candsByPart.get(a).length - candsByPart.get(b).length);
  const remCounts = new Map(incomingCounts);
  // Also subtract fixedLayer stickers at identity
  for (const t of probe.stickers) {
    if (!t.fixedLayer) continue;
    const wn = unit3(polygonNormal(t.polygon));
    const k = `${probe.home[t.id]}|${quantVec(wn, 150)}|${worldPolygonKey(t.polygon, null, pScale)}`;
    const c = remCounts.get(k) ?? 0;
    if (c <= 0) throw new Error('Fixed-layer sticker missing in imported worldStickers.');
    remCounts.set(k, c - 1);
  }

  const partLocalCentroids = probe.parts.map(pt => {
    const vs = pt.vertices;
    if (!vs.length) return [0, 0, 0];
    let x = 0, y = 0, z = 0;
    for (const v of vs) { x += v[0]; y += v[1]; z += v[2]; }
    return [x / vs.length, y / vs.length, z / vs.length];
  });
  const usedCentroidKeys = new Set();

  let btSteps = 0;
  function assignIdx(idx) {
    if (idx >= activeParts.length) return true;
    if (++btSteps > 40000) return false;
    const p = activeParts[idx];
    const cands = candsByPart.get(p);
    for (const cand of cands) {
      const ck = quantVec(transformPointMat4(cand.mat, partLocalCentroids[p]), pScale * 0.5);
      if (usedCentroidKeys.has(ck)) continue;
      let canTake = true;
      const localNeed = new Map();
      for (const k of cand.keys) localNeed.set(k, (localNeed.get(k) ?? 0) + 1);
      for (const [k, need] of localNeed) {
        if ((remCounts.get(k) ?? 0) < need) { canTake = false; break; }
      }
      if (!canTake) continue;
      usedCentroidKeys.add(ck);
      for (const [k, need] of localNeed) remCounts.set(k, remCounts.get(k) - need);
      partPoses[p] = cand.mat.slice();
      if (assignIdx(idx + 1)) return true;
      for (const [k, need] of localNeed) remCounts.set(k, remCounts.get(k) + need);
      usedCentroidKeys.delete(ck);
    }
    return false;
  }

  if (!assignIdx(0)) {
    throw new Error('World sticker cloud cannot be partitioned into valid rigid puzzle pieces.');
  }
  let framePose = IDENTITY_MAT4.slice();
  const enabledAxes = probe.axes.filter(a => a.enabled);
  const sharedRefPart =
    enabledAxes.length > 0 &&
    enabledAxes[0].turnAxesWithPartNo >= 0 &&
    enabledAxes.every(a => a.turnAxesWithLayer === -1 && a.turnAxesWithPartNo === enabledAxes[0].turnAxesWithPartNo)
      ? enabledAxes[0].turnAxesWithPartNo
      : -1;
  if (sharedRefPart >= 0 && stickersByPart[sharedRefPart]?.length > 0) {
    framePose = partPoses[sharedRefPart].slice();
    const invBestF = invertRigidMat4(framePose);
    for (const p of activeParts) {
      partPoses[p] = mulMat4(invBestF, partPoses[p]);
    }
  } else if (pg && enabledAxes.some(a => a.turnAxesWithLayer !== -1 || a.turnAxesWithPartNo !== -1)) {
    const homeStickerSlots = new Set();
    for (const t of probe.stickers) {
      if (t.fixedLayer) continue;
      const hc = polygonCentroid(t.polygon);
      const hn = unit3(t.normal);
      homeStickerSlots.add(`${quantVec(hc, pScale)}|${quantVec(hn, 150)}`);
    }
    let bestF = framePose, bestScore = -1;
    for (const fMat of pg.grp) {
      const invF = invertRigidMat4(fMat);
      let hits = 0;
      for (const p of activeParts) {
        const rel = mulMat4(invF, partPoses[p]);
        for (const t of stickersByPart[p]) {
          const rc = transformPointMat4(rel, polygonCentroid(t.polygon));
          const rn = unit3(transformDirMat4(rel, t.normal));
          if (homeStickerSlots.has(`${quantVec(rc, pScale)}|${quantVec(rn, 150)}`)) hits++;
        }
      }
      if (hits > bestScore) {
        bestScore = hits;
        bestF = fMat.slice();
        if (hits === probe.stickers.filter(t => !t.fixedLayer).length) break;
      }
    }
    framePose = bestF;
    const invBestF = invertRigidMat4(framePose);
    for (const p of activeParts) {
      partPoses[p] = mulMat4(invBestF, partPoses[p]);
    }
  }
  return {
    framePose,
    partPoses,
    importedFromStickerCloud: true,
  };
}

export function normalizeDynamicImportedState(spec, rawInput) {
  assertNoHistoryPayload(rawInput, 'normalizeDynamicImportedState');
  const inner = rawInput.snapshot && typeof rawInput.snapshot === 'object' ? rawInput.snapshot : rawInput;
  assertNoHistoryPayload(inner, 'normalizeDynamicImportedState.snapshot');

  if (Array.isArray(inner.worldStickers)) {
    const rec = reconstructSnapshotFromWorldStickers(spec, inner.worldStickers);
    return Object.freeze({
      framePose: Object.freeze(rec.framePose),
      partPoses: Object.freeze(rec.partPoses.map(p => Object.freeze(p))),
      importedFromStickerCloud: true,
    });
  }

  const framePose = typeof inner.getFramePose === 'function'
    ? Array.from(inner.getFramePose())
    : (inner.framePose ? Array.from(inner.framePose) : IDENTITY_MAT4.slice());
  const partPoses = typeof inner.getPartPoses === 'function'
    ? inner.getPartPoses().map(p => Array.from(p))
    : (Array.isArray(inner.partPoses) ? inner.partPoses.map(p => Array.from(p)) : null);

  if (!partPoses) {
    throw new TypeError('Expected { framePose, partPoses } or { worldStickers } in imported state.');
  }
  if (!isRigidSO3Mat4(framePose)) {
    throw new Error('Invalid non-rigid framePose matrix in imported state.');
  }
  for (let i = 0; i < partPoses.length; i++) {
    if (!isRigidSO3Mat4(partPoses[i])) {
      throw new Error(`Invalid non-rigid partPoses[${i}] matrix in imported state.`);
    }
  }
  return Object.freeze({
    framePose: Object.freeze(framePose),
    partPoses: Object.freeze(partPoses.map(p => Object.freeze(p))),
    importedFromStickerCloud: Boolean(inner.importedFromStickerCloud),
  });
}

export function restoreNormalizedState(sim, normSnap) {
  if (normSnap.partPoses.length !== sim.parts.length) {
    throw new Error(`Part count mismatch: got ${normSnap.partPoses.length}, expected ${sim.parts.length}.`);
  }
  // Prime RC61 lazy homeSavedState at true home before restoring imported poses!
  sim.reset();
  sim.isSolved();
  sim.restore({
    state: sim.home.slice(),
    framePose: normSnap.framePose.slice(),
    partPoses: normSnap.partPoses.map(p => p.slice()),
    layerAngles: sim.axes.map(ax => new Float64Array(ax.layers.length)),
  });
}

function tryFastUnbandagedPoseVerify(sim, norm, moves, byAxisLayer, initialVisualLayout, captureVisualLayout) {
  const M = moves.length;
  if (M < 4000) return null;
  for (const ax of sim.axes) {
    if (ax.turnAxesWithPartNo !== -1) return null;
    for (const l of ax.layers) {
      if (!l.fixed && (l.maxAngle - l.minAngle) < TAU - 1e-2) return null;
    }
  }
  const pg = closeFinitePoseGroup(sim, 240);
  if (!pg) return null;
  const { grp, lookupPose, mul, G } = pg;
  const P = sim.parts.length;
  const A = sim.axes.length;
  const initG = new Int16Array(P);
  const deltas = new Array(P);
  for (let p = 0; p < P; p++) {
    const g = lookupPose(norm.partPoses[p]);
    if (g === undefined || maxMat4Diff(grp[g], norm.partPoses[p]) > 1e-4) return null;
    initG[p] = g;
    deltas[p] = mulMat4(invertRigidMat4(grp[g]), norm.partPoses[p]);
  }

  const dirMap = new Map();
  const dirs = [];
  const dirIdx = new Int32Array(G * A);
  const shiftGA = new Float64Array(G * A);
  for (let g = 0; g < G; g++) {
    const m = grp[g];
    const invM = invertRigidMat4(m);
    for (let a = 0; a < A; a++) {
      const ax = sim.axes[a];
      const d = unit3(transformDirMat4(invM, ax.normal));
      const dk = quantVec(d, 10000);
      let di = dirMap.get(dk);
      if (di === undefined) { di = dirs.length; dirMap.set(dk, di); dirs.push(d); }
      dirIdx[g * A + a] = di;
      shiftGA[g * A + a] = (m[3] - ax.base[0]) * ax.normal[0] + (m[7] - ax.base[1]) * ax.normal[1] + (m[11] - ax.base[2]) * ax.normal[2];
    }
  }
  const D = dirs.length;
  const minProj = new Float64Array(P * D);
  const maxProj = new Float64Array(P * D);
  for (let p = 0; p < P; p++) {
    const vs = sim.parts[p].vertices;
    for (let di = 0; di < D; di++) {
      const [dx, dy, dz] = dirs[di];
      let mn = Infinity, mx = -Infinity;
      for (let vi = 0; vi < vs.length; vi++) {
        const v = vs[vi];
        const pr = v[0] * dx + v[1] * dy + v[2] * dz;
        if (pr < mn) mn = pr;
        if (pr > mx) mx = pr;
      }
      minProj[p * D + di] = mn;
      maxProj[p * D + di] = mx;
    }
  }

  const spanAt = (p, g, a) => {
    const ga = g * A + a;
    const di = dirIdx[ga], sh = shiftGA[ga];
    const minD = minProj[p * D + di] + sh;
    const maxD = maxProj[p * D + di] + sh;
    const layers = sim.axes[a].layers;
    let iFrom = 0;
    for (let i = 1; i < layers.length; i++) {
      if (layers[i].distanceFrom < minD + LAYER_DELTA) iFrom = i; else break;
    }
    let iTo = layers.length - 1;
    for (let i = layers.length - 2; i >= 0; i--) {
      if (layers[i].distanceTo > maxD - LAYER_DELTA) iTo = i; else break;
    }
    return [iFrom, iTo];
  };

  sim.reset();
  for (let a = 0; a < A; a++) {
    const ax = sim.axes[a];
    for (let p = 0; p < P; p++) {
      if (!sim.parts[p].visible) continue;
      for (let g = 0; g < G; g++) {
        const [iFrom, iTo] = spanAt(p, g, a);
        for (let pl = iFrom; pl < iTo; pl++) {
          if (!ax.connectedGroups.some(cg => cg.includes(pl) && cg.includes(pl + 1))) {
            restoreNormalizedState(sim, norm);
            return null;
          }
        }
      }
    }
  }

  const moveMaskCache = new Map();
  const compiledCache = new Map();
  const compiledSeq = new Array(M);
  let maxStepInverseError = 0;

  for (let i = 0; i < M; i++) {
    const m = moves[i];
    const wantW = wrapPi(m.angle);
    const ck = `${m.axisNo}:${m.layer}:${Math.round(wantW * 1e7)}`;
    let cm = compiledCache.get(ck);
    if (!cm) {
      const alKey = `${m.axisNo}:${m.layer}`;
      const bm = byAxisLayer.get(alKey);
      if (!bm) { restoreNormalizedState(sim, norm); return null; }
      const opts = sim.options(bm);
      const legalFwd = opts.find(cand => Math.abs(wrapPi(cand.angle - wantW)) < 1e-4);
      if (!legalFwd) { restoreNormalizedState(sim, norm); return null; }
      const invTargetW = Math.abs(Math.abs(wantW) - Math.PI) < 1e-4 ? wantW : -wantW;
      const legalInv = opts.find(cand => Math.abs(wrapPi(cand.angle - invTargetW)) < 1e-4);
      if (!legalInv) { restoreNormalizedState(sim, norm); return null; }

      const ax = sim.axes[m.axisNo];
      for (let li = 0; li < ax.layers.length; li++) {
        const active = legalFwd.turnWithAxes ? !legalFwd.movingLayers[li] : legalFwd.movingLayers[li];
        if (!active) continue;
        const avail = ax.layers[li].availableAngles;
        const sign = legalFwd.turnWithAxes ? -1 : 1;
        for (let stepK = 1; stepK <= 12; stepK++) {
          const testAng = wrapPi(stepK * sign * legalFwd.angle);
          if (!avail.some(av => Math.abs(wrapPi(testAng - av)) < ANGLE_DELTA)) {
            restoreNormalizedState(sim, norm);
            return null;
          }
        }
      }

      const rotF = rotationMat4(ax.base, ax.normal, legalFwd.angle);
      const negFwdF = rotationMat4(ax.base, ax.normal, -legalFwd.angle);
      const invRotF = rotationMat4(ax.base, ax.normal, legalInv.angle);
      const negInvF = rotationMat4(ax.base, ax.normal, -legalInv.angle);
      const stepMatErr = maxMat4Diff(mulMat4(invRotF, rotF), IDENTITY_MAT4);
      if (stepMatErr > maxStepInverseError) maxStepInverseError = stepMatErr;

      const partFwdMat = legalFwd.turnWithAxes ? negFwdF : rotF;
      const partInvMat = legalFwd.turnWithAxes ? negInvF : invRotF;
      const partFwdG = lookupPose(partFwdMat);
      const partInvG = lookupPose(partInvMat);
      if (partFwdG === undefined || partInvG === undefined) { restoreNormalizedState(sim, norm); return null; }

      let inMov = moveMaskCache.get(alKey);
      if (!inMov) {
        inMov = new Uint8Array(P * G);
        for (let p = 0; p < P; p++) {
          for (let g = 0; g < G; g++) {
            const [iFrom, iTo] = spanAt(p, g, m.axisNo);
            for (let j = iFrom; j <= iTo; j++) {
              if (legalFwd.movingLayers[j]) { inMov[p * G + g] = 1; break; }
            }
          }
        }
        moveMaskCache.set(alKey, inMov);
      }

      const fwdTable = new Int32Array(P * G);
      const invTable = new Int32Array(P * G);
      const mulFwd = mul[partFwdG], mulInv = mul[partInvG];
      let samplePart = 0;
      for (let p = 0; p < P; p++) {
        const base = p * G;
        for (let g = 0; g < G; g++) {
          const movesPart = legalFwd.turnWithAxes ? !inMov[base + g] : Boolean(inMov[base + g]);
          if (movesPart && samplePart === 0 && sim.parts[p].visible) samplePart = p;
          fwdTable[base + g] = base + (movesPart ? mulFwd[g] : g);
          invTable[base + g] = base + (movesPart ? mulInv[g] : g);
        }
      }
      cm = {
        turnWithAxes: legalFwd.turnWithAxes,
        rotF,
        invRotF,
        fwdTable,
        invTable,
        samplePart,
        invMoveObj: { axisNo: legalInv.axisNo, layer: legalInv.layer, angle: legalInv.angle },
      };
      compiledCache.set(ck, cm);
    }
    compiledSeq[i] = cm;
  }

  const curPG = new Int32Array(P);
  for (let p = 0; p < P; p++) curPG[p] = p * G + initG[p];
  let curFramePose = norm.framePose.slice();

  const cpSamplePart = new Int32Array(M);
  const cpSamplePG = new Int32Array(M);
  for (let i = 0; i < M; i++) {
    const cm = compiledSeq[i];
    cpSamplePart[i] = cm.samplePart;
    cpSamplePG[i] = curPG[cm.samplePart];
    if (cm.turnWithAxes) curFramePose = mulMat4(curFramePose, cm.rotF);
    const tbl = cm.fwdTable;
    for (let p = 0; p < P; p++) curPG[p] = tbl[curPG[p]];
  }

  const solvedPartPoses = new Array(P);
  for (let p = 0; p < P; p++) {
    solvedPartPoses[p] = mulMat4(grp[curPG[p] - p * G], deltas[p]);
  }
  sim.restore({
    state: sim.home.slice(),
    framePose: curFramePose.slice(),
    partPoses: solvedPartPoses,
    layerAngles: sim.axes.map(ax => new Float64Array(ax.layers.length)),
  });
  if (!sim.isSolved()) {
    return { valid: false, reason: 'Forward replay finished with sim.isSolved() === false.' };
  }

  const exactInverses = new Array(M);
  for (let k = 0; k < M; k++) {
    const origIdx = M - 1 - k;
    const cm = compiledSeq[origIdx];
    exactInverses[k] = cm.invMoveObj;
    if (cm.turnWithAxes) curFramePose = mulMat4(curFramePose, cm.invRotF);
    const tbl = cm.invTable;
    for (let p = 0; p < P; p++) curPG[p] = tbl[curPG[p]];
    if (curPG[cpSamplePart[origIdx]] !== cpSamplePG[origIdx]) {
      return { valid: false, reason: `Step ${origIdx} inverse failed group pose restoration.` };
    }
  }

  const restoredPartPoses = new Array(P);
  for (let p = 0; p < P; p++) {
    if (curPG[p] !== p * G + initG[p]) {
      return { valid: false, reason: `Part ${p} did not return to initial group pose after inverse replay.` };
    }
    restoredPartPoses[p] = mulMat4(grp[curPG[p] - p * G], deltas[p]);
  }
  sim.restore({
    state: sim.home.slice(),
    framePose: curFramePose.slice(),
    partPoses: restoredPartPoses,
    layerAngles: sim.axes.map(ax => new Float64Array(ax.layers.length)),
  });

  let fullInitErr = maxMat4Diff(sim.getFramePose(), norm.framePose);
  const finalParts = sim.getPartPoses();
  for (let p = 0; p < finalParts.length; p++) {
    const pe = maxMat4Diff(finalParts[p], norm.partPoses[p]);
    if (pe > fullInitErr) fullInitErr = pe;
  }
  if (fullInitErr > 1e-6) {
    return { valid: false, reason: `Full initial partPoses mismatch after inverse replay: err=${fullInitErr}` };
  }
  if (fullInitErr > maxStepInverseError) maxStepInverseError = fullInitErr;
  if (captureVisualLayout(sim) !== initialVisualLayout) {
    return { valid: false, reason: 'Reversed exact-inverse sequence did not reconstruct exact imported visual layout.' };
  }
  return {
    valid: true,
    reason: 'OK',
    moveCount: M,
    exactInverseCount: exactInverses.length,
    maxStepInverseError,
    exactInverses,
  };
}

// Strict clean-simulator forward replay + step-by-step exact legal inverse verification + reverse replay
export function verifyDynamicSolutionAndExactInverses(spec, rawImportedInput, moves) {
  if (rawImportedInput && typeof rawImportedInput === 'object' && !Array.isArray(rawImportedInput)) {
    assertNoHistoryPayload(rawImportedInput, 'verifyDynamicSolutionAndExactInverses');
  }
  if (!Array.isArray(moves) || moves.some(m => !m || typeof m !== 'object' || !Number.isFinite(m.angle))) {
    return {
      valid: false,
      reason: !Array.isArray(moves) ? 'Expected moves array.' : 'Malformed move entry.',
      moveCount: -1,
      exactInverseCount: 0,
      maxStepInverseError: Infinity,
      exactInverses: null,
    };
  }
  const norm = normalizeDynamicImportedState(spec, rawImportedInput);
  const sim = createDynamicSimulator(spec);
  restoreNormalizedState(sim, norm);

  const byAxisLayer = new Map(sim.moves.map(bm => [`${bm.axisNo}:${bm.layer}`, bm]));

  let maxRad = 0.2;
  for (const p of sim.parts) for (const v of sim.parts[p.id ?? 0]?.vertices ?? p.vertices) {
    maxRad = Math.max(maxRad, Math.hypot(v[0], v[1], v[2]));
  }
  const pScale = 300 / maxRad;
  const captureVisualLayout = s =>
    s.stickers.map(t => `${s.state[t.id]}:${worldPolygonKey(t.polygon, s.poseFor(t), pScale)}`).sort().join('||');
  const initialVisualLayout = captureVisualLayout(sim);

  const fastVer = tryFastUnbandagedPoseVerify(sim, norm, moves, byAxisLayer, initialVisualLayout, captureVisualLayout);
  if (fastVer !== null) return fastVer;

  let maxStepInverseError = 0;
  const M = moves.length;
  const exactInverses = new Array(M);
  const stepCheckpoints = new Array(M);

  for (let i = 0; i < M; i++) {
    const m = moves[i];
    const wantW = wrapPi(m.angle);
    const bm = byAxisLayer.get(`${m.axisNo}:${m.layer}`);
    const legalFwd = bm
      ? sim.options(bm).find(cand => Math.abs(wrapPi(cand.angle - wantW)) < 1e-4)
      : null;
    if (!legalFwd) {
      return {
        valid: false,
        reason: `Step ${i} is not in sim.legalMoves(): axis=${m.axisNo} layer=${m.layer} angle=${m.angle}`,
      };
    }
    const beforeFrame = sim.getFramePose();
    const samplePoses = [];
    for (const pIdx of legalFwd.capture) {
      samplePoses.push([pIdx, sim.poseFor({ part: pIdx })]);
      if (samplePoses.length >= 4) break;
    }
    stepCheckpoints[i] = { beforeFrame, samplePoses };

    sim.turn(legalFwd, 1);
  }

  if (!sim.isSolved()) {
    return { valid: false, reason: 'Forward replay finished with sim.isSolved() === false.' };
  }

  // Reverse-replay all exact inverses from the solved simulator state, populating exactInverses[0..M-1] in forward order
  for (let k = 0; k < M; k++) {
    const origIdx = M - 1 - k;
    const origMove = moves[origIdx];
    const origW = wrapPi(origMove.angle);
    const invTargetW = Math.abs(Math.abs(origW) - Math.PI) < 1e-4 ? origW : -origW;
    const bm = byAxisLayer.get(`${origMove.axisNo}:${origMove.layer}`);
    const legal = bm
      ? sim.options(bm).find(cand => Math.abs(wrapPi(cand.angle - invTargetW)) < 1e-4)
      : null;
    if (!legal) {
      return {
        valid: false,
        reason: `Step ${origIdx} has no legal exact inverse at reverse step ${k}: axis=${origMove.axisNo} layer=${origMove.layer}`,
      };
    }
    exactInverses[k] = { axisNo: legal.axisNo, layer: legal.layer, angle: legal.angle };
    sim.turn(legal, 1);

    const cp = stepCheckpoints[M - 1 - k];
    let stepErr = maxMat4Diff(sim.getFramePose(), cp.beforeFrame);
    for (let s = 0; s < cp.samplePoses.length; s++) {
      const [pIdx, expectedWorldPose] = cp.samplePoses[s];
      const pe = maxMat4Diff(sim.poseFor({ part: pIdx }), expectedWorldPose);
      if (pe > stepErr) stepErr = pe;
    }
    if (stepErr > 1e-6) {
      return {
        valid: false,
        reason: `Step ${M - 1 - k} inverse failed exact pose restoration: err=${stepErr}`,
      };
    }
    if (stepErr > maxStepInverseError) maxStepInverseError = stepErr;
  }

  // Full all-part pose restoration check at initial state
  let fullInitErr = maxMat4Diff(sim.getFramePose(), norm.framePose);
  const finalParts = sim.getPartPoses();
  for (let p = 0; p < finalParts.length; p++) {
    const pe = maxMat4Diff(finalParts[p], norm.partPoses[p]);
    if (pe > fullInitErr) fullInitErr = pe;
  }
  if (fullInitErr > 1e-6) {
    return { valid: false, reason: `Full initial partPoses mismatch after inverse replay: err=${fullInitErr}` };
  }
  if (fullInitErr > maxStepInverseError) maxStepInverseError = fullInitErr;

  const reconstructedVisualLayout = captureVisualLayout(sim);
  if (reconstructedVisualLayout !== initialVisualLayout) {
    return { valid: false, reason: 'Reversed exact-inverse sequence did not reconstruct exact imported visual layout.' };
  }

  return {
    valid: true,
    reason: 'OK',
    moveCount: M,
    exactInverseCount: exactInverses.length,
    maxStepInverseError,
    exactInverses,
  };
}
