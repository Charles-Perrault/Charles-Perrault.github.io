import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {aligned,home,moves,moving,permutation,pointers,shape,solved,turn,validState} from './model.mjs';
const root=aligned(),base=pointers(root),faceIds=[8,22,36];
const turns=faceIds.flatMap(id=>[id,id+2,id+4]);
const restore=41; // rotate upper half -45° into the archived box geometry.
const key=s=>String.fromCharCode(...s);
let chain,near;
function lookup(){
 near=new Map([[key(root),[]]]);
 const queue=[{state:root,path:[]}];
 for(const {state,path} of queue){
  if(path.length===5)continue;
  for(const id of turns){
   if(moves[path[0]]?.group===moves[id].group)continue;
   const next=turn(state,id),code=key(next);
   if(near.has(code))continue;
   const route=[moves[id].inverse,...path];near.set(code,route);queue.push({state:next,path:route});
  }
 }
}
function shortSolve(start){
 if(!near)lookup();
 const tried=new Set([key(start)]),queue=[{state:start,path:[]}];
 for(const {state,path} of queue){
  const found=near.get(key(state));
  if(found)return path.concat(found);
  if(path.length===6)continue;
  for(const id of turns){
   if(moves[path.at(-1)]?.group===moves[id].group)continue;
   const next=turn(state,id),k=key(next);
   if(!tried.has(k)){tried.add(k);queue.push({state:next,path:path.concat(id)});}
  }
 }
 return null;
}
function fallback(state){
 const points=pointers(state),candidate=Uint16Array.from({length:24},(_,i)=>i);
 for(const [i,p] of base.entries())candidate[p]=points[i];
 chain??=stabilizer(faceIds.flatMap((id,i)=>action(permutation(id),i)),base);
 const path=[];
 for(const token of solvePermutation(candidate,chain,{partial:true})){
  const command=token%2?moves[faceIds[token>>1]].inverse:faceIds[token>>1],prev=path.at(-1);
  if(moves[prev]?.group!==moves[command].group){path.push(command);continue;}
  const steps=(moves[prev].steps+moves[command].steps)%8;
  path.pop();if(steps)path.push(moves[command].group*7+steps-1);
 }
 return path;
}
export function solve(state,report=()=>{}){
 if(!validState(state))throw Error('Import requires eight nonoverlapping cut-piece poses.');
 if(solved(state))return [];
 const original=state, sizes=shape(state), path=[];
 if(sizes.length!==3){
  const align=sizes[0]*14+7;
  const next=turn(state,align);
  if(!next||next.some(p=>p>=24)||shape(next).length!==3)throw Error('No reachable seam alignment for this import.');
  path.push(align);state=next;
 }
 if(state[0]!==0||state.some(p=>p>=24))throw Error('This import has an unreachable reference corner.');
 report('Solving the aligned eight-piece core');
 path.push(...(shortSolve(state)??fallback(state)),restore);
 // A same-axis pair with its common cut group can collapse to one detent.
 const reduced=[];
 for(const id of path){
  const prev=reduced.at(-1);
  if(moves[prev]?.group!==moves[id].group){reduced.push(id);continue;}
  reduced.pop();const d=(moves[id].steps+moves[prev].steps)%8;
  if(d)reduced.push(moves[id].group*7+d-1);
 }
 const replay=reduced.reduce((s,id)=>{
  if(!moving(s,id))throw Error('Blocked seam in the solve replay.');
  return turn(s,id);
 },original);
 if(!solved(replay))throw Error('Bump and Grind did not replay to its saved shape.');
 return reduced;
}
