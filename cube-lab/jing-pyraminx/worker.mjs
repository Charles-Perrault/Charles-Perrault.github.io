import { solveJing } from './solver.mjs';
self.onmessage = ({ data }) => {
  try {
    const moves = solveJing(data.state, progress => self.postMessage(progress));
    self.postMessage({ moves });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
