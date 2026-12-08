import {solve} from './solver.mjs';
self.onmessage=({data})=>{
  try{self.postMessage({moves:solve(data.puzzle,data.variant,(fraction,label)=>self.postMessage({fraction,label}))});}
  catch(error){self.postMessage({error:error.message});}
};
