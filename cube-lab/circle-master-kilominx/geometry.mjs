import {add,average,cross,describe,dot,eps,key,scale,split,sub,unit} from '../hexashift/solid.mjs';
import {shell} from '../pentultimate-master/model.mjs';
export {add,average,cross,dot,eps,key,scale,sub,unit};
const A=Math.sqrt((5+2*Math.sqrt(5))/15),B=Math.sqrt((5-2*Math.sqrt(5))/15);
export const D1=(3*A+B)/4,D2=(A+B)/2,D3=A, RC=.395,L=1.001;
export const faces=shell.map(({normal,vertices:points},color)=>({normal,points,color}));
const opp=i=>faces.findIndex(f=>dot(f.normal,faces[i].normal)<-1+eps);
export const axisFaces=faces.map((_,i)=>i).filter(i=>i<opp(i));
export const axes=axisFaces.map(i=>faces[i].normal);
export const planeCuts=[-D3,-D1,-D2,D2,D1,D3];
const reduced=[-D1,-D2,D2,D1];
const cutAll=(parts,deps)=>axes.reduce((p,n)=>deps.reduce((q,d)=>q.flatMap(c=>split(c,n,d)),p),parts);
const isInside=(part,p)=>part.faces.every(f=>dot(sub(p,f.points[0]),f.normal)<=eps);
const centers=faces.map(f=>scale(f.normal,A));
const edges=new Map();
for(const f of faces)for(const [i,p] of f.points.entries()){
 const q=f.points[(i+1)%f.points.length],r=scale(add(p,q),.45);
 edges.set(key(r),r);
}
const coreAway=cutAll([describe(faces)],[-D1,D1]).filter(c=>!isInside(c,[0,0,0]));
const coreCandidates=coreAway.filter(c=>!centers.some(p=>isInside(c,p))).flatMap(c=>cutAll([c],[-D2,D2]));
const core=coreAway.filter(c=>centers.some(p=>isInside(c,p))).concat(coreCandidates).map(part=>{
 const color=[...edges.values()].some(p=>isInside(part,p));
 if(!color&&!centers.some(p=>isInside(part,p)))return {...part,circle:false};
 return {...part,circle:false,faces:part.faces.map(f=>({...f,color:null}))};
}).flatMap(c=>cutAll([c],reduced));
const polyclip=(p,n,d,sgn)=>{
 const r=[];
 for(const [i,a] of p.entries()){
  const b=p[(i+1)%p.length],x=sgn*(dot(a,n)-d),y=sgn*(dot(b,n)-d);
  if(x>=-eps)r.push(a);
  if(x*y< -eps*eps)r.push(add(a,scale(sub(b,a),x/(x-y))));
 }
 return r;
};
const area=p=>Math.hypot(...p.reduce((v,x,i)=>add(v,cross(x,p[(i+1)%p.length])),[0,0,0]));
const signature=(p,cuts)=>axes.map(n=>cuts.filter(d=>dot(p,n)>d).length).join('');
const patchMesh=faces.flatMap(({normal,points,color})=>{
 const f=scale(normal,A), center=scale(f,L),u=unit(sub(points[0],f)),v=cross(normal,u);
 const circle=Array.from({length:160},(_,i)=>{const t=2*Math.PI*i/160;return add(center,scale(add(scale(u,Math.cos(t)),scale(v,Math.sin(t))),RC));});
 const probes=new Set(points.map(p=>signature(scale(add(f,p),L/2),[-D2,D2])));
 const loops=axes.reduce((ps,n)=>[-D2,D2].reduce((parts,d)=>parts.flatMap(p=>[polyclip(p,n,d,1),polyclip(p,n,d,-1)].filter(q=>q.length>=3&&area(q)>eps)),ps),[circle]);
 const conformed=loops.flatMap(p=>{
    const colored=probes.has(signature(average(p),[-D2,D2]));
    const fragments=axes.reduce((ps,n)=>reduced.reduce((parts,d)=>parts.flatMap(q=>[polyclip(q,n,d,1),polyclip(q,n,d,-1)].filter(r=>r.length>=3&&area(r)>eps)),ps),[p]);
    return fragments.map(vertices=>({vertices,faces:[{points:vertices,normal,color:colored?color:null}],circle:true,side:color}));
 });
 return conformed;
});
export const pieces=[...core,...patchMesh].map((p,id)=>({...p,id,center:average(p.vertices)}));
export const geometryCounts={core:core.length,patches:patchMesh.length,coreColored:core.filter(p=>p.faces.some(f=>f.color!==null)).length,patchColored:patchMesh.filter(p=>p.faces.some(f=>f.color!==null)).length};
