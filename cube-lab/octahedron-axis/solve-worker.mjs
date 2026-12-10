import {solveOctahedronAxis} from './solver.mjs';
self.onmessage = ({data}) => {
  try { self.postMessage({moves:solveOctahedronAxis(data).moves}); }
  catch (e) { self.postMessage({error:e.message}); }
};
