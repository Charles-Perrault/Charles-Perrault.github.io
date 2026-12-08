import { destinations, homeTypes, movedSlots } from './model.mjs';
const slots=Array.from({length:4},(_,t)=>homeTypes.flatMap((v,i)=>v===t?[i]:[]));
const ranks=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
const rank = x=>ranks.findIndex(r=>r.every((v,i)=>v===x[i]));
export const encodeEdges = permutation=>slots.reduce((out,set)=>{
  const digit=rank(set.map(i=>set.indexOf(permutation[i])));
  if(digit<0)throw Error('Residual edges have the wrong latch types.');
  return out*6+digit;
},0);
const composeDigit=ranks.map(a=>ranks.map(b=>rank(b.map(i=>a[i]))));
export function composeEdges(a,b){
  let out=0,k=1;
  for(let i=0;i<4;i++,k*=6){
    out+=k*composeDigit[a%6][b%6];
    a=Math.floor(a/6);b=Math.floor(b/6);
  }
  return out;
}
export function loopEffect(word){
  let edges=homeTypes.map((_,i)=>i), twists=Array(8).fill(0);
  for(const id of word){
    const c=id>>1, next=edges.slice();
    for(const s of movedSlots[c])next[destinations[id][s]]=edges[s];
    edges=next;
    twists[c]=(twists[c]+(id&1?1:2))%3;
  }
  return [encodeEdges(edges),encodeTips(twists)];
}
export const encodeTips = twists=>twists.reduceRight((k,x)=>3*k+x,0);
export function addTips(a,b){
  let out=0,k=1;
  for(let i=0;i<8;i++,k*=3){
    out+=k*((a%3+b%3)%3);
    a=Math.floor(a/3);b=Math.floor(b/3);
  }
  return out;
}
