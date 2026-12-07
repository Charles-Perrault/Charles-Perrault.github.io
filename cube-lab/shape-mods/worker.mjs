import { solveShapeMod } from './state.mjs';
self.onmessage=async({data})=>{
  try {
    const moves=await solveShapeMod(data,(fraction,label)=>self.postMessage({fraction,label}));
    self.postMessage({moves});
  } catch(error) {
    self.postMessage({error:error.message});
  }
};
