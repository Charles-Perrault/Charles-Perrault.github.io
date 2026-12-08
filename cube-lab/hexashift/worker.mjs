import {solveHexashift} from './algebra.mjs';
self.onmessage=({data})=>{
  try {
    const moves=solveHexashift(data,(fraction,label)=>self.postMessage({fraction,label}));
    self.postMessage({moves});
  } catch(error) {self.postMessage({error:error.message});}
};
