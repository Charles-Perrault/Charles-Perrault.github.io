import {action,solvePermutation,stabilizer} from '../gear-cube/stabilizer.mjs';
import {moves,options,pieces,singleTurn,solved,turn,valid} from './model.mjs';
let compiled;
export function compile(){
  if(compiled)return compiled;
  const labels=new Map(),rigid=[],base=[];
  const code=(part,q)=>part*8+q;
  for(const part of pieces.keys()){
    base.push(rigid.length);
    const startup=[0],seen=new Set(startup);
    for(const q of startup)for(const m of moves.keys()){
      const to=singleTurn(part,q,m);
      if(to===null)throw Error('A reachable pose crosses a Sliced Floppy cut.');
      if(!seen.has(to)){seen.add(to);startup.push(to);}
    }
    for(const q of startup){labels.set(code(part,q),rigid.length);rigid.push({part,q});}
  }
  const maps=moves.map((_,m)=>Uint8Array.from(rigid,({part,q})=>labels.get(code(part,singleTurn(part,q,m)))));
  if(maps.some(p=>new Set(p).size!==p.length||p.some((x,i)=>p[x]!==i)))throw Error('Nonbijective Sliced Floppy move.');
  const table=stabilizer(maps.flatMap((map,i)=>action(map,i)),base.toReversed());
  return compiled={labels,code,rigid,base,table,groupOrder:table.levels.reduce((p,level)=>p*BigInt(level.paths.size),1n)};
}
export function solve(state,report=()=>{}){
  if(!valid(state))throw Error('Malformed Sliced Floppy snapshot.');
  if(solved(state))return [];
  let plan;
  for(const a of options(state)){
    const s=turn(state,a);
    if(solved(s)){plan=[a];break;}
    for(const b of options(s))if(a!==b&&solved(turn(s,b))){plan=[a,b];break;}
    if(plan)break;
  }
  if(!plan){
    const {labels,code,rigid,base,table}=compile();
    const perm=Uint8Array.from(rigid,(_,i)=>i);
    state.forEach((q,i)=>{
      const label=labels.get(code(i,q));
      if(label===undefined)throw Error('Invalid Sliced Floppy rigid orientation.');
      perm[base[i]]=label;
    });
    report(.3,'Factoring the original half-turns');
    plan=solvePermutation(perm,table,{partial:true,maxMoves:Infinity}).map(a=>a>>1)
      .reduce((out,m)=>{if(out.at(-1)===m)out.pop();else out.push(m);return out;},[]);
  }
  const replay=plan.reduce((s,m)=>s&&turn(s,m),state);
  if(!replay||!solved(replay))throw Error('Sliced Floppy legal replay did not restore the puzzle.');
  report(1,'Solution verified');
  return plan;
}
