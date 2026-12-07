import { solvePyraminxDuo } from './solver.mjs';

self.onmessage = ({data}) => {
  try {
    const moves = solvePyraminxDuo(data, (label, fraction) => self.postMessage({label, fraction}));
    self.postMessage({moves});
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
