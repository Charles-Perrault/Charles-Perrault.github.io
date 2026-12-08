import { HexaminxMaster, axes, centers, maps, moves, orbits, partOf, pieces, slots, stickers } from './model.mjs';
import { slots as baseSlots, stickers as baseStickers, maps as baseMaps } from '../hexaminx/model.mjs';
import { solveHexaminx } from '../hexaminx/solver.mjs';

const bijection=baseStickers.map(({slot,axis})=>{
  const frame=baseSlots[slot].frame;
  const dest=slots.findIndex(s=>s.frame.join()===frame.join()&&s.code%4096===(s.code>>12));
  return stickers.findIndex(s=>s.slot===dest&&s.axis===axis);
});
const toBase=new Map(bijection.map((j,i)=>[j,i]));
if(new Set(bijection).size!==baseStickers.length||baseMaps.some((p,i)=>p.some((j,k)=>maps[(i>>1)*6+(i&1)][bijection[k]]!==bijection[j])))
 throw Error('Hexaminx Master reduction did not match its outer projection.');
const centerIndex=axes.map((_,a)=>centers.findIndex(c=>c.axis===a));
const home=stickers.map((_,i)=>i), effect=w=>w.reduce((p,m)=>p.map(i=>maps[m][i]),home);
const invert=w=>w.slice().reverse().map(m=>m^1);
// The last family word is a power of a real four-turn outer/inner
// commutator. Earlier stages may temporarily change a later family.
const seeds=[
 [0,12,1,13,50,12,0,13,1,51],
 [0,14,1,15,2,14,0,15,1,3],
 Array.from({length:5},()=>[0,38,1,39]).flat(),
];
const order=[orbits[3],orbits[1],orbits[0]];
const rep=i=>pieces[i][0];
function build(orbit,word,protectedSlots){
 const p=effect(word), moved=orbit.filter(i=>p[rep(i)]!==rep(i));
 const sums=Array(12).fill(0);
 for(const id of word){const m=moves[id];if(m.layer!=='inner')sums[m.axis]+=m.direction;}
 if(moved.length!==3||sums.some(n=>n%5)||protectedSlots.some(i=>p[i]!==i))throw Error('Master Hexaminx macro crossed its protected orbits.');
 const at=new Map(orbit.map((i,j)=>[i,j])),n=orbit.length,n2=n*n;
 const project=p=>orbit.map(i=>at.get(partOf[p[rep(i)]]));
 const start=at.get(moved[0]), b=at.get(partOf[p[rep(moved[0])]]), c=at.get(partOf[p[rep(orbit[b])]]);
 if(at.get(partOf[p[rep(orbit[c])]])!==start)throw Error('Master Hexaminx macro is not an isolated 3-cycle.');
 const targetMaps=[], ids=[], unique=new Set();
 for(const [id,p] of maps.entries()){
  const m=project(p),k=String.fromCharCode(...m);
  if(unique.has(k)||m.every((x,i)=>x===i))continue;
  unique.add(k);ids.push(id);targetMaps.push(m);
 }
 function key(a,b,c){
  if(b<a&&b<c)[a,b,c]=[b,c,a];
  else if(c<a&&c<b)[a,b,c]=[c,a,b];
  return a*n2+b*n+c;
 }
 const seed=key(start,b,c), inverse=key(start,c,b), words=[word,invert(word)];
 const prev=new Int32Array(n*n2).fill(-1), via=new Uint8Array(n*n2), d=new Uint8Array(n*n2), q=[seed,inverse];
 prev[seed]=seed;prev[inverse]=inverse;
 for(const k of q){
  const a=Math.floor(k/n2),b=Math.floor(k/n)%n,c=k%n;
  for(const [j,m] of targetMaps.entries()){
   const x=key(m[a],m[b],m[c]);
   if(prev[x]>=0)continue;
   prev[x]=k;via[x]=ids[j];d[x]=d[k]+1;q.push(x);
  }
 }
 if(q.length!==n*(n-1)*(n-2)/3)throw Error('Missing Master Hexaminx oriented cycles.');
 function lookup(a,b,c){
  let k=key(a,b,c),tail=[];
  if(prev[k]<0)throw Error('Invalid Hexaminx Master triple.');
  while(prev[k]!==k){tail.push(via[k]);k=prev[k];}
  return tail.map(m=>m^1).concat(words[Number(k===inverse)],tail.reverse());
 }
 return {at,orbit,lookup,cost:(a,b,c)=>d[key(a,b,c)]};
}
function sort({at,orbit,lookup,cost},p,run){
 for(let z=0;z<orbit.length;z++){
  const permutation=orbit.map(i=>at.get(partOf[p.permutation[rep(i)]]));
  const wrong=permutation.flatMap((v,i)=>v===i?[]:[i]);
  if(!wrong.length)break;
  if(wrong.length<3||wrong.some(i=>permutation[i]===undefined))throw Error('Invalid Hexaminx Master orbit permutation.');
  let best,score=Infinity;
  for(const target of wrong){
   const from=permutation.indexOf(target);
   if(from<0||from===target)throw Error('Missing Hexaminx Master gear slot.');
   for(const h of wrong)if(h!==from&&h!==target){
    const fixes=1+Number(permutation[target]===h)+Number(permutation[h]===from), n=cost(from,target,h)-4*fixes;
    if(n<score){score=n;best=[from,target,h];}
   }
  }
  run(lookup(...best));
 }
 if(orbit.flatMap(i=>pieces[i]).some(i=>p.permutation[i]!==i))
  throw Error('Hexaminx Master orbit failed exact replay.');
}
function compact(word){
 const out=[];
 for(const id of word){
  const a=id>>1,d=id&1?1:4;
  if(out.at(-1)?.a===a){
   const last=out.at(-1);last.d=(last.d+d)%5;
   if(!last.d)out.pop();
  }else out.push({a,d});
 }
 return out.flatMap(({a,d})=>Array(d<=2?d:5-d).fill(2*a+Number(d<=2)));
}
let tables;
export function solveHexaminxMaster(snapshot,report=()=>{}){
 const work=new HexaminxMaster(snapshot);
 if(work.solved)return [];
 const direct=maps.findIndex(p=>p.every((j,i)=>j===work.permutation[i]));
 if(direct>=0){
  const one=new HexaminxMaster(snapshot);
  if(one.turn(moves[direct])&&one.solved)return [moves[direct]];
 }
 const plan=[];
 const run=w=>{for(const id of w){work.turn(moves[id]);plan.push(id);}};
 const reduction={variant:'regular',permutation:bijection.map(i=>toBase.get(work.permutation[i])),twists:centerIndex.map(i=>work.twists[i])};
 report(.05,'Reducing the outer corners, edges and centers…');
 const outer=solveHexaminx(reduction,(f,s)=>report(.05+.32*f,s));
 run(outer.map(m=>6*m.axis+Number(m.direction>0)));
 tables??=order.map((o,i)=>build(o,seeds[i],bijection.concat(order.slice(0,i).flatMap(g=>g.flatMap(j=>pieces[j])))));
 for(const [i,stage] of tables.entries()){
  report(.4+.17*i,['Placing the first wing family…','Placing the second wing family…','Placing the middle edge cells…'][i]);
  sort(stage,work,run);
 }
 const result=compact(plan).map(id=>moves[id]), replay=new HexaminxMaster(snapshot);
 if(!work.solved||!result.every(m=>replay.turn(m))||!replay.solved)throw Error('Hexaminx Master full-frame replay failed.');
 report(1,'Verified every frame and center');
 return result;
}
