// Independently tessellated, cubic-symmetric pillow. The catalog cut plane
// positions and visible part types are retained; no reference mesh is used.
import {add,sub,scale,cross,dot} from '../shape-mods/geometry.mjs';
import {axes,octants,diagonalDepth,stickers} from './model.mjs';

const threshold=diagonalDepth*Math.sqrt(3), gap=.012, N=9, eps=1e-8;
const coord=[[1,0,0],[0,1,0],[0,0,1]];
const c=[1/3,1/3,1/3], sum=[1,1,1], unit=p=>scale(p,1/Math.hypot(...p));
const reflect=(p,s)=>p.map((v,i)=>v*s[i]);
const avg=vs=>scale(vs.reduce(add,[0,0,0]),1/vs.length);
// An offset sphere through the axis rim and the diagonal tip gives each
// of the three sectors a smooth circular pillow. For a ray t with L1 norm
// one, solve |r*t - center|² = sphereRadius² in closed form.
const rim=1.455, offset=(3-rim*rim)/(2*(1-rim)), sphereTerm=rim*rim-2*offset*rim;
function pillow(t){
  const min=Math.min(...t), a=dot(t,t), b=-2*offset*(1-2*min);
  return scale(t,2*sphereTerm/(b+Math.sqrt(b*b+4*a*sphereTerm)));
}
function triangularPatch(a,b,c){
  const at=(i,j)=>pillow(add(add(scale(a,1-(i+j)/N),scale(b,i/N)),scale(c,j/N)));
  const faces=[];
  for(let i=0;i<N;i++)for(let j=0;i+j<N;j++){
    faces.push([at(i,j),at(i+1,j),at(i,j+1)]);
    if(i+j+2<=N)faces.push([at(i+1,j),at(i+1,j+1),at(i,j+1)]);
  }
  return faces;
}
function clip(poly,n,d){
  const out=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length], da=dot(a,n)-d, db=dot(b,n)-d;
    if(da>=-eps)out.push(a);
    if((da>eps&&db< -eps)||(da< -eps&&db>eps))out.push(add(a,scale(sub(b,a),da/(da-db))));
  }
  return out;
}
function polygon(v){
  if(v.length<3)return null;
  const center=avg(v);
  const n=v.slice(1,-1).reduce((s,p,i)=>add(s,cross(sub(p,v[0]),sub(v[i+2],v[0]))),[0,0,0]);
  if(Math.hypot(...n)<eps)return null;
  return {v,center,normal:unit(dot(center,n)<0?scale(n,-1):n)};
}
const local=Array.from({length:3},(_,j)=>triangularPatch(coord[(j+1)%3],coord[(j+2)%3],c));
const original=octants.flatMap(s=>local.flatMap(mesh=>mesh.map(face=>face.map(p=>reflect(p,s)))));
export const tiles=stickers.map(({o,j,wing})=>{
  const n=sum.map((x,k)=>k===j?-x:x);
  const shell=local[j].map(p=>{
    for(const axis of coord)p=clip(p,axis,gap);
    p=clip(p,sum,threshold+gap*Math.sqrt(3));
    p=clip(p,wing?n:scale(n,-1),(wing?threshold:-threshold)+gap*Math.sqrt(3));
    return polygon(p.map(v=>reflect(v,octants[o])));
  }).filter(Boolean);
  if(!shell.length)throw Error('Dino Star Plus mesh tile is empty.');
  return shell;
});
function section(tri,n,d){
  const candidates=[];
  for(let i=0;i<3;i++){
    const a=tri[i],b=tri[(i+1)%3], da=dot(a,n)-d, db=dot(b,n)-d;
    if(Math.abs(da)<eps)candidates.push(a);
    if(da*db< -eps*eps)candidates.push(add(a,scale(sub(b,a),da/(da-db))));
  }
  return candidates.length===2?candidates:null;
}
export const cutSurfaces=axes.map(({n,d})=>{
  const center=scale(n,d),seen=new Set(), faces=[];
  for(const tri of original){
    const points=section(tri,n,d);
    if(!points)continue;
    const k=points.map(p=>p.map(x=>Math.round(1e6*x)).join(',')).sort().join(';');
    if(seen.has(k)||Math.hypot(...cross(sub(points[0],center),sub(points[1],center)))<1e-6)continue;
    seen.add(k);
    faces.push([center,...points]);
  }
  return faces;
});
