import {solveMasterSkewb} from './solver.mjs';
self.onmessage=({data})=>{
  try{self.postMessage({moves:solveMasterSkewb(data,(fraction,label)=>self.postMessage({fraction,label}))});}
  catch(error){self.postMessage({error:error.message});}
};
