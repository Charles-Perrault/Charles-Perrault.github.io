import {solve,validate} from './solver.mjs?v=1';
self.onmessage=({data:{snapshot,validateOnly}})=>{
  try{
    if(validateOnly)self.postMessage({state:validate(snapshot)});
    else self.postMessage({moves:solve(snapshot,(progress,fraction)=>self.postMessage({progress,fraction}))});
  }catch(error){self.postMessage({error:error.message});}
};
