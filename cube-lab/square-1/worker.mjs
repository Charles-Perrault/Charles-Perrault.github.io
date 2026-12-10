import { solveSquare1 } from './solver.mjs?v=sq2-short-1';
import { solveSquare2 } from './square2-short-solver.mjs?v=1';
import { solveSquareStack, squareSnapshot } from './stack-solver.mjs?v=9';

self.onmessage = ({ data: state }) => {
  try {
    const report = status => self.postMessage({ status });
    const draft = squareSnapshot(state);
    const stages = draft.layers !== 3 || draft.variant >= 3 ? solveSquareStack(state, report)
      : draft.split ? solveSquare2(draft) : solveSquare1(draft, report);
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
