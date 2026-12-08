import { solveRediminx } from './solver.mjs';
self.onmessage = ({data})=>{
  try { self.postMessage({moves:solveRediminx(data,(fraction,status)=>self.postMessage({fraction,status}))}); }
  catch(e){ self.postMessage({error:e.message}); }
};
