import { solvePentultimateMasterUltimate } from './solver.mjs';
self.onmessage=({data})=>{
 try {self.postMessage({moves:solvePentultimateMasterUltimate(data,(fraction,status)=>self.postMessage({fraction,status}))});}
 catch(error){self.postMessage({error:error.message});}
};
