import {action,solvePermutation,stabilizer} from '../gear-cube/stabilizer.mjs';
import {actionMap,home,legal,solved,turn,valid} from './model.mjs';
let table;
export function prepare(){
 return table??=stabilizer(actionMap.flatMap((p,i)=>action(p,i)),home().toReversed());
}
export function solve(state,report=()=>{}){
 if(!valid(state))throw Error('Invalid Floppy Pyraminx Crystal snapshot.');
 if(solved(state))return [];
 let plan=null;
 for(const a of legal()){
  const next=turn(state,a);
  if(solved(next)){plan=[a];break;}
  for(const b of legal())if(a!==b&&solved(turn(next,b))){plan=[a,b];break;}
  if(plan)break;
 }
 if(!plan){
  report(.3,'Solving the exact wedge permutation');
  const action=Uint8Array.from({length:2*state.length},(_,i)=>state[i>>1]^(i&1));
  const full=solvePermutation(action,prepare(),{maxMoves:Infinity});
  plan=full.map(i=>i>>1).reduce((out,m)=>{if(out.at(-1)===m)out.pop();else out.push(m);return out;},[]);
 }
 const replay=plan.reduce(turn,state);
 if(!replay||!solved(replay))throw Error('Floppy Pyraminx Crystal solution did not replay.');
 report(1,'Solution verified');return plan;
}
