import {action,solvePermutation,stabilizer} from '../gear-cube/stabilizer.mjs';
import {legal,moves,pieces,single,solved,turn,valid} from './model.mjs';
let prepared;
export function compile(){
  if(prepared)return prepared;
  const labels=new Map(),rigid=[],base=[];
  const code=(part,q)=>part*24+q;
  for(const part of pieces.keys()){
    const addresses=[0],seen=new Set(addresses);
    base.push(rigid.length);
    for(const q of addresses)for(const m of moves.keys()){
      const next=single(part,q,m);
      if(!seen.has(next)){seen.add(next);addresses.push(next);}
    }
    for(const q of addresses){labels.set(code(part,q),rigid.length);rigid.push({part,q});}
  }
  const maps=moves.map((_,m)=>Uint16Array.from(rigid,({part,q})=>labels.get(code(part,single(part,q,m)))));
  if(maps.some((p,m)=>new Set(p).size!==p.length||p.some((x,i)=>maps[moves[m].inverse][x]!==i)))
    throw Error('Nonbijective Dual Fold move.');
  const generations=[...action(maps[0],0),...action(maps[3],1)];
  const table=stabilizer(generations,base.toReversed());
  return prepared={labels,code,rigid,base,table,groupOrder:table.levels.reduce((p,l)=>p*BigInt(l.paths.size),1n)};
}
export function solve(state,report=()=>{}){
  if(!valid(state))throw Error('Malformed Dual Fold Floppy snapshot.');
  if(solved(state))return [];
  let plan;
  for(const a of legal(state)){
    const s=turn(state,a);
    if(solved(s)){plan=[a];break;}
    for(const b of legal(s))if(moves[a].axis!==moves[b].axis&&solved(turn(s,b))){plan=[a,b];break;}
    if(plan)break;
  }
  if(!plan){
    const {labels,code,rigid,base,table}=compile();
    const perm=Uint16Array.from(rigid,(_,i)=>i);
    state.forEach((q,i)=>{
      const label=labels.get(code(i,q));
      if(label===undefined)throw Error('Unreachable dual-fold cubie frame.');
      perm[base[i]]=label;
    });
    report(.25,'Solving the two folding faces');
    const raw=solvePermutation(perm,table,{partial:true,maxMoves:Infinity}),blocks=[];
    for(const g of raw){
      const axis=g>>1,steps=(g&1)?3:1,prev=blocks.at(-1);
      if(prev?.axis===axis){
        prev.steps=(prev.steps+steps)%4;if(prev.steps===0)blocks.pop();
      }else blocks.push({axis,steps});
    }
    plan=blocks.map(({axis,steps})=>axis*3+(steps===1?0:steps===2?2:1));
  }
  const replay=plan.reduce((s,m)=>s&&turn(s,m),state);
  if(!replay||!solved(replay))throw Error('The Dual Fold legal replay failed.');
  report(1,'Solution verified');
  return plan;
}
