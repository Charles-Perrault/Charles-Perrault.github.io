import { solveSuperX } from './solver.mjs';
self.onmessage=async({data})=>{
  try{
    const moves=await solveSuperX(data,(fraction,label)=>self.postMessage({fraction,label}));
    self.postMessage({moves});
  }catch(error){self.postMessage({error:error.message});}
};
