import { solve } from './solver.mjs';
self.onmessage=({data})=>{
  try {
    const moves=solve(data,n=>self.postMessage({label:`Checking ${n.toLocaleString()} legal states`}));
    self.postMessage({moves});
  } catch(error) {self.postMessage({error:error.message});}
};
