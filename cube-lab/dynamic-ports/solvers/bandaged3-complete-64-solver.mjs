// Portable Complete State-Only Fixed-Bandaged 3x3x3 Solver (Zero Scramble-History Shortcuts)
// Relative-import portable adaptation of bandaged3-complete-64-solver.mjs for the 4 remaining
// RC61 static bandagePorts: #123 (Beni's Cube), #139 (Chest Cube), #145 (Crab Cube), #154 (Danavi Block IV).

import {
  compileBandagedModel,
  LEGAL_REL_MOVES_BY_BLOCKED6,
  NUM_REL_MOVES,
  REL_MOVES,
  REL_MOVE_INV,
} from '../sim/bandaged-solver/bandaged3-model.mjs';
import { createBandaged3Solver } from '../sim/bandaged-solver/bandaged3-solver.mjs';
import {
  stripToStateOnlySnapshot,
  verifySolutionOnCleanSimulator,
} from '../sim/bandaged-solver/independent-verifier.mjs';
import { assertNoHistoryPayload } from './rc59-imported-state-codec.mjs';
import { createPermutationGroupSolver } from './schreier-sims-group-solver.mjs';

function packBlockRot(br, numBlocks) {
  let k = 0n;
  for (let b = 0; b < numBlocks; b++) k = (k << 5n) | BigInt(br[b]);
  return k;
}

function stateToPerm48(st) {
  const p = new Uint16Array(48);
  for (let slot = 0; slot < 8; slot++) {
    const homeC = st.cp[slot];
    const ori = st.co[slot];
    for (let o = 0; o < 3; o++) {
      p[homeC * 3 + o] = slot * 3 + ((o + ori) % 3);
    }
  }
  for (let slot = 0; slot < 12; slot++) {
    const homeE = st.ep[slot];
    const ori = st.eo[slot];
    for (let o = 0; o < 2; o++) {
      p[24 + homeE * 2 + o] = 24 + slot * 2 + (o ^ ori);
    }
  }
  return p;
}

function simplifyRelMoveSequence(model, startSt, relIds) {
  let seq = relIds.slice();
  let changed = true;
  while (changed) {
    changed = false;
    const nextSeq = [];
    let cur = startSt;
    for (let i = 0; i < seq.length; i++) {
      const m1 = REL_MOVES[seq[i]];
      if (i + 1 < seq.length) {
        const m2 = REL_MOVES[seq[i + 1]];
        if (m1.axis === m2.axis && m1.relType === m2.relType) {
          const qSum = (m1.q + m2.q) % 4;
          changed = true;
          if (qSum !== 0) {
            const merged = REL_MOVES.findIndex(o => o.axis === m1.axis && o.relType === m1.relType && o.q === qSum);
            nextSeq.push(merged);
            cur = model.applyRelMove(cur, merged);
          }
          i++;
          continue;
        }
        if (m1.axis === m2.axis && m1.q === m2.q && ((m1.relType === 0 && m2.relType === 1) || (m1.relType === 1 && m2.relType === 0))) {
          const legalHere = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(cur.blockRot)];
          const midId = REL_MOVES.findIndex(o => o.axis === m1.axis && o.relType === 2 && o.q === m1.q);
          if (legalHere.includes(midId)) {
            nextSeq.push(midId);
            cur = model.applyRelMove(cur, midId);
            changed = true;
            i++;
            continue;
          }
        }
      }
      nextSeq.push(seq[i]);
      cur = model.applyRelMove(cur, seq[i]);
    }
    seq = nextSeq;
  }
  return seq;
}

function buildReturnLoopEngine(model) {
  const nb = model.numBlocks;
  const MAX_TREE = 90000;
  const b0 = new Uint8Array(nb);
  const indexByKey = new Map([[packBlockRot(b0, nb), 0]]);
  const brList = [b0];
  const parentIdx = new Int32Array(MAX_TREE).fill(-1);
  const viaMove = new Uint8Array(MAX_TREE);
  const depthArr = new Uint16Array(MAX_TREE);
  const shortLoops = [];
  const deepLoopEdges = [];

  function pathFromRoot(idx) {
    const rev = [];
    let cur = idx;
    while (parentIdx[cur] >= 0) {
      rev.push(viaMove[cur]);
      cur = parentIdx[cur];
    }
    rev.reverse();
    return rev;
  }

  function invPathToRoot(idx) {
    const out = [];
    let cur = idx;
    while (parentIdx[cur] >= 0) {
      out.push(REL_MOVE_INV[viaMove[cur]]);
      cur = parentIdx[cur];
    }
    return out;
  }

  for (let h = 0; h < brList.length && brList.length < MAX_TREE; h++) {
    const cur = brList[h];
    const d = depthArr[h];
    const moves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(cur)];
    for (let i = 0; i < moves.length; i++) {
      const mId = moves[i];
      const nxt = new Uint8Array(nb);
      for (let b = 0; b < nb; b++) {
        nxt[b] = model.BLOCK_NEXT_ROT[(b * 24 + cur[b]) * NUM_REL_MOVES + mId];
      }
      const nk = packBlockRot(nxt, nb);
      const existing = indexByKey.get(nk);
      if (existing === undefined) {
        if (brList.length < MAX_TREE) {
          const nIdx = brList.length;
          indexByKey.set(nk, nIdx);
          brList.push(nxt);
          parentIdx[nIdx] = h;
          viaMove[nIdx] = mId;
          depthArr[nIdx] = d + 1;
        }
      } else if (!(parentIdx[h] === existing && REL_MOVE_INV[viaMove[h]] === mId)) {
        const loopLen = d + 1 + depthArr[existing];
        if (loopLen > 0 && loopLen <= 22 && shortLoops.length < 3000) {
          shortLoops.push([h, mId, existing, loopLen]);
        } else if (loopLen > 22 && loopLen <= 52 && ((h * 31 + mId) % 7 === 0) && deepLoopEdges.length < 3000) {
          deepLoopEdges.push([h, mId, existing, loopLen]);
        }
      }
    }
  }

  shortLoops.sort((a, b) => a[3] - b[3]);
  deepLoopEdges.sort((a, b) => a[3] - b[3]);

  const rawGens = [];
  const seenPerm = new Set();
  const addLoopCandidates = (edges, limit) => {
    for (const [h, mId, existing] of edges) {
      if (rawGens.length >= limit) break;
      const loop = [...pathFromRoot(h), mId, ...invPathToRoot(existing)];
      let st = model.createSolvedState();
      for (const m of loop) st = model.applyRelMove(st, m);
      const perm = stateToPerm48(st);
      if (perm.every((v, idx) => v === idx)) continue;
      const pk = perm.join(',');
      if (seenPerm.has(pk)) continue;
      seenPerm.add(pk);
      const invLoop = loop.slice().reverse().map(m => REL_MOVE_INV[m]);
      rawGens.push({ perm, move: loop, invMove: invLoop });
    }
  };
  addLoopCandidates(shortLoops, 100);
  addLoopCandidates(deepLoopEdges, 150);

  const baseOrder = [];
  for (let i = 24; i < 48; i++) baseOrder.push(i);
  for (let i = 0; i < 24; i++) baseOrder.push(i);

  const groupSolver = rawGens.length > 0
    ? createPermutationGroupSolver(rawGens, {
        base: baseOrder,
        goalBallStates: 10000,
        minkwitzRounds: 1400,
      })
    : null;

  function solveViaReturnGroup(startSt) {
    if (!groupSolver) return null;
    const kStart = packBlockRot(startSt.blockRot, nb);
    let toHome = null;
    const startIdx = indexByKey.get(kStart);
    if (startIdx !== undefined) {
      toHome = invPathToRoot(startIdx);
    } else {
      const seen = new Map([[kStart, []]]);
      const fq = [startSt.blockRot];
      for (let h = 0; h < fq.length && seen.size < 16000; h++) {
        const cur = fq[h];
        const pth = seen.get(packBlockRot(cur, nb));
        const moves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(cur)];
        for (let i = 0; i < moves.length; i++) {
          const mId = moves[i];
          const nxt = new Uint8Array(nb);
          for (let b = 0; b < nb; b++) nxt[b] = model.BLOCK_NEXT_ROT[(b * 24 + cur[b]) * NUM_REL_MOVES + mId];
          const nk = packBlockRot(nxt, nb);
          const hit = indexByKey.get(nk);
          if (hit !== undefined) {
            toHome = [...pth, mId, ...invPathToRoot(hit)];
            break;
          }
          if (!seen.has(nk)) { seen.set(nk, [...pth, mId]); fq.push(nxt); }
        }
        if (toHome) break;
      }
    }
    if (!toHome) return null;

    let homeSt = startSt;
    for (const mId of toHome) homeSt = model.applyRelMove(homeSt, mId);
    if (model.isStateSolved(homeSt)) return simplifyRelMoveSequence(model, startSt, toHome);

    const permRes = groupSolver.solvePermutationState(stateToPerm48(homeSt));
    if (!permRes.solved) return null;

    const rawRel = [...toHome, ...permRes.moves.flat()];
    return simplifyRelMoveSequence(model, startSt, rawRel);
  }

  return { solveViaReturnGroup };
}

export function createPortableBandaged3Solver(rawSpec, solverOpts = {}) {
  const baseSolver = createBandaged3Solver(rawSpec, solverOpts);
  const model = compileBandagedModel(rawSpec);
  let returnEngine = null;

  return {
    strategy: 'constructive-bandaged3-complete',
    solve(stateOnlyInput, callOpts = {}) {
      const t0 = performance.now();
      assertNoHistoryPayload(stateOnlyInput, 'Bandaged-3 state input');
      const stripped = stripToStateOnlySnapshot(stateOnlyInput);
      const fastOpts = {
        exactMaxDepth: 16,
        exactNodeBudget: 25000,
        maxDominoMs: 90,
        beamTiers: [[600, 85]],
        ...callOpts,
      };
      const primary = baseSolver.solve(stripped, fastOpts);
      if (primary.solved) {
        return {
          ...primary,
          strategy: 'constructive-bandaged3-complete',
          elapsedMs: performance.now() - t0,
        };
      }

      returnEngine ??= buildReturnLoopEngine(model);
      const st = model.extractState(stripped);
      const relSol = returnEngine.solveViaReturnGroup(st);
      if (!relSol) return primary;

      let chk = st;
      for (const mId of relSol) chk = model.applyRelMove(chk, mId);
      if (!model.isStateSolved(chk)) return primary;

      const worldMoves = model.relMovesToSimulatorMoves(st.centerRot, relSol, st.blockRot);
      const clean = verifySolutionOnCleanSimulator(model.spec, stripped, worldMoves);
      if (!clean.valid) {
        return {
          solved: false,
          moves: null,
          moveCount: -1,
          method: `return-group-replay-rejected:${clean.reason}`,
          elapsedMs: performance.now() - t0,
        };
      }
      return {
        solved: true,
        moves: worldMoves,
        moveCount: worldMoves.length,
        strategy: 'constructive-bandaged3-complete',
        method: 'block-return-group-minkwitz',
        elapsedMs: performance.now() - t0,
      };
    },
  };
}
