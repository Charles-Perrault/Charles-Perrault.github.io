import { home,info,moveDefs,rotor,poseSlot,turn,solved,apply,invert,validate as validateShape } from './model.mjs';
const identity=Uint8Array.from(info,(_,i)=>i);
const perm=s=>Uint8Array.from(s,(x,i)=>poseSlot[x][i]);
const generators=moveDefs.map(m=>perm(turn(home(),m)));
const opposite=moveDefs.map(m=>moveDefs.findIndex(q=>q.axis===m.axis&&q.direction===invert(m).direction));
const inverted=w=>w.slice().reverse().map(j=>opposite[j]);
const from=w=>w.reduce((p,j)=>p.map(x=>generators[j][x]),identity);
const comm=(a,b)=>[...a,...b,...inverted(a),...inverted(b)];
const seen=new Set(),fixed=[];
export const orbits=[];
for(const i of identity){
 if(seen.has(i))continue;
 const q=[i];seen.add(i);
 for(let k=0;k<q.length;k++)for(const p of generators){const x=p[q[k]];if(!seen.has(x)){seen.add(x);q.push(x);}}
 if(q.length===1)fixed.push(i);else orbits.push(q.sort((a,b)=>a-b));
}
if(orbits.length!==5||orbits.some(q=>q.length!==24)||fixed.length!==27)throw Error('Unexpected Plus slots.');
const caps=fixed.slice(1).map(i=>{
 const mask=info[i].mask;
 if(mask!==2**Math.log2(mask)||!Number.isInteger(Math.log2(mask)))throw Error('Invalid fixed cap.');
 const axis=Math.log2(mask),options=new Map([[0,[]]]);
 for(let j=0;j<moveDefs.length;j++)if(moveDefs[j].axis===axis){
   options.set(rotor[j].pose,[j]);
   if(axis>=20)options.set(apply(home(),[moveDefs[j],moveDefs[j]])[i],[j,j]);
 }
 return {i,options};
});
const moves=w=>w.map(j=>moveDefs[j]);
const sign=(p,q)=>{
 let s=0;const seen=new Set();
 for(const i of q)if(!seen.has(i)){
   let j=i;while(!seen.has(j)){seen.add(j);j=p[j];s^=Number(j!==i);}
 }
 return s;
};
function maskFor(p,orb){return orb.filter(i=>p[i]!==i);}
function makeTable(orb,w){
 const n=orb.length,inds=new Map(orb.map((i,j)=>[i,j]));
 const slotMaps=generators.map(p=>orb.map(i=>inds.get(p[i])));
 const enc=(a,b,c)=>(a*n+b)*n+c;
 const prev=new Int32Array(n**3).fill(-2),via=new Int16Array(n**3),q=[];
 const push=(k,p,j)=>{if(prev[k]!==-2)return;prev[k]=p;via[k]=j;q.push(k);};
 const seeds=[w,inverted(w)];
 for(const [k,seed] of seeds.entries()){
   const p=from(seed),pts=maskFor(p,orb);
   if(pts.length!==3||p[p[p[pts[0]]]]!==pts[0])throw Error('Invalid Plus three-cycle.');
   if(fixed.some(i=>apply(home(),moves(seed))[i])||orbits.some(o=>o!==orb&&maskFor(p,o).length))
     throw Error('Plus three-cycle is not isolated.');
   for(const i of pts)push(enc(inds.get(i),inds.get(p[i]),inds.get(p[p[i]])),-1,k);
 }
 for(let i=0;i<q.length;i++){
   const k=q[i],a=Math.floor(k/n**2),b=Math.floor(k/n)%n,c=k%n;
   for(const [j,p] of slotMaps.entries())push(enc(p[a],p[b],p[c]),k,j);
 }
 if(q.length!==n*(n-1)*(n-2))throw Error('Incomplete Plus three-cycle coverage.');
 return {count:q.length,seek(a,b,c){
   let k=enc(inds.get(a),inds.get(b),inds.get(c)),p=prev[k];
   const setup=[];
   if(p===-2)throw Error('Missing Plus three-cycle.');
   while(p>=0){setup.push(opposite[via[k]]);k=p;p=prev[k];}
   return [...setup,...seeds[via[k]],...inverted(setup)];
 }};
}
let tables;
export function solveTables(){
 if(tables)return tables;
 const last=[orbits[3],orbits[4]],r=Array(5);
 // Nested edge/vertex/face commutators give an isolated seed in each triple-cap orbit.
 const seeds=[comm(comm([12],[0]),[38]),comm(comm([13],[0]),[38])];
 for(let i=0;i<2;i++)r[3+i]=makeTable(last[i],seeds[i]);
 for(let k=0;k<3;k++){
   outer:for(let a=0;a<generators.length;a++)for(let b=0;b<a;b++){
      const w=comm([a],[b]),p=from(w);
      if(orbits.some((o,i)=>maskFor(p,o).length!==((i===k||i>=3)?3:0)))continue;
      // Cancel the two side effects without changing the target orbit.
      for(let j=3;j<5;j++){
        const x=maskFor(p,orbits[j])[0],y=p[x],z=p[y];
        w.push(...r[j].seek(x,z,y));
      }
      r[k]=makeTable(orbits[k],w);break outer;
   }
   if(!r[k])throw Error('Missing independent Plus orbit seed.');
 }
 return tables=r;
}
export function validate(snapshot){
 const s=validateShape(snapshot);
 for(const {i,options} of caps)if(!options.has(s[i]))throw Error('A Plus fixed cap left its fixture.');
 // Any two nonparallel active cap vectors uniquely determine a rigid cube orientation.
 for(const o of orbits)for(const i of o)if(!o.includes(poseSlot[s[i]][i]))throw Error('A Plus slice fragment left its own orbit.');
 const alignment=caps.flatMap(({i,options})=>inverted(options.get(s[i])));
 const aligned=apply(s,moves(alignment)),p=perm(aligned);
 if(orbits.some(q=>sign(p,q)))throw Error('The five Plus parities do not match the fixture turns.');
 return s;
}
export function solve(snapshot,progress=()=>{}){
 const source=validate(snapshot);let s=source,plan=[];
 if(solved(s))return [];
 const add=w=>{const segment=moves(w);s=apply(s,segment);plan.push(...segment);};
 progress('Restoring the 26 fixed caps',.13);
 add(caps.flatMap(({i,options})=>inverted(options.get(s[i]))));
 const t=solveTables();
 for(const [k,orb] of orbits.entries()){
   progress('Routing fragment orbit '+(k+1)+' of 5',.25+k*.14);
   for(let j=0;j<orb.length;j++){
     const i=orb[j],p=perm(s),port=p[i];
     if(port===i)continue;
     const other=p[port]!==i?p[port]:orb.slice(j+1).find(v=>v!==port&&p[v]!==v);
     if(other===undefined)throw Error('Odd Plus slot permutation.');
     add(t[k].seek(port,i,other));
   }
 }
 if(!solved(s)||!solved(apply(source,plan)))throw Error('Plus solution failed exact replay.');
 return plan;
}
