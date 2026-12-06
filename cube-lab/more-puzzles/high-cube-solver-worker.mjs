import { solveHighCube } from './high-cube-solver.mjs?v=2';

self.onmessage = ({ data: { dimensions, n, state } }) => {
  try {
    const report = status => self.postMessage({ status });
    self.postMessage({ plan: solveHighCube(dimensions, state, n, report) });
  } catch (error) {
    self.postMessage({ error: error.message || 'Could not solve this position.' });
  }
};
