import { solveSquare1 } from './solver.mjs';
import { solveSquare2 } from './square2-solver.mjs';
import { solveSquareStack, squareSnapshot } from './stack-solver.mjs?v=8';
import { solveHybridSquare } from './hybrid-solver.mjs?v=3';

self.onmessage = ({ data: state }) => {
  try {
    const report = status => self.postMessage({ status });
    const draft = squareSnapshot(state);
    let stages;
    try {
      stages = draft.layers !== 3 || draft.variant >= 3 ? solveSquareStack(state, report)
        : draft.split ? solveSquare2(draft) : solveSquare1(draft, report);
    } catch (error) {
      if (error.code !== 'LIMIT' || draft.variant < 5 || draft.variant > 7 || !state.history?.length) throw error;
      report('Restoring shape from recorded moves');
      stages = solveHybridSquare(state, report);
    }
    for (const { moves } of stages) for (const move of moves) {
      const legal = move.slash ? draft.slash() : move.turns ? draft.turnLayers(move.turns) : draft.turn(move.top, move.bottom);
      if (!legal) throw new Error('Square solution replay encountered an invalid move.');
    }
    if (!draft.solved) throw new Error('Square solution replay did not solve the puzzle.');
    self.postMessage({ stages });
  } catch (error) {
    self.postMessage({ error: error.message, code: error.code });
  }
};
