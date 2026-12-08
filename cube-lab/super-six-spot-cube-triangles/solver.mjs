import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {group,read,solved,turn} from './model.mjs';
let chain,machine;
export function solve(snapshot,progress=()=>{}){
 const state=read(snapshot);
 if(solved(state))return [];
 if(!chain){
  progress('Building exact spot permutation table');
  machine=group();
  chain=stabilizer(machine.actionMaps.flatMap(action),Array.from({length:machine.actionMaps[0].length},(_,i)=>i));
 }
 const target=machine.target(state);
 if(new Set(target).size!==target.length||target.includes(target.length))throw Error('Unreachable marked face positions.');
 const out=[];
 for(const id of solvePermutation(target,chain,{maxMoves:Infinity})){
  const last=out.at(-1);
  if((last>>1)!==(id>>1)||!out.length)out.push(id);
  else{out.pop();if(last===id)out.push(id^1);}
 }
 if(!solved(out.reduce(turn,state)))throw Error('Verified spot replay did not restore the six colors.');
 return out;
}
