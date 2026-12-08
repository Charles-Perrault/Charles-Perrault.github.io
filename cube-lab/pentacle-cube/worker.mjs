import { solve,validate } from './solver.mjs?v=1';
self.onmessage=({data:{snapshot,validateOnly}})=>{
  try{
    if(validateOnly){self.postMessage({state:validate(snapshot)});return;}
    let i=0;
    const moves=solve(snapshot,progress=>self.postMessage({progress,fraction:[.05,.2,.55][i++]??.85}));
    self.postMessage({moves});
  }catch(error){self.postMessage({error:error.message});}
};
