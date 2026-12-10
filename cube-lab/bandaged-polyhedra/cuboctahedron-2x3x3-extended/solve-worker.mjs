import {solveFromPoses} from './solver.mjs';
self.onmessage = ({data}) => {
  try {
    const r=solveFromPoses(data);
    self.postMessage(r.solved ? {moves:r.moves} : {error:'No legal solution found.'});
  } catch (e) { self.postMessage({error:e.message}); }
};
