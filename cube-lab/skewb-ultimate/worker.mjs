import { solveUltimate } from './solver.mjs';

self.onmessage = ({ data }) => {
  try {
    const moves = solveUltimate(data.state, (fraction, status) => self.postMessage({ fraction, status }));
    self.postMessage({ moves });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
