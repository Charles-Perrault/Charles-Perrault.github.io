import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {group,read,turn,solved} from './model.mjs';
let machine,chain;
export function solve(snapshot,progress=()=>{}){
 const state=read(snapshot);
 if(solved(state))return [];
 if(!chain){
  progress('Preparing exact rigid-piece moves');
  machine=group();
  chain=stabilizer(machine.actionMaps.flatMap(action),machine.base);
 }
 const targets=machine.target(state);
 if(targets.includes(undefined))throw Error('Unreachable Pyracue orientation.');
 const p=Uint16Array.from({length:machine.degree},(_,i)=>i);
 targets.forEach((destination,i)=>{p[machine.base[i]]=destination;});
 const moves=[];
 for(const id of solvePermutation(p,chain,{partial:true,maxMoves:Infinity})){
  const before=moves.at(-1);
  if(!moves.length||(before>>1)!==(id>>1))moves.push(id);
  else{moves.pop();if(before===id)moves.push(id^1);}
 }
 if(!solved(moves.reduce(turn,state)))throw Error('Pyracue replay did not fully restore the puzzle.');
 return moves;
}
