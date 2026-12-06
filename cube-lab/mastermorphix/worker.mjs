import { solve } from './solver.mjs';
self.onmessage = async ({data}) => {
  try { self.postMessage({moves: await solve(data)}); }
  catch (error) { self.postMessage({error: error.message}); }
};
