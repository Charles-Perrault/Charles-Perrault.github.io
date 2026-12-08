import {read} from './model.mjs';
import {solve} from './solver.mjs';
self.onmessage=({data})=>{
  try{
    const moves=solve(read(data),evt=>self.postMessage(evt));
    self.postMessage({moves});
  }catch(error){self.postMessage({error:error.message});}
};
