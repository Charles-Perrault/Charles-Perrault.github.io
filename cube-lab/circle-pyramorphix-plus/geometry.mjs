// Original analytical reconstruction of the tetrahedral envelope. Use an
// evenly subdivided spherical face, not the archive's vertex data or code.
const corners=[[1,-1,1],[-1,1,1],[1,1,-1],[-1,-1,-1]];
const colors=[[.98,.81,.16],[.89,.19,.26],[.14,.70,.36],[.18,.42,.93]];
const sampleCount=15, eps=1e-8;
export const cart=[[1,0,0],[0,1,0],[0,0,1]];
export const shallow=.843;
export const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const scale=(a,k)=>a.map(x=>x*k), sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function unit(v) { return scale(v,1/Math.hypot(...v)); }
export const diagonals = corners.map(unit);
const averaged = points => points[0].map((_,i)=>points.reduce((sum,p)=>sum+p[i],0)/points.length);
function body() {
 return corners.flatMap((opposite,face)=>{
  const [a,b,c]=corners.filter(q=>q!==opposite);
  const patches=[];
  const lattice=Array.from({length:sampleCount+1},(_,i)=>Array.from({length:sampleCount+1-i},(_,j)=>{
    const p=a.map((x,k)=>((sampleCount-i-j)*x+i*b[k]+j*c[k])/sampleCount);
    const pp=dot(p,p), pq=dot(p,opposite);
    return scale(p,(pq+Math.sqrt(pq*pq+5*pp))/pp);
  }));
  function facet(points) {
    let n=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
    if(dot(n,sub(points[0],opposite))<0) {points.reverse();n=scale(n,-1);}
    patches.push({points,normal:n,color:colors[face]});
  }
  for(let i=0;i<sampleCount;i++)for(let j=0;j<sampleCount-i;j++){
    facet([lattice[i][j],lattice[i+1][j],lattice[i][j+1]]);
    if(i+j<sampleCount-1)facet([lattice[i+1][j],lattice[i+1][j+1],lattice[i][j+1]]);
  }
  return patches;
 });
}
function clip(faces,normal,offset) {
 const rim=[], kept=[];
 for(const face of faces) {
  const points=[];
  for(let i=0;i<face.points.length;i++){
    const a=face.points[i],b=face.points[(i+1)%face.points.length];
    const da=dot(a,normal)-offset,db=dot(b,normal)-offset;
    if(da<=eps)points.push(a);
    if((da < -eps && db > eps)||(da > eps && db < -eps)){
      const intersection=a.map((x,k)=>x+(b[k]-x)*da/(da-db));
      points.push(intersection);rim.push(intersection);
    } else if(Math.abs(da)<=eps) rim.push(a);
  }
  if(points.length>=3)kept.push({...face,points});
 }
 const distinct=[...new Map(rim.map(p=>[p.map(x=>Math.round(x/eps)).join(','),p])).values()];
 if(distinct.length>=3){
  const pivot=averaged(distinct), u=unit(cross(normal, Math.abs(normal[0])<.9?cart[0]:cart[1])),v=cross(normal,u);
  const angle=p=>Math.atan2(dot(sub(p,pivot),v),dot(sub(p,pivot),u));
  distinct.sort((a,b)=>angle(a)-angle(b));
  kept.push({points:distinct,normal,color:null});
 }
 return kept;
}
function split(faces,normal,offset) {
 let left=false,right=false;
 for(const face of faces) for(const p of face.points){
  const distance=dot(p,normal)-offset;
  if(distance< -eps)left=true;
  if(distance>eps)right=true;
 }
 if(!left||!right)return [faces];
 return [clip(faces,normal,offset),clip(faces,scale(normal,-1),-offset)];
}
export function createPieces() {
 const shell=body(), pieces=[];
 for(let octant=0;octant<8;octant++){
  const signs=cart.map((_,i)=>(octant&(1<<i))?1:-1);
  let exterior=shell;
  for(let i=0;i<3;i++) exterior=clip(exterior,scale(cart[i],-signs[i]),0);
  let lower=exterior, caps=[];
  for(const axis of diagonals) {
   const splitPieces=split(lower,axis,shallow);
   if(splitPieces.length===2){lower=splitPieces[0];caps.push(splitPieces[1]);}
  }
  // Only the parts separated from the origin receive the reverse diagonal
  // splits. The core-containing octants retain their original bandaging.
  for(const axis of diagonals) caps=caps.flatMap(piece=>split(piece,axis,-shallow));
  for(let piece of [lower,...caps]){
    if(signs[0]*signs[1]*signs[2]>0){
      for(let axis=0;axis<3;axis++){
        const normal=unit(signs.map((s,i)=>s*(axis===i?-2:1)));
        piece=clip(piece,normal,1.15);
      }
    }
    const sticker=piece.filter(f=>f.color!==null);
    if(!sticker.length)continue;
    const support=[...new Map(piece.flatMap(f=>f.points).map(p=>[p.map(x=>Math.round(x/eps)).join(','),p])).values()];
    const center=averaged(support);
    pieces.push({faces:piece,support,center,octant});
  }
 }
 return pieces;
}
