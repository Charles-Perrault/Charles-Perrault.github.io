// Exact cross-section coordinates: physical x=sqrt(3)*u/2, y=v/2.
// Plane bounds and all intersection/cut tests are integer arithmetic.
const sideRows=[[0,10,-3],[15,-5,-3],[-15,-5,-3]];
const outline=[[3,1,2],[-3,1,2],[0,-1,1]];
export const normals2=sideRows.map(([a,b])=>[a/Math.sqrt(3)/10,b/10]);
const palette=[[.91,.23,.33],[.18,.72,.39],[.17,.42,.92]];
const zscale=.54/3;
const dark=[.07,.083,.105];
const gcd=(a,b)=>b?gcd(b,a%b):Math.abs(a);
const normalize=(u,v,d)=>{
 if(d<0){u=-u;v=-v;d=-d;}
 const g=gcd(gcd(u,v),d)||1;
 return [u/g,v/g,d/g];
};
export function turnPoint([u,v,d],q,flip=0){
 if(flip)v=-v;
 for(let i=0;i<q;i++)[u,v,d]=normalize(u-v,3*u+v,2*d);
 return [u,v,d];
}
export const relation=([a,b,c],[u,v,d])=>a*u+b*v-c*d;
export const radialRows=sideRows;
const unfolded=sideRows.map(([a,b,c])=>[(a+3*b)/2,(-a+b)/2,c]);
const invert=([a,b,c])=>[-a,-b,-c];
const outlineInk=row=>palette[outline.indexOf(row)]??dark;
function polygon(rows){
 const points=new Map();
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const [a,b,c]=rows[i],[x,y,z]=rows[j],det=a*y-x*b;
  if(!det)continue;
  const p=normalize(c*y-z*b,a*z-x*c,det);
  if(rows.every(row=>relation(row,p)<=0))points.set(p.join(','),p);
 }
 const center=[0,1].map(i=>[...points.values()].reduce((v,p)=>v+p[i]/p[2],0)/points.size);
 return [...points.values()].sort((a,b)=>Math.atan2(a[1]/a[2]-center[1],a[0]/a[2]-center[0])-
   Math.atan2(b[1]/b[2]-center[1],b[0]/b[2]-center[0]));
}
const center=points=>points[0].map((_,i)=>points.reduce((x,p)=>x+p[i],0)/points.length);
const norm=p=>p.map(v=>v/Math.hypot(...p));
const real=([u,v,d],z)=>[Math.sqrt(3)*u/(2*d),v/(2*d),z*zscale];
function build(rows,points,layer){
 const zs=[-3+2*layer,-1+2*layer];
 const faces=zs.map((z,i)=>({color:i===0?(layer===0?[.98,.82,.10]:dark):layer===2?[.95,.95,.93]:dark,
   normal:[0,0,i===0?-1:1],points:(i===0?points.toReversed():points).map(p=>real(p,z))}));
 points.forEach((a,i)=>{
  const b=points[(i+1)%points.length], plane=rows.find(row=>relation(row,a)===0&&relation(row,b)===0);
  if(!plane)throw Error('Missing prism panel plane.');
  const [x,y]=plane;
  faces.push({ color:outlineInk(plane),normal:norm([x/Math.sqrt(3),y,0]),
    points:[real(a,zs[0]),real(b,zs[0]),real(b,zs[1]),real(a,zs[1])] });
 });
 return {points,layer,faces,center:center(faces.flatMap(face=>face.points))};
}
export function geometry(){
 return [sideRows,[...sideRows,...unfolded],sideRows].flatMap((cuts,layer)=>{
  let cells=[outline];
  for(const cut of cuts)cells=cells.flatMap(rows=>{
   const pts=polygon(rows);
   if(!pts.some(p=>relation(cut,p)>0)||!pts.some(p=>relation(cut,p)<0))return [rows];
   return [[...rows,cut],[...rows,invert(cut)]];
  });
  return cells.map(rows=>build(rows,polygon(rows),layer))
   .filter(piece=>piece.faces.some(face=>face.color!==dark)); // Archive RemoveGrayParts.
 });
}
