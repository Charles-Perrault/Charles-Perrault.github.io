import { spatialPuzzle } from './model.mjs?v=6';
import { solveRedi } from './redi-solver.mjs';
import { solveSkewb } from './skewb-solver.mjs';
import { solveTutt } from './tutt-solver.mjs?v=2';
import { solveDodeca } from './dodeca-solver.mjs';

const solvers = {
  redi: [3, solveRedi],
  skewb: [2, solveSkewb],
  tuttminx: [2, solveTutt],
  dodecacopter: [3, solveDodeca],
};

self.onmessage = async ({ data: { kind, state, layers } }) => {
  try {
    if (!Object.hasOwn(solvers, kind)) throw new Error('No solver for this puzzle.');
    let [order, solve] = solvers[kind];
    if (kind === 'tuttminx' && layers > 2) {
      if (!Number.isInteger(layers) || layers > 5) throw new Error('Tuttminx solving supports sizes 2 through 5.');
      order = layers;
      ({ solveHigherTutt: solve } = await import('./tutt-higher-solver.mjs'));
    }
    const puzzle = spatialPuzzle(kind, order);
    const moves = solve(puzzle, state).map(({ turn, direction }) => ({ index: puzzle.moves.indexOf(turn), direction }));
    postMessage({ moves });
  } catch (error) {
    postMessage({ error: error.message });
  }
};
