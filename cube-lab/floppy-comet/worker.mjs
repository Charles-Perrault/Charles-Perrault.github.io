import {solveComet} from './solver.mjs';
self.onmessage=({data})=>{
  try {
    const moves=solveComet(data.variant,data.snapshot,(fraction,label)=>self.postMessage({fraction,label}));
    self.postMessage({moves});
  } catch(error) {self.postMessage({error:error.message});}
};
