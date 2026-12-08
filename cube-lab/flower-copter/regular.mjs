import {pieces,normals,rotate,center,scale,add,sub,cross,dot} from './geometry.mjs';import {home,capture,moves,turn,apply,poseId,transform,solved,reverse} from './model.mjs';
import {identity,rotateExact,rightRotate} from './exact.mjs';
import orientationSeeds from './orientation-seeds.mjs';
const geomCenter=({faces,center:o})=>{
 let w=0,c=[0,0,0];
 for(const {points} of faces)for(let i=1;i+1<points.length;i++){
   const a=points[0],b=points[i],d=points[i+1],m=Math.abs(dot(sub(a,o),cross(sub(b,o),sub(d,o))));
   w+=m;c=add(c,scale(add(add(add(a,b),d),o),m/4));
 }
 return scale(c,1/w);
};
const coord=p=>p.map(x=>Math.round(x*1e6)).join(':');
const centroids=pieces.map(geomCenter);
const addr=new Map(centroids.map((c,i)=>[coord(c),i]));
const word=moves.filter((m,i)=>m.axis<12?i%5===0:i%5<2);
const coeff=word.map(m=>{
 const h=home(),cap=new Set(capture(h,m.axis));
 return Uint16Array.from(centroids,(c,j)=>{
   if(!cap.has(j))return j;
   const t=x=>rotate(x,normals[m.axis],m.angle), s=addr.get(coord(t(c)));
   if(s===undefined)throw Error('unmatched '+JSON.stringify([m,j,c,t(c)]));
   return s;
 });
});
const ids=Uint16Array.from(centroids,(_,i)=>i), comp=(a,b)=>a.map(x=>b[x]),inv=a=>{const b=a.slice();a.forEach((x,i)=>b[x]=i);return b;};
const orbitOf=ids.map(()=>65535),orbits=[];
for(let i=0;i<ids.length;i++)if(orbitOf[i]===65535){
 const set=new Set([i]);for(const k of set)for(const m of coeff)set.add(m[k]);
 for(const k of set)orbitOf[k]=orbits.length;
 orbits.push([...set]);
}

const parity=(p,o)=>{
 let odd=0;const seen=new Set();
 for(const i of o)if(!seen.has(i)){
   let j=i;while(!seen.has(j)){seen.add(j);j=p[j];odd^=Number(j!==i);}
 }
 return odd;
};
const signs=p=>orbits.slice(9).reduce((n,o,i)=>n|parity(p,o)<<i,0);
const signTable=new Map([[0,[]]]);
const signQueue=[0],genSign=coeff.map(signs);
for(const s of signQueue) genSign.forEach((g,i)=>{
 const t=s^g;if(!signTable.has(t)){signTable.set(t,[...signTable.get(s),i]);signQueue.push(t);}
});
const invertJ=j=>j<12?j:12+((j-12)^1);
const iw=w=>w.slice().reverse().map(invertJ);
const from=w=>w.reduce((p,j)=>comp(p,coeff[j]),ids);
const support=(p,o)=>o.filter(i=>p[i]!==i);
const corners=orbits[14];
const inversePerm=p=>inv(p);
function combinations(points,words,nary){
 const n=points.length,index=new Map(points.map((i,j)=>[i,j]));
 const pack=xs=>xs.reduce((s,x)=>s*n+index.get(x),0);
 const local=coeff.map(g=>points.map(x=>index.get(g[x])));
 const prev=new Int32Array(n**nary).fill(-2),via=new Int16Array(n**nary),q=[];
 const add=(k,a,j)=>{if(prev[k]!==-2)return;prev[k]=a;via[k]=j;q.push(k);};
 words.forEach(({at,w},j)=>add(pack(at),-1,j));
 for(let i=0;i<q.length;i++){
   const k=q[i],a=Math.floor(k/n**(nary-1)),b=Math.floor(k/n**(nary-2))%n,c=k%n;
   for(let j=0;j<local.length;j++){
     const g=local[j],t=nary===3?(g[a]*n+g[b])*n+g[c]:g[a]*n+g[b];
     add(t,k,j);
   }
 }
 const wanted=n*(n-1)*(nary===3?n-2:1);
 if(q.length!==wanted)throw Error('Incomplete ordinary Flower Copter coverage: '+q.length+'/'+wanted);
 return (...xs)=>{
   let k=pack(xs),p=prev[k];
   if(p===-2)throw Error('No ordinary Flower Copter conjugate.');
   const route=[];
   while(p>=0){route.push(invertJ(via[k]));k=p;p=prev[k];}
   return [...route,...words[via[k]].w,...iw(route)];
 };
}
const seedFrom=(w,o)=>{
 const p=from(w),pts=support(p,o);
 if(pts.length!==3||p[p[p[pts[0]]]]!==pts[0])throw Error('Invalid Flower Copter 3-cycle seed.');
 return pts.map(x=>({at:[x,p[x],p[p[x]]],w}));
};
let ready;
function cycleTables(){
 if(ready)return ready;
 const comm=coeff.flatMap((_,i)=>coeff.map((_,j)=>{
   const w=[i,j,invertJ(i),invertJ(j)],p=from(w);
   return {w,p};
 }));
 ready=orbits.slice(9).map((o,k)=>{
   const good=comm.filter(({p})=>support(p,o).length===3&&orbits.slice(0,9+k).every(g=>!support(p,g).length)).map(x=>x.w);
   if(k===5)good.push([0,4,0,4,1,4,0,4,0,1]);
   if(good.some(w=>orbits.slice(0,9+k).some(g=>support(from(w),g).length)))throw Error('Flower Copter seed moved an earlier orbit.');
   return combinations(o,good.flatMap(w=>[...seedFrom(w,o),...seedFrom(iw(w),o)]),3);
 });
 return ready;
}
export const regularPose=s=>s.every(p=>poseId(p).k===0);
function place(input){
 if(!regularPose(input))return null;
 let s=input, plan=[], p=Uint16Array.from(centroids,(c,i)=>addr.get(coord(transform(s[i],c)))??65535);
 if(p.includes(65535)||new Set(p).size!==p.length||p.some((x,i)=>orbitOf[x]!==orbitOf[i]))return null;
 const add=w=>{p=comp(p,from(w));plan.push(...w);};
 const correction=signTable.get(signs(p));
 if(!correction)return null;
 add(correction);
 cycleTables().forEach((seek,k)=>{
   const o=orbits[9+k];
   o.forEach((i,j)=>{
     if(p[i]===i)return;
     const source=p[i],t=o.slice(j+1).find(z=>z!==source);
     if(t===undefined)throw Error('Bad ordinary Flower Copter parity.');
     add(seek(source,i,t));
   });
 });
 const out=plan.map(j=>word[j]);
 s=apply(s,out);
 return {s,plan:out};
}
const rotorSlots=[orbits[10],[...Array.from({length:8},(_,i)=>i+1),...corners]];
const orientation=rotorSlots.map((o,k)=>o.map(i=>{
 const a=normals.findIndex(n=>dot(n,centroids[i])/Math.hypot(...centroids[i])>1-1e-7);
 const p=rotateExact(identity,a,0),q=rotateExact(p,a,0);
 return k===0?[identity.pose,p.pose]:[identity.pose,p.pose,q.pose];
}));
const phaseOf=(state,k)=>rotorSlots[k].map((i,j)=>orientation[k][j].indexOf(state[i]));
const pos=(x,n)=>(x%n+n)%n;
function echelon(rows,module,dim){
 const bases=Array(dim),span=[];
 rows.forEach((v,id)=>{
   v=v.slice();const coords=Array(rows.length).fill(0);coords[id]=1;
   for(let i=0;i<dim;i++){
     if(!v[i])continue;
     const x=bases[i];
     if(x){
       const t=v[i];v=v.map((n,j)=>pos(n-t*x.v[j],module));coords.forEach((n,j)=>coords[j]=pos(n-t*x.coords[j],module));
     }else{
       if(v[i]>1){v=v.map(n=>pos(n*2,module));coords.forEach((n,j)=>coords[j]=pos(n*2,module));}
       bases[i]={v,coords};span.push(i);break;
     }
   }
 });
 return {rank:span.length,match(v){
   const use=Array(rows.length).fill(0);v=v.slice();
   for(let i=0;i<dim;i++){
     if(!v[i])continue;
     const x=bases[i],t=v[i];if(!x)return null;
     use.forEach((n,j)=>use[j]=pos(n+t*x.coords[j],module));v=v.map((n,j)=>pos(n-t*x.v[j],module));
   }
   return use;
 }};
}
let finishing;
const cubic=new Set([identity]);
for(const p of cubic)for(const axis of [0,1,12,13])cubic.add(rotateExact(p,axis,0));
const rotateWord=(w,p)=>w.map(j=>{
 const m=word[j],n=transform(p.pose,normals[m.axis]);
 return word.findIndex(({axis,angle})=>angle===m.angle&&dot(normals[axis],n)>1-1e-7);
});
function prepare(){
 if(finishing)return finishing;
 const gen=[];
 const add=(w,s)=>{
   const bin=phaseOf(s,0),tri=phaseOf(s,1);
   if([...bin,...tri].some(x=>x<0))throw Error('Ordinary Flower Copter has non-cyclic orientation.');
   gen.push({w,bin,tri});
 };
 function rank(g=gen){
   return [echelon(g.map(x=>x.bin),2,12),echelon(g.map(g=>g.tri.map(x=>pos(x*2,3))),3,16)];
 }
 let [two,three]=rank();
 const use=w=>{
   const p=from(w);if(p.some((x,i)=>x!==i))throw Error('Flower Copter orientation seed moves a piece.');
   const moves=w.map(j=>word[j]),s=apply(home(),moves),n=gen.length;
   add(moves,s);
   const [a,b]=rank();
   if(a.rank===two.rank&&b.rank===three.rank)gen.length=n;
   else{two=a;three=b;}
 };
 const small=[...new Map(orientationSeeds.flatMap(w=>[...cubic].map(p=>rotateWord(w,p))).map(w=>[w.join(','),w])).values()];
 small.sort((a,b)=>a.length-b.length);
 for(const w of small){
   if(two.rank===11&&three.rank===15)break;
   use(w);
 }
 const paired=small.slice(0,16);
 for(const w of paired)for(let a=0;a<word.length&&two.rank<11;a++)use([a,...w,invertJ(a)]);
 let prng=822;
 for(let j=0;j<60&&(two.rank<11||three.rank<15);j++){
   const mix=Array.from({length:28},()=>{prng=(Math.imul(prng,1664525)+1013904223)>>>0;return word[Math.floor(prng/2**32*word.length)];});
   const {s,plan}=place(apply(home(),mix));add([...mix,...plan],s);
   [two,three]=rank();
 }
 if(two.rank!==11||three.rank!==15)throw Error('Incomplete ordinary Flower Copter orientation bank.');
 return finishing={two,three,gen};
}
export function regularRank(){const t=prepare();return [t.two.rank,t.three.rank];}
export function regularSolve(input){
 const placed=place(input);
 if(!placed)return null;
 const {s,plan}=placed;
 if(solved(s))return plan;
 const {two,three,gen}=prepare();
 const bin=phaseOf(s,0),tri=phaseOf(s,1);
 if([...bin,...tri].some(x=>x<0))return null;
 const a=two.match(bin),b=three.match(tri.map(x=>pos(-x,3)));
 if(!a||!b)return null;
 const out=plan.slice();
 for(let i=0;i<a.length;i++){
  const n=(a[i]*3+2*b[i])%6,w=gen[i].w;
  if(n<=3){for(let j=0;j<n;j++)out.push(...w);}
  else {const rev=reverse(w);for(let j=0;j<6-n;j++)out.push(...rev);}
 }
 return solved(apply(input,out))?out:null;
}

// A signed cube-axis tangent fixes the orientation of each local rotor.
// These generator checks supply the upper bounds matched by the kernel's
// rank: total edge flip is tied to position signs, and outer corner twist
// minus inner corner twist is conserved.
const rotorTangent=i=>{
 const p=centroids[i],k=p.findIndex(x=>Math.abs(x)>1e-7);
 const v=[0,0,0];v[k]=Math.sign(p[k]);return sub(v,scale(p,dot(p,v)/dot(p,p)));
};
const dotPhase=(v,w,n)=>Math.atan2(dot(n,cross(v,w))/Math.hypot(...n),dot(v,w));
const checkLift=(()=>{
 const c=word.map((m,j)=>{
   const edgeSum=rotorSlots[0].reduce((a,i)=>{
     const r=turn(home(),m)[i],dest=coeff[j][i];
     return a^Number(dot(rotorTangent(dest),transform(r,rotorTangent(i)))<0);
   },0);
   const cornerSums=[rotorSlots[1].slice(0,8),corners].map(o=>o.reduce((a,i)=>{
     const r=turn(home(),m)[i],dest=coeff[j][i];
     const theta=dotPhase(rotorTangent(dest),transform(r,rotorTangent(i)),centroids[dest]);
     return a+Math.round(theta/(2*Math.PI/3));
   },0));
   if(pos(cornerSums[0]-cornerSums[1],3)!==0)throw Error('Nonconserved Flower Copter corner twist relation.');
   return edgeSum;
 });
 const pop=x=>x.toString(2).replaceAll('0','').length%2;
 return Array.from({length:64},(_,i)=>i).find(mask=>c.every((x,j)=>x===pop(mask&genSign[j])));
})();
if(checkLift===undefined)throw Error('No ordinary Flower Copter edge flip / parity relation.');

function assignment(cost){
 // O(n^3) Hungarian matching. Rows are actual pieces; columns are
 // geometrically interchangeable virtual labels.
 const n=cost.length,u=new Float64Array(n+1),v=new Float64Array(n+1),p=new Int32Array(n+1),way=new Int32Array(n+1);
 for(let i=1;i<=n;i++){
   p[0]=i;let j0=0;
   const d=new Float64Array(n+1).fill(Infinity),done=new Uint8Array(n+1);
   do{
     done[j0]=1;const i0=p[j0];let delta=Infinity,j1=0;
     for(let j=1;j<=n;j++){
       if(done[j])continue;
       const score=cost[i0-1][j-1]-u[i0]-v[j];
       if(score<d[j]){d[j]=score;way[j]=j0;}
       if(d[j]<delta){delta=d[j];j1=j;}
     }
     for(let j=0;j<=n;j++){if(done[j]){u[p[j]]+=delta;v[j]-=delta;}else d[j]-=delta;}
     j0=j1;
   }while(p[j0]);
   do{const j1=way[j0];p[j0]=p[j1];j0=j1;}while(j0);
 }
 return p.slice(1).map(x=>x-1);
}
const nearHull=(p,rot,target)=>{
 const plane=(q,f)=>dot(q,f.normal)-dot(f.points[0],f.normal);
 const tolerance=2e-7;
 const transformed=p.vertices.map(v=>transform(rot,v));
 const inverseRotate=v=>rot.map(x=>dot(x,v));
 return transformed.every(x=>target.faces.every(f=>plane(x,f)<tolerance))
       &&target.vertices.map(inverseRotate).every(x=>p.faces.every(f=>plane(x,f)<tolerance));
};
let rename;
export function geometryRelabel(state){
 if(!rename)rename=orbits.map(o=>o.map(i=>o.map(j=>[...cubic].filter(r=>addr.get(coord(transform(r.pose,centroids[j])))===i&&nearHull(pieces[j],r.pose,pieces[i])))));
 const out=state.slice();
 for(const [k,o] of orbits.entries()){
   const options=o.map((i,a)=>o.map((j,b)=>{
     let best=99,pose;
     for(const r of rename[k][a][b]){
       const p=rightRotate(poseId(state[i]),r),m=p.pose;
       const d=3-m[0][0]-m[1][1]-m[2][2];
       if(d<best){best=d;pose=m;}
     }
     return {best,pose};
   }));
   const select=assignment(options.map(row=>row.map(x=>x.best)));
   for(let b=0;b<o.length;b++){
     const next=options[select[b]][b].pose;
     if(!next)throw Error('Flower Copter relabeling would change solid geometry.');
     out[o[b]]=next;
   }
 }
 return out;
}
