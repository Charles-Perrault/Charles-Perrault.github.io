import { solve } from './solver.mjs';
self.onmessage=({data})=>{
  try {
    const moves=solve(data,label=>self.postMessage({label}));
    self.postMessage({moves});
  } catch(error) { self.postMessage({error:error.message}); }
};
