import { solveLatchCompy } from './solver.mjs';
self.onmessage = ({ data }) => {
  try { self.postMessage({ moves: solveLatchCompy(data, (status, fraction)=>self.postMessage({status,fraction})) }); }
  catch (error) { self.postMessage({ error: error.message }); }
};
