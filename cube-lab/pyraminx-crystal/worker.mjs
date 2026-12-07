import {solveCrystal} from './solver.mjs?v=1';
self.onmessage=({data})=>{
  try{
    const moves=solveCrystal(data,(fraction,label)=>self.postMessage({fraction,label}));
    self.postMessage({moves});
  }catch(error){self.postMessage({error:error.message});}
};
