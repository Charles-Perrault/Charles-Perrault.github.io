import { solveCuboid } from './solver.mjs';

self.onmessage = ({ data }) => {
  try {
    self.postMessage(solveCuboid(data));
  } catch (error) {
    self.postMessage({ status: 'error', message: error.message });
  }
};
