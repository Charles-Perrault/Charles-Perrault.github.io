import { solvePentultimateMasterFused } from './solver.mjs';
self.onmessage=({data})=>{
 try {self.postMessage({moves:solvePentultimateMasterFused(data,(fraction,status)=>self.postMessage({fraction,status}))});}
 catch(error){self.postMessage({error:error.message});}
};
