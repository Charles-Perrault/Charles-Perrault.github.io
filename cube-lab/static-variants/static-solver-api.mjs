// State-only solver API for the shipped static-variants puzzles
// (4 Corners and X-Block). Independently written; reads only the
// public StaticAxisPuzzle engine and puzzles.mjs definitions.
//
//   const S = createSolver('x-block');           // one-time tables
//   const r = S.solve(engine.snapshot());        // or { poses } / { rotations }
//   r = { moves: [{axis, layer, dir}], turns, optimal, lowerBound, method, ms }
//
// Metric: one primitive turn = one engine `turn` call (one TurningAngle step
// of one non-fixed layer). Every answer is replayed in a fresh
// StaticAxisPuzzle (restore -> check/turn each move -> isSolved) before it is
// returned; a failing replay throws.
import { StaticAxisPuzzle } from './static-engine.mjs';
import { PUZZLE_BY_ID } from './puzzles.mjs';
import { buildModel, importPoses, applyT } from './static-solver-model.mjs';
import { fullBFS, solveWithTable, toEngineMove } from './static-solver.mjs';
import { buildPDB, idaStar } from './static-solver-search.mjs';
import { buildChain, isReachable } from './static-solver-group.mjs';

// X-Block: centers + one corner orbit each (found by exploration, see REPORT)
const XBLOCK_PATTERNS = [[0, 3, 5, 8, 10, 13, 2, 7, 9, 12], [0, 3, 5, 8, 10, 13, 4, 6, 11]];

export function createSolver(puzzle, { log = null, alphaPdbParts = 7, alphaMacroDepth = 6 } = {}) {
  const def = typeof puzzle === 'string' ? PUZZLE_BY_ID[puzzle] : puzzle;
  if (!def) throw new Error(`unknown puzzle ${puzzle}`);
  const t0 = Date.now();
  const M = buildModel(def);
  const chain = buildChain(M);
  let method, solveState;
  if (def.id === 'four-corners') {
    const T = fullBFS(M);
    method = 'full-bfs-table';
    solveState = s => ({ moves: solveWithTable(M, T, s), optimal: true });
  } else if (def.id === 'x-block') {
    const pdbs = XBLOCK_PATTERNS.map(ps => buildPDB(M, ps));
    method = 'ida*-pdb';
    solveState = (s, o) => {
      const r = idaStar(M, s, pdbs, { maxNodes: o.maxNodes ?? Infinity, deadline: o.deadline ?? Infinity });
      if (!r.moves) throw new Error('search budget exhausted; proven lower bound ' + r.bound);
      return { moves: r.moves, optimal: true };
    };

  } else {
    throw new Error(`no solver strategy for ${def.id}`);
  }
  log?.(`${def.id}: built ${method} in ${Date.now() - t0} ms`);

  function solve(snapshot, opts = {}) {
    const ts = performance.now();
    const s = importPoses(M, snapshot); // throws on malformed input
    if (!isReachable(chain, s)) throw new Error('state is not reachable from the solved puzzle by legal turns');
    if (M.isGoal(s)) return finish(snapshot, [], true, 0, ts);
    const r = solveState(s, opts);
    return finish(snapshot, r.moves, r.optimal, r.lowerBound ?? r.moves.length, ts, r);
  }
  function finish(snapshot, ms, optimal, lowerBound, ts, extra = {}) {
    const moves = ms.map(toEngineMove);
    const poses = Array.isArray(snapshot) ? snapshot : snapshot.poses;
    if (poses) replayOrThrow(def, poses, moves);
    else { // rotations input: replay from the imported state's representative poses
      const s = importPoses(M, snapshot);
      replayOrThrow(def, Array.from(s, (v, p) => M.rep[p][v]), moves);
    }
    const out = { moves, turns: moves.length, optimal, lowerBound, method, ms: performance.now() - ts };
    if (extra.phase1 != null) { out.phase1 = extra.phase1; out.phase2 = extra.phase2; }
    return out;
  }
  return { id: def.id, model: M, chain, method, solve, buildMs: Date.now() - t0 };
}

export function replayOrThrow(def, poses, moves) {
  const E = new StaticAxisPuzzle(def);
  E.restore(poses);
  for (const m of moves) if (!E.turn(m)) throw new Error('replay: illegal move ' + JSON.stringify(m));
  if (!E.isSolved()) throw new Error('replay: puzzle not solved');
  return true;
}
