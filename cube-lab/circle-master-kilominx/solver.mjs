import {home,moves,solved,turn,valid} from './model.mjs';
import {assertCoupled,groups,maps,projection,partOf,identical} from './algebra.mjs';
const seedWords=[
 [8,0,9,1,16,0,8,1,9,17], // circular tips, slips on the linked ribbons
 [8,0,9,1,2,0,8,1,9,3],   // linked ribbons
 [10,2,11,3,18,2,10,3,11,19], // corners, slips on shell wings
 [8,2,9,3,10,2,8,3,9,11]  // shell wings
];
const phases=[4,2,0,1];
const invert=w=>w.slice().reverse().map(i=>i^1);
const effect=w=>w.reduce((p,m)=>p.map(i=>maps[m][i]),identical);
function anchors(orbit){
 if(orbit.length!==60||orbit[0].length===1)return orbit;
 const first=orbit[0][0],q=[first],vis=new Set(q);
 for(const x of q)for(const m of maps)if(!vis.has(m[x])){vis.add(m[x]);q.push(m[x]);}
 if(q.length!==orbit.length||orbit.some(p=>p.filter(x=>vis.has(x)).length!==1))throw Error('A Kilominx wing anchor is ambiguous.');
 return orbit.map(p=>p.filter(x=>vis.has(x)));
}
const compact=w=>{
 const groups=[];
 for(const id of w){
  const group=id>>1,r=id&1?4:1;
  if(groups.at(-1)?.group===group){const p=groups.at(-1);p.turn=(p.turn+r)%5;if(!p.turn)groups.pop();}
  else groups.push({group,turn:r});
 }
 return groups.flatMap(({group,turn})=>Array(turn<=2?turn:5-turn).fill(2*group+Number(turn>2)));
};
function table(pieces,word,protectedSlots){
 const orbit=anchors(pieces),all=orbit.flat(),active=effect(word);
 const a=all.find(i=>active[i]!==i),b=active[a],c=active[b];
 const body=new Set([partOf.get(a),partOf.get(b),partOf.get(c)]);
 if(body.size!==3||active[c]!==a||all.some(i=>body.has(partOf.get(i))!==(active[i]!==i)||active[active[active[i]]]!==i)
    ||protectedSlots.some(i=>active[i]!==i))throw Error('A Kilominx phase seed failed its projection certificate.');
 const n=all.length,n2=n*n,lookup=new Map(all.map((i,j)=>[i,j]));
 const local=maps.map(p=>all.map(i=>lookup.get(p[i]))),enc=(a,b,c)=>a*n2+b*n+c;
 const root=enc(lookup.get(a),lookup.get(b),lookup.get(c)),reverse=enc(lookup.get(a),lookup.get(c),lookup.get(b));
 const prev=new Int32Array(n**3).fill(-1),via=new Uint8Array(n**3),q=[root,reverse];
 prev[root]=root;prev[reverse]=reverse;
 for(const k of q){
  const a=Math.floor(k/n2),b=Math.floor(k/n)%n,c=k%n;
  for(const [j,p] of local.entries()){
   const d=enc(p[a],p[b],p[c]);
   if(prev[d]>=0)continue;
   prev[d]=k;via[d]=j;q.push(d);
  }
 }
 const l=orbit.length, width=orbit[0].length;
 if(q.length!==l*(l-1)*(l-2)*width**3)throw Error('Incomplete Kilominx phase conjugation table.');
 const seeds=[word,invert(word)];
 return {orbit,count:q.length,word(a,b,c){
   let d=enc(lookup.get(a),lookup.get(b),lookup.get(c)),tail=[];
   if(prev[d]<0||!Number.isInteger(d))throw Error('Unreachable oriented Kilominx triple.');
   while(prev[d]!==d){tail.push(via[d]);d=prev[d];}
   return tail.map(i=>i^1).concat(seeds[Number(d===reverse)],tail.reverse());
 }};
}
let tables;
export function phaseTables(){
 if(tables)return tables;
 const protectedSlots=[];
 tables=phases.map((i,j)=>{
    const t=table(groups[i],seedWords[j],protectedSlots);
    protectedSlots.push(...groups[i].flat());
    if(i===2)protectedSlots.push(...groups[3].flat());
    return t;
 });
 return tables;
}
function solveOrbit({orbit,word},read,run){
 const part=new Map(orbit.flatMap((p,j)=>p.map(i=>[i,j]))), head=orbit.map(p=>p[0]);
 for(let t=0;t<=orbit.length;t++){
  const p=read(),current=head.map(i=>part.get(p[i]));
  if(current.some(i=>i===undefined))throw Error('A Kilominx marker left its action orbit.');
  const bad=current.flatMap((o,i)=>o===i?[]:[i]);if(!bad.length)break;
  if(bad.length<3||t===orbit.length)throw Error('Odd Kilominx position permutation.');
  const target=head[bad[0]],source=p.indexOf(target),from=part.get(source),other=bad.find(o=>o!==bad[0]&&o!==from);
  if(other===undefined)throw Error('Missing third Kilominx orbit member.');
  run(word(source,target,head[other]));
 }
 if(orbit[0].length>1){
  for(let i=1;i<orbit.length;i++){
   const target=head[i],source=read().indexOf(target);
   if(source===target)continue;
   const j=i===1?2:1;
   run(word(source,head[j],head[0]).concat(invert(word(target,head[j],head[0]))));
  }
 }
 if(orbit.flat().some(i=>read()[i]!==i))throw Error('Kilominx orientation conservation was violated.');
}
export function solve(snapshot,report=()=>{}){
 if(!valid(snapshot))throw Error('Invalid Circle Master Kilominx physical pose state.');
 if(solved(snapshot))return [];
 for(let m=0;m<moves.length;m++)if(solved(turn(snapshot,m)))return [m];
 let p=projection(snapshot);
 assertCoupled(p);
 const plan=[];
 const run=w=>{for(const i of w){const next=new Uint16Array(p.length);maps[i].forEach((dst,src)=>next[dst]=p[src]);p=next;plan.push(i);}};
 const names=['Orienting circular tips','Routing linked circle ribbons','Restoring corner twists','Routing outer shell wings'];
 report(.05,'Certifying four phase tables');
 for(const [i,f] of phaseTables().entries()){report(.17+.16*i,names[i]);solveOrbit(f,()=>p,run);}
 if(p.some((x,i)=>i!==x))throw Error('A painted Kilominx slot was not restored.');
 const result=compact(plan),last=result.reduce((s,m)=>turn(s,m),snapshot);
 if(!last||!solved(last))throw Error('The exact geometric move replay did not solve the colored state.');
 report(1,'Verified the complete colored replay');
 return result;
}
