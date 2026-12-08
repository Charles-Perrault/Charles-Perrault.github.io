import {action,solvePermutation,stabilizer} from '../gear-cube/stabilizer.mjs';
import {key} from '../hexashift/solid.mjs';
import {home,moves,pieces,singleTurn,solved,turn,valid} from './model.mjs';
let built;
const identity=[1,0,0,0];
export function compile(){
 if(built)return built;
 const addresses=new Map(),rigid=[],bases=[];
 const code=(part,q)=>part+':'+key(q);
 for(const part of pieces.keys()){
  bases.push(rigid.length);
  const local=[identity],known=new Set([key(identity)]);
  for(const q of local)for(const m of moves.keys()){
   const child=singleTurn(part,q,m);
   if(!child)throw Error('A reachable single-part orientation crosses a cut. Shape-independent solver not certified.');
   const k=key(child);
   if(!known.has(k)){known.add(k);local.push(child);}
  }
  for(const q of local){addresses.set(code(part,q),rigid.length);rigid.push({part,q});}
 }
 const inverse=m=>moves[m].inverse;
 const maps=moves.map((_,m)=>Uint16Array.from(rigid,({part,q})=>addresses.get(code(part,singleTurn(part,q,m)))));
 for(const [m,map] of maps.entries())if(new Set(map).size!==map.length||map.some((x,i)=>maps[inverse(m)][x]!==i))
  throw Error('A Floppy Pentagonal Super move was not a bijection of oriented addresses.');
 const alg=[];
 // +90 and -90 come from the action inverse; +180 follows by composition.
 for(let m=0;m<moves.length;m+=3)alg.push(...action(maps[m],m/3));
 const table=stabilizer(alg,bases.toReversed());
 const groupOrder=table.levels.reduce((n,t)=>n*BigInt(t.paths.size),1n);
 return built={bases,rigid,addresses,code,maps,table,groupOrder};
}
export function solve(state,report=()=>{}){
 if(!valid(state))throw Error('Invalid Floppy Pentagonal Super snapshot.');
 if(solved(state))return [];
 let plan;
 for(const a of moves.keys()){
  const next=turn(state,a);
  if(solved(next)){plan=[a];break;}
  for(const b of moves.keys())if(moves[a].axis!==moves[b].axis&&solved(turn(next,b))){plan=[a,b];break;}
  if(plan)break;
 }
 if(!plan){
  const {bases,addresses,code,table,rigid}=compile();
  report(.25,'Factoring the exact corner and cap orientations');
  const perm=Uint16Array.from(rigid,(_,i)=>i);
  for(const [part,q] of state.entries()){
   const pos=addresses.get(code(part,q));
   if(pos===undefined)throw Error('A rigid piece orientation is outside the physical orbit.');
   perm[bases[part]]=pos;
  }
  const raw=solvePermutation(perm,table,{partial:true,maxMoves:Infinity});
  const stack=[];
  for(const n of raw){
   const axis=n>>1,k=n%2?3:1,last=stack.at(-1);
   if(last?.axis!==axis)stack.push({axis,k});
   else{
    last.k=(last.k+k)%4;
    if(last.k===0)stack.pop();
   }
  }
  plan=stack.map(({axis,k})=>axis*3+(k===1?0:k===2?2:1));
 }
 const replay=plan.reduce((s,m)=>s&&turn(s,m),state);
 if(!replay||!solved(replay))throw Error('Floppy Pentagonal Super did not solve on physical replay.');
 report(1,'Solution verified');
 return plan;
}
