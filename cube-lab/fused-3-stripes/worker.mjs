import {solveFusedStripes} from './solver.mjs';

self.onmessage = ({data}) => {
  try {
    const moves = solveFusedStripes(data.state, progress => self.postMessage({progress}));
    self.postMessage({moves});
  } catch (error) { self.postMessage({error:error.message}); }
};
