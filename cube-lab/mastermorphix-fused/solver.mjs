import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {algebra,home,moves,pointers,solved,turn,valid} from './model.mjs';
const key=s=>String.fromCharCode(...s.slice(0,-1));
const inverse=path=>path.slice().reverse().map(m=>moves[m].inverse);
const reverseDepth=2,forwardDepth=2;
let nearHome,table;
function explore(source,depth,visit){
 const root=key(source),seen=new Map([[root,[]]]),queue=[[source,[]]];
 for(const [s,seq] of queue){
  const hit=visit?.(s,seq);if(hit)return hit;
  if(seq.length===depth)continue;
  for(let m=0;m<moves.length;m++){
   if(m===moves[seq.at(-1)]?.inverse)continue;
   const next=turn(s,m);if(!next)continue;
   const k=key(next);if(seen.has(k))continue;
   const extended=[...seq,m];seen.set(k,extended);queue.push([next,extended]);
  }
 }
 return visit?null:seen;
}
export function solve(s,progress=()=>{}){
 if(!valid(s))throw Error('Invalid Mastermorphix Fused state');
 if(solved(s))return [];
 nearHome??=explore(home(),reverseDepth);
 const short=explore(s,forwardDepth,(next,path)=>{
   const back=nearHome.get(key(next));
   return back?[...path,...inverse(back)]:null;
 });
 if(short)return verify(short,s);
 progress(.12,'Planning tetrahedral shell slots');
 table??=stabilizer(algebra.maps.flatMap((map,i)=>i%4?[]:action(map,i/2)),algebra.base.toSorted((a,b)=>b-a));
 const perm=algebra.maps[0].map((_,i)=>i);
 pointers(s).forEach((v,i)=>perm[algebra.base[i]]=v);
 const plan=solvePermutation(perm,table,{partial:true,maxMoves:Infinity});
 // Cancel backtracking in the nonempty outer-cuts word.
 const result=[];
 let current=s;
 for(const m of plan){
  const next=turn(current,m);
  if(next){if(result.at(-1)===(m^1))result.pop();else result.push(m);current=next;}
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
