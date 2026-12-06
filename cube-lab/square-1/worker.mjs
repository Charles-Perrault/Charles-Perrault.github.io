import { solveSquare1 } from './solver.mjs';
import { solveSquare2 } from './square2-solver.mjs';
import { solveSquareStack } from './stack-solver.mjs?v=7';
import { solveHybridSquare } from './hybrid-solver.mjs?v=2';

self.onmessage = ({ data: state }) => {
  try {
    const report = status => self.postMessage({ status });
    const stages = state.variant >= 5 ? solveHybridSquare(state, report) : state.layers !== 3 || state.variant >= 3 ? solveSquareStack(state, report)
      : state.split ? solveSquare2(state) : solveSquare1(state, report);
    self.postMessage({ stages });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
