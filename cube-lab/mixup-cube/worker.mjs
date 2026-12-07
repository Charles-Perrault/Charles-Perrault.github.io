import { solveMixup } from './solver.mjs';
self.onmessage=({data})=>{
  try{
    const moves=solveMixup(data,(fraction,label)=>self.postMessage({fraction,label}));
    self.postMessage({moves});
  }catch(error){self.postMessage({error:error.message});}
};
