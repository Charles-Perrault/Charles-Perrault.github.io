import { solveClover } from './model.mjs';

self.onmessage=async ({data})=>{
  try {
    const moves=await solveClover(data,(fraction,label)=>self.postMessage({fraction,label}));
    self.postMessage({moves});
  } catch(error) {
    self.postMessage({error:error.message});
  }
};
