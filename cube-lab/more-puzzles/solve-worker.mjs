import { spatialPuzzle } from './model.mjs?v=5';
import { solveRedi } from './redi-solver.mjs';
import { solveSkewb } from './skewb-solver.mjs';
import { solveTutt } from './tutt-solver.mjs';
import { solveDodeca } from './dodeca-solver.mjs';

const solvers = {
  redi: [3, solveRedi],
  skewb: [2, solveSkewb],
  tuttminx: [2, solveTutt],
  dodecacopter: [3, solveDodeca],
};

self.onmessage = ({ data: { kind, state } }) => {
  try {
    if (!Object.hasOwn(solvers, kind)) throw new Error('No solver for this puzzle.');
    const [order, solve] = solvers[kind];
    const puzzle = spatialPuzzle(kind, order);
    const moves = solve(puzzle, state).map(({ turn, direction }) => ({ index: puzzle.moves.indexOf(turn), direction }));
    postMessage({ moves });
  } catch (error) {
    postMessage({ error: error.message });
  }
};
