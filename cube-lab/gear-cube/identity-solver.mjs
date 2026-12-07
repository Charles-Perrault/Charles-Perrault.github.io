import { Cube } from '../cube.mjs';
import { action, stabilizer, solvePermutation } from './stabilizer.mjs';
export class StickerIdentity {
 constructor(size,channels){this.size=size;const area=size*size;this.channels=channels??[0,1].map(shift=>new Cube(size,Array.from({length:6},(_,f)=>Uint8Array.from({length:area},(_,i)=>((f*area+i)>>(shift*8))&255))));}
 apply(move){for(const c of this.channels)c.apply(move);}
 permutation(){const n=this.size,area=n*n,map=new Uint16Array(6*area);for(let f=0;f<6;f++)for(let row=0;row<n;row++)for(let col=0;col<n;col++){const id=this.channels[0].stickerAt(f,row,col)+(this.channels[1].stickerAt(f,row,col)<<8);map[id]=f*area+row*n+col;}return map;}
}
const tables=new Map();
export function solveIdentities(state){
 const n=state.size;
 if(n>8)throw Error('Tracked state reduction is available through size 8.');
 let table=tables.get(n);
 if(!table){
  const actions=[];
  for(let axis=0;axis<3;axis++)for(let layer=0;layer<n;layer++){const identity=new StickerIdentity(n),move={axis,layer,turns:2};identity.apply(move);actions.push(...action(identity.permutation(),axis*n+layer));}
  const seeds=[],seen=new Set(),compose=(a,b)=>a.map(i=>b[i]);
  for(let a=0;a<actions.length;a++)for(let b=a+1;b<actions.length;b++){
   if(Math.floor(a/n)===Math.floor(b/n))continue;
   const pair=compose(actions[a].map,actions[b].map);let map=pair;
   for(let power=2;power<=3;power++){
    map=compose(map,pair);if(map.every((v,i)=>v===i))continue;
    const key=map.join(',');if(seen.has(key))continue;seen.add(key);
    const backward=map.slice();map.forEach((v,i)=>backward[v]=i);
    seeds.push({map,backward,word:{parts:Array.from({length:power},()=>[actions[a].word,actions[b].word]).flat(),length:power*2}});
   }
  }
  table=stabilizer([...actions,...seeds],Array.from({length:6*n*n},(_,i)=>i),{
   maxMilliseconds:10000,maxEntries:12000000,
  });tables.set(n,table);
 }
 const runs=[];
 for(const index of solvePermutation(state.permutation(),table)){
  const move=index>>1,axis=Math.floor(move/n),layer=move%n;
  let run=runs.at(-1);
  if(!run||run.axis!==axis){run={axis,layers:new Set()};runs.push(run);}
  if(run.layers.has(layer))run.layers.delete(layer);else run.layers.add(layer);
  if(!run.layers.size)runs.pop();
 }
 const result=runs.flatMap(({axis,layers})=>[...layers].map(layer=>({axis,layer,turns:2})));
 const replay=new StickerIdentity(n,state.channels.map(c=>c.clone()));
 for(const move of result)replay.apply(move);
 if(replay.permutation().some((v,i)=>v!==i))throw Error('Solution verification failed.');
 return result;

}
