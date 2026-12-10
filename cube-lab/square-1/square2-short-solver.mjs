import { solveByReduction } from './reduction-solver.mjs?v=1';
import { solveSquare2 as solveSquare2Cycles } from './square2-solver.mjs';
import { blockWords } from './square-parity-data.mjs?v=1';
const slashCount = stages => stages.reduce((sum, { moves }) => sum + moves.filter(move => move.slash).length, 0);

// The cycle solver is instant but long (about 90 slashes). Reduction to a
// scaled Square-1 plus block-order words usually needs under 20; keep the
// shorter verified plan, so the cycle solver remains the guaranteed fallback.
export function solveSquare2(state, { milliseconds = 1_500 } = {}) {
  const cycles = solveSquare2Cycles(state);
  let moves = null;
  try {
    moves = solveByReduction(state, 2, { milliseconds, library: blockWords[2], parityCost: 20 });
  } catch {
    moves = null;
  }
  if (!moves || moves.filter(move => move.slash).length >= slashCount(cycles)) return cycles;
  return [{ name: 'Solve Square-2', moves }];
}
