import {pieces,normals,rotate,center,scale,add,sub,cross,dot} from './geometry.mjs';import {home,capture,moves,turn,apply,poseId,transform,solved,reverse} from './model.mjs';
import {identity,rotateExact,rightRotate} from './exact.mjs';

const geomCenter=({faces,center:o})=>{
 let w=0,c=[0,0,0];
 for(const {points} of faces)for(let i=1;i+1<points.length;i++){
   const a=points[0],b=points[i],d=points[i+1],m=Math.abs(dot(sub(a,o),cross(sub(b,o),sub(d,o))));
   w+=m;c=add(c,scale(add(add(add(a,b),d),o),m/4));
 }
 return scale(c,1/w);
};
const coord=p=>p.map(x=>Math.round(x*1000003+.1234567)).join(':');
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

// Every ordinary body rotation is in the 24 signed cube orientations.
// Each of the 20 mobile wedges has only one such orientation at its
// own centroid. Thus routing labeled slot IDs also restores all twists.
const orientations=new Set([identity]);
for(const p of orientations)for(let a=0;a<4;a++)orientations.add(rotateExact(p,a,0));
if(orientations.size!==24||orbits.length!==2||orbits[0].length!==20||
 orbits[0].some(i=>[...orientations].filter(p=>addr.get(coord(transform(p.pose,centroids[i])))===i).length!==1))
 throw Error('Little Chop Fused regular slot model is incomplete.');
const seeds=[[[0,1,2,1,0,2],10]];
const from=w=>w.reduce((p,j)=>comp(p,coeff[j]),ids);
const parity=(p,points)=>{
 let n=0;const seen=new Set();
 for(const i of points){
   if(seen.has(i))continue;
   let j=i;while(!seen.has(j)){seen.add(j);j=p[j];n^=Number(j!==i);}
 }
 return n;
};
const sign=p=>orbits.reduce((z,o,i)=>z|parity(p,o)<<i,0);
const signs=new Map([[0,[]]]),q=[0];
for(const m of q)coeff.forEach((p,j)=>{
 const s=m^sign(p);if(!signs.has(s)){signs.set(s,[...signs.get(m),j]);q.push(s);}
});
const pureWord=([s,n])=>{
 let out=[];
 for(let i=0;i<n;i++)for(const x of s){if(x===out.at(-1))out.pop();else out.push(x);}
 return out;
};
function tuple(o,w,nary=3){
 const n=o.length,index=new Map(o.map((x,i)=>[x,i]));
 const pack=a=>a.reduce((z,p)=>z*n+index.get(p),0);
 const cache=new Int32Array(n**nary).fill(-2),via=new Int16Array(n**nary),q=[];
 const push=(k,p,j)=>{if(cache[k]!==-2)return;cache[k]=p;via[k]=j;q.push(k);};
 const choices=[w,w.slice().reverse()];
 choices.forEach((w,j)=>{
   const p=from(w),s=o.filter(x=>p[x]!==x);
   if(s.length!==3||p[p[p[s[0]]]]!==s[0])throw Error('Little Chop seed does not isolate a 3-cycle.');
   for(const i of s)push(pack([i,p[i],p[p[i]]]),-1,j);
 });
 const tables=coeff.map(p=>o.map(x=>index.get(p[x])));
 for(let i=0;i<q.length;i++){
   const k=q[i],x=Math.floor(k/n**2),y=Math.floor(k/n)%n,z=k%n;
   for(let j=0;j<tables.length;j++){const p=tables[j];push((p[x]*n+p[y])*n+p[z],k,j);}
 }
 if(q.length!==n*(n-1)*(n-2))throw Error('Incomplete Little Chop conjugation.');
 return (...a)=>{
   let k=pack(a),d=cache[k],path=[];
   if(d===-2)throw Error('No Little Chop conjugation.');
   while(d>=0){path.push(via[k]);k=d;d=cache[k];}
   return [...path,...choices[via[k]],...path.reverse()];
 };
}
let built;
function prepare(){
 if(built)return built;
 const order=[0];
 const tables=order.map((k,j)=>{
   const source=seeds[k];
   const w=pureWord(source),p=from(w);
   if(p.some((x,i)=>orbitOf[i]!==k&&x!==i))throw Error('Little Chop seed affects earlier slots.');
   return {k,search:tuple(orbits[k],w)};
 });
 return built=tables;
}
export function place(state){
 if(!state.every(p=>poseId(p).k===0))return null;
 let p=Uint16Array.from(centroids,(c,i)=>addr.get(coord(transform(state[i],c)))??65535);
 if(p.includes(65535)||new Set(p).size!==p.length||p.some((v,i)=>orbitOf[v]!==orbitOf[i]))return null;
 const plan=[];
 const add=w=>{
   p=comp(p,from(w));for(const x of w){if(x===plan.at(-1))plan.pop();else plan.push(x);}
 };
 const clear=signs.get(sign(p));if(!clear)return null;add(clear);
 prepare().forEach(({k,search})=>{
  const or=orbits[k];
  or.forEach((target,i)=>{
    if(p[target]===target)return;
    const from=p[target],other=p[from]!==target?p[from]:or.slice(i+1).find(x=>x!==from&&p[x]!==x);
    if(other===undefined)throw Error('Little Chop orbit is unexpectedly odd.');
    add(search(from,target,other));
  });
 });
 const out=plan.map(j=>word[j]),dest=apply(state,out);
 return {dest,plan:out};
}

export function regularSolve(s){const p=place(s);return p&&solved(p.dest)?p.plan:null;}
