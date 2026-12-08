import {read} from './model.mjs';
import {solve} from './solver.mjs';
self.onmessage=({data})=>{
  try{
    const moves=solve(read(data),(n,total)=>self.postMessage({label:'Releasing bandaged axes',fraction:n/total}));
    self.postMessage({moves});
  }catch(error){self.postMessage({error:error.message});}
};
