import { solveCurvyCopter } from './solver.mjs';

self.onmessage = ({data}) => {
  try {
    const moves = solveCurvyCopter(data, (stage, fraction) => self.postMessage({stage, fraction}));
    self.postMessage({moves});
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
