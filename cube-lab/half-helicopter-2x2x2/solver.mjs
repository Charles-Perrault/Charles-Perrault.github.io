import {shapeClosure} from './closure.mjs';
import {group} from './stabilizer.mjs';
import * as model from './model.mjs';
const M={...model,compose:model.combine};
const {home,turn,legal,solved,validState,stateShapes,moves}=M;
const reference=home(), positions=new Map(stateShapes(reference).map((type,i)=>[type,i]));
const key=state=>String.fromCharCode(...state), reverse=path=>path.toReversed().map(id=>moves[id].inverse);
let shapes, chain, near;
function expand(root,max,visit){
 const queue=[{state:root,path:[]}], seen=new Set([key(root)]);
 for(const {state,path} of queue){
  const match=visit(key(state),path);if(match)return match;
  if(path.length===max)continue;
  for(const move of legal(state)){
   if(moves[path.at(-1)]?.group===moves[move].group)continue;
   const next=turn(state,move),code=key(next);
   if(seen.has(code))continue;
   seen.add(code);queue.push({state:next,path:path.concat(move)});
  }
 }
 return null;
}
function compress(path){
 const blocks=[];
 for(const id of path){
  const m=moves[id], axis=m.kind==='face'?Math.floor(id/6):3+id;
  if(blocks.at(-1)?.axis!==axis)blocks.push({axis,phase:[0,0]});
  const item=blocks.at(-1), group=m.kind==='face'?Math.floor(id/3)%2:0;
  item.phase[group]=(item.phase[group]+(m.kind==='face'?m.amount+4:1))%(m.kind==='face'?4:2);
  if(!item.phase.some(Boolean))blocks.pop();
 }
 return blocks.flatMap(({axis,phase})=>phase.flatMap((value,i)=>!value?[]:[axis>=3?axis-3:axis*6+i*3+value-1]));
}
export function prepare(report=()=>{}){
 if(chain)return;
 shapes=shapeClosure(M,report);
 report('Building the exact piece-orbit solver');
 chain=group(M,shapes.generators,report,{ordering:'small',extra:4});
}
export function solve(state,report=()=>{}){
 if(!validState(state))throw Error('Invalid Half Helicopter 2×2×2 pose.');
 if(solved(state))return [];
 if(!near){
  near=new Map();
  expand(reference,2,(code,path)=>{near.set(code,reverse(path));return null;});
 }
 const short=expand(state,2,(code,path)=>near.has(code)?path.concat(near.get(code)):null);
 if(short)return short;
 prepare(report);
 const restore=shapes.restore(state);
 if(!restore)throw Error('Unreachable Half Helicopter 2×2×2 cut pattern.');
 const shaped=restore.reduce(turn,state), slots=stateShapes(shaped).map(type=>positions.get(type));
 if(slots.includes(undefined)||new Set(slots).size!==slots.length)throw Error('Half Helicopter pieces overlap.');
 const solution=compress(restore.concat(chain.solve(slots,shaped)));
 const replay=solution.reduce((p,id)=>{
  const next=turn(p,id);
  if(!next)throw Error('Blocked turn in exact Half Helicopter replay.');
  return next;
 },state);
 if(!solved(replay))throw Error('Half Helicopter replay did not return exactly home.');
 return solution;
}
