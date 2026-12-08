import {constant, add, sub, mul, div, neg, sign, numeric, transformRow} from './field.mjs';
const row=(a,b,c)=>[constant(a),constant(b),constant(c)];
const sideRows=[row(0,10,-3),row(15,-5,-3),row(-15,-5,-3)];
const outline=[row(3,1,2),row(-3,1,2),row(0,-1,1)];
export const normals2=sideRows.map(([a,b])=>[numeric(a)/Math.sqrt(3)/10,numeric(b)/10]);
const palette=[[.91,.23,.33],[.18,.72,.39],[.17,.42,.92]], zscale=.54/3;
const dark=[.07,.083,.105];
export const radialRows=sideRows;
export const relation=([a,b,c],[u,v])=>sign(sub(add(mul(a,u),mul(b,v)),c));
const inverse=plane=>plane.map(neg);
const outlineInk=plane=>palette[outline.indexOf(plane)]??dark;
const unfolded=[...sideRows,...[2,4].flatMap(q=>sideRows.map(plane=>transformRow(plane,q)))];
function polygon(rows){
 const points=new Map();
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const [a,b,c]=rows[i],[x,y,z]=rows[j],det=sub(mul(a,y),mul(x,b));
  if(!sign(det))continue;
  const point=[div(sub(mul(c,y),mul(z,b)),det),div(sub(mul(a,z),mul(x,c)),det)];
  if(rows.every(plane=>relation(plane,point)<=0))points.set(point.join('/'),point);
 }
 const keyed=[...points.values()].map(point=>({point,xy:point.map(numeric)}));
 const center=[0,1].map(i=>keyed.reduce((sum,item)=>sum+item.xy[i],0)/keyed.length);
 const angle=({xy})=>Math.atan2(xy[1]-center[1],xy[0]-center[0]);
 return keyed.sort((a,b)=>angle(a)-angle(b)).map(({point})=>point);
}
const center=points=>points[0].map((_,i)=>points.reduce((x,p)=>x+p[i],0)/points.length);
const norm=p=>p.map(v=>v/Math.hypot(...p));
const real=([u,v],z)=>[Math.sqrt(3)*numeric(u)/2,numeric(v)/2,z*zscale];
function build(rows,points,layer){
 const zs=[-3+2*layer,-1+2*layer];
 const faces=zs.map((z,i)=>({color:i===0?(layer===0?[.98,.82,.10]:dark):layer===2?[.95,.95,.93]:dark,
   normal:[0,0,i===0?-1:1],points:(i===0?points.toReversed():points).map(p=>real(p,z))}));
 points.forEach((a,i)=>{
  const b=points[(i+1)%points.length], plane=rows.find(row=>relation(row,a)===0&&relation(row,b)===0);
  if(!plane)throw Error('Missing prism panel plane.');
  const [x,y]=plane.map(numeric);
  faces.push({color:outlineInk(plane),normal:norm([x/Math.sqrt(3),y,0]),
    points:[real(a,zs[0]),real(b,zs[0]),real(b,zs[1]),real(a,zs[1])]});
 });
 return {points,layer,faces,center:center(faces.flatMap(face=>face.points))};
}
export function geometry(){
 // The source sweeps the middle through 0°, 40°, 120°, 200°. The tripod
 // of cuts repeats after 120°, so the unique phases are 0°, 40°, 80°.
 return [sideRows,unfolded,sideRows].flatMap((cuts,layer)=>{
  let cells=[outline];
  for(const cut of cuts)cells=cells.flatMap(rows=>{
   const pts=polygon(rows);
   if(!pts.some(p=>relation(cut,p)>0)||!pts.some(p=>relation(cut,p)<0))return [rows];
   return [[...rows,cut],[...rows,inverse(cut)]];
  });
  return cells.map(rows=>build(rows,polygon(rows),layer))
    .filter(piece=>piece.faces.some(face=>face.color!==dark));
 });
}
