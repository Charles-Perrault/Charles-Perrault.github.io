// Constructive Cut-Span Coset Groupoid V4 State-Only Solver
// Supports home-blocked multi-axis Bermuda, vertex-turning Skewb, and bandaged Platonic/prism routes.

import {
  countBlockedPlanes,
  cutSpanCosetKey,
  invertMoveSequence,
  invertRigidMat4,
  isFramePoseCompatibleWithAxes,
  partVisualGeomKey,
  verifyWithDirectWorldOracle,
} from './oracle-and-gauge.mjs';
import {
  V4_HOME_BLOCKED_COSET_IDS,
  assertNoHistoryPayload,
  assertRawUnnormalizedSpec,
} from './v4-solver-scope.mjs';
import { createDynamicSimulator } from './dynamic-simulator.mjs';
import { IDENTITY_MAT4, LAYER_DELTA, isIdentityMat4, mulMat4, rotationMat4, wrapPi } from './math3d.mjs';
import { normalizeDynamicImportedState, verifyDynamicSolutionAndExactInverses } from '../solvers/index.mjs';
import { loadFastGroupPrimitivesSync } from '../solvers/fast-incremental-schreier-sims.mjs';
import { compactAxisLayerMoves, invertSingleMove } from '../solvers/rc59-dynamic-constructive-solver.mjs';
import { restoreNormalizedState } from '../solvers/rc59-imported-state-codec.mjs';

const { isIdentityPerm, createOnlineSubgroupFilter, createIncrementalSchreierSolver } =
  loadFastGroupPrimitivesSync();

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
  const vs = part.vertices;
  let mn = Infinity;
  let mx = -Infinity;
  for (const v of vs) {
    const wx = pose[0] * v[0] + pose[1] * v[1] + pose[2] * v[2] + pose[3];
    const wy = pose[4] * v[0] + pose[5] * v[1] + pose[6] * v[2] + pose[7];
    const wz = pose[8] * v[0] + pose[9] * v[1] + pose[10] * v[2] + pose[11];
    const d =
      (wx - ax.base[0]) * ax.normal[0] +
      (wy - ax.base[1]) * ax.normal[1] +
      (wz - ax.base[2]) * ax.normal[2];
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
  return b10 * 4 + bZ + Math.max(0, 3 - (fp[0] + fp[5] + fp[10]));
}

export function createHomeBlockedCosetV4Solver({ id, spec, maxCosets = 256, maxOrbitPerPart = 240 }) {
  if (typeof id !== 'string' || !V4_HOME_BLOCKED_COSET_IDS.has(id)) {
    throw new Error(`Route '${id}' is outside admitted V4 home-blocked coset scope.`);
  }
  assertRawUnnormalizedSpec(spec);

  const buildStart = performance.now();
  const sim = createDynamicSimulator(spec);
  const homeBlockedCount = countBlockedPlanes(sim);
  if (homeBlockedCount === 0) {
    throw new Error(`Route '${id}' has 0 home-blocked planes; expected home-blocked puzzle.`);
  }

  const P = sim.parts.length;
  const homeCosetKey = cutSpanCosetKey(sim);
  const cosetTree = new Map([
    [
      homeCosetKey,
      {
        fwd: [],
        inv: [],
        fwdTrace: [],
        snap: {
          framePose: Array.from(sim.getFramePose()),
          partPoses: sim.getPartPoses().map(p => Array.from(p)),
        },
      },
    ],
  ]);
  const queue = [homeCosetKey];
  const loopMap = new Map();

  while (queue.length > 0) {
    const curKey = queue.shift();
    const cur = cosetTree.get(curKey);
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
      const nextKey = cutSpanCosetKey(sim);
      const fwdMove = { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle };
      const invMove = invertSingleMove(fwdMove);
      if (!cosetTree.has(nextKey)) {
        if (cosetTree.size >= maxCosets) {
          throw new Error(`Route '${id}' exceeded maxCosets (${maxCosets}).`);
        }
        cosetTree.set(nextKey, {
          fwd: [...cur.fwd, fwdMove],
          inv: [invMove, ...cur.inv],
          fwdTrace: [...cur.fwdTrace, stepTrace],
          snap: {
            framePose: Array.from(sim.getFramePose()),
            partPoses: sim.getPartPoses().map(p => Array.from(p)),
          },
        });
        queue.push(nextKey);
      } else {
        const other = cosetTree.get(nextKey);
        const loopFwd = compactAxisLayerMoves([...cur.fwd, fwdMove, ...other.inv]);
        if (loopFwd.length > 0) {
          const sig = loopFwd.map(m => `${m.axisNo}:${m.layer}:${Math.round(wrapPi(m.angle) * 1000)}`).join(',');
          if (!loopMap.has(sig)) {
            loopMap.set(sig, {
              fwd: loopFwd,
              inv: compactAxisLayerMoves([...other.fwd, invMove, ...cur.inv]),
            });
          }
        }
      }
    }
  }

  const tracedLoops = [];
  const pureFrameMacros = [];
  const addPureMacro = (fwdSeq, invSeq, fp) => {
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
      if (!leg) {
        ok = false;
        break;
      }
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
    if (ok && cutSpanCosetKey(sim) === homeCosetKey) {
      if (sim.getPartPoses().every(p => isIdentityMat4(p, 1e-5)) && !isIdentityMat4(sim.getFramePose(), 1e-5)) {
        addPureMacro(lw.fwd, lw.inv, sim.getFramePose());
      }
      tracedLoops.push({ ...lw, trace });
    }
  }

  for (const node of cosetTree.values()) {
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
          m.movingLayers.forEach((v, li) => {
            if (v) usedMask[li] = 1;
          });
          chosenMoves.push({ axisNo: m.axisNo, layer: m.layer, angle: m.angle });
        }
        if (chosenMoves.length < 2) continue;
        const seq = compactAxisLayerMoves([...node.fwd, ...chosenMoves, ...node.inv]);
        sim.reset();
        let ok = true;
        for (const sm of seq) {
          const bm = sim.moves.find(x => x.axisNo === sm.axisNo && x.layer === sm.layer);
          const leg = bm ? sim.options(bm).find(c => Math.abs(wrapPi(c.angle - wrapPi(sm.angle))) < 1e-4) : null;
          if (!leg) {
            ok = false;
            break;
          }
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
    for (let oi = 0; oi < orb.length; oi++) {
      if (orb.length > maxOrbitPerPart) {
        throw new Error(`Part ${u} orbit exceeded cap (${maxOrbitPerPart}) on '${id}'.`);
      }
      for (const tl of tracedLoops) {
        const nx = applyTraceToPart(sim.parts[u], sim.axes, orb[oi], tl.trace);
        if (frobLookup(orb, nx) < 0) orb.push(Array.from(nx));
      }
    }
    partAction[u] = tracedLoops.map(tl =>
      Uint16Array.from({ length: orb.length }, (_, oi) =>
        frobLookup(orb, applyTraceToPart(sim.parts[u], sim.axes, orb[oi], tl.trace)),
      ),
    );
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
              if (invPhi[ny] >= 0) {
                ok = false;
                break;
              }
              phi[nx] = ny;
              invPhi[ny] = nx;
              bfs.push(nx);
            } else if (phi[nx] !== ny) {
              ok = false;
              break;
            }
          }
        }
        if (ok && bfs.length === sz) {
          matched = { repIdx: ri, phi, invPhi };
          break;
        }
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
      partMap[u] = {
        repIdx: matched.repIdx,
        phi: matched.phi,
        invPhi: matched.invPhi,
        homePt: repOrbits[matched.repIdx].offset + matched.invPhi[0],
      };
    }
  }

  const homeBase = [];
  const partToBaseIdx = new Int32Array(P);
  for (let u = 0; u < P; u++) {
    const hp = partMap[u].homePt;
    let bi = homeBase.indexOf(hp);
    if (bi < 0) {
      bi = homeBase.length;
      homeBase.push(hp);
    }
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

  const incSolver = createIncrementalSchreierSolver(reducedGens, {
    base: homeBase,
    minkwitzRounds: 2000,
    maxBuildMs: 2500,
  });
  const chain = incSolver.getChain();
  const maxLevel = Math.max(...homeBase.map(hb => chain.base.indexOf(hb)));
  const homePosInBase = new Int32Array(reducedDegree).fill(-1);
  homeBase.forEach((hb, idx) => {
    homePosInBase[hb] = idx;
  });
  let groupOrder = 1n;
  for (const lv of chain.levels) groupOrder *= BigInt(lv.paths.size);

  let finiteFrameMats = null;
  let finiteFrameUnwind = null;
  if (pureFrameMacros.length > 0) {
    const fMats = [Array.from(IDENTITY_MAT4)];
    const fUnwind = [[]];
    let capped = false;
    for (let qi = 0; qi < fMats.length; qi++) {
      if (fMats.length > 120) {
        capped = true;
        break;
      }
      for (const mac of pureFrameMacros) {
        const nxt = mulMat4(fMats[qi], mac.mat);
        if (frobLookup(fMats, nxt) < 0) {
          fMats.push(Array.from(nxt));
          fUnwind.push([...mac.inv, ...fUnwind[qi]]);
        }
      }
    }
    if (!capped) {
      finiteFrameMats = fMats;
      finiteFrameUnwind = fUnwind;
    }
  }

  const buildMs = +(performance.now() - buildStart).toFixed(2);
  const workSim = createDynamicSimulator(spec);
  const checkSim = createDynamicSimulator(spec);

  function unwindFramePose(startFp) {
    if (isIdentityMat4(startFp, 1e-4)) return [];
    if (finiteFrameMats) {
      const idx = frobLookup(finiteFrameMats, startFp);
      return idx >= 0 ? finiteFrameUnwind[idx] : null;
    }
    let beam = [{ fp: Array.from(startFp), moves: [], h: frameHeuristic(startFp) }];
    const seen = new Set([startFp.map(v => Math.round(v * 1e5)).join(',')]);
    for (let step = 0; step < 400 && beam.length > 0; step++) {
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
      beam = next.slice(0, 48);
    }
    return null;
  }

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
        if (streamedGenIndices.length && chain.invGenOf[streamedGenIndices[streamedGenIndices.length - 1]] === gi) {
          streamedGenIndices.pop();
        } else {
          streamedGenIndices.push(gi);
        }
      }
    }
    const loopMoves = [];
    for (const gi of streamedGenIndices) {
      const tok = chain.gens[gi].move;
      const g = reducedGens[tok.idx];
      loopMoves.push(...(tok.dir > 0 ? g.fwd : g.inv));
    }
    const bodyMoves = compactAxisLayerMoves([...prefixMoves, ...loopMoves]);

    restoreNormalizedState(checkSim, refNorm);
    for (const m of bodyMoves) {
      const bm = checkSim.moves.find(x => x.axisNo === m.axisNo && x.layer === m.layer);
      const leg = bm ? sim.options(bm).find(c => Math.abs(wrapPi(c.angle - wrapPi(m.angle))) < 1e-4) : null;
      const checkLeg = bm ? checkSim.options(bm).find(c => Math.abs(wrapPi(c.angle - wrapPi(m.angle))) < 1e-4) : null;
      if (!checkLeg) return { solved: false, method: 'illegal-body-step' };
      checkSim.turn(checkLeg, 1);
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
        strategy: 'v4-home-blocked-coset-groupoid',
        method: methodTag,
        oracleMaxVertexDiff: orc.maxVertexDiff,
      };
    }
    return { solved: false, method: 'verifier-rejected' };
  }

  const stats = Object.freeze({
    id,
    mode: 'v4-home-blocked-coset',
    homeBlockedPlanes: homeBlockedCount,
    cosetCount: cosetTree.size,
    loopGeneratorsRaw: tracedLoops.length,
    reducedGenerators: reducedGens.length,
    reducedDegree,
    coupledHomeBaseSize: homeBase.length,
    groupOrder: groupOrder.toString(),
    pureFrameMacros: pureFrameMacros.length,
    finiteFrameOrder: finiteFrameMats ? finiteFrameMats.length : null,
    buildMs,
  });

  function solve(rawInput) {
    assertNoHistoryPayload(rawInput, `v4.coset.solve(${id})`);
    const rawNorm = normalizeDynamicImportedState(spec, rawInput);
    if (!isFramePoseCompatibleWithAxes(spec, rawNorm.framePose)) {
      return {
        solved: false,
        moves: null,
        strategy: 'v4-home-blocked-coset-groupoid',
        method: 'unreachable-frame-pose',
        stats,
      };
    }
    restoreNormalizedState(workSim, rawNorm);
    if (workSim.isSolved() && isIdentityMat4(rawNorm.framePose, 1e-4)) {
      return {
        solved: true,
        moves: [],
        exactInverses: [],
        strategy: 'v4-home-blocked-coset-groupoid',
        method: 'already-solved',
        oracleMaxVertexDiff: 0,
        stats,
      };
    }

    const node = cosetTree.get(cutSpanCosetKey(workSim));
    if (!node) {
      return { solved: false, moves: null, strategy: 'v4-home-blocked-coset-groupoid', method: 'unreachable-cut-coset', stats };
    }

    const prefixMoves = [];
    for (const im of node.inv) {
      const bm = workSim.moves.find(x => x.axisNo === im.axisNo && x.layer === im.layer);
      const leg = bm ? workSim.options(bm).find(c => Math.abs(wrapPi(c.angle - wrapPi(im.angle))) < 1e-4) : null;
      if (!leg) {
        return { solved: false, moves: null, strategy: 'v4-home-blocked-coset-groupoid', method: 'coset-return-blocked', stats };
      }
      workSim.turn(leg, 1);
      prefixMoves.push({ axisNo: im.axisNo, layer: im.layer, angle: leg.angle });
    }

    const pp = workSim.getPartPoses();
    const startImg = new Int32Array(homeBase.length).fill(-1);
    const seenInRep = repOrbits.map(() => new Set());
    let directOk = true;
    let directFail = 'part-pose-outside-home-orbit';
    for (let u = 0; u < P; u++) {
      const oi = frobLookup(partOrbits[u], pp[u]);
      if (oi < 0) {
        directOk = false;
        directFail = 'part-pose-outside-home-orbit';
        break;
      }
      const pm = partMap[u];
      const mapped = repOrbits[pm.repIdx].offset + pm.invPhi[oi];
      const bi = partToBaseIdx[u];
      if (startImg[bi] >= 0) {
        if (startImg[bi] !== mapped) {
          directOk = false;
          directFail = 'coupled-part-mismatch';
          break;
        }
      } else {
        if (seenInRep[pm.repIdx].has(mapped)) {
          directOk = false;
          directFail = 'duplicate-locus-image';
          break;
        }
        seenInRep[pm.repIdx].add(mapped);
        startImg[bi] = mapped;
      }
    }

    if (directOk) {
      const directRes = expandSiftAndVerify(startImg, prefixMoves, rawNorm, 'coset-schreier-sims');
      if (directRes.solved) return { ...directRes, stats };
      directFail = directRes.method;
    }

    if (rawNorm.importedFromStickerCloud) {
      const slotKeys = pp.map((pose, s) => partVisualGeomKey(spec.parts[s], pose));
      const biCands = partsByBaseIdx.map(uList => {
        const ri = partMap[uList[0]].repIdx;
        const rep = repOrbits[ri];
        const list = [];
        for (let x = 0; x < rep.size; x++) {
          const pt = rep.offset + x;
          const usedLocal = [];
          let ok = true;
          for (const u of uList) {
            const oi = partMap[u].phi[x];
            const k = partVisualGeomKey(spec.parts[u], partOrbits[u][oi]);
            let found = -1;
            if (slotKeys[u] === k && !usedLocal.includes(u)) found = u;
            else {
              for (let s = 0; s < P; s++) {
                if (slotKeys[s] === k && !usedLocal.includes(s)) {
                  found = s;
                  break;
                }
              }
            }
            if (found < 0) {
              ok = false;
              break;
            }
            usedLocal.push(found);
          }
          if (ok) list.push(pt);
        }
        return list;
      });

      if (biCands.every(c => c.length > 0)) {
        const levelOrder = [];
        for (let l = 0; l <= maxLevel; l++) {
          const hi = homePosInBase[chain.base[l]];
          if (hi >= 0) levelOrder.push({ l, hi });
        }
        const usedSlot = new Uint8Array(P);
        const usedPt = new Uint8Array(reducedDegree);
        const candImg = new Int32Array(homeBase.length);
        let gaugeSolved = null;
        let tries = 0;

        function btLevel(idx, accInv) {
          if (gaugeSolved || tries >= 512) return;
          if (idx === levelOrder.length) {
            tries++;
            const res = expandSiftAndVerify(candImg, prefixMoves, rawNorm, 'coset-schreier-sims+sticker-gauge');
            if (res.solved) gaugeSolved = res;
            return;
          }
          const { l, hi } = levelOrder[idx];
          const b = chain.base[l];
          const uList = partsByBaseIdx[hi];
          const ri = partMap[uList[0]].repIdx;
          const rep = repOrbits[ri];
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
                for (let s = 0; s < P; s++) {
                  if (!usedSlot[s] && slotKeys[s] === k && !picked.includes(s)) {
                    found = s;
                    break;
                  }
                }
              }
              if (found < 0) {
                ok = false;
                break;
              }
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
            if (gaugeSolved || tries >= 512) return;
          }
        }

        btLevel(0, Uint16Array.from({ length: reducedDegree }, (_, i) => i));
        if (gaugeSolved) return { ...gaugeSolved, stats };
      }
    }

    return {
      solved: false,
      moves: null,
      strategy: 'v4-home-blocked-coset-groupoid',
      method: directFail,
      stats,
    };
  }

  return Object.freeze({
    id,
    supported: true,
    mode: 'v4-home-blocked-coset',
    strategy: 'v4-home-blocked-coset-groupoid',
    stats,
    solve,
  });
}
