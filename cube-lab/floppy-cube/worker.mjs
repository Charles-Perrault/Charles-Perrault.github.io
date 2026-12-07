import {solveFloppy} from './solver.mjs?v=1';
self.onmessage=({data})=>{
  try{self.postMessage({moves:solveFloppy(data)});}
  catch(error){self.postMessage({error:error.message});}
};
