// V30 Compact-Move Cayley-Accelerated Constructive State-Only Groupoid Solver for Lane 2 (Browser Adaptation)

import {
  composePerm,
  createFastLane2SchreierSolver,
  createOnlineSubgroupFilter,
  invertPerm,
  isIdentityPerm,
} from './fast-stabilizer-chain.mjs';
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
} from './lane2-oracle-and-gauge.mjs';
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
import { compactAxisLayerMoves, invertSingleMove } from '../solvers/rc59-dynamic-constructive-solver.mjs';
import {
  closeFinitePoseGroup,
  quantVec,
  restoreNormalizedState,
  worldPolygonKey,
} from '../solvers/rc59-imported-state-codec.mjs';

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

function computePartLayerSpan(part, ax, pose) {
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
  return [iFrom, iTo];
}

function partInMovingLayers(part, axes, pose, axisNo, movingLayers) {
  if (part.vertices.length === 0) return false;
  const [iFrom, iTo] = computePartLayerSpan(part, axes[axisNo], pose);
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

export function buildConstructiveLane2Engine({
  id,
  spec,
  mode,
  strategy,
  assertNoHistoryFn,
  useShapeCoset = false,
  maxCosets = null,
  maxOrbitPerPart = 240,
  maxReducedDegree = 960,
  maxBuildMs = 2400,
  strictBuildBudget = false,
  onProgress = null,
}) {
  let anyStabilizerCacheHit = false;
  const cpuNowMs = () => (typeof process !== 'undefined' && typeof process?.cpuUsage === 'function' ? (() => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; })() : performance.now());
  const buildStart = performance.now();
  const cpuBuildStart = cpuNowMs();
  const effectiveMaxCosets = maxCosets ?? (useShapeCoset ? 4096 : 256);
  const sim = createDynamicSimulator(spec);
  const homeBlockedCount = countBlockedPlanes(sim);
  const P = sim.parts.length;
  const A = sim.axes.length;

  const fastPg = closeFinitePoseGroup(createDynamicSimulator(spec), 240);
  let cosetKeyFn = cutSpanCosetKey;
  if (useShapeCoset) {
    if (fastPg) {
      const hullTable = sim.parts.map(pt =>
        fastPg.grp.map(pose => pt.vertices.map(v => quantVec(transformPointMat4(pose, v), 80)).sort().join(';')),
      );
      cosetKeyFn = s => {
        const pp = s.getPartPoses();
        const hulls = new Array(P);
        for (let u = 0; u < P; u++) {
          const oi = fastPg.lookupPose(pp[u]);
          hulls[u] = oi !== undefined ? hullTable[u][oi] : s.parts[u].vertices.map(v => quantVec(transformPointMat4(pp[u], v), 80)).sort().join(';');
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

  let lastCosetProgAt = buildStart;
  while (queue.length > 0) {
    if (typeof onProgress === 'function' && performance.now() - lastCosetProgAt >= 200) {
      lastCosetProgAt = performance.now();
      onProgress({ stage: 'coset-bfs', elapsedMs: +(lastCosetProgAt - buildStart).toFixed(1), detail: 'Tracing cosets & part orbits (' + ((lastCosetProgAt - buildStart) / 1000).toFixed(1) + 's)…' });
    }
    if (cpuNowMs() - cpuBuildStart > maxBuildMs) {
      throw new Error('Route \'' + id + '\' exceeded maxBuildMs during coset BFS.');
    }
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
      } else if (useShapeCoset ? (mv.axisNo !== 0 || loopMap.size < 1200) : loopMap.size < 450) {
        const other = cosetTree.get(nextKey);
        addLoop([...cur.fwd, fwdMove, ...other.inv], [...other.fwd, invMove, ...cur.inv]);
      }
    }
    if (useShapeCoset && fastPg && curKey !== homeCosetKey) cur.snap = null;
  }

  // Order loops by word length, then minimal |angle| so primitive 72deg/90deg turns precede 144deg/180deg powers
  const sortedLoopDefs = [...loopMap.values()].sort((a, b) =>
    (a.fwd.length - b.fwd.length) ||
    (Math.abs(wrapPi(a.fwd[0].angle)) - Math.abs(wrapPi(b.fwd[0].angle))) ||
    ((b.fwd[0].angle > 0 ? 1 : 0) - (a.fwd[0].angle > 0 ? 1 : 0)),
  );
  const tracedLoops = [];
  const pureFrameMacros = [];
  const addPureMacro = (fwdSeq, invSeq, fp) => {
    const invFp = invertRigidMat4(fp);
    if (frobLookup(pureFrameMacros.map(x => x.mat), fp) < 0) pureFrameMacros.push({ fwd: fwdSeq, inv: invSeq, mat: Array.from(fp) });
    if (frobLookup(pureFrameMacros.map(x => x.mat), invFp) < 0) pureFrameMacros.push({ fwd: invSeq, inv: fwdSeq, mat: invFp });
  };

  const seenLoopSigs = new Set();
  let checkedLoops = 0;
  let cayleyEligible = Boolean(fastPg);
  for (const lw of sortedLoopDefs) {
    if (tracedLoops.length >= 260 || checkedLoops >= 1800) break;
    if (cpuNowMs() - cpuBuildStart > maxBuildMs) {
      throw new Error('Route \'' + id + '\' exceeded maxBuildMs during loop tracing.');
    }
    checkedLoops++;
    sim.reset();
    const trace = [];
    let ok = true;
    for (const m of lw.fwd) {
      const leg = findLegalMove(sim, m);
      if (!leg) { ok = false; break; }
      const res = sim.turn(leg, 1);
      const ax = sim.axes[res.axisNo];
      const rotF = rotationMat4(ax.base, ax.normal, res.angle);
      const invRotF = rotationMat4(ax.base, ax.normal, -res.angle);
      const rotG = cayleyEligible ? fastPg.lookupPose(rotF) : undefined;
      const invRotG = cayleyEligible ? fastPg.lookupPose(invRotF) : undefined;
      if (cayleyEligible && (rotG === undefined || invRotG === undefined)) cayleyEligible = false;
      trace.push({
        axisNo: res.axisNo, movingLayers: res.movingLayers, turnWithAxes: res.turnWithAxes,
        rotF, invRotF, rotG: rotG ?? -1, invRotG: invRotG ?? -1,
      });
    }
    if (ok && cosetKeyFn(sim) === homeCosetKey) {
      const pPoses = sim.getPartPoses();
      const fpNow = sim.getFramePose();
      const partsId = pPoses.every(p => isIdentityMat4(p, 1e-5));
      const frameId = isIdentityMat4(fpNow, 1e-5);
      if (partsId && frameId) continue;
      if (partsId && !frameId) {
        addPureMacro(lw.fwd, lw.inv, fpNow);
        continue;
      }
      const fSig = frameId ? 'I' : [Math.round(fpNow[0] * 50), Math.round(fpNow[1] * 50), Math.round(fpNow[2] * 50), Math.round(fpNow[5] * 50), Math.round(fpNow[6] * 50), Math.round(fpNow[10] * 50)].join(',');
      const sig = fSig + '|' + pPoses.map(p => [Math.round(p[0] * 50), Math.round(p[1] * 50), Math.round(p[2] * 50), Math.round(p[3] * 50), Math.round(p[5] * 50), Math.round(p[6] * 50), Math.round(p[7] * 50), Math.round(p[10] * 50), Math.round(p[11] * 50)].join(',')).join(';');
      if (seenLoopSigs.has(sig)) continue;
      seenLoopSigs.add(sig);
      tracedLoops.push({ ...lw, trace });
    }
  }

  for (const node of cosetTree.values()) {
    if (!node.snap) continue;
    restoreNormalizedState(sim, node.snap);
    const lms = sim.legalMoves().filter(m => Math.abs(wrapPi(m.angle)) > 1e-4 && Math.abs(m.angle) <= Math.PI + 1e-4);
    for (let a = 0; a < A; a++) {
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

  // Cayley-indexed O(1) part-orbit closure when finite pose group covers all trace steps
  const partOrbits = new Array(P);
  const partAction = new Array(P);
  for (let u = 0; u < P; u++) {
    const part = sim.parts[u];
    if (cayleyEligible) {
      const spanCache = new Int32Array(fastPg.G * A).fill(-1);
      const inMovG = (gIdx, axisNo, movingLayers) => {
        if (part.vertices.length === 0) return false;
        let pk = spanCache[gIdx * A + axisNo];
        if (pk < 0) {
          const [iFrom, iTo] = computePartLayerSpan(part, sim.axes[axisNo], fastPg.grp[gIdx]);
          pk = (iFrom << 16) | iTo;
          spanCache[gIdx * A + axisNo] = pk;
        }
        const iFrom = pk >>> 16;
        const iTo = pk & 0xffff;
        for (let l = iFrom; l <= iTo; l++) if (movingLayers[l]) return true;
        return false;
      };
      const stepTraceG = (g0, trace) => {
        let cur = g0;
        for (let i = 0; i < trace.length; i++) {
          const st = trace[i];
          const inMov = inMovG(cur, st.axisNo, st.movingLayers);
          if (!st.turnWithAxes) {
            if (inMov) cur = fastPg.mul[st.rotG][cur];
          } else if (!inMov) {
            cur = fastPg.mul[st.invRotG][cur];
          }
        }
        return cur;
      };
      const orbG = [0];
      const gToOi = new Int16Array(fastPg.G).fill(-1);
      gToOi[0] = 0;
      for (let oi = 0; oi < orbG.length; oi++) {
        if (orbG.length > maxOrbitPerPart) {
          throw new Error('Part ' + u + ' orbit exceeded cap (' + maxOrbitPerPart + ') on \'' + id + '\'.');
        }
        for (let li = 0; li < tracedLoops.length; li++) {
          const nxG = stepTraceG(orbG[oi], tracedLoops[li].trace);
          if (gToOi[nxG] < 0) {
            gToOi[nxG] = orbG.length;
            orbG.push(nxG);
          }
        }
      }
      partOrbits[u] = orbG.map(gi => Array.from(fastPg.grp[gi]));
      partAction[u] = tracedLoops.map(tl =>
        Uint16Array.from({ length: orbG.length }, (_, oi) => gToOi[stepTraceG(orbG[oi], tl.trace)]),
      );
    } else {
      const orb = [Array.from(IDENTITY_MAT4)];
      for (let oi = 0; oi < orb.length; oi++) {
        if (orb.length > maxOrbitPerPart) {
          throw new Error('Part ' + u + ' orbit exceeded cap (' + maxOrbitPerPart + ') on \'' + id + '\'.');
        }
        for (const tl of tracedLoops) {
          const nx = applyTraceToPart(part, sim.axes, orb[oi], tl.trace);
          if (frobLookup(orb, nx) < 0) orb.push(Array.from(nx));
        }
      }
      partOrbits[u] = orb;
      partAction[u] = tracedLoops.map(tl =>
        Uint16Array.from({ length: orb.length }, (_, oi) => frobLookup(orb, applyTraceToPart(part, sim.axes, orb[oi], tl.trace))),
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
    if (reducedDegree > maxReducedDegree) {
      throw new Error('Route \'' + id + '\' exceeded maxReducedDegree (' + maxReducedDegree + ').');
    }
  }


  // Compute S2L spatial axis-peeling order on parts: peel sparsely-populated axes first, leaving one rich Last-Layer axis last
  const partHomeAxes = Array.from({ length: P }, (_, u) => {
    const part = sim.parts[u];
    if (!part.vertices.length) return [];
    const touched = [];
    for (let a = 0; a < A; a++) {
      const [iF, iT] = computePartLayerSpan(part, sim.axes[a], IDENTITY_MAT4);
      // Check if any non-fixed turning layer on axis a captures part u at home
      let mov = false;
      for (let l = iF; l <= iT; l++) {
        if (!sim.axes[a].layers[l].fixed && sim.axes[a].layers[l].availableAngles?.some(ang => Math.abs(wrapPi(ang)) > 1e-4)) {
          mov = true; break;
        }
      }
      if (mov) touched.push(a);
    }
    return touched;
  });
  const partPeelRank = new Int32Array(P);
  {
    const remParts = new Set(Array.from({ length: P }, (_, u) => u));
    const remAxes = new Set(Array.from({ length: A }, (_, a) => a));
    let rank = 0;
    while (remAxes.size > 1) {
      // Pick axis touching the largest count to KEEP for last -> peel axis touching fewest active parts (or non-adjacent shell)
      let pickAx = -1, bestCnt = Infinity;
      for (const a of remAxes) {
        let cnt = 0;
        for (const u of remParts) if (partHomeAxes[u].includes(a)) cnt++;
        if (cnt < bestCnt) { bestCnt = cnt; pickAx = a; }
      }
      remAxes.delete(pickAx);
      // Any remaining part that does NOT touch any remaining unpeeled axis can now be locked early? Wait:
      // Parts that DO NOT touch the surviving Last-Layer axes should be solved FIRST so Last-Layer face turns stay free!
      for (const u of [...remParts]) {
        const touchesSurviving = partHomeAxes[u].some(a => remAxes.has(a));
        if (!touchesSurviving) {
          partPeelRank[u] = rank++;
          remParts.delete(u);
        }
      }
    }
    for (const u of remParts) partPeelRank[u] = rank++;
  }
  const sortedPartOrder = Array.from({ length: P }, (_, u) => u).sort((a, b) => partPeelRank[a] - partPeelRank[b]);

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

  const permKey = p => String.fromCharCode(...p);
  const tracedLoopCount = tracedLoops.length;
  const hasMovFrame = specHasMovingFrameAxes(spec);
  const allowCommutingMerge = !hasMovFrame && pureFrameMacros.length === 0 && cosetTree.size === 1;
  let compactStaticMoves = canonicalizeSameAxisRuns;
  if (allowCommutingMerge && cayleyEligible) {
    sim.reset();
    const moveTemplates = [];
    const tIndex = new Map();
    for (const lm of sim.legalMoves()) {
      if (!lm.movingLayers || typeof lm.movingLayers.length !== 'number') continue;
      const key = lm.axisNo + ':' + lm.layer;
      if (!tIndex.has(key)) {
        tIndex.set(key, moveTemplates.length);
        moveTemplates.push({ axisNo: lm.axisNo, layer: lm.layer, movingLayers: lm.movingLayers });
      }
    }
    const T = moveTemplates.length;
    if (T > 1 && T <= 256) {
      const tComm = new Uint8Array(T * T).fill(1);
      const activeTs = [];
      for (let u = 0; u < P; u++) {
        const part = sim.parts[u];
        if (part.vertices.length === 0) continue;
        const poseList = [...fastPg.grp];
        for (const op of partOrbits[u]) {
          if (frobLookup(poseList, op) < 0) poseList.push(op);
        }
        for (let g = 0; g < poseList.length; g++) {
          const pose = poseList[g];
          activeTs.length = 0;
          for (let t = 0; t < T; t++) {
            const bm = moveTemplates[t];
            if (partInMovingLayers(part, sim.axes, pose, bm.axisNo, bm.movingLayers)) activeTs.push(t);
          }
          for (let i = 0; i < activeTs.length; i++) {
            const ti = activeTs[i];
            const ai = moveTemplates[ti].axisNo;
            for (let j = i + 1; j < activeTs.length; j++) {
              const tj = activeTs[j];
              if (moveTemplates[tj].axisNo !== ai) {
                tComm[ti * T + tj] = 0;
                tComm[tj * T + ti] = 0;
              }
            }
          }
        }
      }
      compactStaticMoves = (moves, maxWin = 80, maxPass = 12) => {
        let cur = canonicalizeSameAxisRuns(moves);
        if (cur.length <= 2) return cur;
        let changed = true;
        let pass = 0;
        while (changed && pass++ < maxPass) {
          changed = false;
          const buf = [];
          for (let i = 0; i < cur.length; i++) {
            const mv = cur[i];
            const tk = tIndex.get(mv.axisNo + ':' + mv.layer);
            if (tk !== undefined && buf.length >= 2) {
              let mergeAt = -1;
              for (let s = buf.length - 1; s >= Math.max(0, buf.length - maxWin); s--) {
                if (buf[s].axisNo === mv.axisNo) {
                  if (s < buf.length - 1) mergeAt = s + 1;
                  break;
                }
                const sk = tIndex.get(buf[s].axisNo + ':' + buf[s].layer);
                if (sk === undefined || !tComm[sk * T + tk]) break;
              }
              if (mergeAt >= 0) {
                buf.splice(mergeAt, 0, mv); changed = true; continue;
              }
            }
            buf.push(mv);
          }
          if (changed) {
            const next = canonicalizeSameAxisRuns(buf);
            if (next.length < cur.length) cur = next;
            else { cur = next; break; }
          }
        }
        return cur;
      };
    }
  }

  // Build equivariance-verified Visual/Sticker Quotient Subsolver when !savedStateDeclaration
  let visualSub = null;
  if (!spec.savedStateDeclaration && cosetTree.size === 1) {
    const pScale = computeWorldStickerScale(spec);
    const visActiveParts = [];
    const partOiToVi = new Array(P).fill(null);
    const visSizes = new Int32Array(P);
    const visAction = new Array(P).fill(null);
    let savedAnyState = false;

    for (const u of sortedPartOrder) {
      const part = spec.parts[u];
      const orb = partOrbits[u];
      const orbLen = orb.length;
      if (orbLen <= 1) { savedAnyState = true; continue; }
      const isVisibleColored = part.visible !== false && part.faces.some(f => f.color >= 0);
      if (!isVisibleColored && cosetTree.size === 1) {
        savedAnyState = true;
        continue;
      }
      let chosenOiToVi = null, chosenV = 0, chosenActs = null;
      const keyModes = cosetTree.size === 1
        ? [pose => partStickerOnlyKey(part, pose, pScale), pose => partVisualGeomKey(part, pose)]
        : [pose => partVisualGeomKey(part, pose)];
      for (const keyFn of keyModes) {
        const keyMap = new Map();
        const oiToVi = new Int16Array(orbLen);
        for (let oi = 0; oi < orbLen; oi++) {
          const vk = keyFn(orb[oi]);
          if (!keyMap.has(vk)) keyMap.set(vk, keyMap.size);
          oiToVi[oi] = keyMap.get(vk);
        }
        const V = keyMap.size;
        if (V <= 1) {
          // Verify V=1 is invariant (trivial) — always true since all orb[oi] map into orb
          chosenV = 1;
          savedAnyState = true;
          break;
        }
        let wellDef = true;
        const actList = [];
        for (let li = 0; li < tracedLoops.length && wellDef; li++) {
          const act = new Int32Array(V).fill(-1);
          const pAct = partAction[u][li];
          for (let oi = 0; oi < orbLen; oi++) {
            const vSrc = oiToVi[oi];
            const vDst = oiToVi[pAct[oi]];
            if (act[vSrc] >= 0 && act[vSrc] !== vDst) { wellDef = false; break; }
            act[vSrc] = vDst;
          }
          if (wellDef) actList.push(Uint16Array.from(act));
        }
        if (wellDef) {
          chosenOiToVi = oiToVi;
          chosenV = V;
          chosenActs = actList;
          if (V < orbLen) savedAnyState = true;
          break;
        }
      }
      if (chosenV === 1) continue;
      if (!chosenActs) {
        chosenV = orbLen;
        chosenOiToVi = Int16Array.from({ length: chosenV }, (_, i) => i);
        chosenActs = partAction[u];
      }
      visActiveParts.push(u);
      partOiToVi[u] = chosenOiToVi;
      visSizes[u] = chosenV;
      visAction[u] = chosenActs;
    }

    if (savedAnyState && visActiveParts.length > 0) {
      const vRepOrbits = [];
      const vPartMap = new Map();
      let vDegree = 0;
      for (const u of visActiveParts) {
        const sz = visSizes[u];
        let matched = null;
        for (let ri = 0; ri < vRepOrbits.length; ri++) {
          const rep = vRepOrbits[ri];
          if (rep.size !== sz) continue;
          const s = rep.uRep;
          for (let c0 = 0; c0 < sz; c0++) {
            const phi = new Int32Array(sz).fill(-1), invPhi = new Int32Array(sz).fill(-1);
            phi[0] = c0; invPhi[c0] = 0;
            const bfs = [0];
            let ok = true;
            for (let bi = 0; bi < bfs.length && ok; bi++) {
              const x = bfs[bi], y = phi[x];
              for (let li = 0; li < tracedLoops.length; li++) {
                const nx = visAction[s][li][x], ny = visAction[u][li][y];
                if (phi[nx] < 0) {
                  if (invPhi[ny] >= 0) { ok = false; break; }
                  phi[nx] = ny; invPhi[ny] = nx; bfs.push(nx);
                } else if (phi[nx] !== ny) { ok = false; break; }
              }
            }
            if (ok && bfs.length === sz) { matched = { repIdx: ri, phi, invPhi }; break; }
          }
          if (matched) break;
        }
        if (!matched) {
          const ri = vRepOrbits.length;
          const idArr = Int32Array.from({ length: sz }, (_, i) => i);
          vRepOrbits.push({ uRep: u, size: sz, offset: vDegree });
          vPartMap.set(u, { repIdx: ri, phi: idArr, invPhi: idArr, homePt: vDegree });
          vDegree += sz;
        } else {
          vPartMap.set(u, { repIdx: matched.repIdx, phi: matched.phi, invPhi: matched.invPhi, homePt: vRepOrbits[matched.repIdx].offset + matched.invPhi[0] });
        }
      }
      if (vDegree > 0 && vDegree <= maxReducedDegree) {
        const vHomeBase = [];
        const vPartToBi = new Map();
        for (const u of visActiveParts) {
          const hp = vPartMap.get(u).homePt;
          let bi = vHomeBase.indexOf(hp);
          if (bi < 0) { bi = vHomeBase.length; vHomeBase.push(hp); }
          vPartToBi.set(u, bi);
        }
        const vSeen = new Set();
        const vCandGens = [];
        for (let li = 0; li < tracedLoops.length; li++) {
          const perm = new Uint16Array(vDegree);
          for (const rep of vRepOrbits) {
            const act = visAction[rep.uRep][li];
            for (let i = 0; i < rep.size; i++) perm[rep.offset + i] = rep.offset + act[i];
          }
          if (isIdentityPerm(perm)) continue;
          const pk = permKey(perm);
          if (vSeen.has(pk)) continue;
          vSeen.add(pk); vSeen.add(permKey(invertPerm(perm)));
          vCandGens.push({ perm, fwd: tracedLoops[li].fwd, inv: tracedLoops[li].inv });
        }
        const vUseFilter = cosetTree.size > 1 && vCandGens.length > 40 && vDegree <= 180;
        const vFilter = vUseFilter ? createOnlineSubgroupFilter(vDegree) : null;
        const vReducedGens = [];
        for (const cg of vCandGens) {
          if (vFilter && !vFilter.tryAddGenerator(cg.perm)) continue;
          vReducedGens.push({
            perm: cg.perm,
            weight: cg.fwd.length,
            move: { idx: vReducedGens.length, dir: 1 },
            invMove: { idx: vReducedGens.length, dir: -1 },
            fwd: cg.fwd,
            inv: cg.inv,
          });
        }
        if (vReducedGens.length > 0) {
          const allowVisualCommuting = allowCommutingMerge && vDegree === reducedDegree;
          let vInc = null;
          try {
            vInc = createFastLane2SchreierSolver(vReducedGens, {
              base: vHomeBase,
              maxBuildMs: Math.max(400, maxBuildMs - (cpuNowMs() - cpuBuildStart)),
              tightenBudgetMs: 750,
              allowCommutingMerge: allowVisualCommuting,
              onProgress,
            });
          } catch (vErr) {
            if (strictBuildBudget) throw vErr;
            try {
              vInc = createFastLane2SchreierSolver(vReducedGens, {
                base: vHomeBase,
                maxBuildMs: 6000,
                tightenBudgetMs: 650,
                lightweightFallback: true,
                allowCommutingMerge: allowVisualCommuting,
                onProgress,
              });
            } catch {
              vInc = null;
            }
          }
          if (vInc) {
            if (vInc.cacheHit) anyStabilizerCacheHit = true;
            const vChain = vInc.getChain();
            const vMaxLevel = vHomeBase.length > 0 ? Math.max(...vHomeBase.map(hb => vChain.base.indexOf(hb))) : -1;
            const vHomePosInBase = new Int32Array(vDegree).fill(-1);
            vHomeBase.forEach((hb, idx) => { vHomePosInBase[hb] = idx; });
            let vOrder = 1n;
            for (const lv of vChain.levels) vOrder *= BigInt(lv.paths.size);
            visualSub = {
              visActiveParts, partOiToVi, vRepOrbits, vPartMap, vHomeBase, vPartToBi,
              reducedDegree: vDegree, reducedGens: vReducedGens, chain: vChain,
              maxLevel: vMaxLevel, homePosInBase: vHomePosInBase, groupOrder: vOrder,
            };
          }
        }
      }
    }
  }

  // Prepare candidateGens for poseSubsolver (built eagerly if !visualSub, or lazily on gauge fallback!)
  const poseCandGens = [];
  {
    const seenPairPerms = new Set();
    for (let li = 0; li < tracedLoops.length; li++) {
      const perm = new Uint16Array(reducedDegree);
      for (const rep of repOrbits) {
        const act = partAction[rep.uRep][li];
        for (let i = 0; i < rep.size; i++) perm[rep.offset + i] = rep.offset + act[i];
      }
      if (isIdentityPerm(perm)) continue;
      const pk = permKey(perm);
      if (seenPairPerms.has(pk)) continue;
      seenPairPerms.add(pk);
      seenPairPerms.add(permKey(invertPerm(perm)));
      poseCandGens.push({ perm, fwd: tracedLoops[li].fwd, inv: tracedLoops[li].inv });
    }
  }
  tracedLoops.length = 0;
  partAction.length = 0;

  let cachedPoseSub = null;
  function ensurePoseSubsolver() {
    if (cachedPoseSub) return cachedPoseSub;
    const useSubgroupFilter = cosetTree.size > 1 && poseCandGens.length > 40 && reducedDegree <= 180;
    const filter = useSubgroupFilter ? createOnlineSubgroupFilter(reducedDegree) : null;
    const reducedGens = [];
    for (const cg of poseCandGens) {
      if (filter && !filter.tryAddGenerator(cg.perm)) continue;
      reducedGens.push({
        perm: cg.perm,
        weight: cg.fwd.length,
        move: { idx: reducedGens.length, dir: 1 },
        invMove: { idx: reducedGens.length, dir: -1 },
        fwd: cg.fwd,
        inv: cg.inv,
      });
    }
    if (reducedGens.length === 0) {
      throw new Error("Route '" + id + "' produced 0 non-identity subgroup generators.");
    }
    let incSolver;
    if (visualSub) {
      incSolver = createFastLane2SchreierSolver(reducedGens, {
        base: homeBase,
        maxBuildMs: strictBuildBudget ? maxBuildMs : 12000,
        tightenBudgetMs: 120,
        lightweightFallback: true,
        allowCommutingMerge,
        onProgress,
      });
    } else {
      if (strictBuildBudget && cpuNowMs() - cpuBuildStart >= maxBuildMs) {
        throw new Error("Route '" + id + "' exceeded strict maxBuildMs before poseSubsolver.");
      }
      try {
        incSolver = createFastLane2SchreierSolver(reducedGens, {
          base: homeBase,
          maxBuildMs: strictBuildBudget ? Math.max(200, maxBuildMs - (cpuNowMs() - cpuBuildStart)) : 6000,
          tightenBudgetMs: strictBuildBudget ? 350 : 750,
          allowCommutingMerge,
          onProgress,
        });
      } catch (pErr) {
        if (strictBuildBudget) throw pErr;
        incSolver = createFastLane2SchreierSolver(reducedGens, {
          base: homeBase,
          maxBuildMs: 12000,
          tightenBudgetMs: 650,
          lightweightFallback: true,
          allowCommutingMerge,
          onProgress,
        });
      }
    }
    if (incSolver.cacheHit) anyStabilizerCacheHit = true;
    const chain = incSolver.getChain();
    const maxLevel = homeBase.length > 0 ? Math.max(...homeBase.map(hb => chain.base.indexOf(hb))) : -1;
    const homePosInBase = new Int32Array(reducedDegree).fill(-1);
    homeBase.forEach((hb, idx) => { homePosInBase[hb] = idx; });
    let groupOrder = 1n;
    for (const lv of chain.levels) groupOrder *= BigInt(lv.paths.size);
    cachedPoseSub = { reducedDegree, reducedGens, homeBase, chain, maxLevel, homePosInBase, groupOrder };
    return cachedPoseSub;
  }

  if (!visualSub) ensurePoseSubsolver();
  const primarySub = visualSub ?? cachedPoseSub;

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

  let lazyBasicMeta = null;
  function ensureBasicStickerMeta() {
    if (lazyBasicMeta) return lazyBasicMeta;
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
    lazyBasicMeta = { probe, pScale, stickersByPart, partLocalCentroids };
    return lazyBasicMeta;
  }

  let lazyStickerCtx = null;
  function ensureStickerCtx() {
    if (lazyStickerCtx) return lazyStickerCtx;
    const { probe, pScale, stickersByPart, partLocalCentroids } = ensureBasicStickerMeta();
    const allCosetPoses = Array.from({ length: P }, () => []);
    const reachableFrames = reachableCosetFrames.map(m => Array.from(m));
    if (fastPg) {
      for (let u = 0; u < P; u++) {
        if (cosetTree.size === 1) {
          for (const m of partOrbits[u]) allCosetPoses[u].push(Array.from(m));
        } else {
          for (const m of fastPg.grp) allCosetPoses[u].push(Array.from(m));
        }
      }
    } else if (cosetTree.size <= 48) {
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
  const stats = Object.freeze({
    id,
    mode,
    cosetQuotient: useShapeCoset ? 'shape-hull-multiset' : 'cut-plane-span',
    cayleyAccelerated: cayleyEligible,
    visualQuotientActive: Boolean(visualSub),
    finitePoseOrder: fastPg ? fastPg.G : null,
    homeBlockedPlanes: homeBlockedCount,
    cosetCount: cosetTree.size,
    loopGeneratorsRaw: tracedLoopCount,
    reducedGenerators: primarySub.reducedGens.length,
    reducedDegree: primarySub.reducedDegree,
    poseReducedDegree: reducedDegree,
    coupledHomeBaseSize: (visualSub ? visualSub.vHomeBase.length : homeBase.length),
    groupOrder: primarySub.groupOrder.toString(),
    macroCount: primarySub.chain.macroCount ?? 0,
    pureFrameMacros: pureFrameMacros.length,
    finiteFrameOrder: finiteFrameMats ? finiteFrameMats.length : null,
    buildMs,
  });

  const workSim = createDynamicSimulator(spec);
  const checkSim = createDynamicSimulator(spec);

  // Linear O(M) visible-sticker + frame + coset cycle pruner on candidate move sequence
  function pruneVisibleMoveCycles(refNorm, moves) {
    if (moves.length <= 2 || moves.length > 2500) return moves;
    const sigOf = s => {
      const fp = s.getFramePose();
      const fk = Math.round(fp[0] * 100) + ',' + Math.round(fp[1] * 100) + ',' + Math.round(fp[2] * 100) + ',' +
                 Math.round(fp[5] * 100) + ',' + Math.round(fp[6] * 100) + ',' + Math.round(fp[10] * 100);
      const sk = s.stickers.map(t => {
        const wp = s.poseFor(t);
        const c = t.center;
        const wx = Math.round((wp[0] * c[0] + wp[1] * c[1] + wp[2] * c[2] + wp[3]) * 250);
        const wy = Math.round((wp[4] * c[0] + wp[5] * c[1] + wp[6] * c[2] + wp[7]) * 250);
        const wz = Math.round((wp[8] * c[0] + wp[9] * c[1] + wp[10] * c[2] + wp[11]) * 250);
        return s.state[t.id] + ':' + wx + ',' + wy + ',' + wz;
      }).sort().join(';');
      return (cosetTree.size > 1 ? cosetKeyFn(s) + '||' : '') + fk + '||' + sk;
    };
    let cur = moves;
    for (let pass = 0; pass < 3; pass++) {
      if (cur.length <= 2) break;
      restoreNormalizedState(checkSim, refNorm);
      const sig0 = sigOf(checkSim);
      const seen = new Map([[sig0, 0]]);
      const kept = [];
      const snaps = [{
        sig: sig0,
        snap: {
          framePose: Array.from(checkSim.getFramePose()),
          partPoses: checkSim.getPartPoses().map(p => Array.from(p)),
        },
      }];
      let legalAll = true;
      for (let i = 0; i < cur.length; i++) {
        const leg = findLegalMove(checkSim, cur[i]);
        if (!leg) { legalAll = false; break; }
        checkSim.turn(leg, 1);
        const sig = sigOf(checkSim);
        if (seen.has(sig)) {
          const keepLen = seen.get(sig);
          while (kept.length > keepLen) {
            kept.pop();
            const popped = snaps.pop();
            seen.delete(popped.sig);
          }
          restoreNormalizedState(checkSim, snaps[keepLen].snap);
          continue;
        }
        kept.push(cur[i]);
        snaps.push({
          sig,
          snap: {
            framePose: Array.from(checkSim.getFramePose()),
            partPoses: checkSim.getPartPoses().map(p => Array.from(p)),
          },
        });
        seen.set(sig, kept.length);
      }
      if (!legalAll || kept.length >= cur.length) break;
      cur = hasMovFrame ? compactAxisLayerMoves(kept) : compactStaticMoves(kept, 80, 12);
    }
    return cur;
  }

  function runSubsolverSiftAndVerify(sub, subHomeBase, startImg, prefixMoves, refNorm, methodTag) {
    const { chain, reducedDegree: deg, reducedGens: rGens, maxLevel: mxLvl, homePosInBase: hpInBase } = sub;

    function siftWords(imgArr, beamWidth = 1) {
      if (beamWidth <= 1) {
        let accInv = Uint16Array.from({ length: deg }, (_, i) => i);
        let estLen = 0;
        const wordNodes = [];
        for (let l = 0; l <= mxLvl; l++) {
          const b = chain.base[l];
          const hi = hpInBase[b];
          if (hi < 0) continue;
          const dst = accInv[imgArr[hi]];
          if (dst === b) continue;
          const stp = chain.levels[l].paths.get(dst);
          if (!stp) return null;
          const nxt = new Uint16Array(deg);
          for (let q = 0; q < deg; q++) nxt[q] = stp.invPerm[accInv[q]];
          accInv = nxt;
          estLen += stp.word.len;
          wordNodes.push(invertWordNode(stp.word, chain.EMPTY_WORD));
        }
        return { estLen, wordNodes };
      }
      let beam = [{ accInv: Uint16Array.from({ length: deg }, (_, i) => i), estLen: 0, wordNodes: [] }];
      for (let l = 0; l <= mxLvl; l++) {
        const b = chain.base[l];
        const hi = hpInBase[b];
        if (hi < 0) continue;
        const nextBeam = [];
        const altMap = chain.altPathsByLevel?.[l];
        for (const state of beam) {
          const dst = state.accInv[imgArr[hi]];
          if (dst === b) {
            let rem = 0;
            for (let h2 = 0; h2 < subHomeBase.length; h2++) if (state.accInv[imgArr[h2]] !== subHomeBase[h2]) rem++;
            nextBeam.push({ ...state, score: state.estLen + rem * 5 });
            continue;
          }
          const alts = altMap?.get(dst) ?? (chain.levels[l].paths.has(dst) ? [chain.levels[l].paths.get(dst)] : null);
          if (!alts) continue;
          for (const stp of alts) {
            const nxt = new Uint16Array(deg);
            for (let q = 0; q < deg; q++) nxt[q] = stp.invPerm[state.accInv[q]];
            let rem = 0;
            for (let h2 = 0; h2 < subHomeBase.length; h2++) if (nxt[imgArr[h2]] !== subHomeBase[h2]) rem++;
            const nEst = state.estLen + stp.word.len;
            nextBeam.push({
              accInv: nxt,
              estLen: nEst,
              wordNodes: [...state.wordNodes, invertWordNode(stp.word, chain.EMPTY_WORD)],
              score: nEst + rem * 5,
            });
          }
        }
        if (!nextBeam.length) return null;
        nextBeam.sort((a, b2) => a.score - b2.score);
        beam = nextBeam.slice(0, beamWidth);
      }
      beam.sort((a, b2) => a.estLen - b2.estLen);
      return { estLen: beam[0].estLen, wordNodes: beam[0].wordNodes };
    }

    function isReplayValidOnSim(candMoves) {
      restoreNormalizedState(checkSim, refNorm);
      for (let i = 0; i < candMoves.length; i++) {
        const leg = findLegalMove(checkSim, candMoves[i]);
        if (!leg) return false;
        checkSim.turn(leg, 1);
      }
      if (pureFrameMacros.length === 0 && cosetTree.size === 1) {
        return checkSim.isSolved() && isIdentityMat4(checkSim.getFramePose(), 1e-4);
      }
      return true;
    }

    function streamToRawMoves(stream, useGenCompact = true) {
      const seq = (useGenCompact && chain.compactGenStream) ? chain.compactGenStream(stream) : stream;
      const loopMoves = [];
      for (const gi of seq) {
        const tok = chain.gens[gi].move;
        const g = rGens[tok.idx];
        loopMoves.push(...(tok.dir > 0 ? g.fwd : g.inv));
      }
      const rawCombined = [...prefixMoves, ...loopMoves];
      return hasMovFrame ? compactAxisLayerMoves(rawCombined) : canonicalizeSameAxisRuns(rawCombined);
    }

    function selectValidBodyMoves(stream, currentBestLen) {
      const rawCanonical = streamToRawMoves(stream, true);
      if (!hasMovFrame && compactStaticMoves !== canonicalizeSameAxisRuns) {
        const slid80 = compactStaticMoves(rawCanonical, 80, 12);
        if (slid80.length < currentBestLen && isReplayValidOnSim(slid80)) return slid80;
        const slid48 = compactStaticMoves(rawCanonical, 48, 8);
        if (slid48.length < currentBestLen && isReplayValidOnSim(slid48)) return slid48;
      }
      if (rawCanonical.length < currentBestLen && isReplayValidOnSim(rawCanonical)) return rawCanonical;
      const rawUncomm = streamToRawMoves(stream, false);
      if (rawUncomm.length < currentBestLen && isReplayValidOnSim(rawUncomm)) return rawUncomm;
      return null;
    }

    function expandWordNodesToStream(prefixGenIdx, wordNodes) {
      const stream = prefixGenIdx >= 0 ? [prefixGenIdx] : [];
      for (const wn of wordNodes) {
        let expanded;
        try {
          expanded = chain.expandWord(wn, chain.invGenOf, 60_000);
        } catch {
          return null;
        }
        for (const gi of expanded) {
          if (stream.length && chain.invGenOf[stream[stream.length - 1]] === gi) stream.pop();
          else {
            stream.push(gi);
            if (stream.length > 25_000) return null;
          }
        }
      }
      return stream;
    }

    const quickSf = siftWords(startImg, 1);
    if (!quickSf) return { solved: false, method: 'unreachable-subgroup-parity' };
    const baseSf = siftWords(startImg, 8) ?? quickSf;
    const siftedCandidates = [{ prefixGenIdx: -1, estLen: baseSf.estLen, wordNodes: baseSf.wordNodes }];
    if (baseSf !== quickSf) {
      siftedCandidates.push({ prefixGenIdx: -1, estLen: quickSf.estLen, wordNodes: quickSf.wordNodes });
    }

    const nextImg = new Int32Array(subHomeBase.length);
    for (let gi = 0; gi < chain.gens.length; gi++) {
      if (chain.genWeights[gi] > 4) continue;
      const gPerm = chain.gens[gi].perm;
      for (let hi = 0; hi < subHomeBase.length; hi++) nextImg[hi] = gPerm[startImg[hi]];
      const sf = siftWords(nextImg, 1);
      if (sf) siftedCandidates.push({ prefixGenIdx: gi, estLen: chain.genWeights[gi] + sf.estLen, wordNodes: sf.wordNodes });
    }
    siftedCandidates.sort((a, b2) => a.estLen - b2.estLen);

    let bestBodyMoves = null;
    let bestFirstStream = null;
    let beamLookaheads = 0;
    for (let k = 0; k < Math.min(12, siftedCandidates.length); k++) {
      const pGi = siftedCandidates[k].prefixGenIdx;
      const trials = [siftedCandidates[k].wordNodes];
      if (pGi >= 0 && beamLookaheads < 4) {
        beamLookaheads++;
        const gPerm = chain.gens[pGi].perm;
        for (let hi = 0; hi < subHomeBase.length; hi++) nextImg[hi] = gPerm[startImg[hi]];
        const sf8 = siftWords(nextImg, 8);
        if (sf8) trials.push(sf8.wordNodes);
      }
      for (const wNodes of trials) {
        const st = expandWordNodesToStream(pGi, wNodes);
        if (!st) continue;
        if (!bestFirstStream) bestFirstStream = st;
        const curCap = bestBodyMoves ? bestBodyMoves.length : Infinity;
        const mvs = selectValidBodyMoves(st, curCap);
        if (mvs) bestBodyMoves = mvs;
      }
    }
    if (!bestBodyMoves) return { solved: false, method: 'word-length-cap-exceeded' };

    // Inverse-element sifting + 1-step inverse lookahead when bestBodyMoves.length > 8
    if (bestFirstStream && bestBodyMoves.length > 8) {
      const comp0 = chain.compactGenStream(bestFirstStream);
      let solvePerm = Uint16Array.from({ length: deg }, (_, i) => i);
      for (const gi of comp0) solvePerm = composePerm(solvePerm, chain.gens[gi].perm);
      const invImg = new Int32Array(subHomeBase.length);
      for (let hi = 0; hi < subHomeBase.length; hi++) invImg[hi] = solvePerm[subHomeBase[hi]];
      const invCands = [];
      const invSf1 = siftWords(invImg, 1);
      if (invSf1) invCands.push({ pGi: -1, estLen: invSf1.estLen, wordNodes: invSf1.wordNodes });
      const invSf8 = siftWords(invImg, 8);
      if (invSf8 && invSf8 !== invSf1) invCands.push({ pGi: -1, estLen: invSf8.estLen, wordNodes: invSf8.wordNodes });
      const invNext = new Int32Array(subHomeBase.length);
      for (let gi = 0; gi < chain.gens.length; gi++) {
        if (chain.genWeights[gi] > 4) continue;
        const gPerm = chain.gens[gi].perm;
        for (let hi = 0; hi < subHomeBase.length; hi++) invNext[hi] = gPerm[invImg[hi]];
        const isf = siftWords(invNext, 1);
        if (isf) invCands.push({ pGi: gi, estLen: chain.genWeights[gi] + isf.estLen, wordNodes: isf.wordNodes });
      }
      invCands.sort((a, b2) => a.estLen - b2.estLen);
      let invBeamCount = 0;
      for (let ic = 0; ic < Math.min(8, invCands.length); ic++) {
        const cand = invCands[ic];
        if (cand.estLen >= bestBodyMoves.length * 1.35) continue;
        const wTrials = [cand.wordNodes];
        if (cand.pGi >= 0 && invBeamCount < 3) {
          invBeamCount++;
          const gPerm = chain.gens[cand.pGi].perm;
          for (let hi = 0; hi < subHomeBase.length; hi++) invNext[hi] = gPerm[invImg[hi]];
          const isf8 = siftWords(invNext, 8);
          if (isf8) wTrials.push(isf8.wordNodes);
        }
        for (const wNodes of wTrials) {
          const invSt = expandWordNodesToStream(cand.pGi, wNodes);
          if (!invSt) continue;
          const rev = new Array(invSt.length);
          for (let i = 0; i < invSt.length; i++) rev[i] = chain.invGenOf[invSt[invSt.length - 1 - i]];
          let ok = true;
          for (let hi = 0; hi < subHomeBase.length; hi++) {
            let pt = startImg[hi];
            for (let i = 0; i < rev.length; i++) pt = chain.gens[rev[i]].perm[pt];
            if (pt !== subHomeBase[hi]) { ok = false; break; }
          }
          if (ok) {
            const invBody = selectValidBodyMoves(rev, bestBodyMoves.length);
            if (invBody) bestBodyMoves = invBody;
          }
        }
      }
    }

    const prunedBody = pruneVisibleMoveCycles(refNorm, bestBodyMoves);
    const bodyTrials = prunedBody.length < bestBodyMoves.length ? [prunedBody, bestBodyMoves] : [bestBodyMoves];

    for (const bodyMoves of bodyTrials) {
      let frameFix = [];
      if (pureFrameMacros.length > 0 || cosetTree.size > 1) {
        restoreNormalizedState(checkSim, refNorm);
        let legalOk = true;
        for (const m of bodyMoves) {
          const leg = findLegalMove(checkSim, m);
          if (!leg) { legalOk = false; break; }
          checkSim.turn(leg, 1);
        }
        if (!legalOk) continue;
        if (!checkSim.isSolved() || !isIdentityMat4(checkSim.getFramePose(), 1e-4)) {
          if (pureFrameMacros.length === 0) continue;
          const uw = unwindFramePose(checkSim.getFramePose());
          if (uw === null) continue;
          frameFix = uw;
        }
      }
      const cands = frameFix.length > 0 ? [compactAxisLayerMoves([...bodyMoves, ...frameFix]), [...bodyMoves, ...frameFix]] : [bodyMoves];
      for (const cand of cands) {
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
    }
    return { solved: false, method: 'verifier-rejected' };
  }

  function poseExpandSiftAndVerify(startImg, prefixMoves, refNorm, methodTag) {
    const poseSub = ensurePoseSubsolver();
    return runSubsolverSiftAndVerify(poseSub, homeBase, startImg, prefixMoves, refNorm, methodTag);
  }

  function tryVisualSolveAtHome(homePP, prefixMoves, refNorm, methodTag) {
    if (!visualSub) return null;
    const vStartImg = new Int32Array(visualSub.vHomeBase.length).fill(-1);
    const vSeenInRep = visualSub.vRepOrbits.map(() => new Set());
    for (let u = 0; u < P; u++) {
      const oi = frobLookup(partOrbits[u], homePP[u]);
      if (oi < 0) return { solved: false, method: 'part-pose-outside-home-orbit' };
      const oiToVi = visualSub.partOiToVi[u];
      if (!oiToVi) continue;
      const vi = oiToVi[oi];
      const pm = visualSub.vPartMap.get(u);
      const mapped = visualSub.vRepOrbits[pm.repIdx].offset + pm.invPhi[vi];
      const bi = visualSub.vPartToBi.get(u);
      if (vStartImg[bi] >= 0) {
        if (vStartImg[bi] !== mapped) return null;
      } else {
        if (vSeenInRep[pm.repIdx].has(mapped)) return null;
        vSeenInRep[pm.repIdx].add(mapped);
        vStartImg[bi] = mapped;
      }
    }
    return runSubsolverSiftAndVerify(visualSub, visualSub.vHomeBase, vStartImg, prefixMoves, refNorm, methodTag);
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

  function siftV4VisualGeomGauge(homePP, prefixMoves, rawNorm) {
    const poseSub = ensurePoseSubsolver();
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
    for (let l = 0; l <= poseSub.maxLevel; l++) {
      const hi = poseSub.homePosInBase[poseSub.chain.base[l]];
      if (hi >= 0) levelOrder.push({ l, hi });
    }
    const usedSlot = new Uint8Array(P);
    const usedPt = new Uint8Array(reducedDegree);
    const candImg = Int32Array.from(homeBase);
    let gaugeSolved = null;
    let tries = 0;
    let visitedNodes = 0;
    const gaugeDeadline = cpuNowMs() + 250;
    function btLevel(idx, accInv) {
      if (gaugeSolved || tries >= 64 || ++visitedNodes > 4000 || ((visitedNodes & 63) === 0 && cpuNowMs() > gaugeDeadline)) return;
      if (idx === levelOrder.length) {
        tries++;
        const res = poseExpandSiftAndVerify(candImg, prefixMoves, rawNorm, 'lane2-schreier-sims+sticker-gauge');
        if (res.solved) gaugeSolved = res;
        return;
      }
      const { l, hi } = levelOrder[idx];
      const b = poseSub.chain.base[l];
      const uList = partsByBaseIdx[hi];
      const rep = repOrbits[partMap[uList[0]].repIdx];
      for (const pt of biCands[hi]) {
        if (usedPt[pt]) continue;
        const dst = accInv[pt];
        const stp = dst === b ? null : poseSub.chain.levels[l].paths.get(dst);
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
        if (gaugeSolved || tries >= 64 || visitedNodes > 4000) return;
      }
    }
    btLevel(0, Uint16Array.from({ length: reducedDegree }, (_, i) => i));
    return gaugeSolved;
  }

  function siftStickerGaugeAtHome(homePP, prefixMoves, homeFramePose, expectedWS) {
    const poseSub = ensurePoseSubsolver();
    const { pScale, stickersByPart, partLocalCentroids } = ensureBasicStickerMeta();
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
    for (let l = 0; l <= poseSub.maxLevel; l++) {
      const hi = poseSub.homePosInBase[poseSub.chain.base[l]];
      if (hi >= 0) levelOrder.push({ l, hi });
    }
    const usedSlot = new Uint8Array(P);
    const usedPt = new Uint8Array(reducedDegree);
    const candImg = Int32Array.from(homeBase);
    const candHomePP = new Array(P);
    let gaugeSolved = null;
    let tries = 0;
    let visitedNodes = 0;
    const gaugeDeadline = cpuNowMs() + 250;
    const revPrefix = invertMoveSequence(prefixMoves);

    function btLevel(idx, accInv) {
      if (gaugeSolved || tries >= 64 || ++visitedNodes > 4000 || ((visitedNodes & 63) === 0 && cpuNowMs() > gaugeDeadline)) return;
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
        const fastVis = visualSub ? tryVisualSolveAtHome(candHomePP, prefixMoves, trueCandNorm, 'lane2-v5-visual-quotient+bandaging-equivariant-ws') : null;
        const res = (fastVis && fastVis.solved) ? fastVis : poseExpandSiftAndVerify(candImg, prefixMoves, trueCandNorm, 'lane2-schreier-sims+bandaging-equivariant-ws');
        if (res.solved) gaugeSolved = res;
        return;
      }
      const { l, hi } = levelOrder[idx];
      const b = poseSub.chain.base[l];
      const uList = partsByBaseIdx[hi];
      const rep = repOrbits[partMap[uList[0]].repIdx];
      for (const pt of biCands[hi]) {
        if (usedPt[pt]) continue;
        const dst = accInv[pt];
        const stp = dst === b ? null : poseSub.chain.levels[l].paths.get(dst);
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
        if (gaugeSolved || tries >= 64 || visitedNodes > 4000) return;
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
      const orc0 = verifyWithDirectWorldOracle(spec, norm, []);
      if (orc0.valid) {
        return {
          solved: true, moves: [], exactInverses: [], canonicalSnapshot: norm, strategy, method: 'already-solved',
          oracleMaxVertexDiff: orc0.maxVertexDiff, oracleMaxFaceVertexDiff: orc0.maxFaceVertexDiff,
          oracleMaxFaceNormalDiff: orc0.maxFaceNormalDiff, oracleMaxAxisNormalDiff: orc0.maxAxisNormalDiff, oracleSolvedVerified: true,
        };
      }
    }
    const ret = returnToHomeCoset(norm);
    if (!ret.ok) return { solved: false, method: ret.reason };
    const pp = ret.homePartPoses;

    let allInHomeOrbits = true;
    for (let u = 0; u < P; u++) {
      if (frobLookup(partOrbits[u], pp[u]) < 0) {
        allInHomeOrbits = false;
        break;
      }
    }

    // Primary V5 compact visual-quotient subsolver (when all parts lie in their home-slot orbits)
    if (visualSub && allInHomeOrbits) {
      const visRes = tryVisualSolveAtHome(pp, ret.prefixMoves, norm, tag + '+v5-visual-quotient');
      if (visRes && visRes.solved) return visRes;
    }

    // Full pose subsolver fallback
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
      const directRes = poseExpandSiftAndVerify(startImg, ret.prefixMoves, norm, tag);
      if (directRes.solved) return directRes;
      directFail = directRes.method;
    }
    if (norm.importedFromStickerCloud) {
      const v4Gauged = siftV4VisualGeomGauge(pp, ret.prefixMoves, norm);
      if (v4Gauged) return v4Gauged;
      const wsGauged = siftStickerGaugeAtHome(pp, ret.prefixMoves, ret.homeFramePose, expectedWS);
      if (wsGauged) return wsGauged;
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
      const fastRes = trySolveNormalized(stageNorm, 'lane2-coset-schreier-sims', worldStickers);
      if (fastRes.solved) return fastRes;
    }

    if (visualSub) ensurePoseSubsolver();
    const wsDeadline = cpuNowMs() + 1500;

    const { probe, pScale, stickersByPart, movableStickerlessParts, partLocalCentroids, allCosetPoses, reachableFrames } = ensureStickerCtx();
    const candidateFrames = specHasMovingFrameAxes(spec) ? reachableFrames : [Array.from(IDENTITY_MAT4)];

    if (stageNorm) {
      const worldPoses = stageNorm.partPoses.map(p => mulMat4(stageNorm.framePose, p));
      for (const candF of candidateFrames) {
        if (cpuNowMs() > wsDeadline) break;
        const invF = invertRigidMat4(candF);
        const reParts = probe.parts.map((_, u) =>
          stickersByPart[u].length > 0 ? mulMat4(invF, worldPoses[u]) : Array.from(IDENTITY_MAT4),
        );
        if (movableStickerlessParts.length === 0) {
          const reNorm = { framePose: Array.from(candF), partPoses: reParts, importedFromStickerCloud: true };
          const reRes = trySolveNormalized(reNorm, 'lane2-schreier-sims+bestF-reprojection', worldStickers);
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
          let slNodes = 0;
          function searchSL(si) {
            if (slSolved || slChecks >= 32 || ++slNodes > 4000 || ((slNodes & 63) === 0 && cpuNowMs() > wsDeadline)) return;
            if (si === movableStickerlessParts.length) {
              const reNorm = { framePose: Array.from(candF), partPoses: reParts.map(m => Array.from(m)), importedFromStickerCloud: true };
              restoreNormalizedState(workSim, reNorm);
              if (!cosetTree.has(cosetKeyFn(workSim))) return;
              slChecks++;
              const reRes = trySolveNormalized(reNorm, 'lane2-schreier-sims+bestF-stickerless-reprojection', worldStickers);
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
              if (slSolved || slChecks >= 32 || slNodes > 4000) return;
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
      if (cpuNowMs() > wsDeadline) break;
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
            const wn = unit3(transformDirMat4(worldMat, polygonNormal(t.polygon)));
            const k = probe.home[t.id] + '|' + quantVec(wn, 150) + '|' + worldPolygonKey(t.polygon, worldMat, pScale);
            if (!incomingCounts.has(k)) { ok = false; break; }
            keys.push(k);
          }
          if (ok) {
            const ck = quantVec(transformPointMat4(worldMat, partLocalCentroids[u]), pScale * 0.45);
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
          ck: quantVec(transformPointMat4(mulMat4(candF, localMat), partLocalCentroids[q]), pScale * 0.45),
        })));
      }
      const orderedParts = [
        ...activeParts.slice().sort((a, b) => candsByPart.get(a).length - candsByPart.get(b).length),
        ...movableStickerlessParts,
      ];
      const remCounts = new Map(incomingCounts);
      const usedCentroids = new Set();
      const chosenLocal = probe.parts.map(() => Array.from(IDENTITY_MAT4));
      let solved = null;
      let btSteps = 0;
      let cosetChecks = 0;

      function bt(idx) {
        if (solved || ++btSteps > 8000 || cosetChecks >= 16 || (btSteps & 63) === 0 && cpuNowMs() > wsDeadline) return;
        if (idx === orderedParts.length) {
          const candNorm = {
            framePose: Array.from(candF),
            partPoses: chosenLocal.map(m => Array.from(m)),
            importedFromStickerCloud: true,
          };
          restoreNormalizedState(workSim, candNorm);
          if (!cosetTree.has(cosetKeyFn(workSim))) return;
          cosetChecks++;
          const res = trySolveNormalized(candNorm, 'lane2-schreier-sims+bandaging-equivariant-ws', worldStickers);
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
          if (solved || btSteps > 16000 || cosetChecks >= 24) return;
        }
      }
      bt(0);
      if (solved) return solved;
    }
    return { solved: false, moves: null, method: 'unreachable-sticker-cloud' };
  }

  function solve(rawInput) {
    if (assertNoHistoryFn) assertNoHistoryFn(rawInput, 'lane2.solve(' + id + ')');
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
    const res = trySolveNormalized(rawNorm, 'lane2-coset-schreier-sims');
    if (res.solved) return { ...res, mode, stats };
    return { solved: false, moves: null, mode, strategy, method: res.method, stats };
  }

  return Object.freeze({
    id,
    supported: true,
    mode,
    strategy,
    stats,
    get stabilizerCacheHit() {
      return anyStabilizerCacheHit;
    },
    solve,
  });
}
