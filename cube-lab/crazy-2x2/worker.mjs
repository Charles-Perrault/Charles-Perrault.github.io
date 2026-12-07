import {solveCrazy} from './solver.mjs?v=1';
self.onmessage=({data})=>{
  try{self.postMessage({moves:solveCrazy(data,(fraction,label)=>self.postMessage({fraction,label}))});}
  catch(error){self.postMessage({error:error.message});}
};
