import { solveDiamond } from './solver.mjs';

self.onmessage = ({ data }) => {
  try {
    const moves = solveDiamond(data.state, update => self.postMessage(update));
    self.postMessage({ moves });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
