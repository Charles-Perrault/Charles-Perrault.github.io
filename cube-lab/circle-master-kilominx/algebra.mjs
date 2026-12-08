import {key,dot,faces,pieces,colorSlots,slotAt,poseVector,home,moves,turn} from './model.mjs';
const states=moves.map((_,j)=>turn(home(),j));
const P=states.map(s=>s.map((q,i)=>slotAt[i][q]));
const seen=new Set(),os=[];
for(const i of colorSlots)if(!seen.has(i)){
 const q=[i];seen.add(i);
 for(let a=0;a<q.length;a++)for(const g of P){
   const k=g[q[a]];
   if(!seen.has(k)){seen.add(k);q.push(k);}
 }
 os.push(q);
}
if(os.map(o=>o.length).join()!=='20,60,60,60,60')throw Error('Unexpected colored Kilominx address families.');
const xyz=[...new Map(faces.flatMap(f=>f.points).map(p=>[key(p),p])).values()];
const nearest=i=>xyz.reduce((j,p,k)=>dot(p,pieces[i].center)>dot(xyz[j],pieces[i].center)?k:j,0);
const disks=xyz.map((_,j)=>os[4].filter(i=>nearest(i)===j));
if(disks.some(p=>p.length!==3))throw Error('A Kilominx circular tip has the wrong number of sectors.');
const marker=[],lookup=new Map();
for(const i of colorSlots)for(const {normal,color} of pieces[i].faces)if(color!==null){
 lookup.set(i+':'+key(normal),marker.length);
 marker.push({slot:i,normal});
}
const local=i=>marker.flatMap((m,j)=>m.slot===i?[j]:[]);
export const groups=[
 os[0].map(i=>local(i)),
 os[1].map(i=>local(i)),
 os[2].map(i=>local(i)),
 os[3].map(i=>local(i)),
 disks.map(d=>d.flatMap(i=>local(i)))
];
export const partOf=new Map(groups.flat().flatMap(part=>part.map(i=>[i,part])));
const advance=(s,m)=>{
 const o=s[m.slot],slot=slotAt[m.slot][o];
 const i=lookup.get(slot+':'+key(poseVector(m.normal,o)));
 if(i===undefined)throw Error('A colored Kilominx marker left its physical group.');
 return i;
};
export const maps=states.map(s=>Uint16Array.from(marker,m=>advance(s,m)));
export function projection(s){
 const p=new Uint16Array(marker.length);
 marker.forEach((m,i)=>p[advance(s,m)]=i);
 if(new Set(p).size!==marker.length)throw Error('Two colored Kilominx markers occupy the same slot.');
 return p;
}
export const identical=Uint16Array.from(marker,(_,i)=>i);
// Both cap-edge fragments are rigidly synchronized at the action level.
let coupling;
for(const seed of groups[3].flat()){
 const root=groups[2][0][0],pos=new Map([[root,seed]]),q=[root];let ok=true;
 for(let i=0;i<q.length&&ok;i++)for(const p of maps){
  const a=p[q[i]],b=p[pos.get(q[i])];
  if(!pos.has(a)){pos.set(a,b);q.push(a);}
  else if(pos.get(a)!==b){ok=false;break;}
 }
 if(ok&&pos.size===60&&new Set(pos.values()).size===60){coupling=pos;break;}
}
if(!coupling)throw Error('Circular edge layers are not diagonally synchronized.');
export function assertCoupled(p){
 for(const [a,b] of coupling)if(coupling.get(p[a])!==p[b])throw Error('The two linked circle-fragment permutations disagree.');
}
