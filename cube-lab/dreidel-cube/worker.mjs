import {fromState} from './model.mjs';
import {solve} from './solver.mjs';

self.onmessage=({data})=>{
  try{self.postMessage({moves:solve(fromState(data))});}
  catch(error){self.postMessage({error:error.message});}
};
