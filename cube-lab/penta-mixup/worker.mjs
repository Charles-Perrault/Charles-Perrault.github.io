import {createSolver} from './solver.mjs';
self.onmessage=({data})=>{
  try {
    const moves=createSolver(data.variant).solve(data.state,(fraction,label)=>self.postMessage({fraction,label}));
    self.postMessage({moves});
  }catch(error){self.postMessage({error:error.message});}
};
