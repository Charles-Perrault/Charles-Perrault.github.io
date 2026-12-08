import { solveHexaminxMaster } from './solver.mjs';
self.onmessage=({data})=>{
 try {self.postMessage({moves:solveHexaminxMaster(data,(fraction,status)=>self.postMessage({fraction,status}))});}
 catch(error){self.postMessage({error:error.message});}
};
