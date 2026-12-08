import {read} from './model.mjs';
import {solve} from './solver.mjs';
self.onmessage=({data})=>{
  try{
    const moves=solve(read(data),label=>self.postMessage({label}));
    self.postMessage({moves});
  }catch(error){self.postMessage({error:error.message});}
};
