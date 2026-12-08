import { home,info,lensSlots,moveDefs,rotor,poseSlot,turn,solved,apply,invert,validate as validateShape } from './model.mjs';
const identity=Uint8Array.from(info,(_,i)=>i);
const comp=(p,q)=>p.map(x=>q[x]);
const perm=s=>Uint8Array.from(s,(x,i)=>poseSlot[x][i]);
const generators=moveDefs.map(m=>perm(turn(home(),m)));
const opposite=moveDefs.map(m=>moveDefs.findIndex(q=>q.axis===m.axis&&q.direction===invert(m).direction));
const inverted=w=>w.slice().reverse().map(j=>opposite[j]);
const from=w=>w.reduce((p,j)=>comp(p,generators[j]),identity);
const parity=p=>{
 const seen=new Set();let sign=0;
 for(const i of lensSlots){
   if(seen.has(i))continue;
   let j=i;while(!seen.has(j)){seen.add(j);j=p[j];sign^=Number(j!==i);}
 }
 return sign;
};
export function validate(snapshot){
 const state=validateShape(snapshot);
 const edgeParity=state.slice(1,13).reduce((s,p)=>s^Number(p!==0),0);
 if(parity(perm(state))!==edgeParity)throw Error('The lens permutation disagrees with the edge-cap parity.');
 return state;
}
let catalog;
export function solveTable(){
 if(catalog)return catalog;
 const n=lensSlots.length,inds=new Map(lensSlots.map((i,j)=>[i,j]));
 const codes=[],known=new Set(),slotMaps=generators.map(p=>lensSlots.map(i=>inds.get(p[i])));
 const enc=(a,b,c)=>(a*n+b)*n+c;
 const prev=new Int32Array(n**3).fill(-2),via=new Int16Array(n**3),q=[];
 const push=(k,p,j)=>{if(prev[k]!==-2)return;prev[k]=p;via[k]=j;q.push(k);};
 for(let a=0;a<generators.length;a++)for(let b=0;b<generators.length;b++){
   const w=[a,b,opposite[a],opposite[b]],p=from(w);
   const pts=lensSlots.filter(i=>p[i]!==i);
   if(pts.length!==3||p[p[p[pts[0]]]]!==pts[0])continue;
   if(known.has(p.join()))continue;
   if(apply(home(),w.map(j=>moveDefs[j])).slice(0,21).some(Boolean))
     throw Error('A Junior Flower commutator moved the fixture caps.');
   known.add(p.join());
   const ix=codes.length;codes.push(w);
   for(const i of pts)push(enc(inds.get(i),inds.get(p[i]),inds.get(p[p[i]])),-1,ix);
 }
 for(let i=0;i<q.length;i++){
   const k=q[i],a=Math.floor(k/n**2),b=Math.floor(k/n)%n,c=k%n;
   for(const [j,p] of slotMaps.entries())push(enc(p[a],p[b],p[c]),k,j);
 }
 if(q.length!==n*(n-1)*(n-2))throw Error('Incomplete Junior Flower lens conjugation.');
 return catalog={count:q.length,seek(a,b,c){
   let k=enc(inds.get(a),inds.get(b),inds.get(c)),p=prev[k];
   const setup=[];
   if(p===-2)throw Error('No matching Junior Flower lens cycle.');
   while(p>=0){setup.push(opposite[via[k]]);k=p;p=prev[k];}
   return [...setup,...codes[via[k]],...inverted(setup)].map(j=>moveDefs[j]);
 }};
}
export function solve(snapshot,progress=()=>{}){
 const source=validate(snapshot);let s=source,plan=[];
 if(solved(s))return [];
 const add=w=>{s=apply(s,w);plan.push(...w);};
 progress('Restoring directional caps',.18);
 for(let i=1;i<21;i++){
   if(!s[i])continue;
   const m=rotor.find(r=>r.axis===i-1&&r.pose===s[i]);
   if(!m)throw Error('No legal Junior Flower cap orientation.');
   add([invert(m)]);
 }
 const {seek}=solveTable();
 progress('Routing the 24 lens pieces',.50);
 for(let j=0;j<lensSlots.length;j++){
   const i=lensSlots[j],p=perm(s),port=p[i];
   if(port===i)continue;
   const other=p[port]!==i?p[port]:lensSlots.slice(j+1).find(k=>k!==port&&p[k]!==k);
   if(other===undefined)throw Error('Odd Junior Flower lens state.');
   add(seek(port,i,other));
 }
 if(!solved(s)||!solved(apply(source,plan)))throw Error('Junior Flower solution failed exact replay.');
 return plan;
}
