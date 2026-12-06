export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=v=>{const n=Math.hypot(...v);return v.map(x=>x/n)};
const phi=(1+Math.sqrt(5))/2;
export const cubeAxes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
export const minxAxes=[];
for(const a of [-1,1])for(const b of [-1,1])minxAxes.push(norm([0,a,b*phi]),norm([a,b*phi,0]),norm([b*phi,0,a]));
export const offset=.22;
function clip(poly,axis,sign) {
 const result=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],da=(dot(a,axis)-offset)*sign,db=(dot(b,axis)-offset)*sign;
  if(da>=-1e-9)result.push(a);
  if((da>1e-9&&db< -1e-9)||(da< -1e-9&&db>1e-9)){const t=da/(da-db);result.push(a.map((x,j)=>x+(b[j]-x)*t));}
 }
 return result;
}
export function partition(mesh, axes) {
 let pieces=mesh.map(([points,color])=>({points,color}));
 for(const axis of axes){
  pieces=pieces.flatMap(piece=>{const distances=piece.points.map(p=>dot(p,axis)-offset);if(Math.min(...distances)>=-1e-9||Math.max(...distances)<=1e-9)return [piece];return [1,-1].map(s=>({points:clip(piece.points,axis,s),color:piece.color})).filter(p=>p.points.length>=3)});
 }
 return pieces;
}
export function rotate(v,axis,angle){const c=Math.cos(angle),s=Math.sin(angle),d=dot(v,axis)*(1-c),cross=[axis[1]*v[2]-axis[2]*v[1],axis[2]*v[0]-axis[0]*v[2],axis[0]*v[1]-axis[1]*v[0]];return v.map((x,i)=>x*c+cross[i]*s+axis[i]*d)}
export function turn(pieces,axis,angle){for(const piece of pieces){const center=[0,1,2].map(i=>piece.points.reduce((s,p)=>s+p[i],0)/piece.points.length);if(dot(center,axis)>offset+1e-7)piece.points=piece.points.map(p=>rotate(p,axis,angle));}}
