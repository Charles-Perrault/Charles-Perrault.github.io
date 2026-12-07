import {solveFloppy} from './solver.mjs?v=1';
import {solveSuper} from './super-solver.mjs?v=1';
self.onmessage=({data})=>{
  try{
    const moves=data.superMode?
      solveSuper(data.state,(fraction,label)=>self.postMessage({fraction,label})):
      solveFloppy(data.state);
    self.postMessage({moves});
  }
  catch(error){self.postMessage({error:error.message});}
};
