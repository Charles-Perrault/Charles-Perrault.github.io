import { solveMirror } from './solver.mjs?v=3';

self.onmessage = async ({data}) => {
  try {
    const moves = await solveMirror(data, (fraction, label) => self.postMessage({fraction, label}));
    self.postMessage({moves});
  } catch (error) {
    self.postMessage({error: error.message});
  }
};
