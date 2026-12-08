import { solveCompy } from './solver.mjs';
self.onmessage=({data})=>{
  try{
    const moves=solveCompy(data,(fraction,status)=>self.postMessage({fraction,status}));
    self.postMessage({moves});
  } catch(error){ self.postMessage({error:error.message}); }
};
