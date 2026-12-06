import { solve } from './solver.mjs?v=2';
self.onmessage = async ({data}) => {
  try { self.postMessage({moves: await solve(data)}); }
  catch (error) { self.postMessage({error: error.message}); }
};
