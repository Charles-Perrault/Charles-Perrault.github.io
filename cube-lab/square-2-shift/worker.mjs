import {solveShift} from './solver.mjs';
self.onmessage=({data})=>{
  try {
    const moves=solveShift(data,(fraction,label)=>self.postMessage({fraction,label}));
    self.postMessage({moves});
  } catch(error) {self.postMessage({error:error.message});}
};
