import { constructiveSolution } from './constructive-solver.mjs?v=shorter-1';
import { plannedSolution, simplifyMoves } from './commutator-planner.mjs';
import { completeSolution } from './complete-solver.mjs';
import { reduceInnerSlices, isOuterReduced } from './reduction.mjs';
import { standardHold, toPattern, verifiedSolution } from './omelettehedron-adapter.mjs';
import { Octahedron } from './puzzle.mjs?v=2';
import { outerProjection } from './outer-projection.mjs';
import { orientationCorrection } from './orientation-solver.mjs';
import { shortSolution } from './short-solve.mjs?v=shorter-1';

const origin = 'https://omelettehedron.arhan.sh';
let instance;

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('cube-lab-fto', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('tables');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function cachedTables(tier) {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('tables');
      const request = transaction.objectStore('tables').get(`omelettehedron:${tier}`);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => db.close();
      transaction.onabort = () => db.close();
    });
  } catch {
    return null;
  }
}

async function cacheTables(tier, tables) {
  try {
    const db = await openDatabase();
    const transaction = db.transaction('tables', 'readwrite');
    transaction.oncomplete = () => db.close();
    transaction.onabort = () => db.close();
    transaction.objectStore('tables').put(tables, `omelettehedron:${tier}`);
  } catch {
    // Browser storage is optional. Keep the tables in the running worker.
  }
}

async function prepareTables(solver, tier, cached) {
  if (cached) {
    postMessage({ status: 'Loading saved solve tables…' });
    try {
      await solver.loadTables(...cached);
      return;
    } catch {
      // Rebuild if the hosted engine no longer accepts the old table format.
    }
  }
  postMessage({ status: tier === 'tiny' ? 'Building solve tables for the first time…' : 'Building larger solve tables for this position…' });
  solver.generate({ tier });
  void cacheTables(tier, solver.exportTables().map(({ blob }) => blob));
}

async function getSolver() {
  if (instance) return instance;
  postMessage({ status: 'Loading Omelettehedron…' });
  let solver;
  try {
    const { FtoSolver, wasmFile } = await import(`${origin}/omelettehedron.mjs`);
    solver = await FtoSolver.create({ wasm: `${origin}/dist/${wasmFile('tiny')}`, onLine: () => {} });
  } catch {
    throw new Error('Could not load Omelettehedron. Check your internet connection and try again.');
  }
  const larger = await cachedTables('small');
  if (larger) await prepareTables(solver, 'small', larger);
  else await prepareTables(solver, 'tiny', await cachedTables('tiny'));
  instance = solver;
  return instance;
}

async function solveOuter(size, state) {
  const projected = size === 3 ? state : outerProjection(size, state);
  const pattern = toPattern(projected);
  const solver = await getSolver();
  postMessage({ status: 'Searching for a solution…' });
  // With seconds=0 the engine runs without a deadline. maxLength is an
  // early-success target, not a bound on how deep the engine can search.
  const result = solver.solvePattern(pattern, { usual: standardHold, seconds: 0, maxLength: 32 });
  if (result.error) throw new Error(result.error.message ?? String(result.error));
  if (result.solution === null || result.solution === undefined) throw new Error('Omelettehedron returned no solution.');
  const moves = verifiedSolution(projected, result.solution);
  if (size === 3) return moves;

  const full = new Octahedron(size);
  full.state.set(state);
  for (const { axis, layer, direction } of moves) full.turn(axis, layer, direction);
  if (full.solved) return moves;
  const correction = orientationCorrection(outerProjection(size, full.state));
  for (const { axis, layer, direction } of correction) full.turn(axis, layer, direction);
  if (!full.solved) throw new Error('The projected solution did not solve every sticker.');
  return [...moves, ...correction];
}

export async function solvePosition(size, state, report = () => {}) {
  const replay = new Octahedron(size), count = Array(8).fill(0);
  if (state?.length !== replay.state.length) throw new RangeError('FTO sticker count does not match the size.');
  for (const color of state) {
    if (!Number.isInteger(color) || color < 0 || color >= count.length) throw new RangeError('Invalid FTO sticker color.');
    count[color]++;
  }
  if (count.some(n => n !== replay.faceArea)) throw new RangeError('The FTO sticker colors are unbalanced.');
  function verified(plan) {
    if (!plan) return null;
    replay.state.set(state);
    try {
      for (const { axis, layer, direction } of plan) replay.turn(axis, layer, direction);
    } catch {
      return null;
    }
    return replay.solved ? plan : null;
  }
  const attempt = solve => { try { return solve(); } catch { return null; } };

  const short = shortSolution(size, state);
  if (short) return short;

  // Use the local piece-orbit solver for 3-layer positions too. It doesn't
  // spend a cold start downloading tables or finding an optimal solution.
  report('Preparing the FTO piece orbits…');
  // Commutator planner first (much shorter plans); the upstream constructive
  // solver stays as the verified fallback.
  const planned = verified(attempt(() => plannedSolution(size, state, (completed, total) =>
    report('Planning the FTO solution…', completed / total))));
  if (planned) return planned;
  const constructive = constructiveSolution(size, state, (completed, total) =>
    report('Planning the FTO solution…', completed / total));
  const direct = verified(constructive && attempt(() => simplifyMoves(constructive))) ?? verified(constructive);
  if (direct) return direct;

  // Reduction and the hosted outer solver are optional accelerators, not
  // terminal failure paths. Never convert a heuristic limit into a timeout.
  try {
    let prefix = [], draft = new Octahedron(size);
    draft.state.set(state);
    if (size > 3 && !isOuterReduced(size, state)) {
      report('Reducing inner slices…');
      prefix = reduceInnerSlices(size, state);
      if (prefix) for (const { axis, layer, direction } of prefix) draft.turn(axis, layer, direction);
    }
    if (prefix) {
      const plan = verified([...prefix, ...await solveOuter(size, draft.state)]);
      if (plan) return plan;
    }
  } catch {
    // The fallback also works when the external engine cannot load.
  }
  const plan = verified(completeSolution(size, state, report));
  if (!plan) throw new Error('FTO solution failed replay verification.');
  return plan;
}

if (typeof self !== 'undefined') self.onmessage = async ({ data: { size, state } }) => {
  try {
    postMessage({ moves: await solvePosition(size, state, (status, fraction) => postMessage({ status, fraction })) });
  } catch (error) {
    postMessage({ error: error.message });
  }
};
