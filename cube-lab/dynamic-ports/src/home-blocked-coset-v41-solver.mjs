// Constructive Coset Groupoid V41 State-Only Solver (Browser-Relative Import Header Adaptation)

import {
  auditWorldStickersGaugeAccuracy,
  canonicalizeSameAxisRuns,
  computeWorldStickerScale,
  countBlockedPlanes,
  cutSpanCosetKey,
  findLegalMove,
  invertMoveSequence,
  invertRigidMat4,
  isFramePoseCompatibleWithAxes,
  partStickerOnlyKey,
  partVisualGeomKey,
  shapeCosetKey,
  specHasMovingFrameAxes,
  verifyWithDirectWorldOracle,
  verifyWorldStickersMultisetMatch,
} from './oracle-and-gauge.mjs';
import {
  V4_PRESERVED_COSET_IDS,
  V5_PRESERVED_NEW_COSET_IDS,
  V6_FINITE_POSE_COSET_IDS,
  V6_PRESERVED_NEW_HOME_BLOCKED_IDS,
  V7_CORNER_EDGE_POLYHEDRAL_IDS,
  V8_OTHER_SHAPES_POLYHEDRAL_IDS,
  V9_GEARS_CIRCLES_IDS,
  V10_EXTRAS_IDS,
  V11_CUBE_VARIANTS_IDS,
  V12_BLOCKED_SHIFTING_IDS,
  V13_CORNER_EDGE_TURNING_IDS,
  V14_CUBIC_BLOCKED_SHIFTING_IDS,
  V15_CUBIC_CORNER_EDGE_IDS,
  V16_ISOTROPIC_CUBIC_IDS,
  V17_ISOTROPIC_CUBIC_IDS,
  V18_DISJOINT_EXPANSION_IDS,
  V19_DISJOINT_EXPANSION_IDS,
  V20_DISJOINT_EXPANSION_IDS,
  V21_DISJOINT_EXPANSION_IDS,
  V22_DISJOINT_EXPANSION_IDS,
  V23_DISJOINT_EXPANSION_IDS,
  V24_DISJOINT_EXPANSION_IDS,
  V25_DISJOINT_EXPANSION_IDS,
  V26_DISJOINT_EXPANSION_IDS,
  V27_DISJOINT_EXPANSION_IDS,
  V28_DISJOINT_EXPANSION_IDS,
  V29_DISJOINT_EXPANSION_IDS,
  V30_DISJOINT_EXPANSION_IDS,
  V31_DISJOINT_EXPANSION_IDS,
  V32_DISJOINT_EXPANSION_IDS,
  V33_DISJOINT_EXPANSION_IDS,
  V34_DISJOINT_EXPANSION_IDS,
  V35_DISJOINT_EXPANSION_IDS,
  V36_DISJOINT_EXPANSION_IDS,
  V37_DISJOINT_EXPANSION_IDS,
  V38_DISJOINT_EXPANSION_IDS,
  V39_DISJOINT_EXPANSION_IDS,
  V40_DISJOINT_EXPANSION_IDS,
  V41_ALL_COSET_GROUPOID_IDS,
  V41_DISJOINT_EXPANSION_IDS,
  V41_SHAPE_GROUPOID_COSET_IDS,
  assertNoHistoryPayload,
  assertRawUnnormalizedSpec,
} from './v41-solver-scope.mjs';
import { createDynamicSimulator } from './dynamic-simulator.mjs';
import {
  IDENTITY_MAT4,
  LAYER_DELTA,
  isIdentityMat4,
  mulMat4,
  polygonNormal,
  rotationMat4,
  transformDirMat4,
  transformPointMat4,
  unit3,
  wrapPi,
} from './math3d.mjs';
import { normalizeDynamicImportedState, verifyDynamicSolutionAndExactInverses } from '../solvers/index.mjs';
import { loadFastGroupPrimitivesSync } from '../solvers/fast-incremental-schreier-sims.mjs';
import { compactAxisLayerMoves, invertSingleMove } from '../solvers/rc59-dynamic-constructive-solver.mjs';
import {
  closeFinitePoseGroup,
  quantVec,
  restoreNormalizedState,
  worldPolygonKey,
} from '../solvers/rc59-imported-state-codec.mjs';

const { composePerm, invertPerm, isIdentityPerm, createOnlineSubgroupFilter, createIncrementalSchreierSolver } = loadFastGroupPrimitivesSync();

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
  const ax = axes[axisNo];
  let mn = Infinity;
  let mx = -Infinity;
  for (const v of part.vertices) {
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
  for (let l = iFrom; l <= iTo; l++) {
    if (movingLayers[l]) return true;
  }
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

function relaxLevelDijkstra(lv, composePerm, invertPerm, joinWords) {
  if (lv.orbitPts.length <= 1 || lv.gens.length === 0) return;
  lv.gens.sort((a, b) => a.word.len - b.word.len);
  const costOf = new Map(), edgeOf = new Map();
  for (const pt of lv.orbitPts) costOf.set(pt, lv.paths.get(pt).word.len);
  const front = new Set(lv.orbitPts), impOrd = [];
  while (front.size > 0) {
    let cur = -1, best = Infinity;
    for (const pt of front) { const c = costOf.get(pt); if (c < best) { best = c; cur = pt; } }
    front.delete(cur);
    if (edgeOf.has(cur)) impOrd.push(cur);
    for (const g of lv.gens) {
      const nxt = g.perm[cur], nc = best + g.word.len;
      if (nc < (costOf.get(nxt) ?? Infinity)) { costOf.set(nxt, nc); edgeOf.set(nxt, { from: cur, gen: g }); front.add(nxt); }
    }
  }
  for (const nxt of impOrd) {
    const { from, gen } = edgeOf.get(nxt);
    const pe = lv.paths.get(from);
    const mp = composePerm(pe.perm, gen.perm);
    lv.paths.set(nxt, { perm: mp, invPerm: invertPerm(mp), word: joinWords(pe.word, gen.word) });
  }
}

function tightenDeepStabilizerChain(chain, degree, budgetMs = 240, minMaxWord = 32, enableConjProducts = false, sortPoolByLen = false, enableInvConjProducts = false) {
  const { base, levels, gens, invGenOf, EMPTY_WORD, joinWords } = chain;
  const B = base.length;
  if (B === 0 || gens.length < 2) return;
  let maxWord = 0;
  for (const lv of levels) for (const ent of lv.paths.values()) if (ent.word.len > maxWord) maxWord = ent.word.len;
  if (maxWord <= minMaxWord) return;
  const identity = Uint16Array.from({ length: degree }, (_, i) => i);
  const atomNodes = gens.map((_, i) => ({ len: 1, atom: i, left: null, right: null, inv: null }));
  for (let i = 0; i < gens.length; i++) atomNodes[i].inv = atomNodes[invGenOf[i]];
  const t0 = performance.now();
  let seed = 0x517cc1b7;
  const rnd = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
  const siftFrom = (startL, cP, cW, maxCap) => {
    let curP = cP, curW = cW;
    for (let i = startL; i < B && curW.len <= maxCap; i++) {
      const lv = levels[i];
      if (lv.orbitPts.length <= 1) continue;
      const img = curP[base[i]];
      if (img === base[i]) continue;
      const ex = lv.paths.get(img);
      if (!ex) break;
      if (curW.len + 2 < ex.word.len) {
        const cw = pruneWordTree(curW, gens, invGenOf, degree, composePerm, EMPTY_WORD, joinWords, atomNodes);
        const invCur = invertPerm(curP);
        lv.paths.set(img, { perm: curP, invPerm: invCur, word: cw });
        if (cw.len <= 96 && lv.gens.length < 72) {
          const fObj = { id: "lc:" + i + ":" + lv.gens.length, minRank: 0, perm: curP, invPerm: invCur, word: cw };
          const bObj = { id: "lci:" + i + ":" + lv.gens.length, minRank: 0, perm: invCur, invPerm: curP, word: invertWordNode(cw, EMPTY_WORD) };
          for (let k = startL; k <= i; k++) if (levels[k].gens.length < 72) levels[k].gens.push(fObj, bObj);
        }
        const dispP = ex.perm, dispW = ex.word;
        curP = composePerm(dispP, invCur);
        curW = joinWords(dispW, invertWordNode(cw, EMPTY_WORD));
        continue;
      }
      curP = composePerm(curP, ex.invPerm);
      curW = joinWords(curW, invertWordNode(ex.word, EMPTY_WORD));
    }
  };
  for (let m = 0; m < B; m++) {
    if (performance.now() - t0 > budgetMs) break;
    relaxLevelDijkstra(levels[m], composePerm, invertPerm, joinWords);
    const eligible = levels[m].gens.filter(g => g.word.len <= 64);
    if (sortPoolByLen) eligible.sort((a, b) => a.word.len - b.word.len);
    const pool = eligible.slice(0, sortPoolByLen ? 24 : 20);
    if (pool.length < 2) continue;
    for (let a = 0; a < pool.length; a++) {
      if (performance.now() - t0 > budgetMs) break;
      const ga = pool[a];
      for (let b = a + 1; b < pool.length; b++) {
        const gb = pool[b];
        if (ga.word.len + gb.word.len > 80) continue;
        const cP = composePerm(composePerm(ga.perm, gb.perm), composePerm(ga.invPerm, gb.invPerm));
        if (isIdentityPerm(cP)) continue;
        const cW = joinWords(joinWords(ga.word, gb.word), joinWords(invertWordNode(ga.word, EMPTY_WORD), invertWordNode(gb.word, EMPTY_WORD)));
        siftFrom(m, cP, cW, 360);
        const c2P = composePerm(cP, cP);
        if (!isIdentityPerm(c2P) && cW.len <= 48) siftFrom(m, c2P, joinWords(cW, cW), 360);
        if (enableConjProducts) {
          if (ga.word.len + gb.word.len <= 56) {
            const pP = composePerm(ga.perm, gb.perm);
            if (!isIdentityPerm(pP)) siftFrom(m, pP, joinWords(ga.word, gb.word), 360);
          }
          if (2 * ga.word.len + gb.word.len <= 72) {
            const cjP = composePerm(composePerm(ga.perm, gb.perm), ga.invPerm);
            if (!isIdentityPerm(cjP)) siftFrom(m, cjP, joinWords(joinWords(ga.word, gb.word), invertWordNode(ga.word, EMPTY_WORD)), 360);
          }
        }
        if (enableInvConjProducts) {
          if (ga.word.len + gb.word.len <= 56) {
            const piP = composePerm(ga.perm, gb.invPerm);
            if (!isIdentityPerm(piP)) siftFrom(m, piP, joinWords(ga.word, invertWordNode(gb.word, EMPTY_WORD)), 360);
          }
          if (2 * ga.word.len + gb.word.len <= 72) {
            const icjP = composePerm(composePerm(ga.invPerm, gb.perm), ga.perm);
            if (!isIdentityPerm(icjP)) siftFrom(m, icjP, joinWords(joinWords(invertWordNode(ga.word, EMPTY_WORD), gb.word), ga.word), 360);
          }
        }
      }
    }
    for (let r = 0; r < 80 && performance.now() - t0 <= budgetMs; r++) {
      const ga = pool[rnd(pool.length)], gb = pool[rnd(pool.length)], gc = pool[rnd(pool.length)];
      const abP = composePerm(ga.perm, gb.perm), abW = joinWords(ga.word, gb.word);
      const cP = composePerm(composePerm(abP, gc.perm), composePerm(invertPerm(abP), gc.invPerm));
      if (isIdentityPerm(cP)) continue;
      const cW = joinWords(joinWords(abW, gc.word), joinWords(invertWordNode(abW, EMPTY_WORD), invertWordNode(gc.word, EMPTY_WORD)));
      siftFrom(m, cP, cW, 360);
    }
  }
  for (let i = 0; i < B; i++) relaxLevelDijkstra(levels[i], composePerm, invertPerm, joinWords);
}

function expandTreeToIndices(w, invGenOf) {
  if (!w || w.len === 0) return [];
  const out = [], stack = [w];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || cur.len === 0) continue;
    if (cur.atom >= 0) {
      if (out.length > 0 && invGenOf[out[out.length - 1]] === cur.atom) out.pop();
      else out.push(cur.atom);
    } else { stack.push(cur.right); stack.push(cur.left); }
  }
  return out;
}

function pruneLoopWordCycles(genIndices, gens, invGenOf, degree, composePermFn) {
  if (genIndices.length <= 16) return genIndices;
  const idPerm = Uint16Array.from({ length: degree }, (_, i) => i);
  const keyOf = p => {
    let s = "";
    for (let i = 0; i < p.length; i += 2048) s += String.fromCharCode(...p.subarray(i, Math.min(p.length, i + 2048)));
    return s;
  };
  const vis = new Map([[keyOf(idPerm), 0]]);
  const pruned = [], states = [idPerm];
  let cur = idPerm;
  for (let i = 0; i < genIndices.length; i++) {
    const g = genIndices[i];
    if (pruned.length > 0 && invGenOf[pruned[pruned.length - 1]] === g) {
      pruned.pop(); vis.delete(keyOf(states.pop())); cur = states[states.length - 1]; continue;
    }
    cur = composePermFn(cur, gens[g].perm);
    const k = keyOf(cur);
    if (vis.has(k)) {
      const keep = vis.get(k);
      while (pruned.length > keep) { vis.delete(keyOf(states.pop())); pruned.pop(); }
      cur = states[keep]; continue;
    }
    pruned.push(g); states.push(cur); vis.set(k, pruned.length);
  }
  return pruned;
}

function pruneWordTree(w, gens, invGenOf, degree, composePermFn, EMPTY_WORD, joinWords, atomNodes) {
  if (w.len <= 20) return w;
  const raw = expandTreeToIndices(w, invGenOf);
  const pruned = pruneLoopWordCycles(raw, gens, invGenOf, degree, composePermFn);
  const bal = (lo, hi) => (lo >= hi ? EMPTY_WORD : hi - lo === 1 ? atomNodes[pruned[lo]] : joinWords(bal(lo, (lo + hi) >> 1), bal((lo + hi) >> 1, hi)));
  return bal(0, pruned.length);
}

function invertWordNode(w, emptyWord) {
  if (!w || w.len === 0) return emptyWord;
  if (w.inv) return w.inv;
  const r = { len: w.len, atom: -1, left: invertWordNode(w.right, emptyWord), right: invertWordNode(w.left, emptyWord), inv: w };
  w.inv = r;
  return r;
}

function entryBits(x) {
  for (let k = 0; k <= 48; k++) {
    const sc = 2 ** k;
    if (Math.abs(Math.round(x * sc) - x * sc) < 1e-4) return k;
  }
  return 54;
}

function frameHeuristic(fp) {
  if (isIdentityMat4(fp, 1e-4)) return 0;
  const bAll =
    entryBits(fp[0]) + entryBits(fp[1]) + entryBits(fp[2]) +
    entryBits(fp[4]) + entryBits(fp[5]) + entryBits(fp[6]) +
    entryBits(fp[8]) + entryBits(fp[9]) + entryBits(fp[10]);
  return bAll + Math.max(0, 3 - (fp[0] + fp[5] + fp[10])) * 2;
}

export function createCosetGroupoidV41Solver({ id, spec, maxCosets = null, maxOrbitPerPart = 240 }) {
  if (typeof id !== 'string' || !V41_ALL_COSET_GROUPOID_IDS.has(id)) {
    throw new Error('Route \'' + id + '\' is outside admitted V41 coset groupoid scope.');
  }
  assertRawUnnormalizedSpec(spec);

  const buildStart = performance.now();
  const isDisjointV41 = V41_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV40 = V40_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV39 = V39_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV38 = V38_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV37 = V37_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV36 = V36_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV35 = V35_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV34 = V34_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV33 = V33_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV32 = V32_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV31 = V31_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV30 = V30_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV29 = V29_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV28 = V28_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV27 = V27_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV26 = V26_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV25 = V25_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV24 = V24_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV23 = V23_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV22 = V22_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV21 = V21_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV20 = V20_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV19 = V19_DISJOINT_EXPANSION_IDS.has(id);
  const isDisjointV18 = V18_DISJOINT_EXPANSION_IDS.has(id);
  const isIsotropicCubicV17 = V17_ISOTROPIC_CUBIC_IDS.has(id);
  const isIsotropicCubicV16 = V16_ISOTROPIC_CUBIC_IDS.has(id);
  const isCubicCornerEdgeV15 = V15_CUBIC_CORNER_EDGE_IDS.has(id);
  const isCubicBlockedV14 = V14_CUBIC_BLOCKED_SHIFTING_IDS.has(id);
  const isCornerEdgeV13 = V13_CORNER_EDGE_TURNING_IDS.has(id);
  const isBlockedShiftingV12 = V12_BLOCKED_SHIFTING_IDS.has(id);
  const isCubeVariantsV11 = V11_CUBE_VARIANTS_IDS.has(id);
  const isExtrasV10 = V10_EXTRAS_IDS.has(id);
  const isGearsCirclesV9 = V9_GEARS_CIRCLES_IDS.has(id);
  const isOtherShapesV8 = V8_OTHER_SHAPES_POLYHEDRAL_IDS.has(id);
  const isPolyhedralV7 = V7_CORNER_EDGE_POLYHEDRAL_IDS.has(id);
  const isFinitePoseCoset = V6_FINITE_POSE_COSET_IDS.has(id);
  const mode = isDisjointV41
    ? 'v41-disjoint-expansion'
    : isDisjointV40
      ? 'v40-disjoint-expansion'
    : isDisjointV39
      ? 'v39-disjoint-expansion'
    : isDisjointV38
      ? 'v38-disjoint-expansion'
    : isDisjointV37
      ? 'v37-disjoint-expansion'
    : isDisjointV36
      ? 'v36-disjoint-expansion'
    : isDisjointV35
      ? 'v35-disjoint-expansion'
    : isDisjointV34
      ? 'v34-disjoint-expansion'
    : isDisjointV33
      ? 'v33-disjoint-expansion'
    : isDisjointV32
      ? 'v32-disjoint-expansion'
    : isDisjointV31
      ? 'v31-disjoint-expansion'
    : isDisjointV30
      ? 'v30-disjoint-expansion'
    : isDisjointV29
      ? 'v29-disjoint-expansion'
    : isDisjointV28
      ? 'v28-disjoint-expansion'
    : isDisjointV27
      ? 'v27-disjoint-expansion'
    : isDisjointV26
      ? 'v26-disjoint-expansion'
    : isDisjointV25
      ? 'v25-disjoint-expansion'
    : isDisjointV24
      ? 'v24-disjoint-expansion'
    : isDisjointV23
      ? 'v23-disjoint-expansion'
    : isDisjointV22
      ? 'v22-disjoint-expansion'
    : isDisjointV21
      ? 'v21-disjoint-expansion'
    : isDisjointV20
      ? 'v20-disjoint-expansion'
    : isDisjointV19
      ? 'v19-disjoint-expansion'
    : isDisjointV18
      ? 'v18-disjoint-expansion'
    : isIsotropicCubicV17
      ? 'v17-isotropic-cubic'
    : isIsotropicCubicV16
      ? 'v16-isotropic-cubic'
    : isCubicCornerEdgeV15
      ? 'v15-cubic-corner-edge'
    : isCubicBlockedV14
      ? 'v14-cubic-blocked-shifting'
    : isCornerEdgeV13
      ? 'v13-corner-edge-turning'
    : isBlockedShiftingV12
      ? 'v12-blocked-shifting'
    : isCubeVariantsV11
      ? 'v11-cube-variants'
    : isExtrasV10
      ? 'v10-extras'
    : isGearsCirclesV9
      ? 'v9-gears-circles'
      : isOtherShapesV8
        ? 'v8-other-shapes-polyhedral'
        : isPolyhedralV7
          ? 'v7-corner-edge-polyhedral'
          : isFinitePoseCoset
            ? 'v6-finite-pose-coset'
            : 'v6-home-blocked-coset';
  const useShapeCoset = V41_SHAPE_GROUPOID_COSET_IDS.has(id);
  const effectiveMaxCosets = maxCosets ?? (useShapeCoset ? 4096 : 256);
  const sim = createDynamicSimulator(spec);
  const homeBlockedCount = countBlockedPlanes(sim);
  if (mode === 'v6-home-blocked-coset' && homeBlockedCount === 0) {
    throw new Error('Route \'' + id + '\' has 0 home-blocked planes; expected home-blocked puzzle.');
  }

  const P = sim.parts.length;
  let cosetKeyFn = cutSpanCosetKey;
  let shapePg = null;
  if (useShapeCoset) {
    shapePg = closeFinitePoseGroup(createDynamicSimulator(spec), 240);
    if (shapePg) {
      const hullTable = sim.parts.map(pt =>
        shapePg.grp.map(pose => pt.vertices.map(v => quantVec(transformPointMat4(pose, v), 80)).sort().join(';')),
      );
      cosetKeyFn = s => {
        const pp = s.getPartPoses();
        const hulls = new Array(P);
        for (let u = 0; u < P; u++) {
          const oi = frobLookup(shapePg.grp, pp[u]);
          hulls[u] = oi >= 0 ? hullTable[u][oi] : s.parts[u].vertices.map(v => quantVec(transformPointMat4(pp[u], v), 80)).sort().join(';');
        }
        hulls.sort();
        return hulls.join('|');
      };
    } else {
      cosetKeyFn = shapeCosetKey;
    }
  }

  const homeCosetKey = cosetKeyFn(sim);
  const cosetTree = new Map([[
    homeCosetKey,
    {
      fwd: [],
      inv: [],
      snap: { framePose: Array.from(sim.getFramePose()), partPoses: sim.getPartPoses().map(p => Array.from(p)) },
    },
  ]]);
  const queue = [homeCosetKey];
  const loopMap = new Map();
  const reachableCosetFrames = [Array.from(IDENTITY_MAT4)];
  const addLoop = (fwdSeq, invSeq) => {
    const cFwd = canonicalizeSameAxisRuns(fwdSeq);
    if (!cFwd.length) return;
    const sig = cFwd.map(m => m.axisNo + ':' + m.layer + ':' + Math.round(wrapPi(m.angle) * 1000)).join(',');
    if (!loopMap.has(sig)) loopMap.set(sig, { fwd: cFwd, inv: canonicalizeSameAxisRuns(invSeq) });
  };

  while (queue.length > 0) {
    const curKey = queue.shift();
    const cur = cosetTree.get(curKey);
    restoreNormalizedState(sim, cur.snap);
    const legal = sim.legalMoves().filter(m => Math.abs(wrapPi(m.angle)) >= 1e-4);
    for (const mv of legal) {
      restoreNormalizedState(sim, cur.snap);
      sim.turn(mv, 1);
      const nextKey = cosetKeyFn(sim);
      const fwdMove = { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle };
      const invMove = invertSingleMove(fwdMove);
      if (!cosetTree.has(nextKey)) {
        if (cosetTree.size >= effectiveMaxCosets) {
          throw new Error('Route \'' + id + '\' exceeded maxCosets (' + effectiveMaxCosets + ').');
        }
        const fp = sim.getFramePose();
        if (reachableCosetFrames.length < 240 && frobLookup(reachableCosetFrames, fp) < 0) {
          reachableCosetFrames.push(Array.from(fp));
        }
        cosetTree.set(nextKey, {
          fwd: [...cur.fwd, fwdMove],
          inv: [invMove, ...cur.inv],
          snap: { framePose: Array.from(fp), partPoses: sim.getPartPoses().map(p => Array.from(p)) },
        });
        queue.push(nextKey);
      } else if (useShapeCoset ? (mv.axisNo !== 0 || loopMap.size < 1500) : loopMap.size < 900) {
        const other = cosetTree.get(nextKey);
        addLoop([...cur.fwd, fwdMove, ...other.inv], [...other.fwd, invMove, ...cur.inv]);
      }
    }
    if (useShapeCoset && shapePg && curKey !== homeCosetKey) cur.snap = null;
  }

  const sortedLoopDefs = [...loopMap.values()].sort((a, b) => a.fwd.length - b.fwd.length);
  const tracedLoops = [];
  const pureFrameMacros = [];
  const addPureMacro = (fwdSeq, invSeq, fp) => {
    const invFp = invertRigidMat4(fp);
    if (frobLookup(pureFrameMacros.map(x => x.mat), fp) < 0) pureFrameMacros.push({ fwd: fwdSeq, inv: invSeq, mat: Array.from(fp) });
    if (frobLookup(pureFrameMacros.map(x => x.mat), invFp) < 0) pureFrameMacros.push({ fwd: invSeq, inv: fwdSeq, mat: invFp });
  };

  const seenShapeLoopSigs = useShapeCoset ? new Set() : null;
  let checkedShapeLoops = 0;
  for (const lw of sortedLoopDefs) {
    if (useShapeCoset) {
      if (tracedLoops.length >= 400 || checkedShapeLoops >= 2500) break;
      checkedShapeLoops++;
    }
    sim.reset();
    const trace = [];
    let ok = true;
    for (const m of lw.fwd) {
      const leg = findLegalMove(sim, m);
      if (!leg) { ok = false; break; }
      const res = sim.turn(leg, 1);
      const ax = sim.axes[res.axisNo];
      trace.push({
        axisNo: res.axisNo, movingLayers: res.movingLayers, turnWithAxes: res.turnWithAxes,
        rotF: rotationMat4(ax.base, ax.normal, res.angle), invRotF: rotationMat4(ax.base, ax.normal, -res.angle),
      });
    }
    if (ok && cosetKeyFn(sim) === homeCosetKey) {
      const pPoses = sim.getPartPoses();
      const partsId = pPoses.every(p => isIdentityMat4(p, 1e-5));
      const frameId = isIdentityMat4(sim.getFramePose(), 1e-5);
      if (partsId && frameId) continue;
      if (partsId && !frameId) {
        addPureMacro(lw.fwd, lw.inv, sim.getFramePose());
        if (useShapeCoset) continue;
      }
      if (seenShapeLoopSigs) {
        const sig = pPoses.map(p => [Math.round(p[0] * 50), Math.round(p[1] * 50), Math.round(p[2] * 50), Math.round(p[5] * 50), Math.round(p[6] * 50), Math.round(p[10] * 50)].join(',')).join(';');
        if (seenShapeLoopSigs.has(sig)) continue;
        seenShapeLoopSigs.add(sig);
      }
      tracedLoops.push({ ...lw, trace });
    }
  }

  for (const node of cosetTree.values()) {
    if (!node.snap) continue;
    restoreNormalizedState(sim, node.snap);
    const lms = sim.legalMoves().filter(m => Math.abs(wrapPi(m.angle)) > 1e-4 && Math.abs(m.angle) <= Math.PI + 1e-4);
    for (let a = 0; a < sim.axes.length; a++) {
      const byAng = new Map();
      for (const m of lms) {
        if (m.axisNo !== a) continue;
        const ak = Math.round(wrapPi(m.angle) * 10000);
        if (!byAng.has(ak)) byAng.set(ak, []);
        byAng.get(ak).push(m);
      }
      for (const mList of byAng.values()) {
        if (!mList.some(m => m.turnWithAxes)) continue;
        const usedMask = new Uint8Array(sim.axes[a].layers.length);
        const chosenMoves = [];
        for (const m of mList) {
          if (m.movingLayers.some((v, li) => v && usedMask[li])) continue;
          m.movingLayers.forEach((v, li) => { if (v) usedMask[li] = 1; });
          chosenMoves.push({ axisNo: m.axisNo, layer: m.layer, angle: m.angle });
        }
        if (chosenMoves.length < 2) continue;
        const seq = compactAxisLayerMoves([...node.fwd, ...chosenMoves, ...node.inv]);
        sim.reset();
        let ok = true;
        for (const sm of seq) {
          const leg = findLegalMove(sim, sm);
          if (!leg) { ok = false; break; }
          sim.turn(leg, 1);
        }
        if (ok && sim.getPartPoses().every(p => isIdentityMat4(p, 1e-5)) && !isIdentityMat4(sim.getFramePose(), 1e-5)) {
          addPureMacro(seq, invertMoveSequence(seq), sim.getFramePose());
        }
      }
    }
  }

  const partOrbits = Array.from({ length: P }, () => [Array.from(IDENTITY_MAT4)]);
  const partAction = new Array(P);
  for (let u = 0; u < P; u++) {
    const orb = partOrbits[u];
    if (isDisjointV33 || isDisjointV34 || isDisjointV35 || isDisjointV36 || isDisjointV37 || isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41) {
      const L = tracedLoops.length;
      const rows = Array.from({ length: L }, () => []);
      for (let oi = 0; oi < orb.length; oi++) {
        if (orb.length > maxOrbitPerPart) {
          throw new Error('Part ' + u + ' orbit exceeded cap (' + maxOrbitPerPart + ') on \'' + id + '\'.');
        }
        for (let li = 0; li < L; li++) {
          const nx = applyTraceToPart(sim.parts[u], sim.axes, orb[oi], tracedLoops[li].trace);
          let idx = frobLookup(orb, nx);
          if (idx < 0) { idx = orb.length; orb.push(Array.from(nx)); }
          rows[li].push(idx);
        }
      }
      partAction[u] = rows.map(r => Uint16Array.from(r));
    } else {
      for (let oi = 0; oi < orb.length; oi++) {
        if (orb.length > maxOrbitPerPart) {
          throw new Error('Part ' + u + ' orbit exceeded cap (' + maxOrbitPerPart + ') on \'' + id + '\'.');
        }
        for (const tl of tracedLoops) {
          const nx = applyTraceToPart(sim.parts[u], sim.axes, orb[oi], tl.trace);
          if (frobLookup(orb, nx) < 0) orb.push(Array.from(nx));
        }
      }
      partAction[u] = tracedLoops.map(tl =>
        Uint16Array.from({ length: orb.length }, (_, oi) => frobLookup(orb, applyTraceToPart(sim.parts[u], sim.axes, orb[oi], tl.trace))),
      );
    }
  }

  const repOrbits = [];
  const partMap = new Array(P);
  let reducedDegree = 0;
  for (let u = 0; u < P; u++) {
    const sz = partOrbits[u].length;
    let matched = null;
    for (let ri = 0; ri < repOrbits.length; ri++) {
      const rep = repOrbits[ri];
      if (rep.size !== sz) continue;
      const s = rep.uRep;
      for (let c0 = 0; c0 < sz; c0++) {
        const phi = new Int32Array(sz).fill(-1);
        const invPhi = new Int32Array(sz).fill(-1);
        phi[0] = c0;
        invPhi[c0] = 0;
        const bfs = [0];
        let ok = true;
        for (let bi = 0; bi < bfs.length && ok; bi++) {
          const x = bfs[bi];
          const y = phi[x];
          for (let li = 0; li < tracedLoops.length; li++) {
            const nx = partAction[s][li][x];
            const ny = partAction[u][li][y];
            if (phi[nx] < 0) {
              if (invPhi[ny] >= 0) { ok = false; break; }
              phi[nx] = ny;
              invPhi[ny] = nx;
              bfs.push(nx);
            } else if (phi[nx] !== ny) {
              ok = false;
              break;
            }
          }
        }
        if (ok && bfs.length === sz) { matched = { repIdx: ri, phi, invPhi }; break; }
      }
      if (matched) break;
    }
    if (!matched) {
      const ri = repOrbits.length;
      const idArr = Int32Array.from({ length: sz }, (_, i) => i);
      repOrbits.push({ uRep: u, size: sz, offset: reducedDegree });
      partMap[u] = { repIdx: ri, phi: idArr, invPhi: idArr, homePt: reducedDegree };
      reducedDegree += sz;
    } else {
      partMap[u] = { repIdx: matched.repIdx, phi: matched.phi, invPhi: matched.invPhi, homePt: repOrbits[matched.repIdx].offset + matched.invPhi[0] };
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
  const partsByBaseIdx = Array.from({ length: homeBase.length }, (_, bi) => {
    const list = [];
    for (let u = 0; u < P; u++) if (partToBaseIdx[u] === bi) list.push(u);
    return list;
  });

  const filter = createOnlineSubgroupFilter(reducedDegree);
  const reducedGens = [];
  for (let li = 0; li < tracedLoops.length; li++) {
    const perm = new Uint16Array(reducedDegree);
    for (const rep of repOrbits) {
      const act = partAction[rep.uRep][li];
      for (let i = 0; i < rep.size; i++) perm[rep.offset + i] = rep.offset + act[i];
    }
    if (isIdentityPerm(perm) || !filter.tryAddGenerator(perm)) continue;
    reducedGens.push({
      perm,
      move: { idx: reducedGens.length, dir: 1 },
      invMove: { idx: reducedGens.length, dir: -1 },
      fwd: tracedLoops[li].fwd,
      inv: tracedLoops[li].inv,
    });
  }
  const tracedLoopCount = tracedLoops.length;
  tracedLoops.length = 0;
  partAction.length = 0;

  const incSolver = createIncrementalSchreierSolver(reducedGens, {
    base: homeBase,
    minkwitzRounds: (isDisjointV35 || isDisjointV36 || isDisjointV37 || isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41) ? 3200 : 1800,
    maxBuildMs: (isDisjointV35 || isDisjointV36 || isDisjointV37 || isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41) ? 3000 : 2400,
  });
  const chain = incSolver.getChain();
  if (isCubeVariantsV11 || isBlockedShiftingV12 || isCornerEdgeV13 || isCubicBlockedV14 || isCubicCornerEdgeV15 || isIsotropicCubicV16 || isIsotropicCubicV17 || isDisjointV18 || isDisjointV19 || isDisjointV20 || isDisjointV21 || isDisjointV22 || isDisjointV23 || isDisjointV24 || isDisjointV25 || isDisjointV26 || isDisjointV27 || isDisjointV28 || isDisjointV29 || isDisjointV30 || isDisjointV31 || isDisjointV32 || isDisjointV33 || isDisjointV34 || isDisjointV35 || isDisjointV36 || isDisjointV37 || isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41) tightenDeepStabilizerChain(chain, reducedDegree, (isDisjointV37 || isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41) ? 600 : isDisjointV36 ? 560 : isDisjointV35 ? 520 : (isDisjointV33 || isDisjointV34) ? 420 : 240, (isDisjointV36 || isDisjointV37 || isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41) ? 6 : (isDisjointV33 || isDisjointV34 || isDisjointV35) ? 8 : 32, isDisjointV35 || isDisjointV36 || isDisjointV37 || isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41, isDisjointV36 || isDisjointV37 || isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41, isDisjointV37 || isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41);
  const maxLevel = homeBase.length > 0 ? Math.max(...homeBase.map(hb => chain.base.indexOf(hb))) : -1;
  const homePosInBase = new Int32Array(reducedDegree).fill(-1);
  homeBase.forEach((hb, idx) => { homePosInBase[hb] = idx; });
  let groupOrder = 1n;
  for (const lv of chain.levels) groupOrder *= BigInt(lv.paths.size);

  let finiteFrameMats = null;
  let finiteFrameUnwind = null;
  if (pureFrameMacros.length > 0) {
    const fMats = [Array.from(IDENTITY_MAT4)];
    const fUnwind = [[]];
    let capped = false;
    for (let qi = 0; qi < fMats.length; qi++) {
      if (fMats.length > 240) { capped = true; break; }
      for (const mac of pureFrameMacros) {
        const nxt = mulMat4(fMats[qi], mac.mat);
        if (frobLookup(fMats, nxt) < 0) {
          fMats.push(Array.from(nxt));
          fUnwind.push([...mac.inv, ...fUnwind[qi]]);
        }
      }
    }
    if (!capped) { finiteFrameMats = fMats; finiteFrameUnwind = fUnwind; }
  }

  const allMacrosFixZ = pureFrameMacros.length > 0 && pureFrameMacros.every(m => Math.abs(m.mat[10] - 1) < 1e-4);
  let invFrameBall = null;
  if (pureFrameMacros.length > 0 && !finiteFrameMats) {
    invFrameBall = new Map([[IDENTITY_MAT4.map(v => Math.round(v * 1e5)).join(','), null]]);
    let frontier = [{ fp: Array.from(IDENTITY_MAT4), node: null }];
    for (let d = 0; d < 4 && invFrameBall.size < 2500; d++) {
      const nxtF = [];
      for (const item of frontier) {
        for (let mi = 0; mi < pureFrameMacros.length; mi++) {
          const mac = pureFrameMacros[mi];
          const nfp = mulMat4(item.fp, mac.mat);
          const k = nfp.map(v => Math.round(v * 1e5)).join(',');
          if (invFrameBall.has(k)) continue;
          const node = { mi, prev: item.node };
          invFrameBall.set(k, node);
          nxtF.push({ fp: Array.from(nfp), node });
          if (invFrameBall.size >= 2500) break;
        }
        if (invFrameBall.size >= 2500) break;
      }
      frontier = nxtF;
    }
  }

  function expandBallNode(ballNode) {
    const out = [];
    for (let cur = ballNode; cur !== null; cur = cur.prev) out.push(...pureFrameMacros[cur.mi].inv);
    return out;
  }

  function expandBeamNode(beamNode) {
    const chunks = [];
    for (let cur = beamNode; cur && cur.mi >= 0; cur = cur.prev) chunks.push(pureFrameMacros[cur.mi].fwd);
    chunks.reverse();
    return chunks.flat();
  }

  function unwindFramePose(startFp) {
    if (isIdentityMat4(startFp, 1e-4)) return [];
    if (finiteFrameMats) {
      const idx = frobLookup(finiteFrameMats, startFp);
      return idx >= 0 ? finiteFrameUnwind[idx] : null;
    }
    if (allMacrosFixZ && Math.abs(startFp[10] - 1) > 1e-4) return null;
    const k0 = startFp.map(v => Math.round(v * 1e5)).join(',');
    if (invFrameBall?.has(k0)) return expandBallNode(invFrameBall.get(k0));
    let beam = [{ fp: Array.from(startFp), mi: -1, prev: null, depth: 0, h: frameHeuristic(startFp) }];
    const seen = new Set([k0]);
    for (let step = 0; step < 260 && beam.length > 0 && seen.size < 14000; step++) {
      const next = [];
      for (const item of beam) {
        for (let mi = 0; mi < pureFrameMacros.length; mi++) {
          const mac = pureFrameMacros[mi];
          const nfp = mulMat4(item.fp, mac.mat);
          const key = nfp.map(v => Math.round(v * 1e5)).join(',');
          if (invFrameBall?.has(key)) {
            return [...expandBeamNode({ mi, prev: item }), ...expandBallNode(invFrameBall.get(key))];
          }
          if (seen.has(key)) continue;
          seen.add(key);
          const h = frameHeuristic(nfp);
          const node = { fp: Array.from(nfp), mi, prev: item, depth: item.depth + 1, h };
          if (h === 0) return expandBeamNode(node);
          next.push(node);
        }
      }
      next.sort((a, b) => a.h - b.h || a.depth - b.depth);
      beam = next.slice(0, 64);
    }
    return null;
  }

  let lazyStickerCtx = null;
  function ensureStickerCtx() {
    if (lazyStickerCtx) return lazyStickerCtx;
    const probe = createDynamicSimulator(spec);
    const pScale = computeWorldStickerScale(spec);
    const stickersByPart = Array.from({ length: P }, () => []);
    for (const t of probe.stickers) if (!t.fixedLayer) stickersByPart[t.part].push(t);
    const partLocalCentroids = probe.parts.map(pt => {
      const vs = pt.vertices;
      if (!vs.length) return [0, 0, 0];
      let x = 0, y = 0, z = 0;
      for (const v of vs) { x += v[0]; y += v[1]; z += v[2]; }
      return [x / vs.length, y / vs.length, z / vs.length];
    });
    const allCosetPoses = Array.from({ length: P }, () => []);
    const reachableFrames = reachableCosetFrames.map(m => Array.from(m));
    if (useShapeCoset && shapePg) {
      for (let u = 0; u < P; u++) {
        for (const m of shapePg.grp) allCosetPoses[u].push(Array.from(m));
      }
    } else {
      for (const node of cosetTree.values()) {
        restoreNormalizedState(probe, { framePose: Array.from(IDENTITY_MAT4), partPoses: probe.parts.map(() => Array.from(IDENTITY_MAT4)) });
        const fwdTrace = [];
        let traceOk = true;
        for (const m of node.fwd) {
          const leg = findLegalMove(probe, m);
          if (!leg) { traceOk = false; break; }
          const res = probe.turn(leg, 1);
          const ax = probe.axes[res.axisNo];
          fwdTrace.push({
            axisNo: res.axisNo, movingLayers: res.movingLayers, turnWithAxes: res.turnWithAxes,
            rotF: rotationMat4(ax.base, ax.normal, res.angle), invRotF: rotationMat4(ax.base, ax.normal, -res.angle),
          });
        }
        if (!traceOk) continue;
        for (let u = 0; u < P; u++) {
          for (const hPose of partOrbits[u]) {
            const cPose = applyTraceToPart(probe.parts[u], probe.axes, hPose, fwdTrace);
            if (frobLookup(allCosetPoses[u], cPose) < 0) allCosetPoses[u].push(Array.from(cPose));
          }
        }
      }
    }
    if (finiteFrameMats) {
      for (const fm of finiteFrameMats) if (frobLookup(reachableFrames, fm) < 0) reachableFrames.push(Array.from(fm));
    }
    const movableStickerlessParts = [];
    for (let u = 0; u < P; u++) {
      if (stickersByPart[u].length === 0 && allCosetPoses[u].length > 1) movableStickerlessParts.push(u);
    }
    lazyStickerCtx = { probe, pScale, stickersByPart, movableStickerlessParts, partLocalCentroids, allCosetPoses, reachableFrames };
    return lazyStickerCtx;
  }

  const buildMs = +(performance.now() - buildStart).toFixed(2);
  const originTier = V4_PRESERVED_COSET_IDS.has(id)
    ? 'v4-preserved'
    : V5_PRESERVED_NEW_COSET_IDS.has(id)
      ? 'v5-preserved'
      : V6_PRESERVED_NEW_HOME_BLOCKED_IDS.has(id) || isFinitePoseCoset
        ? 'v6-preserved'
        : isPolyhedralV7
          ? 'v7-preserved'
          : isOtherShapesV8
            ? 'v8-preserved'
            : isGearsCirclesV9
              ? 'v9-preserved'
              : isExtrasV10
                ? 'v10-preserved'
                : isCubeVariantsV11
                  ? 'v11-preserved'
                  : isBlockedShiftingV12
                    ? 'v12-preserved'
                    : isCornerEdgeV13
                      ? 'v13-preserved'
                      : isCubicBlockedV14
                        ? 'v14-preserved'
                        : isCubicCornerEdgeV15
                          ? 'v15-preserved'
                          : isIsotropicCubicV16
                            ? 'v16-preserved'
                            : isIsotropicCubicV17
                              ? 'v17-preserved'
                              : isDisjointV18
                                ? 'v18-preserved'
                                : isDisjointV19
                                  ? 'v19-preserved'
                                  : isDisjointV20
                                    ? 'v20-preserved'
                                    : isDisjointV21
                                      ? 'v21-preserved'
                                      : isDisjointV22
                                        ? 'v22-preserved'
                                        : isDisjointV23
                                          ? 'v23-preserved'
                                          : isDisjointV24
                                            ? 'v24-preserved'
                                            : isDisjointV25
                                              ? 'v25-preserved'
                                              : isDisjointV26
                                                ? 'v26-preserved'
                                                : isDisjointV27
                                                  ? 'v27-preserved'
                                                  : isDisjointV28
                                                    ? 'v28-preserved'
                                                    : isDisjointV29
                                                      ? 'v29-preserved'
                                                      : isDisjointV30
                                                        ? 'v30-preserved'
                                                        : isDisjointV31
                                                          ? 'v31-preserved'
                                                          : isDisjointV32
                                                            ? 'v32-preserved'
                                                            : isDisjointV33
                                                              ? 'v33-preserved'
                                                              : isDisjointV34
                                                                ? 'v34-preserved'
                                                                : isDisjointV35
                                                                  ? 'v35-preserved'
                                                                  : isDisjointV36
                                                                    ? 'v36-preserved'
                                                                    : isDisjointV37
                                                                      ? 'v37-preserved'
                                                                      : isDisjointV38
                                                                        ? 'v38-preserved'
                                                                        : isDisjointV39
                                                                          ? 'v39-preserved'
                                                                          : isDisjointV40
                                                                            ? 'v40-preserved'
                                                                            : 'v41-new';
  const strategy = useShapeCoset
    ? 'v41-shape-groupoid-coset'
    : isDisjointV41
      ? 'v41-disjoint-expansion-groupoid'
      : isDisjointV40
        ? 'v40-disjoint-expansion-groupoid'
      : isDisjointV39
        ? 'v39-disjoint-expansion-groupoid'
      : isDisjointV38
        ? 'v38-disjoint-expansion-groupoid'
      : isDisjointV37
        ? 'v37-disjoint-expansion-groupoid'
      : isDisjointV36
        ? 'v36-disjoint-expansion-groupoid'
      : isDisjointV35
        ? 'v35-disjoint-expansion-groupoid'
      : isDisjointV34
        ? 'v34-disjoint-expansion-groupoid'
      : isDisjointV33
        ? 'v33-disjoint-expansion-groupoid'
      : isDisjointV32
        ? 'v32-disjoint-expansion-groupoid'
      : isDisjointV31
        ? 'v31-disjoint-expansion-groupoid'
      : isDisjointV30
        ? 'v30-disjoint-expansion-groupoid'
      : isDisjointV29
        ? 'v29-disjoint-expansion-groupoid'
      : isDisjointV28
        ? 'v28-disjoint-expansion-groupoid'
      : isDisjointV27
        ? 'v27-disjoint-expansion-groupoid'
      : isDisjointV26
        ? 'v26-disjoint-expansion-groupoid'
      : isDisjointV25
        ? 'v25-disjoint-expansion-groupoid'
      : isDisjointV24
        ? 'v24-disjoint-expansion-groupoid'
      : isDisjointV23
        ? 'v23-disjoint-expansion-groupoid'
      : isDisjointV22
        ? 'v22-disjoint-expansion-groupoid'
      : isDisjointV21
        ? 'v21-disjoint-expansion-groupoid'
      : isDisjointV20
        ? 'v20-disjoint-expansion-groupoid'
      : isDisjointV19
        ? 'v19-disjoint-expansion-groupoid'
      : isDisjointV18
        ? 'v18-disjoint-expansion-groupoid'
      : isIsotropicCubicV17
        ? 'v17-isotropic-cubic-groupoid'
      : isIsotropicCubicV16
        ? 'v16-isotropic-cubic-groupoid'
      : isCubicCornerEdgeV15
        ? 'v15-cubic-corner-edge-groupoid'
      : isCubicBlockedV14
        ? 'v14-cubic-blocked-shifting-groupoid'
      : isCornerEdgeV13
        ? 'v13-corner-edge-turning-groupoid'
      : isBlockedShiftingV12
        ? 'v12-blocked-shifting-groupoid'
      : isCubeVariantsV11
        ? 'v11-cube-variants-groupoid'
      : isExtrasV10
        ? 'v10-extras-groupoid'
      : isGearsCirclesV9
        ? 'v9-gears-circles-groupoid'
        : isOtherShapesV8
          ? 'v8-other-shapes-polyhedral-groupoid'
          : isPolyhedralV7
            ? 'v7-corner-edge-polyhedral-groupoid'
            : isFinitePoseCoset
              ? 'v6-finite-pose-coset-groupoid'
              : 'v6-home-blocked-coset-groupoid';
  const stats = Object.freeze({
    id,
    mode,
    originTier,
    cosetQuotient: useShapeCoset ? 'shape-hull-multiset' : 'cut-plane-span',
    homeBlockedPlanes: homeBlockedCount,
    cosetCount: cosetTree.size,
    loopGeneratorsRaw: tracedLoopCount,
    reducedGenerators: reducedGens.length,
    reducedDegree,
    coupledHomeBaseSize: homeBase.length,
    groupOrder: groupOrder.toString(),
    pureFrameMacros: pureFrameMacros.length,
    finiteFrameOrder: finiteFrameMats ? finiteFrameMats.length : null,
    buildMs,
  });

  const workSim = createDynamicSimulator(spec);
  const checkSim = createDynamicSimulator(spec);

  function expandSiftAndVerify(startImg, prefixMoves, refNorm, methodTag) {
    let accInv = Uint16Array.from({ length: reducedDegree }, (_, i) => i);
    const wordNodes = [];
    for (let l = 0; l <= maxLevel; l++) {
      const b = chain.base[l];
      const hi = homePosInBase[b];
      if (hi < 0) continue;
      const dst = accInv[startImg[hi]];
      if (dst === b) continue;
      const stp = chain.levels[l].paths.get(dst);
      if (!stp) return { solved: false, method: 'unreachable-subgroup-parity' };
      const nxt = new Uint16Array(reducedDegree);
      for (let q = 0; q < reducedDegree; q++) nxt[q] = stp.invPerm[accInv[q]];
      accInv = nxt;
      wordNodes.push(invertWordNode(stp.word, chain.EMPTY_WORD));
    }
    const streamedGenIndices = [];
    for (const wn of wordNodes) {
      for (const gi of chain.expandWord(wn, chain.invGenOf, 1_000_000)) {
        if (streamedGenIndices.length && chain.invGenOf[streamedGenIndices[streamedGenIndices.length - 1]] === gi) streamedGenIndices.pop();
        else streamedGenIndices.push(gi);
      }
    }
    const finalGenIndices = (isCubeVariantsV11 || isBlockedShiftingV12 || isCornerEdgeV13 || isCubicBlockedV14 || isCubicCornerEdgeV15 || isIsotropicCubicV16 || isIsotropicCubicV17 || isDisjointV18 || isDisjointV19 || isDisjointV20 || isDisjointV21 || isDisjointV22 || isDisjointV23 || isDisjointV24 || isDisjointV25 || isDisjointV26 || isDisjointV27 || isDisjointV28 || isDisjointV29 || isDisjointV30 || isDisjointV31 || isDisjointV32 || isDisjointV33 || isDisjointV34 || isDisjointV35 || isDisjointV36 || isDisjointV37 || isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41) ? pruneLoopWordCycles(streamedGenIndices, chain.gens, chain.invGenOf, reducedDegree, composePerm) : streamedGenIndices;
    const loopMoves = [];
    for (const gi of finalGenIndices) {
      const tok = chain.gens[gi].move;
      const g = reducedGens[tok.idx];
      loopMoves.push(...(tok.dir > 0 ? g.fwd : g.inv));
    }
    const bodyMoves = compactAxisLayerMoves([...prefixMoves, ...loopMoves]);
    restoreNormalizedState(checkSim, refNorm);
    for (const m of bodyMoves) {
      const leg = findLegalMove(checkSim, m);
      if (!leg) return { solved: false, method: 'illegal-body-step' };
      checkSim.turn(leg, 1);
    }
    let frameFix = [];
    if (!checkSim.isSolved() || !isIdentityMat4(checkSim.getFramePose(), 1e-4)) {
      if (pureFrameMacros.length === 0) return { solved: false, method: 'unreachable-frame-pose' };
      const uw = unwindFramePose(checkSim.getFramePose());
      if (uw === null) return { solved: false, method: 'unreachable-frame-pose' };
      frameFix = uw;
    }
    for (const cand of [compactAxisLayerMoves([...bodyMoves, ...frameFix]), [...bodyMoves, ...frameFix]]) {
      const ver = verifyDynamicSolutionAndExactInverses(spec, refNorm, cand);
      if (!ver.valid) continue;
      const orc = verifyWithDirectWorldOracle(spec, refNorm, cand);
      if (!orc.valid) continue;
      return {
        solved: true,
        moves: cand,
        exactInverses: ver.exactInverses,
        canonicalSnapshot: refNorm,
        strategy,
        method: methodTag,
        oracleMaxVertexDiff: orc.maxVertexDiff,
        oracleMaxFaceVertexDiff: orc.maxFaceVertexDiff,
        oracleMaxFaceNormalDiff: orc.maxFaceNormalDiff,
        oracleMaxAxisNormalDiff: orc.maxAxisNormalDiff,
        oracleSolvedVerified: orc.oracleSolvedVerified,
      };
    }
    return { solved: false, method: 'verifier-rejected' };
  }

  function returnToHomeCoset(startNorm) {
    restoreNormalizedState(workSim, startNorm);
    const node = cosetTree.get(cosetKeyFn(workSim));
    if (!node) return { ok: false, reason: 'unreachable-cut-coset' };
    const pfx = [];
    for (const im of node.inv) {
      const leg = findLegalMove(workSim, im);
      if (!leg) return { ok: false, reason: 'coset-return-blocked' };
      workSim.turn(leg, 1);
      pfx.push({ axisNo: im.axisNo, layer: im.layer, angle: leg.angle });
    }
    if (cosetKeyFn(workSim) !== homeCosetKey) return { ok: false, reason: 'coset-return-mismatch' };
    return { ok: true, prefixMoves: pfx, homePartPoses: workSim.getPartPoses(), homeFramePose: Array.from(workSim.getFramePose()) };
  }

  function siftV4VisualGeomGauge(homePP, prefixMoves, homeFramePose, rawNorm, expectedWS = null) {
    const slotKeys = homePP.map((pose, s) => partVisualGeomKey(spec.parts[s], pose));
    const biCands = partsByBaseIdx.map(uList => {
      const rep = repOrbits[partMap[uList[0]].repIdx];
      const list = [];
      for (let x = 0; x < rep.size; x++) {
        const pt = rep.offset + x;
        const usedLocal = [];
        let ok = true;
        for (const u of uList) {
          const k = partVisualGeomKey(spec.parts[u], partOrbits[u][partMap[u].phi[x]]);
          let found = -1;
          if (slotKeys[u] === k && !usedLocal.includes(u)) found = u;
          else {
            for (let s = 0; s < P; s++) if (slotKeys[s] === k && !usedLocal.includes(s)) { found = s; break; }
          }
          if (found < 0) { ok = false; break; }
          usedLocal.push(found);
        }
        if (ok) list.push(pt);
      }
      return list;
    });
    if (!biCands.every(c => c.length > 0)) return null;
    const levelOrder = [];
    for (let l = 0; l <= maxLevel; l++) {
      const hi = homePosInBase[chain.base[l]];
      if (hi >= 0) levelOrder.push({ l, hi });
    }
    const usedSlot = new Uint8Array(P);
    const usedPt = new Uint8Array(reducedDegree);
    const candImg = Int32Array.from(homeBase);
    let gaugeSolved = null;
    let tries = 0;
    const maxV4GaugeTries = (isDisjointV34 || isDisjointV35 || isDisjointV36 || isDisjointV37 || isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41) ? 48 : 256;
    function btLevel(idx, accInv) {
      if (gaugeSolved || tries >= maxV4GaugeTries) return;
      if (idx === levelOrder.length) {
        tries++;
        const res = expandSiftAndVerify(candImg, prefixMoves, rawNorm, 'coset-schreier-sims+sticker-gauge');
        if (res.solved) { gaugeSolved = res; return; }
        if (expectedWS) {
          const candHomePP = new Array(P);
          for (let bi = 0; bi < homeBase.length; bi++) {
            const uList = partsByBaseIdx[bi];
            const rep2 = repOrbits[partMap[uList[0]].repIdx];
            const x2 = candImg[bi] - rep2.offset;
            for (const u of uList) candHomePP[u] = Array.from(partOrbits[u][partMap[u].phi[x2]]);
          }
          restoreNormalizedState(workSim, { framePose: homeFramePose, partPoses: candHomePP });
          let revOk = true;
          for (const rm of invertMoveSequence(prefixMoves)) {
            const leg = findLegalMove(workSim, rm);
            if (!leg) { revOk = false; break; }
            workSim.turn(leg, 1);
          }
          if (revOk) {
            const trueCandNorm = { framePose: Array.from(workSim.getFramePose()), partPoses: workSim.getPartPoses().map(p => Array.from(p)), importedFromStickerCloud: true };
            if (verifyWorldStickersMultisetMatch(spec, expectedWS, trueCandNorm)) {
              const res2 = expandSiftAndVerify(candImg, prefixMoves, trueCandNorm, 'coset-schreier-sims+sticker-gauge-reconstructed');
              if (res2.solved) gaugeSolved = res2;
            }
          }
        }
        return;
      }
      const { l, hi } = levelOrder[idx];
      const b = chain.base[l];
      const uList = partsByBaseIdx[hi];
      const rep = repOrbits[partMap[uList[0]].repIdx];
      for (const pt of biCands[hi]) {
        if (usedPt[pt]) continue;
        const dst = accInv[pt];
        const stp = dst === b ? null : chain.levels[l].paths.get(dst);
        if (dst !== b && !stp) continue;
        const picked = [];
        let ok = true;
        const x = pt - rep.offset;
        for (const u of uList) {
          const k = partVisualGeomKey(spec.parts[u], partOrbits[u][partMap[u].phi[x]]);
          let found = -1;
          if (!usedSlot[u] && slotKeys[u] === k && !picked.includes(u)) found = u;
          else {
            for (let s = 0; s < P; s++) if (!usedSlot[s] && slotKeys[s] === k && !picked.includes(s)) { found = s; break; }
          }
          if (found < 0) { ok = false; break; }
          picked.push(found);
        }
        if (!ok) continue;
        usedPt[pt] = 1;
        for (const s of picked) usedSlot[s] = 1;
        candImg[hi] = pt;
        let nxtInv = accInv;
        if (stp) {
          nxtInv = new Uint16Array(reducedDegree);
          for (let q = 0; q < reducedDegree; q++) nxtInv[q] = stp.invPerm[accInv[q]];
        }
        btLevel(idx + 1, nxtInv);
        for (const s of picked) usedSlot[s] = 0;
        usedPt[pt] = 0;
        if (gaugeSolved || tries >= maxV4GaugeTries) return;
      }
    }
    btLevel(0, Uint16Array.from({ length: reducedDegree }, (_, i) => i));
    return gaugeSolved;
  }

  function siftStickerGaugeAtHome(homePP, prefixMoves, homeFramePose, expectedWS) {
    const { pScale, stickersByPart, partLocalCentroids } = ensureStickerCtx();
    const makeKey = (u, pose) => {
      if (stickersByPart[u].length === 0) return '__STICKERLESS__';
      const ck = quantVec(transformPointMat4(pose, partLocalCentroids[u]), pScale * 0.4);
      return ck + '::' + partStickerOnlyKey(spec.parts[u], pose, pScale);
    };
    const slotKeys = homePP.map((pose, s) => makeKey(s, pose));
    const biCands = partsByBaseIdx.map(uList => {
      const rep = repOrbits[partMap[uList[0]].repIdx];
      const list = [];
      for (let x = 0; x < rep.size; x++) {
        const pt = rep.offset + x;
        const usedLocal = [];
        let ok = true;
        for (const u of uList) {
          const k = makeKey(u, partOrbits[u][partMap[u].phi[x]]);
          let found = -1;
          if (slotKeys[u] === k && !usedLocal.includes(u)) found = u;
          else {
            for (let s = 0; s < P; s++) if (slotKeys[s] === k && !usedLocal.includes(s)) { found = s; break; }
          }
          if (found < 0) { ok = false; break; }
          usedLocal.push(found);
        }
        if (ok) list.push(pt);
      }
      return list;
    });
    if (!biCands.every(c => c.length > 0)) return null;

    const levelOrder = [];
    for (let l = 0; l <= maxLevel; l++) {
      const hi = homePosInBase[chain.base[l]];
      if (hi >= 0) levelOrder.push({ l, hi });
    }
    const usedSlot = new Uint8Array(P);
    const usedPt = new Uint8Array(reducedDegree);
    const candImg = Int32Array.from(homeBase);
    const candHomePP = new Array(P);
    let gaugeSolved = null;
    let tries = 0;
    const revPrefix = invertMoveSequence(prefixMoves);

    function btLevel(idx, accInv) {
      if (gaugeSolved || tries >= 256) return;
      if (idx === levelOrder.length) {
        tries++;
        for (let bi = 0; bi < homeBase.length; bi++) {
          const uList = partsByBaseIdx[bi];
          const rep = repOrbits[partMap[uList[0]].repIdx];
          const x = candImg[bi] - rep.offset;
          for (const u of uList) candHomePP[u] = Array.from(partOrbits[u][partMap[u].phi[x]]);
        }
        restoreNormalizedState(workSim, { framePose: homeFramePose, partPoses: candHomePP });
        let revOk = true;
        for (const rm of revPrefix) {
          const leg = findLegalMove(workSim, rm);
          if (!leg) { revOk = false; break; }
          workSim.turn(leg, 1);
        }
        if (!revOk) return;
        const trueCandNorm = {
          framePose: Array.from(workSim.getFramePose()),
          partPoses: workSim.getPartPoses().map(p => Array.from(p)),
          importedFromStickerCloud: true,
        };
        if (expectedWS && !verifyWorldStickersMultisetMatch(spec, expectedWS, trueCandNorm, pScale)) return;
        const res = expandSiftAndVerify(candImg, prefixMoves, trueCandNorm, 'coset-schreier-sims+bandaging-equivariant-ws');
        if (res.solved) gaugeSolved = res;
        return;
      }
      const { l, hi } = levelOrder[idx];
      const b = chain.base[l];
      const uList = partsByBaseIdx[hi];
      const rep = repOrbits[partMap[uList[0]].repIdx];
      for (const pt of biCands[hi]) {
        if (usedPt[pt]) continue;
        const dst = accInv[pt];
        const stp = dst === b ? null : chain.levels[l].paths.get(dst);
        if (dst !== b && !stp) continue;
        const picked = [];
        let ok = true;
        const x = pt - rep.offset;
        for (const u of uList) {
          const k = makeKey(u, partOrbits[u][partMap[u].phi[x]]);
          let found = -1;
          if (!usedSlot[u] && slotKeys[u] === k && !picked.includes(u)) found = u;
          else {
            for (let s = 0; s < P; s++) if (!usedSlot[s] && slotKeys[s] === k && !picked.includes(s)) { found = s; break; }
          }
          if (found < 0) { ok = false; break; }
          picked.push(found);
        }
        if (!ok) continue;
        usedPt[pt] = 1;
        for (const s of picked) usedSlot[s] = 1;
        candImg[hi] = pt;
        let nxtInv = accInv;
        if (stp) {
          nxtInv = new Uint16Array(reducedDegree);
          for (let q = 0; q < reducedDegree; q++) nxtInv[q] = stp.invPerm[accInv[q]];
        }
        btLevel(idx + 1, nxtInv);
        for (const s of picked) usedSlot[s] = 0;
        usedPt[pt] = 0;
        if (gaugeSolved || tries >= 256) return;
      }
    }
    btLevel(0, Uint16Array.from({ length: reducedDegree }, (_, i) => i));
    return gaugeSolved;
  }

  function trySolveNormalized(norm, tag, expectedWS = null) {
    if (!isFramePoseCompatibleWithAxes(spec, norm.framePose)) return { solved: false, method: 'unreachable-frame-pose' };
    restoreNormalizedState(workSim, norm);
    if (
      workSim.isSolved() &&
      isIdentityMat4(norm.framePose, 1e-4) &&
      norm.partPoses.every((p, u) => frobLookup(partOrbits[u], p) >= 0)
    ) {
      return { solved: true, moves: [], exactInverses: [], canonicalSnapshot: norm, strategy, method: 'already-solved', oracleMaxVertexDiff: 0, oracleMaxFaceVertexDiff: 0, oracleMaxFaceNormalDiff: 0, oracleMaxAxisNormalDiff: 0, oracleSolvedVerified: true };
    }
    const ret = returnToHomeCoset(norm);
    if (!ret.ok) return { solved: false, method: ret.reason };
    const pp = ret.homePartPoses;
    const startImg = new Int32Array(homeBase.length).fill(-1);
    const seenInRep = repOrbits.map(() => new Set());
    let directOk = true;
    let directFail = 'part-pose-outside-home-orbit';
    for (let u = 0; u < P; u++) {
      const oi = frobLookup(partOrbits[u], pp[u]);
      if (oi < 0) { directOk = false; directFail = 'part-pose-outside-home-orbit'; break; }
      const pm = partMap[u];
      const mapped = repOrbits[pm.repIdx].offset + pm.invPhi[oi];
      const bi = partToBaseIdx[u];
      if (startImg[bi] >= 0) {
        if (startImg[bi] !== mapped) { directOk = false; directFail = 'coupled-part-mismatch'; break; }
      } else {
        if (seenInRep[pm.repIdx].has(mapped)) { directOk = false; directFail = 'duplicate-locus-image'; break; }
        seenInRep[pm.repIdx].add(mapped);
        startImg[bi] = mapped;
      }
    }
    if (directOk) {
      const directRes = expandSiftAndVerify(startImg, ret.prefixMoves, norm, tag);
      if (directRes.solved) return directRes;
      directFail = directRes.method;
    }
    if (norm.importedFromStickerCloud) {
      const v4Gauged = siftV4VisualGeomGauge(pp, ret.prefixMoves, ret.homeFramePose, norm, expectedWS);
      if (v4Gauged) return v4Gauged;
      const v10Gauged = siftStickerGaugeAtHome(pp, ret.prefixMoves, ret.homeFramePose, expectedWS);
      if (v10Gauged) return v10Gauged;
    }
    return { solved: false, method: directFail };
  }

  function solveBandagingEquivariantWorldStickers(rawInput) {
    const worldStickers = rawInput.worldStickers;
    let stageNorm = null;
    try {
      stageNorm = normalizeDynamicImportedState(spec, rawInput);
    } catch {}

    if (stageNorm) {
      const fastRes = trySolveNormalized(stageNorm, 'coset-schreier-sims', worldStickers);
      if (fastRes.solved) return fastRes;
    }

    const { probe, pScale, stickersByPart, movableStickerlessParts, partLocalCentroids, allCosetPoses, reachableFrames } = ensureStickerCtx();
    const candidateFrames = specHasMovingFrameAxes(spec) ? reachableFrames : [Array.from(IDENTITY_MAT4)];

    if (stageNorm) {
      const worldPoses = stageNorm.partPoses.map(p => mulMat4(stageNorm.framePose, p));
      for (const candF of candidateFrames) {
        const invF = invertRigidMat4(candF);
        const reParts = probe.parts.map((_, u) =>
          stickersByPart[u].length > 0 ? mulMat4(invF, worldPoses[u]) : Array.from(IDENTITY_MAT4),
        );
        if (movableStickerlessParts.length === 0) {
          const reNorm = { framePose: Array.from(candF), partPoses: reParts, importedFromStickerCloud: true };
          const reRes = trySolveNormalized(reNorm, 'coset-schreier-sims+bestF-reprojection', worldStickers);
          if (reRes.solved) return reRes;
        } else {
          const occupied = new Set();
          for (let u = 0; u < P; u++) {
            if (stickersByPart[u].length > 0) {
              occupied.add(quantVec(transformPointMat4(mulMat4(candF, reParts[u]), partLocalCentroids[u]), pScale * 0.45));
            }
          }
          let slSolved = null;
          let slChecks = 0;
          function searchSL(si) {
            if (slSolved || slChecks >= 64) return;
            if (si === movableStickerlessParts.length) {
              const reNorm = { framePose: Array.from(candF), partPoses: reParts.map(m => Array.from(m)), importedFromStickerCloud: true };
              restoreNormalizedState(workSim, reNorm);
              if (!cosetTree.has(cosetKeyFn(workSim))) return;
              slChecks++;
              const reRes = trySolveNormalized(reNorm, 'coset-schreier-sims+bestF-stickerless-reprojection', worldStickers);
              if (reRes.solved) slSolved = reRes;
              return;
            }
            const q = movableStickerlessParts[si];
            for (const slMat of allCosetPoses[q]) {
              const ck = quantVec(transformPointMat4(mulMat4(candF, slMat), partLocalCentroids[q]), pScale * 0.45);
              if (occupied.has(ck)) continue;
              occupied.add(ck);
              reParts[q] = Array.from(slMat);
              searchSL(si + 1);
              occupied.delete(ck);
              if (slSolved || slChecks >= 64) return;
            }
          }
          searchSL(0);
          if (slSolved) return slSolved;
        }
      }
    }

    const incomingCounts = new Map();
    for (const ws of worldStickers) {
      const wn = unit3(polygonNormal(ws.polygon));
      const k = ws.color + '|' + quantVec(wn, 150) + '|' + worldPolygonKey(ws.polygon, null, pScale);
      incomingCounts.set(k, (incomingCounts.get(k) ?? 0) + 1);
    }
    const activeParts = [];
    for (let u = 0; u < P; u++) if (stickersByPart[u].length > 0) activeParts.push(u);

    for (const candF of candidateFrames) {
      const candsByPart = new Map();
      let frameViable = true;
      for (const u of activeParts) {
        const pStickers = stickersByPart[u];
        const validLocal = [];
        for (const localMat of allCosetPoses[u]) {
          const worldMat = mulMat4(candF, localMat);
          const keys = [];
          let ok = true;
          for (const t of pStickers) {
            const wn = (isDisjointV39 || isDisjointV40 || isDisjointV41)
              ? unit3(polygonNormal(t.polygon.map(pt => transformPointMat4(worldMat, pt))))
              : unit3(transformDirMat4(worldMat, polygonNormal(t.polygon)));
            const k = probe.home[t.id] + '|' + quantVec(wn, 150) + '|' + worldPolygonKey(t.polygon, worldMat, pScale);
            if (!incomingCounts.has(k)) { ok = false; break; }
            keys.push(k);
          }
          if (ok) {
            const ck = quantVec(transformPointMat4(worldMat, partLocalCentroids[u]), (isDisjointV39 || isDisjointV40 || isDisjointV41) ? pScale * 2.0 : pScale * 0.45);
            validLocal.push({ localMat, keys, ck });
          }
        }
        if (!validLocal.length) { frameViable = false; break; }
        candsByPart.set(u, validLocal);
      }
      if (!frameViable) continue;
      for (const q of movableStickerlessParts) {
        candsByPart.set(q, allCosetPoses[q].map(localMat => ({
          localMat,
          keys: [],
          ck: quantVec(transformPointMat4(mulMat4(candF, localMat), partLocalCentroids[q]), (isDisjointV39 || isDisjointV40 || isDisjointV41) ? pScale * 2.0 : pScale * 0.45),
        })));
      }
      const orderedParts = [
        ...activeParts.slice().sort((a, b) => candsByPart.get(a).length - candsByPart.get(b).length || ((isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41) ? stickersByPart[b].length - stickersByPart[a].length : 0)),
        ...movableStickerlessParts,
      ];
      const remCounts = new Map(incomingCounts);
      const usedCentroids = new Set();
      const chosenLocal = probe.parts.map(() => Array.from(IDENTITY_MAT4));
      let solved = null;
      let btSteps = 0;
      let cosetChecks = 0;
      const maxWsBtSteps = (isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41) ? 48000 : 12000;
      const maxWsCosetChecks = (isDisjointV38 || isDisjointV39 || isDisjointV40 || isDisjointV41) ? 64 : 16;

      function bt(idx) {
        if (solved || ++btSteps > maxWsBtSteps || cosetChecks >= maxWsCosetChecks) return;
        if (idx === orderedParts.length) {
          const candNorm = {
            framePose: Array.from(candF),
            partPoses: chosenLocal.map(m => Array.from(m)),
            importedFromStickerCloud: true,
          };
          restoreNormalizedState(workSim, candNorm);
          if (!cosetTree.has(cosetKeyFn(workSim))) return;
          cosetChecks++;
          const res = trySolveNormalized(candNorm, 'coset-schreier-sims+bandaging-equivariant-ws', worldStickers);
          if (res.solved) solved = res;
          return;
        }
        const u = orderedParts[idx];
        for (const cand of candsByPart.get(u)) {
          if (usedCentroids.has(cand.ck)) continue;
          const need = new Map();
          for (const k of cand.keys) need.set(k, (need.get(k) ?? 0) + 1);
          let canTake = true;
          for (const [k, cnt] of need) if ((remCounts.get(k) ?? 0) < cnt) { canTake = false; break; }
          if (!canTake) continue;
          usedCentroids.add(cand.ck);
          for (const [k, cnt] of need) remCounts.set(k, remCounts.get(k) - cnt);
          chosenLocal[u] = cand.localMat;
          bt(idx + 1);
          for (const [k, cnt] of need) remCounts.set(k, remCounts.get(k) + cnt);
          usedCentroids.delete(cand.ck);
          if (solved || btSteps > maxWsBtSteps || cosetChecks >= maxWsCosetChecks) return;
        }
      }
      bt(0);
      if (solved) return solved;
    }
    return { solved: false, moves: null, method: 'unreachable-sticker-cloud' };
  }

  function solve(rawInput) {
    assertNoHistoryPayload(rawInput, 'v41.coset.solve(' + id + ')');
    if (rawInput && typeof rawInput === 'object' && Array.isArray(rawInput.worldStickers)) {
      const wsRes = solveBandagingEquivariantWorldStickers(rawInput);
      if (wsRes.solved) {
        const gAudit = auditWorldStickersGaugeAccuracy(spec, rawInput.worldStickers, wsRes.canonicalSnapshot);
        if (!gAudit.valid) {
          return { solved: false, moves: null, mode, strategy, method: 'gauge-audit-rejected', stats };
        }
        return {
          ...wsRes,
          mode,
          stats,
          gaugeMaxVertexDiff: gAudit.maxVertexDiff,
          gaugeMaxCentroidDiff: gAudit.maxCentroidDiff,
          gaugeMaxNormalAngleRad: gAudit.maxNormalAngleRad,
        };
      }
      return { solved: false, moves: null, mode, strategy, method: wsRes.method ?? 'unreachable-sticker-cloud', stats };
    }
    const rawNorm = normalizeDynamicImportedState(spec, rawInput);
    const res = trySolveNormalized(rawNorm, 'coset-schreier-sims');
    if (res.solved) return { ...res, mode, stats };
    return { solved: false, moves: null, mode, strategy, method: res.method, stats };
  }

  return Object.freeze({
    id,
    supported: true,
    mode,
    strategy,
    stats,
    solve,
  });
}

export const createHomeBlockedCosetV41Solver = createCosetGroupoidV41Solver;
