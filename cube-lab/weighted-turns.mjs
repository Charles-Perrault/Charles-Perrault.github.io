// Collapse maximal same-axis runs in single-slice HTM, then pack equal
// neighbouring layers as one playback slab. This is opt-in only.
export function createWeightedPlanCompactor(size) {
  const residue=new Uint8Array(size), active=new Uint8Array(size), touched=[];
  let stack=new Uint32Array(1024), length=0, axis=-1;
  const add=(layer,turn)=>{
    if(!active[layer]){active[layer]=1;touched.push(layer);}
    residue[layer]=(residue[layer]+turn)&3;
  };
  function flush(){
    if(touched.length>1)touched.sort((a,b)=>a-b);
    for(const layer of touched){
      const value=residue[layer];active[layer]=0;residue[layer]=0;
      if(!value)continue;
      if(stack.length===length){const larger=new Uint32Array(length*2);larger.set(stack);stack=larger;}
      stack[length++]=(axis<<16)|(layer<<2)|value;
    }
    touched.length=0;
  }
  function push(move){
    const {axis:nextAxis,layer,endLayer=layer,turns}=move;
    if(![0,1,2].includes(nextAxis)||!Number.isInteger(layer)||!Number.isInteger(endLayer)||
       layer<0||endLayer<layer||endLayer>=size||![-1,1,2].includes(turns))throw Error('Invalid weighted center turn.');
    if(nextAxis!==axis){
      flush();axis=nextAxis;
      while(length&&(stack[length-1]>>>16)===axis){const word=stack[--length];add((word>>>2)&0x3fff,word&3);}
    }
    for(let k=layer;k<=endLayer;k++)add(k,turns);
  }
  function finish(output){
    flush();
    let last;
    for(let i=0;i<length;i++){
      const word=stack[i], a=word>>>16,layer=(word>>>2)&0x3fff,t=word&3,turns=t===3?-1:t;
      if(last&&last.axis===a&&last.turns===turns&&last.endLayer+1===layer)last.endLayer=layer;
      else{if(last)output.append(last);last={axis:a,layer,endLayer:layer,turns};}
    }
    if(last)output.append(last);
    return output;
  }
  return { push, finish };
}

export function compactWeightedPlan(moves, size, output) {
  const compactor = createWeightedPlanCompactor(size);
  for (const move of moves) compactor.push(move);
  return compactor.finish(output);
}
