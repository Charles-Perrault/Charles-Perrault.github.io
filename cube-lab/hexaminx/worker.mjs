import { solveHexaminx } from './solver.mjs';
self.onmessage=({data})=>{
 try {self.postMessage({moves:solveHexaminx(data,(fraction,status)=>self.postMessage({fraction,status}))});}
 catch(error){self.postMessage({error:error.message});}
};
