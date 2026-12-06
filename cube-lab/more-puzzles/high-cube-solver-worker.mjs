import { solveHighCube } from './high-cube-solver.mjs';

self.onmessage = ({ data: { dimensions, state } }) => {
  try {
    self.postMessage({ plan: solveHighCube(dimensions, state) });
  } catch (error) {
    self.postMessage({ error: error.message || 'Could not solve this position.' });
  }
};
