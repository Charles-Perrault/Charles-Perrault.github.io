import {solveGearShift} from './solver.mjs';

self.onmessage=({data})=>{
  try {
    const moves=solveGearShift(data,(fraction,label)=>self.postMessage({fraction,label}));
    self.postMessage({moves});
  } catch(error) { self.postMessage({error:error.message}); }
};
