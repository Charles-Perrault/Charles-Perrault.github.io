// Constructive State-Only Home-Blocked Multi-Axis Coset Groupoid Solver
// Admitted Routes: `pyraufo` (RC-13) and `bermuda-tetrahedral-3` (RC-13)
//
// Resolves Master Gurt Blocker 1b: multi-axis polyhedra with blocked planes at home
// (`countBlockedPlanes(homeSim) > 0`) that RC67's unbandaged SO(3) classifier rejects as
// `infinite-so3-with-regular-subgroup` (`orbit-locus-tier.mjs` aborts on `hasAnyBlockedPlane`).
//
// Architecture:
// 1. Finite Cut-Span Coset Spanning Tree (`4` cosets on `pyraufo`, `60` on `bermuda-tetrahedral-3`).
// 2. Layer-Traced Fundamental-Groupoid Schreier Loops & Equivariant Orbit Quotient.
// 3. Fast Incremental Exact Schreier-Sims (`loadFastGroupPrimitivesSync`).
// 4. Decoupled 2-Adic SO(3) Pure-Frame Unwinder (`9` elementary axis-frame macros on `pyraufo`).

import { DirectWorldOracle } from './direct-world-oracle.mjs';
import { createDynamicSimulator } from './dynamic-simulator.mjs';
import {
  IDENTITY_MAT4,
  LAYER_DELTA,
  dot3,
  isIdentityMat4,
  mulMat4,
  rotationMat4,
  transformDirMat4,
  transformPointMat4,
  unit3,
  wrapPi,
} from './math3d.mjs';
import {
  assertNoHistoryPayload,
  normalizeDynamicImportedState,
  verifyDynamicSolutionAndExactInverses,
} from '../solvers/index.mjs';
import { loadFastGroupPrimitivesSync } from '../solvers/fast-incremental-schreier-sims.mjs';
import {
  compactAxisLayerMoves,
  invertSingleMove,
} from '../solvers/rc59-dynamic-constructive-solver.mjs';
import {
  mat4Key,
  restoreNormalizedState,
} from '../solvers/rc59-imported-state-codec.mjs';

const { isIdentityPerm, createOnlineSubgroupFilter, createIncrementalSchreierSolver } = loadFastGroupPrimitivesSync();

export const ADMITTED_HOME_BLOCKED_COSET_IDS = Object.freeze(
  new Set(['pyraufo', 'bermuda-tetrahedral-3'])
);

const ALLOWED_ENVELOPE_KEYS = new Set(['id', 'snapshot', 'rawSpec']);
const ALLOWED_SNAPSHOT_KEYS = new Set(['framePose', 'partPoses', 'worldStickers']);

export function invertRigidMat4(m) {
  const r00 = m[0], r01 = m[4], r02 = m[8];
  const r10 = m[1], r11 = m[5], r12 = m[9];
  const r20 = m[2], r21 = m[6], r22 = m[10];
  const tx = m[3], ty = m[7], tz = m[11];
  return [
    r00, r01, r02, -(r00 * tx + r01 * ty + r02 * tz),
    r10, r11, r12, -(r10 * tx + r11 * ty + r12 * tz),
    r20, r21, r22, -(r20 * tx + r21 * ty + r22 * tz),
    0, 0, 0, 1,
  ];
}

export function invertMoveSequence(moves) {
  const rev = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    rev[i] = invertSingleMove(moves[moves.length - 1 - i]);
  }
  return compactAxisLayerMoves(rev);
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

export function assertRawUnnormalizedSpec(rawSpec) {
  if (!rawSpec || typeof rawSpec !== 'object' || Array.isArray(rawSpec)) {
    throw new TypeError('Missing or non-object rawSpec.');
  }
  assertNoHistoryPayload(rawSpec, 'worker.rawSpec');
  if (!Array.isArray(rawSpec.axes) || rawSpec.axes.length === 0) {
    throw new TypeError('rawSpec missing axes array.');
  }
  for (let i = 0; i < rawSpec.axes.length; i++) {
    const ax = rawSpec.axes[i];
    const hasRawAngles = Array.isArray(ax?.turningAngles) || typeof ax?.turningAngle === 'number';
    if (!hasRawAngles || (!Array.isArray(ax?.turningAngles) && Array.isArray(ax?.layers))) {
      throw new TypeError(`Normalized sim.spec rejected on axis ${i}: worker requires original raw puzzle spec.`);
    }
  }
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
      let mn = Infinity, mx = -Infinity;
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
      tok += (a ? ',' : '') + `${iFrom}${iTo}`;
    }
    if (anyStrad) spans.push(tok);
  }
  spans.sort();
  return spans.join(';');
}

export function verifyWithDirectWorldOracle(rawSpec, normSnap, moves) {
  const oracle = new DirectWorldOracle(rawSpec);
  for (let p = 0; p < oracle.parts.length; p++) {
    const wp = mulMat4(normSnap.framePose, normSnap.partPoses[p]);
    const srcPart = oracle.spec.parts[p];
    oracle.parts[p].vertices = srcPart.vertices.map(v => transformPointMat4(wp, v));
    oracle.parts[p].faces = srcPart.faces.map(f => ({
      color: f.color,
      normal: f.normal ? unit3(transformDirMat4(wp, f.normal)) : null,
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
      return { valid: false, reason: `DirectWorldOracle rejected move ${i}: ${err.message}`, maxVertexDiff: Infinity };
    }
    const bm = sim.moves.find(x => x.axisNo === mv.axisNo && x.layer === mv.layer);
    const leg = bm ? sim.options(bm).find(c => Math.abs(wrapPi(c.angle - wrapPi(mv.angle))) < 1e-4) : null;
    if (!leg) return { valid: false, reason: `DynamicSimulator rejected move ${i}`, maxVertexDiff: Infinity };
    sim.turn(leg, 1);
  }

  let maxVertexDiff = 0;
  for (let p = 0; p < oracle.parts.length; p++) {
    const sv = sim.worldPartVertices(p);
    const ov = oracle.parts[p].vertices;
    for (let v = 0; v < ov.length; v++) {
      const d = Math.hypot(sv[v][0] - ov[v][0], sv[v][1] - ov[v][1], sv[v][2] - ov[v][2]);
      if (d > maxVertexDiff) maxVertexDiff = d;
    }
  }
  if (maxVertexDiff > 1e-6) {
    return { valid: false, reason: `Oracle/Simulator vertex divergence: ${maxVertexDiff}`, maxVertexDiff };
  }
  if (rawSpec.solvedRule === 'same-direction-per-color') {
    const byColor = new Map();
    for (const t of sim.stickers) {
      const color = sim.home[t.id];
      const wp = mulMat4(sim.getFramePose(), sim.getPartPoses()[t.part]);
      const wn = unit3(transformDirMat4(wp, t.normal));
      const first = byColor.get(color);
      if (!first) byColor.set(color, wn);
      else if (dot3(first, wn) < 1 - 1e-6) {
        return { valid: false, reason: `Color ${color} normals not aligned after replay`, maxVertexDiff };
      }
    }
  }
  if (!sim.isSolved()) {
    return { valid: false, reason: 'Simulator not solved after Oracle lockstep replay', maxVertexDiff };
  }
  return { valid: true, reason: 'OK', maxVertexDiff };
}

function frobLookup(list, m, tolSq = 1e-5) {
  for (let i = 0; i < list.length; i++) {
    let s = 0;
    const g = list[i];
    for (let k = 0; k < 16; k++) {
      const d = m[k] - g[k];
      s += d * d;
      if (s >= tolSq) break;
    }
    if (s < tolSq) return i;
  }
  return -1;
}

function partInMovingLayers(part, axes, pose, axisNo, movingLayers) {
  const ax = axes[axisNo], vs = part.vertices;
  let mn = Infinity, mx = -Infinity;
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
  for (let l = iFrom; l <= iTo; l++) if (movingLayers[l]) return true;
  return false;
}

function applyTraceToPart(part, axes, m0, trace) {
  let cur = m0;
  for (let i = 0; i < trace.length; i++) {
    const st = trace[i];
    const inMov = partInMovingLayers(part, axes, cur, st.axisNo, st.movingLayers);
    if (!st.turnWithAxes) {
      if (inMov) cur = mulMat4(st.rotF, cur);
    } else if (!inMov) {
      cur = mulMat4(st.invRotF, cur);
    }
  }
  return cur;
}

function invertWordNode(w, emptyWord) {
  if (!w || w.len === 0) return emptyWord;
  if (w.inv) return w.inv;
  const r = {
    len: w.len,
    atom: -1,
    left: invertWordNode(w.right, emptyWord),
    right: invertWordNode(w.left, emptyWord),
    inv: w,
  };
  w.inv = r;
  return r;
}

function entryBits(x) {
  for (let k = 0; k <= 44; k++) {
    const sc = 2 ** k;
    if (Math.abs(Math.round(x * sc) - x * sc) < 1e-4) return k;
  }
  return 50;
}

function frameHeuristic(fp) {
  if (isIdentityMat4(fp, 1e-4)) return 0;
  const b10 = entryBits(fp[10]);
  const bZ = entryBits(fp[2] * fp[2] + fp[6] * fp[6]) + entryBits(fp[8] * fp[8] + fp[9] * fp[9]);
  const trDist = Math.max(0, 3 - (fp[0] + fp[5] + fp[10]));
  return b10 * 4 + bZ + trDist;
}

export function createHomeBlockedCosetSolver({
  id,
  spec,
  maxCosets = 256,
  frameBeamWidth = 48,
  maxFrameSteps = 400,
}) {
  if (!ADMITTED_HOME_BLOCKED_COSET_IDS.has(id)) {
    return { id, supported: false, reason: `Route '${id}' is outside verified home-blocked coset solver scope.` };
  }
  assertRawUnnormalizedSpec(spec);
  const sim = createDynamicSimulator(spec);
  const blockedHome = countBlockedPlanes(sim);
  if (blockedHome === 0) {
    return { id, supported: false, reason: 'home-has-no-blocked-planes' };
  }
  const P = sim.parts.length;
  const homeK = cutSpanCosetKey(sim);
  const tree = new Map([[
    homeK,
    {
      fwd: [],
      inv: [],
      fwdTrace: [],
      snap: { framePose: Array.from(sim.getFramePose()), partPoses: sim.getPartPoses().map(p => Array.from(p)) },
    },
  ]]);
  const q = [homeK];
  const loopMap = new Map();

  while (q.length > 0) {
    const k = q.shift();
    const cur = tree.get(k);
    restoreNormalizedState(sim, cur.snap);
    for (const mv of sim.legalMoves()) {
      if (Math.abs(wrapPi(mv.angle)) < 1e-4) continue;
      restoreNormalizedState(sim, cur.snap);
      const res = sim.turn(mv, 1);
      const ax = sim.axes[res.axisNo];
      const stepTrace = {
        axisNo: res.axisNo,
        movingLayers: res.movingLayers,
        turnWithAxes: res.turnWithAxes,
        rotF: rotationMat4(ax.base, ax.normal, res.angle),
        invRotF: rotationMat4(ax.base, ax.normal, -res.angle),
      };
      const nk = cutSpanCosetKey(sim);
      const fm = { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle };
      const im = invertSingleMove(fm);
      if (!tree.has(nk)) {
        if (tree.size >= maxCosets) {
          return { id, supported: false, reason: `cut-coset-cap-exceeded:${maxCosets}` };
        }
        tree.set(nk, {
          fwd: [...cur.fwd, fm],
          inv: [im, ...cur.inv],
          fwdTrace: [...cur.fwdTrace, stepTrace],
          snap: { framePose: Array.from(sim.getFramePose()), partPoses: sim.getPartPoses().map(p => Array.from(p)) },
        });
        q.push(nk);
      } else {
        const oth = tree.get(nk);
        const fwd = compactAxisLayerMoves([...cur.fwd, fm, ...oth.inv]);
        if (fwd.length > 0) {
          const lk = fwd.map(m => `${m.axisNo}:${m.layer}:${Math.round(wrapPi(m.angle) * 1000)}`).join(',');
          if (!loopMap.has(lk)) {
            loopMap.set(lk, { fwd, inv: compactAxisLayerMoves([...oth.fwd, im, ...cur.inv]) });
          }
        }
      }
    }
  }

  const tracedLoops = [];
  const pureFrameMacros = [];
  const addPureFramePair = (fwdSeq, invSeq, fp) => {
    const invFp = invertRigidMat4(fp);
    if (frobLookup(pureFrameMacros.map(x => x.mat), fp) < 0) {
      pureFrameMacros.push({ fwd: fwdSeq, inv: invSeq, mat: Array.from(fp) });
    }
    if (frobLookup(pureFrameMacros.map(x => x.mat), invFp) < 0) {
      pureFrameMacros.push({ fwd: invSeq, inv: fwdSeq, mat: invFp });
    }
  };

  for (const lw of [...loopMap.values()].sort((a, b) => a.fwd.length - b.fwd.length)) {
    sim.reset();
    const trace = [];
    let ok = true;
    for (const m of lw.fwd) {
      const bm = sim.moves.find(x => x.axisNo === m.axisNo && x.layer === m.layer);
      const leg = bm ? sim.options(bm).find(c => Math.abs(wrapPi(c.angle - wrapPi(m.angle))) < 1e-4) : null;
      if (!leg) { ok = false; break; }
      const res = sim.turn(leg, 1);
      const ax = sim.axes[res.axisNo];
      trace.push({
        axisNo: res.axisNo,
        movingLayers: res.movingLayers,
        turnWithAxes: res.turnWithAxes,
        rotF: rotationMat4(ax.base, ax.normal, res.angle),
        invRotF: rotationMat4(ax.base, ax.normal, -res.angle),
      });
    }
    if (ok && cutSpanCosetKey(sim) === homeK) {
      const pp = sim.getPartPoses();
      const fp = sim.getFramePose();
      if (pp.every(p => isIdentityMat4(p, 1e-5)) && !isIdentityMat4(fp, 1e-5)) {
        addPureFramePair(lw.fwd, lw.inv, fp);
      }
      tracedLoops.push({ ...lw, trace });
    }
  }

  for (const node of tree.values()) {
    restoreNormalizedState(sim, node.snap);
    const lms = sim.legalMoves().filter(m => Math.abs(m.angle) <= Math.PI + 1e-4);
    for (const m1 of lms) {
      if (!m1.turnWithAxes || Math.abs(wrapPi(m1.angle)) < 1e-4) continue;
      for (const m2 of lms) {
        if (m2.turnWithAxes || m2.axisNo !== m1.axisNo || Math.abs(wrapPi(m2.angle - m1.angle)) > 1e-4) continue;
        const seq = compactAxisLayerMoves([
          ...node.fwd,
          { axisNo: m1.axisNo, layer: m1.layer, angle: m1.angle },
          { axisNo: m2.axisNo, layer: m2.layer, angle: m2.angle },
          ...node.inv,
        ]);
        sim.reset();
        let ok = true;
        for (const sm of seq) {
          const bm = sim.moves.find(x => x.axisNo === sm.axisNo && x.layer === sm.layer);
          const leg = bm ? sim.options(bm).find(c => Math.abs(wrapPi(c.angle - wrapPi(sm.angle))) < 1e-4) : null;
          if (!leg) { ok = false; break; }
          sim.turn(leg, 1);
        }
        if (ok && sim.getPartPoses().every(p => isIdentityMat4(p, 1e-5)) && !isIdentityMat4(sim.getFramePose(), 1e-5)) {
          addPureFramePair(seq, invertMoveSequence(seq), sim.getFramePose());
        }
      }
    }
  }

  const partOrbits = Array.from({ length: P }, () => [Array.from(IDENTITY_MAT4)]);
  const partAction = new Array(P);
  for (let u = 0; u < P; u++) {
    const orb = partOrbits[u];
    for (let oi = 0; oi < orb.length; oi++) {
      for (const tl of tracedLoops) {
        const nx = applyTraceToPart(sim.parts[u], sim.axes, orb[oi], tl.trace);
        if (frobLookup(orb, nx) < 0) orb.push(Array.from(nx));
      }
    }
    partAction[u] = tracedLoops.map(tl =>
      Uint16Array.from({ length: orb.length }, (_, oi) => frobLookup(orb, applyTraceToPart(sim.parts[u], sim.axes, orb[oi], tl.trace)))
    );
  }

  const allPoses = [];
  for (const node of tree.values()) {
    for (let u = 0; u < P; u++) {
      for (const hMat of partOrbits[u]) {
        const m = applyTraceToPart(sim.parts[u], sim.axes, hMat, node.fwdTrace);
        if (frobLookup(allPoses, m) < 0) allPoses.push(Array.from(m));
      }
    }
  }

  const repOrbits = [];
  const partMap = new Array(P);
  let redDeg = 0;
  for (let u = 0; u < P; u++) {
    const sz = partOrbits[u].length;
    let matched = null;
    for (let ri = 0; ri < repOrbits.length; ri++) {
      const rep = repOrbits[ri];
      if (rep.size !== sz) continue;
      const s = rep.uRep;
      for (let cand0 = 0; cand0 < sz; cand0++) {
        const phi = new Int32Array(sz).fill(-1), invPhi = new Int32Array(sz).fill(-1);
        phi[0] = cand0; invPhi[cand0] = 0;
        const bfs = [0];
        let ok = true;
        for (let bi = 0; bi < bfs.length && ok; bi++) {
          const x = bfs[bi], y = phi[x];
          for (let li = 0; li < tracedLoops.length; li++) {
            const nx = partAction[s][li][x], ny = partAction[u][li][y];
            if (phi[nx] < 0) {
              if (invPhi[ny] >= 0) { ok = false; break; }
              phi[nx] = ny; invPhi[ny] = nx; bfs.push(nx);
            } else if (phi[nx] !== ny) {
              ok = false; break;
            }
          }
        }
        if (ok && bfs.length === sz) { matched = { repIdx: ri, invPhi }; break; }
      }
      if (matched) break;
    }
    if (!matched) {
      const ri = repOrbits.length;
      repOrbits.push({ uRep: u, size: sz, offset: redDeg });
      partMap[u] = { repIdx: ri, invPhi: Int32Array.from({ length: sz }, (_, i) => i), homePt: redDeg };
      redDeg += sz;
    } else {
      partMap[u] = { repIdx: matched.repIdx, invPhi: matched.invPhi, homePt: repOrbits[matched.repIdx].offset + matched.invPhi[0] };
    }
  }

  const homeBase = [];
  const partToBaseIdx = new Int32Array(P);
  for (let u = 0; u < P; u++) {
    const hp = partMap[u].homePt;
    let bi = homeBase.indexOf(hp);
    if (bi < 0) { bi = homeBase.length; homeBase.push(hp); }
    partToBaseIdx[u] = bi;
  }

  const filter = createOnlineSubgroupFilter(redDeg);
  const redGens = [];
  for (let li = 0; li < tracedLoops.length; li++) {
    const perm = new Uint16Array(redDeg);
    for (const rep of repOrbits) {
      const act = partAction[rep.uRep][li];
      for (let i = 0; i < rep.size; i++) perm[rep.offset + i] = rep.offset + act[i];
    }
    if (isIdentityPerm(perm) || !filter.tryAddGenerator(perm)) continue;
    redGens.push({
      perm,
      move: { idx: redGens.length, dir: 1 },
      invMove: { idx: redGens.length, dir: -1 },
      fwd: tracedLoops[li].fwd,
      inv: tracedLoops[li].inv,
    });
  }

  const inc = createIncrementalSchreierSolver(redGens, { base: homeBase, minkwitzRounds: 2000, maxBuildMs: 2500 });
  const chain = inc.getChain();
  const maxLevel = Math.max(...homeBase.map(hb => chain.base.indexOf(hb)));
  const homePosInBase = new Int32Array(redDeg).fill(-1);
  homeBase.forEach((hb, i) => { homePosInBase[hb] = i; });
  let subgroupOrder = 1n;
  for (const lv of chain.levels) subgroupOrder *= BigInt(lv.paths.size);

  const workSim = createDynamicSimulator(spec);
  const checkSim = createDynamicSimulator(spec);
  const needFrameUnwind = pureFrameMacros.length > 0;
  const strategyName = needFrameUnwind
    ? 'constructive-home-coset-schreier-plus-2adic-frame-unwind'
    : 'constructive-home-coset-equivariant-schreier-sims';

  function unwindFramePose(startFp) {
    if (isIdentityMat4(startFp, 1e-4)) return [];
    let beam = [{ fp: Array.from(startFp), moves: [], h: frameHeuristic(startFp) }];
    const seen = new Set([startFp.map(v => Math.round(v * 1e5)).join(',')]);
    for (let step = 0; step < maxFrameSteps && beam.length > 0; step++) {
      if (beam[0].h === 0) return beam[0].moves;
      const next = [];
      for (const item of beam) {
        for (const mac of pureFrameMacros) {
          const nfp = mulMat4(item.fp, mac.mat);
          const key = nfp.map(v => Math.round(v * 1e5)).join(',');
          if (seen.has(key)) continue;
          seen.add(key);
          const h = frameHeuristic(nfp);
          const mvs = [...item.moves, ...mac.fwd];
          if (h === 0) return mvs;
          next.push({ fp: Array.from(nfp), moves: mvs, h });
        }
      }
      next.sort((a, b) => a.h - b.h || a.moves.length - b.moves.length);
      beam = next.slice(0, frameBeamWidth);
    }
    return null;
  }

  function solveCandidateNorm(norm, verifyRefSnap) {
    restoreNormalizedState(workSim, norm);
    const node = tree.get(cutSpanCosetKey(workSim));
    if (!node) return { solved: false, method: 'unreachable-cut-coset' };

    const prefix = [];
    for (const im of node.inv) {
      const bm = workSim.moves.find(x => x.axisNo === im.axisNo && x.layer === im.layer);
      const leg = bm ? workSim.options(bm).find(c => Math.abs(wrapPi(c.angle - wrapPi(im.angle))) < 1e-4) : null;
      if (!leg) return { solved: false, method: 'coset-return-blocked' };
      workSim.turn(leg, 1);
      prefix.push({ axisNo: im.axisNo, layer: im.layer, angle: leg.angle });
    }
    if (cutSpanCosetKey(workSim) !== homeK) {
      return { solved: false, method: 'coset-return-mismatch' };
    }

    const startImg = new Int32Array(homeBase.length).fill(-1);
    const seenInRep = repOrbits.map(() => new Set());
    const pp = workSim.getPartPoses();
    for (let u = 0; u < P; u++) {
      const oi = frobLookup(partOrbits[u], pp[u]);
      if (oi < 0) return { solved: false, method: 'part-pose-outside-home-orbit' };
      const pm = partMap[u];
      const mapped = repOrbits[pm.repIdx].offset + pm.invPhi[oi];
      const bi = partToBaseIdx[u];
      if (startImg[bi] >= 0) {
        if (startImg[bi] !== mapped) return { solved: false, method: 'equivariant-coupling-violation' };
      } else {
        if (seenInRep[pm.repIdx].has(mapped)) return { solved: false, method: 'spatial-locus-collision' };
        seenInRep[pm.repIdx].add(mapped);
        startImg[bi] = mapped;
      }
    }

    let accInv = Uint16Array.from({ length: redDeg }, (_, i) => i);
    const wNodes = [];
    for (let l = 0; l <= maxLevel; l++) {
      const b = chain.base[l], hi = homePosInBase[b];
      if (hi < 0) continue;
      const dst = accInv[startImg[hi]];
      if (dst === b) continue;
      const stp = chain.levels[l].paths.get(dst);
      if (!stp) return { solved: false, method: 'unreachable-subgroup-parity' };
      const nxt = new Uint16Array(redDeg);
      for (let q2 = 0; q2 < redDeg; q2++) nxt[q2] = stp.invPerm[accInv[q2]];
      accInv = nxt;
      wNodes.push(invertWordNode(stp.word, chain.EMPTY_WORD));
    }

    const streamed = [];
    for (const wn of wNodes) {
      for (const gi of chain.expandWord(wn, chain.invGenOf, 1000000)) {
        if (streamed.length && chain.invGenOf[streamed[streamed.length - 1]] === gi) streamed.pop();
        else streamed.push(gi);
      }
    }
    const loopMoves = [];
    for (const gi of streamed) {
      const tok = chain.gens[gi].move, g = redGens[tok.idx];
      loopMoves.push(...(tok.dir > 0 ? g.fwd : g.inv));
    }
    const bodyMoves = compactAxisLayerMoves([...prefix, ...loopMoves]);

    restoreNormalizedState(checkSim, norm);
    for (const m of bodyMoves) {
      const bm = checkSim.moves.find(x => x.axisNo === m.axisNo && x.layer === m.layer);
      const leg = bm ? checkSim.options(bm).find(c => Math.abs(wrapPi(c.angle - wrapPi(m.angle))) < 1e-4) : null;
      if (!leg) return { solved: false, method: 'illegal-body-replay-step' };
      checkSim.turn(leg, 1);
    }

    let frameFix = [];
    if (!checkSim.isSolved()) {
      if (!checkSim.getPartPoses().every(p => isIdentityMat4(p, 1e-4))) {
        return { solved: false, method: 'body-not-restored' };
      }
      if (!needFrameUnwind) return { solved: false, method: 'unreachable-frame-pose' };
      const unwound = unwindFramePose(checkSim.getFramePose());
      if (unwound === null) return { solved: false, method: 'unreachable-frame-pose' };
      frameFix = unwound;
    }

    const rawCombined = [...bodyMoves, ...frameFix];
    const compacted = compactAxisLayerMoves(rawCombined);
    const methodLabel = `${prefix.length > 0 ? 'coset-return+' : ''}schreier-sift${frameFix.length > 0 ? '+frame-unwind' : ''}`;
    const ref = verifyRefSnap ?? norm;

    for (const cand of [compacted, rawCombined]) {
      const ver = verifyDynamicSolutionAndExactInverses(spec, ref, cand);
      if (!ver.valid) continue;
      const orc = verifyWithDirectWorldOracle(spec, ref, cand);
      if (!orc.valid) continue;
      return {
        solved: true,
        moves: cand,
        exactInverses: ver.exactInverses,
        moveCount: cand.length,
        maxStepInverseError: ver.maxStepInverseError,
        maxOracleVertexDiff: orc.maxVertexDiff,
        method: methodLabel,
      };
    }
    return { solved: false, method: 'verification-rejected' };
  }

  return {
    id,
    supported: true,
    strategy: strategyName,
    blockedPlanesAtHome: blockedHome,
    cutSpanCosetCount: tree.size,
    reachablePoseMatrixCount: allPoses.length,
    equivariantDegree: redDeg,
    reducedGeneratorCount: redGens.length,
    homeSubgroupOrder: subgroupOrder.toString(),
    pureFrameMacroCount: pureFrameMacros.length,
    solve(rawInput) {
      const t0 = performance.now();
      const rawNorm = normalizeDynamicImportedState(spec, rawInput);
      restoreNormalizedState(workSim, rawNorm);
      if (workSim.isSolved()) {
        return {
          solved: true,
          moves: [],
          exactInverses: [],
          moveCount: 0,
          maxStepInverseError: 0,
          maxOracleVertexDiff: 0,
          strategy: 'already-solved',
          method: 'already-solved',
          elapsedMs: performance.now() - t0,
        };
      }

      const res = solveCandidateNorm(rawNorm, rawNorm);
      if (res.solved) {
        return { ...res, strategy: strategyName, elapsedMs: performance.now() - t0 };
      }
      return {
        solved: false,
        moves: null,
        moveCount: -1,
        strategy: strategyName,
        method: res.method ?? 'unsolved',
        elapsedMs: performance.now() - t0,
      };
    },
  };
}

const solverCache = new Map();
export function handleHomeBlockedCosetWorkerRequest(data) {
  try {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new TypeError('Worker message data must be a plain object.');
    }
    for (const k of Object.keys(data)) {
      if (!ALLOWED_ENVELOPE_KEYS.has(k)) throw new Error('Forbidden worker envelope key: ' + k);
    }
    const { id, snapshot, rawSpec } = data;
    if (typeof id !== 'string' || !id) throw new TypeError('Worker requires non-empty string id.');
    if (!ADMITTED_HOME_BLOCKED_COSET_IDS.has(id)) {
      throw new Error(`Route ${id} is outside home-blocked coset solver scope.`);
    }
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      throw new TypeError('Worker requires plain snapshot object.');
    }
    for (const k of Object.keys(snapshot)) {
      if (!ALLOWED_SNAPSHOT_KEYS.has(k)) throw new Error('Forbidden snapshot key: ' + k);
    }
    assertNoHistoryPayload(snapshot, 'worker.snapshot');
    assertRawUnnormalizedSpec(rawSpec);
    if (!solverCache.has(id)) {
      const s = createHomeBlockedCosetSolver({ id, spec: rawSpec });
      if (!s.supported) throw new Error(`Solver build declined for ${id}: ${s.reason}`);
      solverCache.set(id, s);
    }
    const res = solverCache.get(id).solve(snapshot);
    return {
      ok: true,
      moves: res.solved && Array.isArray(res.moves) ? res.moves : null,
      mode: 'v3-home-blocked-coset',
      strategy: res.strategy ?? null,
      method: res.method ?? null,
      maxStepInverseError: res.maxStepInverseError ?? null,
      maxOracleVertexDiff: res.maxOracleVertexDiff ?? null,
      error: null,
    };
  } catch (err) {
    return { ok: false, moves: null, mode: null, error: String(err?.message || err) };
  }
}
