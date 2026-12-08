import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {home,moves,permutation,pointers,solved,turn,validState} from './model.mjs';
const start=home(),homeMarkers=pointers(start);
const plain=[1,2,4,5], centerOrbits=[0,3], centerSlot=o=>centerOrbits.indexOf(o);
const simple=moves.flatMap((move,i)=>move.steps===1?[i]:[]);
const permits=moves.map((_,i)=>permutation(i));
const identity=n=>Uint16Array.from({length:n},(_,i)=>i);
const by=(seq,n=144)=>seq.reduce((m,id)=>m.map(v=>permits[id][v]),identity(n));
const invert=seq=>seq.toReversed().map(id=>moves[id].inverse);
const odd=permutation=>{
 let value=0;
 for(let i=0;i<permutation.length;i++)for(let j=0;j<i;j++)value^=Number(permutation[j]>permutation[i]);
 return value;
};
const slice=(perm,orbit)=>perm.slice(orbit*24,orbit*24+24).map(value=>value%24);
const project=perm=>{
 const p=identity(56);
 for(const [i,orbit] of centerOrbits.entries())for(let pose=0;pose<24;pose++)p[i*24+pose]=i*24+perm[orbit*24+pose]%24;
 for(const [i,orbit] of plain.entries())if(odd(slice(perm,orbit))){p[48+2*i]++;p[49+2*i]--;}
 return p;
};
const projectionBase=homeMarkers.filter(marker=>centerOrbits.includes(Math.floor(marker/24)))
 .map(marker=>centerSlot(Math.floor(marker/24))*24+marker%24).concat(plain.map((_,i)=>48+2*i));
let centerChain, patterns;
function centerFix(state){
 if(!centerChain){
  const generators=simple.flatMap((id,i)=>action(project(permits[id]),i));
  centerChain=stabilizer(generators,projectionBase);
 }
 const p=identity(144), observed=pointers(state);
 for(const [i,home] of homeMarkers.entries())p[home]=observed[i];
 const actions=solvePermutation(project(p),centerChain,{partial:true,maxMoves:10000});
 return actions.map(token=>token%2?moves[simple[token>>1]].inverse:simple[token>>1]);
}
const encode=(a,b,c)=>(a*24+b)*24+c;
const unpack=id=>[(id/576)|0,((id/24)|0)%24,id%24];
function tripleTable(orbit,first,permutation){
 const initial=encode(first,permutation[first],permutation[permutation[first]]);
 const queries=moves.flatMap((m,id)=>m.steps===2?[]:[id]);
 const transitions=queries.map(id=>slice(permits[id],orbit));
 const queue=[initial], from=new Int32Array(24**3).fill(-1), used=new Int16Array(24**3);
 from[initial]=initial;
 for(const point of queue){
  const [a,b,c]=unpack(point);
  for(const [i,next] of transitions.entries()){
   const code=encode(next[a],next[b],next[c]);
   if(from[code]!==-1)continue;
   from[code]=point;used[code]=queries[i];queue.push(code);
  }
 }
 if(queue.length!==24*23*22)throw Error('Cannot transport the isolated Cross Cube cycle.');
 return function route(a,b,c){
  const path=[];
  for(let p=encode(a,b,c);p!==initial;p=from[p])path.push(used[p]);
  return path.reverse();
 };
}
function patternTable(){
 const short=simple.flatMap(i=>Math.abs(moves[i].layer)<2?[]:simple.flatMap(j=>
   moves[i].axisId!==moves[j].axisId&&Math.abs(moves[j].layer)<=1?[[i,j,moves[i].inverse,moves[j].inverse]]:[]));
 const table=new Map();
 outer:for(const a of short)for(const b of short){
  const word=a.concat(b,invert(a),invert(b)), matrix=by(word);
  const support=homeMarkers.filter(marker=>matrix[marker]!==marker);
  if(support.length!==3)continue;
  const orbit=Math.floor(support[0]/24);
  if(table.has(orbit)||!plain.includes(orbit)||support.some(point=>Math.floor(point/24)!==orbit))continue;
  const image=slice(matrix,orbit), first=support[0]%24;
  if(image[image[image[first]]]!==first)continue;
  table.set(orbit,{word,route:tripleTable(orbit,first,image)});
  if(table.size===plain.length)break outer;
 }
 if(table.size!==plain.length)throw Error('Missing an isolated Cross Cube orbit cycle.');
 return table;
}
function orbitPlan(state,orbit){
 const model=patterns.get(orbit), map=Array(24), observed=pointers(state);
 for(const [i,marker] of homeMarkers.entries())if(Math.floor(marker/24)===orbit)map[marker%24]=observed[i]%24;
 const plan=[];
 if(odd(map))throw Error('Cross Cube parity did not clear.');
 while(map.some((v,i)=>v!==i)){
  let a=map.findIndex((b,a)=>a!==b&&map[b]!==a), c;
  if(a<0){
   a=map.findIndex((b,i)=>b!==i);
   c=map.findIndex((b,i)=>b!==i&&i!==a&&i!==map[a]);
  }else c=map[map[a]];
  const b=map[a], route=model.route(b,a,c);
  plan.push(...invert(route),...model.word,...route);
  for(let j=0;j<24;j++)map[j]=map[j]===b?a:map[j]===a?c:map[j]===c?b:map[j];
 }
 return plan;
}
let near;
const key=state=>String.fromCharCode(...state);
function expand(root,max,visit){
 const queue=[{state:root,path:[]}], seen=new Set([key(root)]);
 for(const {state,path} of queue){
  const found=visit(key(state),path);if(found)return found;
  if(path.length>=max)continue;
  for(let id=0;id<moves.length;id++){
   if(moves[path.at(-1)]?.group===moves[id].group)continue;
   const next=turn(state,id);if(!next)continue;
   const code=key(next);
   if(!seen.has(code)){seen.add(code);queue.push({state:next,path:path.concat(id)});}
  }
 }
 return null;
}
function simplify(path){
 const groups=[];
 for(const id of path){
  const move=moves[id];
  if(groups.at(-1)?.axis!==move.axisId)groups.push({axis:move.axisId,steps:Array(7).fill(0)});
  const group=groups.at(-1),slot=move.layer+3;
  group.steps[slot]=(group.steps[slot]+move.steps)%4;
  if(group.steps.every(x=>!x))groups.pop();
 }
 return groups.flatMap(({axis,steps})=>steps.flatMap((step,i)=>step?[axis*21+i*3+step-1]:[]));
}
export function solve(state,report=()=>{}){
 if(!validState(state))throw Error('Invalid or overlapping Cross Cube Master pieces.');
 if(solved(state))return [];
 if(!near){
  near=new Map();
  expand(start,2,(code,path)=>{near.set(code,invert(path));return null;});
 }
 const short=expand(state,2,(code,path)=>near.has(code)?path.concat(near.get(code)):null);
 if(short)return short;
 const initial=state;
 if(!patterns){report('Preparing isolated arm cycles');patterns=patternTable();}
 report('Restoring centers and linked parities');
 const path=centerFix(state);
 state=path.reduce(turn,state);
 for(const orbit of plain){
  const plan=orbitPlan(state,orbit);path.push(...plan);
  state=plan.reduce(turn,state);
 }
 const solution=simplify(path);
 const replay=solution.reduce((state,id)=>{
  const next=turn(state,id);
  if(!next)throw Error('Blocked Cross Cube move in replay.');
  return next;
 },initial);
 if(!solved(replay))throw Error('Cross Cube Master did not replay to exact solved.');
 return solution;
}
