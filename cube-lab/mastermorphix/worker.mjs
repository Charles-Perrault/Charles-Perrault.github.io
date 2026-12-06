import { solve } from './solver.mjs';
self.onmessage = ({data}) => {
  try { self.postMessage({moves: solve(data)}); }
  catch (error) { self.postMessage({error: error.message}); }
};
