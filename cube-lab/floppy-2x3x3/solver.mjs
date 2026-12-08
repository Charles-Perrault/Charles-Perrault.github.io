import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {home,moves,moving,permutation,pointers,solved,turn,validState} from './model.mjs';
const base=pointers(home());
const choices=moves.flatMap((move,i)=>move.steps===1?[i]:[]);
let chain, net;
const key=state=>String.fromCharCode(...state);
const reverse=path=>path.toReversed().map(id=>moves[id].inverse);
function expand(state,max,visit){
 const nodes=[{state,path:[]}],seen=new Set([key(state)]);
 for(const {state,path} of nodes){
  const found=visit(key(state),path);if(found)return found;
  if(path.length>=max)continue;
  for(let id=0;id<moves.length;id++){
   if(moves[path.at(-1)]?.group===moves[id].group)continue;
   const next=turn(state,id);
   if(!next)continue;
   const code=key(next);
   if(!seen.has(code)){seen.add(code);nodes.push({state:next,path:path.concat(id)});}
  }
 }
 return null;
}
function near(state){
 if(!net){
   net=new Map();
   expand(home(),2,(key,path)=>{net.set(key,reverse(path));return null;});
 }
 return expand(state,2,(key,path)=>net.has(key)?path.concat(net.get(key)):null);
}
function reduce(path){
 const groups=[];
 for(const id of path){
  const move=moves[id];
  if(groups.at(-1)?.axis!==move.axisId)groups.push({axis:move.axisId,steps:[0,0,0]});
  const group=groups.at(-1),slot=move.layer+1;
  group.steps[slot]=(group.steps[slot]+move.steps)%4;
  if(group.steps.every(x=>!x))groups.pop();
 }
 return groups.flatMap(({axis,steps})=>steps.flatMap((step,i)=>step?[axis*9+i*3+step-1]:[]));
}
export function solve(state,report=()=>{}){
 if(!validState(state))throw Error('Invalid or overlapping Floppy 2×3×3 pieces.');
 if(solved(state))return [];
 const short=near(state);
 if(short)return short;
 if(!chain){
  report('Preparing the occupied-piece orbit solver');
  const generators=choices.flatMap((move,i)=>action(permutation(move),i));
  chain=stabilizer(generators,base);
 }
 const observed=pointers(state),partial=Uint16Array.from({length:96},(_,i)=>i);
 for(const [piece,pose] of observed.entries())partial[base[piece]]=pose;
 const tokens=solvePermutation(partial,chain,{partial:true,maxMoves:100000});
 const commands=reduce(tokens.map(token=>token%2?moves[choices[token>>1]].inverse:choices[token>>1]));
 const solution=[];
 for(const move of commands){
  const next=turn(state,move);
  // A turn that only moves the missing cubies is not a physical action.
  if(next){state=next;solution.push(move);}
 }
 if(!solved(state))throw Error('The exact occupied-piece replay did not solve.');
 return solution;
}
