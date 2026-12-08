import { DogicUltimate, maps, moves, orbits, partOf, stickers, visibleCount } from './model.mjs';
const identity=Array.from({length:visibleCount},(_,i)=>i), inv=w=>w.slice().reverse().map(i=>i^1);
const effect=w=>w.reduce((p,i)=>p.map(v=>maps[i][v]),identity);
const seedWords=[[0,6,1,7,56,6,0,7,1,57],[2,39,3,38,14,39,2,38,3,15]];
const families=orbits.slice(0,2).map(orbit=>orbit.map(part=>part.filter(i=>stickers[i].painted)));
function build(orbit,seed){
 const group=orbit.flat(), indices=new Set(group), target=effect(seed), first=group.find(i=>target[i]!==i), a=first,b=target[a],c=target[b];
 const supports=new Set([partOf[a],partOf[b],partOf[c]]);
 if(supports.size!==3||target[c]!==a||target.some((v,i)=>supports.has(partOf[i])!==(v!==i)||(!indices.has(i)&&v!==i)))
  throw Error('Dogic Ultimate seed crossed a protected family.');
 const n=group.length,n2=n*n, local=new Map(group.map((i,j)=>[i,j]));
 const phase=[],ids=[],seen=new Set();
 for(const [id,p] of maps.entries()){
  const localMap=group.map(i=>local.get(p[i])), k=String.fromCharCode(...localMap);
  if(seen.has(k)||localMap.every((v,i)=>v===i))continue;
  seen.add(k);ids.push(id);phase.push(localMap);
 }
 function key(a,b,c){
  if(b<a&&b<c)[a,b,c]=[b,c,a];
  else if(c<a&&c<b)[a,b,c]=[c,a,b];
  return a*n2+b*n+c;
 }
 const start=key(local.get(a),local.get(b),local.get(c)),opposite=key(local.get(a),local.get(c),local.get(b));
 const q=[start,opposite],prev=new Int32Array(n*n2).fill(-1),via=new Uint8Array(n*n2), dist=new Uint8Array(n*n2);
 prev[start]=start;prev[opposite]=opposite;
 for(const k of q){
  const a=Math.floor(k/n2),b=Math.floor(k/n)%n,c=k%n;
  for(const [j,p] of phase.entries()){
   const n=key(p[a],p[b],p[c]);if(prev[n]>=0)continue;
   prev[n]=k;via[n]=ids[j];dist[n]=1+dist[k];q.push(n);
  }
 }
 const width=orbit[0].length,m=orbit.length;
 if(q.length!==m*(m-1)*(m-2)*width**3/3)throw Error('Incomplete Dogic Ultimate three-cycles.');
 const id=(a,b,c)=>key(local.get(a),local.get(b),local.get(c)),words=[seed,inv(seed)];
 function get(a,b,c){
  const tail=[];let v=id(a,b,c);
  if(!(prev[v]>=0))throw Error('Invalid Dogic Ultimate cycle.');
  while(prev[v]!==v){tail.push(via[v]);v=prev[v];}
  return tail.map(x=>x^1).concat(words[Number(v===opposite)],tail.reverse());
 }
 return {orbit,get,cost:(a,b,c)=>dist[id(a,b,c)]};
}
function sort({orbit,get,cost},model,run){
 const idx=new Map(orbit.map((p,i)=>[partOf[p[0]],i])), anchors=orbit.map(p=>p[0]);
 for(let rounds=0;rounds<orbit.length;rounds++){
  const p=model.permutation, perm=anchors.map(i=>idx.get(partOf[p[i]]));
  const wrong=perm.flatMap((v,i)=>v===i?[]:[i]);
  if(!wrong.length)break;
  if(wrong.length<3||perm.includes(undefined))throw Error('Invalid Dogic Ultimate orbit permutation.');
  let best, score=Infinity;
  for(const a of wrong){
   const goal=anchors[a], from=p.indexOf(goal), b=idx.get(partOf[from]);
   if(!wrong.includes(b)||a===b)throw Error('Missing Dogic Ultimate source piece.');
   for(const c of wrong)if(c!==a&&c!==b)for(const h of orbit[c]){
    const fixed=1+Number(perm[a]===c)+Number(perm[c]===b), d=cost(from,goal,h)-4*fixed;
    if(d<score){score=d;best=[from,goal,h];}
   }
  }
  run(get(...best));
 }
 if(orbit[0].length===3)for(let i=1;i<orbit.length;i++){
  const target=anchors[i],source=model.permutation.indexOf(target);
  if(source===target)continue;
  let best, score=Infinity;
  for(let j=1;j<orbit.length;j++)if(j!==i)for(const b of orbit[j])for(const c of orbit[0]){
   const d=cost(source,b,c)+cost(target,b,c);
   if(d<score){score=d;best=[b,c];}
  }
  run(get(source,...best).concat(inv(get(target,...best))));
 }
 if(orbit.flat().some(i=>model.permutation[i]!==i))throw Error('Dogic Ultimate residual state is invalid.');
}
function compact(word){
 const out=[];
 for(const id of word){
  const axis=id>>1,d=id&1?1:4;
  if(out.at(-1)?.axis===axis){
   const a=out.at(-1);a.d=(a.d+d)%5;
   if(!a.d)out.pop();
  }else out.push({axis,d});
 }
 return out.flatMap(({axis,d})=>Array(d<=2?d:5-d).fill(2*axis+Number(d<=2)));
}
let tables;
export function solveDogicUltimate(snapshot,report=()=>{}){
 const model=new DogicUltimate(snapshot);
 if(model.solved)return [];
 const direct=maps.findIndex(p=>p.slice(0,visibleCount).every((v,i)=>v===model.permutation[i]));
 if(direct>=0){
  const move=moves[direct];if(!model.turn(move)||!model.solved)throw Error('Dogic Ultimate one-turn replay failed.');return [move];
 }
 report(.05,'Preparing isolated Dogic Ultimate cycles…');
 tables??=families.map((o,i)=>build(o,seedWords[i]));
 const word=[];
 const run=w=>{for(const id of w){model.turn(moves[id]);word.push(id);}};
 report(.2,'Sorting the sixty vertex sectors…');sort(tables[0],model,run);
 report(.7,'Restoring the deep three-color pieces…');sort(tables[1],model,run);
 const result=compact(word).map(i=>moves[i]), replay=new DogicUltimate(snapshot);
 if(!model.solved||!result.every(m=>replay.turn(m))||!replay.solved)throw Error('Dogic Ultimate exact painted replay failed.');
 report(1,'Verified every painted patch');
 return result;
}
