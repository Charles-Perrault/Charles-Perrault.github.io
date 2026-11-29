import { solveSquare1 } from './solver.mjs';
import { solveSquare2 } from './square2-solver.mjs';

self.onmessage = ({ data: state }) => {
  try {
    const stages = state.split ? solveSquare2(state) :
      solveSquare1(state, status => self.postMessage({ status }));
    self.postMessage({ stages });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
