import { solveArchivedSkewbCompy, solveSkewbCompy } from './solver.mjs';
self.onmessage = ({data})=>{
  try { self.postMessage({moves:(data.tips?solveArchivedSkewbCompy:solveSkewbCompy)(data,(fraction,status)=>self.postMessage({fraction,status}))}); }
  catch(e){ self.postMessage({error:e.message}); }
};
