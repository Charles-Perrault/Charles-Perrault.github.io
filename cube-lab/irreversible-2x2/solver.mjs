import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {home,markerSlots,moves,moving,permutation,pointers,predecessor,solved,turn,validState} from './model.mjs';
const base=pointers(home()), matrices=moves.map((_,id)=>permutation(id));
const labels=moves.map((_,id)=>id);
const key=({poses,locked})=>String.fromCharCode(...poses,locked+1);
let net,chain;
function backwards(){
 const result=new Map(), queue=[];
 for(const locked of [0,1,2]){
  const state={...home(),locked};
  result.set(key(state),[]);queue.push({state,path:[]});
 }
 for(const {state,path} of queue){
  if(path.length===6)continue;
  for(const id of labels)for(const lock of [0,1,2]){
   const previous=predecessor(state,id,lock);
   if(!previous)continue;
   const code=key(previous);
   if(result.has(code))continue;
   const route=[id,...path];result.set(code,route);queue.push({state:previous,path:route});
  }
 }
 return result;
}
function nearby(state){
 net??=backwards();
 const queue=[{state,path:[]}],seen=new Set([key(state)]);
 for(const {state,path} of queue){
  const match=net.get(key(state));if(match)return path.concat(match);
  if(path.length===6)continue;
  for(const id of labels){
   const next=turn(state,id);if(!next)continue;
   const code=key(next);
   if(seen.has(code))continue;
   seen.add(code);queue.push({state:next,path:path.concat(id)});
  }
 }
 return null;
}
const order=(a,b)=>{
 let point=matrices[a].map(p=>matrices[b][p]),power=point,n=1;
 while(power.some((p,i)=>p!==i)){power=power.map(p=>point[p]);n++;}
 return n;
};
const orders=labels.map(a=>labels.map(b=>order(a,b)));
function rewrite(state,tokens){
 const path=[];
 function emit(id){
  const next=turn(state,id);
  if(!next)throw Error('Latched axis in irreversible solve.');
  path.push(id);state=next;
 }
 for(const token of tokens){
  const a=token>>1,axis=moves[a].axisId;
  if(token%2){
   const b=labels.filter(id=>moves[id].axisId!==axis&&moves[id].axisId!==state.locked)
    .sort((x,y)=>orders[a][x]-orders[a][y])[0];
   emit(b);
   for(let i=1;i<orders[a][b];i++){emit(a);emit(b);}
  }else{
   if(state.locked===axis){
    const [b,c]=labels.flatMap(b=>labels.filter(c=>moves[b].axisId!==axis&&moves[c].axisId!==axis&&moves[b].axisId!==moves[c].axisId).map(c=>[b,c]))
     .sort(([a,b],[c,d])=>orders[a][b]-orders[c][d])[0];
    for(let i=0;i<orders[b][c];i++){emit(b);emit(c);}
   }
   emit(a);
  }
 }
 if(!solved(state))throw Error('Irreversible solve replay failed.');
 return path;
}
export function solve(state,report=()=>{}){
 if(!validState(state))throw Error('Import needs eight nonoverlapping corner poses and the current latched axis.');
 if(solved(state))return [];
 report('Matching directed legal paths');
 const shortcut=nearby(state);
 if(shortcut){
  if(!solved(shortcut.reduce((s,id)=>turn(s,id),state)))throw Error('Invalid directed short replay.');
  return shortcut;
 }
 report('Preparing directed corner pattern tables');
 const short=shortestDirected(state);
 if(short)return short;
 report('Constructing legal clockwise replacements');
 const geometric=shortOrdinary(state);
 if(geometric)return rewrite(state,geometric);
 chain??=stabilizer(labels.flatMap(id=>action(matrices[id],id)),base);
 const observed=pointers(state), perm=Uint16Array.from({length:24},(_,i)=>i);
 for(const [i,marker] of base.entries())perm[marker]=observed[i];
 return rewrite(state,solvePermutation(perm,chain,{partial:true}));
}

// Distances of four tracked oriented corners and the actual latch in the
// reverse directed graph. Both tables are admissible (untracked corners omit
// constraints) and their maximum is substantially stronger than either alone.
const WIDTH=24**4;
const patternGroups=[[0,3,5,6],[1,2,4,7]];
const inverses=matrices.map(m=>{const inv=new Uint8Array(24);m.forEach((p,i)=>inv[p]=i);return inv;});
function pdbEncode(a,b,c,d){return ((a*24+b)*24+c)*24+d;}
let patterns;
function initPatterns(){
 return patternGroups.map(group=>{
  const distance=new Uint8Array(WIDTH*3).fill(255),queue=new Uint32Array(WIDTH*3);
  const start=pdbEncode(...group.map(i=>base[i]))*3;
  for(let lock=0;lock<3;lock++){distance[start+lock]=0;queue[lock]=start+lock;}
  let tail=3;
  for(let i=0;i<tail;i++){
   const current=queue[i], lock=current%3, packed=(current/3)|0;
   const a=(packed/13824)|0,b=((packed/576)|0)%24,c=((packed/24)|0)%24,d=packed%24;
   const length=distance[current]+1;
   for(let face=lock*2;face<lock*2+2;face++){
    const inv=inverses[face], from=pdbEncode(inv[a],inv[b],inv[c],inv[d])*3;
    for(let old=0;old<3;old++)if(old!==lock&&distance[from+old]===255){
     distance[from+old]=length;queue[tail++]=from+old;
    }
   }
  }
  return distance;
 });
}
function shortestDirected(state){
 patterns??=initPatterns();
 permTable??=permutationDistances();
 const layers=Array.from({length:31},()=>new Uint8Array(8)),path=[];
 layers[0].set(pointers(state));
 const perm=rankPermutation(Array.from(layers[0],v=>markerSlots[v]));
 const heuristic=(poses,lock,perm)=>{
  const a=pdbEncode(poses[0],poses[3],poses[5],poses[6])*3+lock;
  const b=pdbEncode(poses[1],poses[2],poses[4],poses[7])*3+lock;
  return Math.max(patterns[0][a],patterns[1][b],permTable.distance[perm*3+lock]);
 };
 let scanned=0;
 function visit(depth,lock,room,perm){
  const poses=layers[depth],lower=heuristic(poses,lock,perm);
  if(++scanned>200_000||lower>room)return false;
  if(lower===0&&poses.every((p,i)=>base[i]===p))return true;
  if(room===0)return false;
  for(let face=0;face<6;face++){
   const axis=face>>1;
   if(axis===lock)continue;
   const next=layers[depth+1],m=matrices[face];
   for(let i=0;i<8;i++)next[i]=m[poses[i]];
   path[depth]=face;
   if(visit(depth+1,axis,room-1,permTable.forward[face][perm]))return true;
   if(scanned>200_000)return false;
  }
  path.length=depth;
  return false;
 }
 for(let bound=heuristic(layers[0],state.locked,perm);bound<=24&&scanned<=200_000;bound++){
  path.length=0;
  if(visit(0,state.locked,bound,perm)){
   let replay=state;
   const result=[];
   for(const id of path){
    replay=turn(replay,id);result.push(id);
    if(solved(replay))return result;
   }
   throw Error('Invalid directed pattern-table replay.');
  }
 }
 return null;
}
const WIDTH_PERM=40320;
let permTable;
const fact=[5040,720,120,24,6,2,1,1];
const pop=Uint8Array.from({length:256},(_,i)=>i.toString(2).replace(/0/g,'').length);
function rankPermutation(slots){
 let index=0,used=0;
 for(let i=0;i<8;i++){
  const x=slots[i];index+=(x-pop[used&((1<<x)-1)])*fact[i];used|=1<<x;
 }
 return index;
}
function permutationDistances(){
 const slotMaps=matrices.map(m=>{
  const data=new Array(8);m.forEach((p,i)=>data[markerSlots[i]]=markerSlots[p]);return data;
 });
 const forward=slotMaps.map(()=>new Uint16Array(WIDTH_PERM));
 const backwards=slotMaps.map(()=>new Uint16Array(WIDTH_PERM));
 for(let i=0;i<WIDTH_PERM;i++){
  let n=i,free=[0,1,2,3,4,5,6,7];
  const state=fact.map(f=>{const d=(n/f)|0;n%=f;return free.splice(d,1)[0];});
  slotMaps.forEach((map,id)=>{const where=rankPermutation(state.map(slot=>map[slot]));forward[id][i]=where;backwards[id][where]=i;});
 }
 const distance=new Uint8Array(WIDTH_PERM*3).fill(255),queue=new Uint32Array(WIDTH_PERM*3);
 for(let lock=0;lock<3;lock++){distance[lock]=0;queue[lock]=lock;}
 let tail=3;
 for(let i=0;i<tail;i++){
  const current=queue[i],lock=current%3,pos=(current/3)|0;
  for(let face=lock*2;face<lock*2+2;face++){
   const from=backwards[face][pos]*3;
   for(let old=0;old<3;old++)if(old!==lock&&distance[from+old]===255){
    distance[from+old]=distance[current]+1;queue[tail++]=from+old;
   }
  }
 }
 return {distance,forward};
}
const ordinary=matrices.flatMap((m,face)=>{
 const m2=m.map(p=>m[p]),m3=m2.map(p=>m[p]);return [
  {face,map:m,tokens:[face*2]},
  {face,map:m2,tokens:[face*2,face*2]},
  {face,map:m3,tokens:[face*2+1]},
 ];
});
let ordinaryPatterns;
function undirectedPatterns(){
 return patternGroups.map(group=>{
  const dist=new Uint8Array(WIDTH).fill(255),queue=new Uint32Array(WIDTH);
  const start=pdbEncode(...group.map(i=>base[i]));dist[start]=0;queue[0]=start;
  let tail=1;
  for(let i=0;i<tail;i++){
   const p=queue[i],a=(p/13824)|0,b=((p/576)|0)%24,c=((p/24)|0)%24,d=p%24;
   for(const {map:m} of ordinary){
    const next=pdbEncode(m[a],m[b],m[c],m[d]);
    if(dist[next]===255){dist[next]=dist[p]+1;queue[tail++]=next;}
   }
  }
  return dist;
 });
}
function shortOrdinary(state){
 const pattern=ordinaryPatterns??=undirectedPatterns();
 const layers=Array.from({length:17},()=>new Uint8Array(8)),path=[];
 layers[0].set(pointers(state));
 let scanned=0;
 function visit(depth,last,room){
  const p=layers[depth],dist=Math.max(pattern[0][pdbEncode(p[0],p[3],p[5],p[6])],pattern[1][pdbEncode(p[1],p[2],p[4],p[7])]);
  if(++scanned>3_000_000||dist>room)return false;
  if(!dist){path.length=depth;return true;}
  if(!room)return false;
  for(const move of ordinary){
   if(move.face===last||(last===((move.face)^1)&&last>move.face))continue;
   const next=layers[depth+1],m=move.map;
   for(let i=0;i<8;i++)next[i]=m[p[i]];
   path[depth]=move;
   if(visit(depth+1,move.face,room-1))return true;
   if(scanned>3_000_000)return false;
  }
  return false;
 }
 for(let d=1;d<=12&&scanned<=3_000_000;d++)if(visit(0,-1,d))return path.flatMap(move=>move.tokens);
 return null;
}
