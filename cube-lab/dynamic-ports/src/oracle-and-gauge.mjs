// Independent DirectWorldOracle 5-Component Verifier & World-Sticker Gauge Auditor (V41 Browser Adaptation)

import { DirectWorldOracle } from './direct-world-oracle.mjs';
import { createDynamicSimulator } from './dynamic-simulator.mjs';
import {
  LAYER_DELTA,
  dot3,
  isIdentityMat4,
  mulMat4,
  polygonNormal,
  transformDirMat4,
  transformPointMat4,
  unit3,
  wrapPi,
} from './math3d.mjs';
import { verifyDynamicSolutionAndExactInverses } from '../solvers/index.mjs';
import { compactAxisLayerMoves, invertSingleMove } from '../solvers/rc59-dynamic-constructive-solver.mjs';
import {
  invertRigidMat4,
  maxMat4Diff,
  quantVec,
  restoreNormalizedState,
} from '../solvers/rc59-imported-state-codec.mjs';

export { invertRigidMat4 };

export function findLegalMove(sim, m) {
  for (const bm of sim.moves) {
    if (bm.axisNo !== m.axisNo || bm.layer !== m.layer) continue;
    for (const c of sim.options(bm)) {
      const da = Math.atan2(Math.sin(c.angle - m.angle), Math.cos(c.angle - m.angle));
      if (Math.abs(da) < 1e-4) return c;
    }
  }
  return null;
}

export function specHasMovingFrameAxes(spec) {
  return spec.axes.some(
    ax => ax.enabled !== false && ((ax.turnAxesWithLayer ?? -1) !== -1 || (ax.turnAxesWithPartNo ?? -1) !== -1),
  );
}

export function isFramePoseCompatibleWithAxes(spec, framePose) {
  if (specHasMovingFrameAxes(spec)) return true;
  return isIdentityMat4(framePose, 1e-4);
}

export function invertMoveSequence(moves) {
  const rev = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    rev[i] = invertSingleMove(moves[moves.length - 1 - i]);
  }
  return compactAxisLayerMoves(rev);
}

export function canonicalizeSameAxisRuns(moves) {
  const out = [];
  let i = 0;
  while (i < moves.length) {
    const ax = moves[i].axisNo;
    let j = i + 1;
    while (j < moves.length && moves[j].axisNo === ax) j++;
    if (j - i > 1) {
      const sub = moves.slice(i, j).sort((a, b) => a.layer - b.layer);
      out.push(...sub);
    } else {
      out.push(moves[i]);
    }
    i = j;
  }
  return compactAxisLayerMoves(out);
}

export function countBlockedPlanes(sim) {
  let count = 0;
  for (let a = 0; a < sim.axes.length; a++) {
    if (!sim.axes[a].enabled) continue;
    for (let p = 0; p + 1 < sim.axes[a].layers.length; p++) {
      if (sim.isPlaneBlocked(a, p)) count++;
    }
  }
  return count;
}

export function hasAnyBlockedPlane(sim) {
  return countBlockedPlanes(sim) > 0;
}

export function cutSpanCosetKey(sim) {
  const spans = [];
  const pp = sim.getPartPoses();
  for (let p = 0; p < sim.parts.length; p++) {
    if (!sim.parts[p].visible) continue;
    const pose = pp[p];
    const vs = sim.parts[p].vertices;
    let tok = '';
    let anyStrad = false;
    for (let a = 0; a < sim.axes.length; a++) {
      const ax = sim.axes[a];
      let mn = Infinity;
      let mx = -Infinity;
      for (const v of vs) {
        const wx = pose[0] * v[0] + pose[1] * v[1] + pose[2] * v[2] + pose[3];
        const wy = pose[4] * v[0] + pose[5] * v[1] + pose[6] * v[2] + pose[7];
        const wz = pose[8] * v[0] + pose[9] * v[1] + pose[10] * v[2] + pose[11];
        const d = (wx - ax.base[0]) * ax.normal[0] + (wy - ax.base[1]) * ax.normal[1] + (wz - ax.base[2]) * ax.normal[2];
        if (d < mn) mn = d;
        if (d > mx) mx = d;
      }
      let iFrom = 0;
      for (let i = 1; i < ax.layers.length; i++) {
        if (ax.layers[i].distanceFrom < mn + LAYER_DELTA) iFrom = i;
        else break;
      }
      let iTo = ax.layers.length - 1;
      for (let i = ax.layers.length - 2; i >= 0; i--) {
        if (ax.layers[i].distanceTo > mx - LAYER_DELTA) iTo = i;
        else break;
      }
      if (iFrom < iTo) anyStrad = true;
      tok += (a ? ',' : '') + String(iFrom) + String(iTo);
    }
    if (anyStrad) spans.push(tok);
  }
  spans.sort();
  return spans.join(';');
}

export function shapeCosetKey(sim) {
  const pp = sim.getPartPoses();
  const hulls = [];
  for (let p = 0; p < sim.parts.length; p++) {
    if (!sim.parts[p].visible) continue;
    const pose = pp[p];
    const vs = sim.parts[p].vertices.map(v => quantVec(transformPointMat4(pose, v), 80)).sort().join(';');
    hulls.push(vs);
  }
  hulls.sort();
  return hulls.join('|');
}

export function computeWorldStickerScale(spec) {
  let maxRad = 0.2;
  for (const p of spec.parts) {
    for (const v of p.vertices) {
      const r = Math.hypot(v[0], v[1], v[2]);
      if (r > maxRad) maxRad = r;
    }
  }
  return 350 / maxRad;
}

export function partStickerOnlyKey(part, pose, pScale = 350) {
  const fcs = [];
  for (const f of part.faces) {
    if (f.color < 0) continue;
    const wn = unit3(transformDirMat4(pose, f.normal ?? polygonNormal(f.polygon)));
    const pts = f.polygon.map(pt => quantVec(transformPointMat4(pose, pt), pScale)).sort().join(';');
    fcs.push(f.color + ':' + quantVec(wn, 150) + ':' + pts);
  }
  fcs.sort();
  return fcs.join('|');
}

export function auditWorldStickersGaugeAccuracy(spec, worldStickers, normSnap, tol = 1e-3) {
  if (!Array.isArray(worldStickers) || !normSnap) {
    return { valid: false, stickerCount: 0, maxCentroidDiff: Infinity, maxVertexDiff: Infinity, maxNormalAngleRad: Infinity };
  }
  const sim = createDynamicSimulator(spec);
  const candStickers = [];
  for (const t of sim.stickers) {
    if (t.fixedLayer) continue;
    const worldMat = mulMat4(normSnap.framePose, normSnap.partPoses[t.part]);
    const verts = t.polygon.map(pt => transformPointMat4(worldMat, pt));
    let cx = 0, cy = 0, cz = 0;
    for (const v of verts) { cx += v[0]; cy += v[1]; cz += v[2]; }
    const invN = 1 / verts.length;
    candStickers.push({
      color: sim.home[t.id],
      wn: unit3(transformDirMat4(worldMat, polygonNormal(t.polygon))),
      cx: cx * invN,
      cy: cy * invN,
      cz: cz * invN,
      verts,
    });
  }
  if (candStickers.length !== worldStickers.length) {
    return { valid: false, stickerCount: candStickers.length, maxCentroidDiff: Infinity, maxVertexDiff: Infinity, maxNormalAngleRad: Infinity };
  }
  const used = new Uint8Array(candStickers.length);
  let maxCentroidDiff = 0;
  let maxVertexDiff = 0;
  let maxNormalAngleRad = 0;
  for (const ws of worldStickers) {
    const wPoly = ws.polygon;
    if (!Array.isArray(wPoly) || wPoly.length === 0) {
      return { valid: false, stickerCount: candStickers.length, maxCentroidDiff: Infinity, maxVertexDiff: Infinity, maxNormalAngleRad: Infinity };
    }
    let wcx = 0, wcy = 0, wcz = 0;
    for (const v of wPoly) { wcx += v[0]; wcy += v[1]; wcz += v[2]; }
    const invN = 1 / wPoly.length;
    wcx *= invN; wcy *= invN; wcz *= invN;
    const wn = unit3(polygonNormal(wPoly));
    let matchedIdx = -1;
    let matchedCentDiff = 0;
    let matchedVertDiff = 0;
    let matchedAngRad = 0;
    for (let i = 0; i < candStickers.length; i++) {
      if (used[i]) continue;
      const cs = candStickers[i];
      if (cs.color !== ws.color || cs.verts.length !== wPoly.length) continue;
      const cDiff = Math.hypot(cs.cx - wcx, cs.cy - wcy, cs.cz - wcz);
      if (cDiff > tol) continue;
      const nDot = Math.max(-1, Math.min(1, dot3(cs.wn, wn)));
      if (nDot < 1 - 1e-3) continue;
      let allVertsMatch = true;
      let localMaxV = 0;
      for (const vp of wPoly) {
        let bestD = Infinity;
        for (const vq of cs.verts) {
          const d = Math.hypot(vp[0] - vq[0], vp[1] - vq[1], vp[2] - vq[2]);
          if (d < bestD) bestD = d;
        }
        if (bestD > tol) { allVertsMatch = false; break; }
        if (bestD > localMaxV) localMaxV = bestD;
      }
      if (allVertsMatch) {
        matchedIdx = i;
        matchedCentDiff = cDiff;
        matchedVertDiff = localMaxV;
        matchedAngRad = Math.acos(nDot);
        break;
      }
    }
    if (matchedIdx < 0) {
      return { valid: false, stickerCount: candStickers.length, maxCentroidDiff: Infinity, maxVertexDiff: Infinity, maxNormalAngleRad: Infinity };
    }
    used[matchedIdx] = 1;
    if (matchedCentDiff > maxCentroidDiff) maxCentroidDiff = matchedCentDiff;
    if (matchedVertDiff > maxVertexDiff) maxVertexDiff = matchedVertDiff;
    if (matchedAngRad > maxNormalAngleRad) maxNormalAngleRad = matchedAngRad;
  }
  return { valid: true, stickerCount: candStickers.length, maxCentroidDiff, maxVertexDiff, maxNormalAngleRad };
}

export function verifyWorldStickersMultisetMatch(spec, worldStickers, normSnap, _pScale = null, tol = 1e-3) {
  return auditWorldStickersGaugeAccuracy(spec, worldStickers, normSnap, tol).valid;
}

function paintedPlaneKey(wn, wc) {
  const n = unit3(wn);
  const offset = Math.round(dot3(wc, n) * 1e3);
  return Math.round(n[0] * 1e3) + ',' + Math.round(n[1] * 1e3) + ',' + Math.round(n[2] * 1e3) + ':' + offset;
}

function polyCentroid(poly) {
  let cx = 0, cy = 0, cz = 0;
  for (const pt of poly) { cx += pt[0]; cy += pt[1]; cz += pt[2]; }
  const inv = 1 / poly.length;
  return [cx * inv, cy * inv, cz * inv];
}

export function verifyOracleSolvedState(rawSpec, oracle, tol = 1e-5) {
  if (rawSpec.savedStateDeclaration) {
    return { valid: true, mode: 'saved-state-declaration-lockstep' };
  }
  const curFaces = [];
  for (let p = 0; p < oracle.parts.length; p++) {
    const part = oracle.parts[p];
    if (part.visible === false) continue;
    for (const f of part.faces) {
      if (f.color < 0) continue;
      const wn = unit3(f.normal ?? polygonNormal(f.polygon));
      curFaces.push({ color: f.color, wn, polygon: f.polygon, wc: polyCentroid(f.polygon) });
    }
  }
  if (curFaces.length === 0) {
    return { valid: false, mode: 'no-colored-faces' };
  }

  if (rawSpec.solvedRule === 'same-direction-per-color' || rawSpec.solvedRule === 'same-or-opposite-direction-per-color') {
    const byColor = new Map();
    for (const cf of curFaces) {
      const first = byColor.get(cf.color);
      if (!first) byColor.set(cf.color, cf.wn);
      else {
        const d = rawSpec.solvedRule === 'same-direction-per-color' ? dot3(first, cf.wn) : Math.abs(dot3(first, cf.wn));
        if (d < 1 - tol) return { valid: false, mode: rawSpec.solvedRule };
      }
    }
    return { valid: true, mode: rawSpec.solvedRule };
  }

  const pScale = computeWorldStickerScale(rawSpec);
  const homeKeys = [];
  const homePlanes = rawSpec.requireHomePlanes ? new Set() : null;
  for (let p = 0; p < oracle.spec.parts.length; p++) {
    const sp = oracle.spec.parts[p];
    if (sp.visible === false) continue;
    for (const f of sp.faces) {
      if (f.color < 0) continue;
      const wn = unit3(f.normal ?? polygonNormal(f.polygon));
      const pts = f.polygon.map(pt => quantVec(pt, pScale)).sort().join(';');
      homeKeys.push(f.color + ':' + quantVec(wn, 150) + ':' + pts);
      if (homePlanes) homePlanes.add(paintedPlaneKey(wn, polyCentroid(f.polygon)));
    }
  }
  homeKeys.sort();
  const curKeys = curFaces.map(cf => {
    const pts = cf.polygon.map(pt => quantVec(pt, pScale)).sort().join(';');
    return cf.color + ':' + quantVec(cf.wn, 150) + ':' + pts;
  }).sort();
  if (curKeys.length === homeKeys.length && curKeys.every((k, idx) => k === homeKeys[idx])) {
    return { valid: true, mode: 'oracle-home-sticker-layout' };
  }
  if (rawSpec.solvedRule === 'saved-sticker-layout') {
    return { valid: false, mode: 'saved-sticker-layout-mismatch' };
  }

  const byPlane = new Map();
  for (const cf of curFaces) {
    const pk = paintedPlaneKey(cf.wn, cf.wc);
    if (!byPlane.has(pk)) byPlane.set(pk, cf.color);
    else if (byPlane.get(pk) !== cf.color) return { valid: false, mode: 'oracle-plane-color-conflict' };
  }
  if (homePlanes && (byPlane.size !== homePlanes.size || ![...homePlanes].every(k => byPlane.has(k)))) {
    return { valid: false, mode: 'oracle-home-planes-mismatch' };
  }
  return { valid: true, mode: 'oracle-coplanar-monochrome' };
}

export function verifyWithDirectWorldOracle(rawSpec, normSnap, moves, tol = 1e-6) {
  const oracle = new DirectWorldOracle(rawSpec);
  for (let p = 0; p < oracle.parts.length; p++) {
    const wp = mulMat4(normSnap.framePose, normSnap.partPoses[p]);
    const srcPart = oracle.spec.parts[p];
    oracle.parts[p].vertices = srcPart.vertices.map(v => transformPointMat4(wp, v));
    oracle.parts[p].faces = srcPart.faces.map(f => ({
      color: f.color,
      normal: unit3(transformDirMat4(wp, f.normal ?? polygonNormal(f.polygon))),
      polygon: f.polygon.map(pt => transformPointMat4(wp, pt)),
    }));
  }
  for (let a = 0; a < oracle.axes.length; a++) {
    const srcAx = oracle.spec.axes[a];
    oracle.axes[a].base = transformPointMat4(normSnap.framePose, srcAx.base);
    oracle.axes[a].normal = unit3(transformDirMat4(normSnap.framePose, srcAx.normal));
    for (const l of oracle.axes[a].layers) l.angle = 0;
  }

  const sim = createDynamicSimulator(rawSpec);
  restoreNormalizedState(sim, normSnap);

  for (let i = 0; i < moves.length; i++) {
    const mv = moves[i];
    try {
      oracle.turn(mv.axisNo, mv.layer, mv.angle);
    } catch (err) {
      return { valid: false, reason: 'DirectWorldOracle rejected move ' + i + ': ' + err.message, maxVertexDiff: Infinity, maxFaceVertexDiff: Infinity, maxFaceNormalDiff: Infinity, maxAxisNormalDiff: Infinity, oracleSolvedVerified: false };
    }
    const leg = findLegalMove(sim, mv);
    if (!leg) {
      return { valid: false, reason: 'DynamicSimulator rejected move ' + i, maxVertexDiff: Infinity, maxFaceVertexDiff: Infinity, maxFaceNormalDiff: Infinity, maxAxisNormalDiff: Infinity, oracleSolvedVerified: false };
    }
    sim.turn(leg, 1);
  }

  let maxVertexDiff = 0;
  let maxFaceVertexDiff = 0;
  let maxFaceNormalDiff = 0;
  let maxAxisNormalDiff = 0;
  const finalFp = sim.getFramePose();
  const finalPp = sim.getPartPoses();
  for (let p = 0; p < oracle.parts.length; p++) {
    const sv = sim.worldPartVertices(p);
    const ov = oracle.parts[p].vertices;
    for (let v = 0; v < ov.length; v++) {
      const d = Math.hypot(sv[v][0] - ov[v][0], sv[v][1] - ov[v][1], sv[v][2] - ov[v][2]);
      if (d > maxVertexDiff) maxVertexDiff = d;
    }
    const finalWp = mulMat4(finalFp, finalPp[p]);
    const srcFaces = oracle.spec.parts[p].faces;
    const oFaces = oracle.parts[p].faces;
    for (let fi = 0; fi < srcFaces.length; fi++) {
      if (srcFaces[fi].color < 0) continue;
      const sPoly = srcFaces[fi].polygon;
      const oPoly = oFaces[fi].polygon;
      for (let vi = 0; vi < sPoly.length; vi++) {
        const sp = transformPointMat4(finalWp, sPoly[vi]);
        const op = oPoly[vi];
        const fd = Math.hypot(sp[0] - op[0], sp[1] - op[1], sp[2] - op[2]);
        if (fd > maxFaceVertexDiff) maxFaceVertexDiff = fd;
      }
      const sn = unit3(transformDirMat4(finalWp, srcFaces[fi].normal ?? polygonNormal(sPoly)));
      const on = unit3(oFaces[fi].normal ?? polygonNormal(oPoly));
      const nd = Math.hypot(sn[0] - on[0], sn[1] - on[1], sn[2] - on[2]);
      if (nd > maxFaceNormalDiff) maxFaceNormalDiff = nd;
    }
  }
  if (maxVertexDiff > tol) {
    return { valid: false, reason: 'Oracle/Simulator vertex divergence: ' + maxVertexDiff, maxVertexDiff, maxFaceVertexDiff, maxFaceNormalDiff, maxAxisNormalDiff, oracleSolvedVerified: false };
  }
  if (maxFaceVertexDiff > tol) {
    return { valid: false, reason: 'Oracle/Simulator sticker-face divergence: ' + maxFaceVertexDiff, maxVertexDiff, maxFaceVertexDiff, maxFaceNormalDiff, maxAxisNormalDiff, oracleSolvedVerified: false };
  }
  for (let a = 0; a < oracle.axes.length; a++) {
    if (oracle.axes[a].enabled === false) continue;
    const sn = unit3(transformDirMat4(finalFp, oracle.spec.axes[a].normal));
    const on = unit3(oracle.axes[a].normal);
    const ad = Math.hypot(sn[0] - on[0], sn[1] - on[1], sn[2] - on[2]);
    if (ad > maxAxisNormalDiff) maxAxisNormalDiff = ad;
  }
  if (maxFaceNormalDiff > tol) {
    return { valid: false, reason: 'Oracle/Simulator face-normal divergence: ' + maxFaceNormalDiff, maxVertexDiff, maxFaceVertexDiff, maxFaceNormalDiff, maxAxisNormalDiff, oracleSolvedVerified: false };
  }
  if (maxAxisNormalDiff > tol) {
    return { valid: false, reason: 'Oracle/Simulator axis-normal divergence: ' + maxAxisNormalDiff, maxVertexDiff, maxFaceVertexDiff, maxFaceNormalDiff, maxAxisNormalDiff, oracleSolvedVerified: false };
  }
  const orcSolved = verifyOracleSolvedState(rawSpec, oracle, 1e-5);
  if (!orcSolved.valid) {
    return { valid: false, reason: 'DirectWorldOracle independent solved check failed: ' + orcSolved.mode, maxVertexDiff, maxFaceVertexDiff, maxFaceNormalDiff, maxAxisNormalDiff, oracleSolvedVerified: false };
  }
  if (!sim.isSolved()) {
    return { valid: false, reason: 'Simulator not solved after Oracle lockstep replay', maxVertexDiff, maxFaceVertexDiff, maxFaceNormalDiff, maxAxisNormalDiff, oracleSolvedVerified: false };
  }
  return { valid: true, reason: 'OK', maxVertexDiff, maxFaceVertexDiff, maxFaceNormalDiff, maxAxisNormalDiff, oracleSolvedVerified: true, oracleSolvedMode: orcSolved.mode };
}

function quantizePoint(v, scale = 400) {
  const q = x => {
    const r = Math.round(x * scale);
    return r === 0 ? 0 : r;
  };
  return q(v[0]) + ',' + q(v[1]) + ',' + q(v[2]);
}

export function partVisualGeomKey(part, pose) {
  const vts = part.vertices.map(v => quantizePoint(transformPointMat4(pose, v), 400)).sort().join(';');
  const fcs = [];
  for (const f of part.faces) {
    if (f.color < 0) continue;
    const wn = unit3(transformDirMat4(pose, f.normal ?? polygonNormal(f.polygon)));
    const pts = f.polygon.map(pt => quantizePoint(transformPointMat4(pose, pt), 400)).sort().join(';');
    fcs.push(f.color + ':' + quantizePoint(wn, 200) + ':' + pts);
  }
  fcs.sort();
  return vts + '||' + fcs.join('|');
}

export function detectEmpiricalRigidBlocks(spec) {
  const sim = createDynamicSimulator(spec);
  const P = sim.parts.length;
  const snaps = [];
  let seed = 0x51515151;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let t = 0; t < 200; t++) {
    const lms = sim.legalMoves().filter(m => Math.abs(wrapPi(m.angle)) > 1e-4);
    if (!lms.length) break;
    sim.turn(lms[Math.floor(rnd() * lms.length)], 1);
    if (t % 4 === 3) snaps.push(sim.getPartPoses());
  }
  const visited = new Uint8Array(P);
  const blocks = [];
  for (let i = 0; i < P; i++) {
    if (visited[i]) continue;
    visited[i] = 1;
    const blk = [i];
    for (let j = i + 1; j < P; j++) {
      if (visited[j]) continue;
      if (snaps.every(pp => maxMat4Diff(pp[i], pp[j]) < 1e-4)) {
        visited[j] = 1;
        blk.push(j);
      }
    }
    blocks.push(blk);
  }
  return blocks;
}

function runBlockListGauge(spec, baseSolver, pg, blocks, rawNorm, maxAttempts) {
  const P = spec.parts.length;
  const slotKeys = rawNorm.partPoses.map((pose, s) => partVisualGeomKey(spec.parts[s], pose));
  const blkCands = blocks.map(blk => {
    const valid = [];
    for (const mat of pg.grp) {
      const usedLocal = [];
      let ok = true;
      for (const u of blk) {
        const k = partVisualGeomKey(spec.parts[u], mat);
        let found = -1;
        if (slotKeys[u] === k && !usedLocal.includes(u)) found = u;
        else {
          for (let s = 0; s < P; s++) {
            if (slotKeys[s] === k && !usedLocal.includes(s)) { found = s; break; }
          }
        }
        if (found < 0) { ok = false; break; }
        usedLocal.push(found);
      }
      if (ok) valid.push({ mat, selfMatch: blk.every((u, idx) => usedLocal[idx] === u) });
    }
    valid.sort((a, b) => (b.selfMatch ? 1 : 0) - (a.selfMatch ? 1 : 0));
    return valid;
  });
  if (blkCands.some(c => c.length === 0)) return null;

  const order = Array.from({ length: blocks.length }, (_, bi) => bi).sort((a, b) => blkCands[a].length - blkCands[b].length);
  const usedSlot = new Uint8Array(P);
  const chosen = new Array(P);
  let attempts = 0;
  let solvedResult = null;

  function bt(idx) {
    if (solvedResult || attempts >= maxAttempts) return;
    if (idx === order.length) {
      attempts++;
      const candSnap = { framePose: rawNorm.framePose, partPoses: chosen.slice(), importedFromStickerCloud: true };
      const res = baseSolver.solve({ framePose: rawNorm.framePose, partPoses: chosen.slice() });
      if (!res.solved || !Array.isArray(res.moves)) return;
      const ver = verifyDynamicSolutionAndExactInverses(spec, rawNorm, res.moves);
      if (!ver.valid) return;
      const orc = verifyWithDirectWorldOracle(spec, rawNorm, res.moves);
      if (!orc.valid) return;
      solvedResult = {
        solved: true,
        moves: res.moves,
        exactInverses: ver.exactInverses,
        canonicalSnapshot: candSnap,
        strategy: res.strategy ?? 'v3-finite-pose',
        method: (res.method ?? 'v3-finite-pose') + '+sticker-gauge',
        oracleMaxVertexDiff: orc.maxVertexDiff,
        oracleMaxFaceVertexDiff: orc.maxFaceVertexDiff,
        oracleMaxFaceNormalDiff: orc.maxFaceNormalDiff,
        oracleMaxAxisNormalDiff: orc.maxAxisNormalDiff,
      };
      return;
    }
    const bi = order[idx];
    const blk = blocks[bi];
    for (const cand of blkCands[bi]) {
      const picked = [];
      let ok = true;
      for (const u of blk) {
        const k = partVisualGeomKey(spec.parts[u], cand.mat);
        let found = -1;
        if (!usedSlot[u] && slotKeys[u] === k && !picked.includes(u)) found = u;
        else {
          for (let s = 0; s < P; s++) {
            if (!usedSlot[s] && slotKeys[s] === k && !picked.includes(s)) { found = s; break; }
          }
        }
        if (found < 0) { ok = false; break; }
        picked.push(found);
      }
      if (!ok) continue;
      for (const s of picked) usedSlot[s] = 1;
      for (const u of blk) chosen[u] = cand.mat;
      bt(idx + 1);
      for (const s of picked) usedSlot[s] = 0;
      if (solvedResult || attempts >= maxAttempts) return;
    }
  }
  bt(0);
  return solvedResult;
}

export function solveFinitePoseWithStickerGauge(spec, baseSolver, pg, blocks, rawNorm, maxAttempts = 512) {
  if (!rawNorm.importedFromStickerCloud || !pg) return null;
  const coupledRes = runBlockListGauge(spec, baseSolver, pg, blocks, rawNorm, maxAttempts);
  if (coupledRes) return coupledRes;
  const singletons = Array.from({ length: spec.parts.length }, (_, u) => [u]);
  if (blocks.length < singletons.length) {
    return runBlockListGauge(spec, baseSolver, pg, singletons, rawNorm, maxAttempts);
  }
  return null;
}
