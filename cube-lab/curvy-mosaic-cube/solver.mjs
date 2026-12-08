import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {group,read,solved,turn,write} from './model.mjs';
let machine, chain;
export function solve(state,progress=()=>{}){
  state=read(write(state));
  if(solved(state))return [];
  if(!machine)machine=group();
  const {base,actionMaps,pointers}=machine;
  const at=pointers(state);
  if(at.includes(undefined)||new Set(at).size!==at.length)throw Error('Unreachable Curvy Mosaic Cube state.');
  if(!chain){
    progress('Building exact piece stabilizers');
    chain=stabilizer(actionMaps.flatMap(action),base);
  }
  progress('Sifting the imported piece positions');
  const target=Uint16Array.from(actionMaps[0],(_,i)=>i);
  at.forEach((p,i)=>{target[base[i]]=p;});
  const raw=solvePermutation(target,chain,{partial:true,maxMoves:Infinity});
  // Four disjoint layers on the same axis commute. Collapse their turns
  // together before playback without reordering across different axes.
  const blocks=[];
  for(const id of raw){
    const axis=id>>3, layer=(id>>1)%4, direction=id%2?-1:1;
    if(blocks.at(-1)?.axis!==axis)blocks.push({axis,powers:[0,0,0,0]});
    const b=blocks.at(-1);b.powers[layer]=(b.powers[layer]+direction+3)%3;
    if(!b.powers.some(x=>x))blocks.pop();
  }
  const sequence=blocks.flatMap(({axis,powers})=>powers.flatMap((p,layer)=>p?[8*axis+2*layer+Number(p===2)]:[]));
  if(!solved(sequence.reduce(turn,state)))throw Error('Exact Curvy Mosaic replay did not solve.');
  return sequence;
}
