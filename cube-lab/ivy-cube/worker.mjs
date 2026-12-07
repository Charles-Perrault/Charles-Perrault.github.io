import { solveIvy } from './solver.mjs';
self.onmessage=({data})=>{
  try{
    const moves=solveIvy(data,(fraction,label)=>self.postMessage({fraction,label}));
    self.postMessage({moves});
  }catch(error){self.postMessage({error:error.message});}
};
