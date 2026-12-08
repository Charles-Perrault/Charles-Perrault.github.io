import {serialize} from './model.mjs';
import {solve,validate} from './solver.mjs?v=1';
self.onmessage=({data:{snapshot,validateOnly}})=>{
  try{
    if(validateOnly)self.postMessage({state:serialize(validate(snapshot))});
    else self.postMessage({moves:solve(snapshot,(progress,fraction)=>self.postMessage({progress,fraction}))});
  }catch(error){self.postMessage({error:error.message});}
};
