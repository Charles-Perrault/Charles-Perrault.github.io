import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {algebra,home,moves,pointers,solved,turn,valid} from './model.mjs';
const key=s=>String.fromCharCode(...s);
const inverse=path=>path.slice().reverse().map(m=>moves[m].inverse);
const reverseDepth=2,forwardDepth=2;
let nearHome,table;
function explore(source,depth,visit){
 const root=key(source),seen=new Map([[root,[]]]),queue=[[source,[]]];
 for(const [s,seq] of queue){
  const hit=visit?.(s,seq);if(hit)return hit;
  if(seq.length===depth)continue;
  for(let m=0;m<moves.length;m++){
   if(Math.floor(m/2)===Math.floor(seq.at(-1)/2))continue;
   const next=turn(s,m),k=key(next);if(seen.has(k))continue;
   const extended=[...seq,m];seen.set(k,extended);queue.push([next,extended]);
  }
 }
 return visit?null:seen;
}
export function solve(s,progress=()=>{}){
 if(!valid(s))throw Error('Invalid circle master state');
 if(solved(s))return [];
 nearHome??=explore(home(),reverseDepth);
 const short=explore(s,forwardDepth,(next,path)=>{
   const back=nearHome.get(key(next));
   return back?[...path,...inverse(back)]:null;
 });
 if(short)return verify(short,s);
 progress(.12,'Planning oriented ring and core slots');
 table??=stabilizer(algebra.maps.flatMap((map,i)=>i%2?[]:action(map,i/2)),algebra.base.toSorted((a,b)=>a-b));
 const perm=algebra.maps[0].map((_,i)=>i);
 pointers(s).forEach((v,i)=>perm[algebra.base[i]]=v);
 const plan=solvePermutation(perm,table,{partial:true,maxMoves:Infinity});
 // Consecutive turns of the same order-three physical cut add mod three.
 const result=[];
 for(const m of plan){const p=result.at(-1);
  if((p>>1)===(m>>1)&&result.length){result.pop();if(p===m)result.push(m^1);}
  else result.push(m);
 }
 progress(.87,'Verifying every move');
 return verify(result,s);
}
function verify(plan,state){
 let s=state;
 for(const m of plan){
  s=turn(s,m);
  if(!s)throw Error('The solver proposed a blocked move');
 }
 if(!solved(s))throw Error('The verified solution did not restore every piece');
 return plan;
}
