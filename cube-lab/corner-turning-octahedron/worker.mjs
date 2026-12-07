import { solveCornerOctahedron } from './solver.mjs';
self.onmessage = ({ data }) => {
  try {
    const moves = solveCornerOctahedron(data.state, (fraction, status) => self.postMessage({fraction,status}));
    self.postMessage({ moves });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
