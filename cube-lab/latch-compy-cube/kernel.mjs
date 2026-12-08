import { destinations, endAt, homeTypes, movedSlots } from './model.mjs';

export const encodeTypes = typeList => typeList.reduce((s,t,i)=>s|(t<<(2*i)),0);
const sameCorner = [1,2];
const transition = destinations.map((dest,i)=>movedSlots[i>>1].map(s=>[2*s,2*dest[s]]));
const masks = movedSlots.map(ss=>ss.reduce((m,i)=>m|(3<<(i*2)),0));
const maskAt = (key,c) => {
  let mask=0;
  for(let j=0;j<3;j++){
    const type=(key>>(2*movedSlots[c][j]))&3;
    if((type&2)===endAt[c][j])mask|=1<<(type&1);
  }
  return mask===0?3:mask===3?0:mask;
};
const nextKey = (key,id) => {
  let next=key&~masks[id>>1];
  for(const [from,to] of transition[id])next|=((key>>from)&3)<<to;
  return next;
};
export const rootKey = encodeTypes(homeTypes);
export function abstractStateTable(report=()=>{}){
  const parent = new Uint8Array(1<<24), keys = new Int32Array(369600);
  keys[0]=rootKey;
  parent[rootKey]=255;
  let size=1;
  for(let i=0;i<size;i++){
    const key=keys[i];
    for(let c=0;c<8;c++){
      const mask=maskAt(key,c);
      for(let sign=0;sign<2;sign++)if(mask&sameCorner[sign]){
        const id=2*c+sign;
        const predecessor=nextKey(key,id^1);
        if(!parent[predecessor]){
          parent[predecessor]=id+1;
          keys[size++]=predecessor;
        }
      }
    }
    if(i%8192===0)report(i);
  }
  return { parent, keys:keys.subarray(0,size) };
}
export function pathFor(key, parent){
  if(!parent[key])throw Error('The latch arrangement is unreachable from solved.');
  const result=[];
  while(key!==rootKey){
    const id=parent[key]-1;
    result.push(id);
    key=nextKey(key,id);
  }
  return result;
}
export function invertPathFrom(key,path){
  const inverse=[];
  for(let i=path.length-1;i>=0;i--){
    const id=path[i];
    if(maskAt(key,id>>1)===3)inverse.push(id^1);
    else inverse.push(id,id);
    key=nextKey(key,id^1);
  }
  return inverse;
}
export function * homeLoops(parent, keys) {
  for(const key of keys){
    const toRoot=pathFor(key,parent), fromRoot=invertPathFrom(rootKey,toRoot);
    for(let c=0;c<8;c++){
      const mask=maskAt(key,c);
      for(let sign=0;sign<2;sign++)if(mask&sameCorner[sign]){
        const id=2*c+sign, next=nextKey(key,id);
        if(parent[key]===id+1)continue;
        yield fromRoot.concat(id,pathFor(next,parent));
      }
    }
  }
}
