import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {antipodes,home,moves,permutations,solved,turn,validState} from './model.mjs';
const root=home(),identity=Uint16Array.from(root),axis=[0,2,4];
let chain, net, words;
const pairBase=root.filter(i=>antipodes[i]>i);
function prepare(){
 const chosen=new Map();
 function descend(map,path){
  if(path.length){
   const slot=pairBase.findIndex(i=>map[i]!==i);
   if(slot>=0){
    const code=slot*30+map[pairBase[slot]];
    if(!chosen.has(code)||path.length<chosen.get(code).path.length)chosen.set(code,{path,map});
   }
  }
  if(path.length===7)return;
  for(let id=0;id<6;id++)if(id!==moves[path.at(-1)]?.inverse)
   descend(map.map(marker=>permutations[id][marker]),path.concat(id));
 }
 descend(identity,[]);
 const entries=axis.map(id=>({path:[id],map:permutations[id]})).concat([...chosen.values()].filter(x=>x.path.length>1).sort((a,b)=>a.path.length-b.path.length));
 words=entries.map(x=>x.path);
 chain=stabilizer(entries.flatMap(({path,map},i)=>action(map,i).map(g=>({...g,word:{...g.word,length:path.length}}))),pairBase);
}

const key=s=>String.fromCharCode(...s),rev=w=>w.toReversed().map(id=>moves[id].inverse);
function around(start,depth,visit){
 const seen=new Set([key(start)]),queue=[{s:start,w:[]}];
 for(const {s,w} of queue){
  const hit=visit(key(s),w);if(hit)return hit;
  if(w.length===depth)continue;
  for(let id=0;id<moves.length;id++){
   if(id===moves[w.at(-1)]?.inverse)continue;
   const n=turn(s,id),k=key(n);if(seen.has(k))continue;
   seen.add(k);queue.push({s:n,w:w.concat(id)});
  }
 }
 return null;
}
function close(s){
 if(!net){net=new Map();around(root,4,(k,w)=>{net.set(k,rev(w));return null;});}
 return around(s,4,(k,w)=>net.has(k)?w.concat(net.get(k)):null);
}
function reduce(path){
 const out=[];
 let axis=-1,steps=0;
 function flush(){
  steps=((steps%12)+12)%12;
  if(steps<=6)for(let i=0;i<steps;i++)out.push(axis*2);
  else for(let i=0;i<12-steps;i++)out.push(axis*2+1);
 }
 for(const id of path){
  const next=id>>1;if(next!==axis){flush();axis=next;steps=0;}
  steps+=moves[id].dir;
 }
 flush();return out;
}
export function solve(state,report=()=>{}){
 if(!validState(state))throw Error('Import needs 30 unique tile IDs with their antipodal mates.');
 if(solved(state))return [];
 const short=close(state);if(short)return short;
 if(!chain){
  report('Compiling the three-track slot permutation group');
  prepare();
 }
 const perm=identity.slice();
 state.forEach((piece,space)=>perm[piece]=space);
 const path=reduce(solvePermutation(perm,chain,{maxMoves:500000})
  .flatMap(token=>token%2?rev(words[token>>1]):words[token>>1]));
 if(!solved(path.reduce(turn,state)))throw Error('The complete track replay did not restore the color pattern.');
 return path;
}
