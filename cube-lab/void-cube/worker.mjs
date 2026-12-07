import { solveVoid } from './solver.mjs?v=1';
self.onmessage = async ({data}) => {
  try {
    const moves = await solveVoid(data, (fraction,label) => self.postMessage({fraction,label}));
    self.postMessage({moves});
  } catch (error) { self.postMessage({error:error.message}); }
};
