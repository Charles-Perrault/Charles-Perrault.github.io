import { solveCloverCube } from './solver.mjs';
import { warmShapes } from './shape.mjs';

self.onmessage = ({data}) => {
  if(data?.warmup){ warmShapes(); return; }
  try {
    const moves = solveCloverCube(data, (stage, fraction) => self.postMessage({stage, fraction}));
    self.postMessage({moves});
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
