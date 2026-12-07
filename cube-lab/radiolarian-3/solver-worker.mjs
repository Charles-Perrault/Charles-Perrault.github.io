import { solveRadiolarian } from './solver.mjs';

self.onmessage = ({data}) => {
  try {
    const moves = solveRadiolarian(data, (fraction, label) => self.postMessage({fraction, label}));
    self.postMessage({moves});
  } catch (error) {
    self.postMessage({error: error.message});
  }
};
