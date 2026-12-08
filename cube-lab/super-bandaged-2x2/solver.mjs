import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {bridgeId,bridgeNext,home,markers,moves,moving,permutation,solved,turn,validState} from './model.mjs';
const origin=home(),base=markers(origin),matrix=moves.map((_,id)=>permutation(id));
const streamInvert=seq=>seq.toReversed().map(id=>moves[id].inverse);
const identity=Uint16Array.from({length:48},(_,i)=>i);
const effect=word=>word.reduce((p,id)=>p.map(v=>matrix[id][v]),identity);
const key=state=>String.fromCharCode(...state.slice(0,14),state[bridgeId]);
let compiled,net;
export function bridgeGraph(){
 const paths=new Map([[0,[]]]),queue=[0];
 for(const pose of queue)for(let id=0;id<moves.length;id++){
  const next=bridgeNext(pose,id);
  if(next===null||paths.has(next))continue;
  paths.set(next,paths.get(pose).concat(id));queue.push(next);
 }
 return paths;
}
function prepare(){
 const paths=bridgeGraph(),byEffect=new Map();
 for(const [pose,path] of paths)for(let id=0;id<moves.length;id++){
  const next=bridgeNext(pose,id);if(next===null)continue;
  const loop=path.concat(id,streamInvert(paths.get(next))), p=effect(loop);
  if(p.every((v,i)=>v===i))continue;
  const k=String.fromCharCode(...p),known=byEffect.get(k);
  if(!known||known.path.length>loop.length)byEffect.set(k,{path:loop,map:p});
 }
 const patterns=[...byEffect.values()].sort((a,b)=>a.path.length-b.path.length);
 const generators=patterns.flatMap(({path,map},i)=>action(map,i).map(g=>({...g,word:{...g.word,length:path.length}})));
 const chain=stabilizer(generators,base);
 return {paths,patterns,chain};
}
function traverse(root,d,visit){
 const queue=[{state:root,path:[]}],seen=new Set([key(root)]);
 for(const {state,path} of queue){
  const match=visit(key(state),path);if(match)return match;
  if(path.length===d)continue;
  for(let id=0;id<moves.length;id++){
   if(moves[path.at(-1)]?.group===moves[id].group)continue;
   const next=turn(state,id);if(!next)continue;
   const k=key(next);if(seen.has(k))continue;
   seen.add(k);queue.push({state:next,path:path.concat(id)});
  }
 }
 return null;
}
function short(s){
 if(!net){net=new Map();traverse(origin,4,(k,word)=>{net.set(k,streamInvert(word));return null;});}
 return traverse(s,4,(k,path)=>net.has(k)?path.concat(net.get(k)):null);
}
function combine(path){
 const out=[];
 for(const id of path){
  const prev=out.at(-1),m=moves[id];
  if(moves[prev]?.group!==m.group){out.push(id);continue;}
  const steps=(moves[prev].steps+m.steps)%4;
  out.pop();if(steps)out.push(m.group*3+steps-1);
 }
 return out;
}
export function solve(state,report=()=>{}){
 if(!validState(state))throw Error('Overlapping or malformed cubie poses.');
 if(solved(state))return [];
 const original=state,near=short(state);
 let path=near;
 if(!path){
  if(!compiled){report('Building the bridge layout stabilizer');compiled=prepare();}
  const placement=compiled.paths.get(state[bridgeId]);
  if(!placement)throw Error('Unreachable bridge orientation.');
  path=streamInvert(placement);
  state=path.reduce(turn,state);
  const points=markers(state),perm=identity.slice();
  for(const [i,home] of base.entries())perm[home]=points[i];
  for(const token of solvePermutation(perm,compiled.chain,{partial:true,maxMoves:100000})){
   const seq=compiled.patterns[token>>1].path;
   path.push(...(token%2?streamInvert(seq):seq));
  }
 }
 const reduced=combine(path);
 let replay=original;
 for(const id of reduced){
  if(!moving(replay,id))throw Error('Bridge blocks this solve move.');
  replay=turn(replay,id);
 }
 if(!solved(replay))throw Error('The directional centers or bridge did not replay to their goal.');
 return reduced;
}
