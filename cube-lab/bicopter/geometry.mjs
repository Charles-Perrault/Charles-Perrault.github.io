export const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
export const mul=(a,k)=>a.map(x=>x*k);
export const sub=(a,b)=>a.map((x,i)=>x-b[i]);
export const add=(a,b)=>a.map((x,i)=>x+b[i]);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const unit=a=>mul(a,1/Math.hypot(...a));
const eps=1e-8, signs=[-1,1];
const unitBasis=[[1,0,0],[0,1,0],[0,0,1]];
export const axes=[[0,-1,1],[1,0,1]].map(unit);
export const depth=.3*Math.SQRT2;
export const jumbleAngle=Math.acos(1/3);
const third=unit([1,-1,0]);
const splitterAxes=[...axes, third,[1,1,0],[-1,-1,0],[-1,0,1],[0,1,1]].map(unit);
const colors=[[.94,.21,.25],[.13,.46,.92],[.64,.36,.82],[.99,.52,.16],[.53,.78,.13],[.94,.94,.92],[.11,.12,.16]];
export const mean=points=>mul(points.reduce(add),1/points.length);
export const spin=(point,axis,angle)=>add(add(mul(point,Math.cos(angle)),mul(cross(axis,point),Math.sin(angle))),
  mul(axis,dot(axis,point)*(1-Math.cos(angle))));
const key=p=>p.map(x=>Math.round(x/eps)).join(',');
const unique=points=>[...new Map(points.map(p=>[key(p),p])).values()];
function order(points,normal) {
  const center=mean(points),a=unit(cross(normal,Math.abs(normal[0])<.9?unitBasis[0]:unitBasis[1])),b=cross(normal,a);
  const angle=p=>Math.atan2(dot(sub(p,center),b),dot(sub(p,center),a));
  return points.toSorted((x,y)=>angle(x)-angle(y));
}
function bluntedBody() {
  // Build a rounded box from octant shoulder points and small face-central
  // rings. The hull is calculated from symmetry, not archived face/mesh data.
  const points=[];
  for(const x of signs)for(const y of signs)for(const z of signs)points.push([x*.375,y*.375,z*.375]);
  for(let axis=0;axis<3;axis++)for(const s of signs){
    for(const u of signs)for(const v of signs){
      const p=[0,0,0];
      p[axis]=s*.625;p[(axis+1)%3]=u*.125;p[(axis+2)%3]=v*.125;points.push(p);
    }
  }
  const facets=new Map();
  for(let i=0;i<points.length-2;i++) for(let j=i+1;j<points.length-1;j++)for(let k=j+1;k<points.length;k++){
    const [a,b,c]=[points[i],points[j],points[k]], normal0=cross(sub(b,a),sub(c,a));
    if(Math.hypot(...normal0)<eps)continue;
    let normal=unit(normal0),h=dot(a,normal);
    const distances=points.map(p=>dot(p,normal)-h);
    if(distances.some(d=>d>eps)&&distances.some(d=>d< -eps))continue;
    if(h<0){normal=mul(normal,-1);h=-h;}
    const id=key([...normal,h]);
    if(!facets.has(id))facets.set(id,{normal,points:order(points.filter(p=>Math.abs(dot(p,normal)-h)<eps),normal),outer:true});
  }
  return [...facets.values()];
}
function clip(faces,n,h) {
 const kept=[], rim=[];
 for(const face of faces) {
  const points=[];
  for(let i=0;i<face.points.length;i++){
    const a=face.points[i],b=face.points[(i+1)%face.points.length],da=dot(a,n)-h,db=dot(b,n)-h;
    if(da<=eps)points.push(a);
    if(Math.abs(da)<=eps)rim.push(a);
    if((da< -eps&&db>eps)||(da>eps&&db< -eps)){
      const p=add(a,mul(sub(b,a),da/(da-db)));
      points.push(p);rim.push(p);
    }
  }
  if(unique(points).length>=3)kept.push({...face,points});
 }
 const cap=unique(rim);
 if(cap.length>=3)kept.push({points:order(cap,n),normal:n,outer:false});
 return kept;
}
function split(faces,n,h) {
 let before=false,after=false;
 for(const face of faces)for(const p of face.points){
   const d=dot(p,n)-h;
   before||=d< -eps;after||=d>eps;
 }
 if(!before||!after)return [faces];
 return [clip(faces,n,h),clip(faces,mul(n,-1),-h)];
}
const paletteByRegion=[6,0,1,2,5,4,3,2];
function supportOf(faces){return unique(faces.flatMap(face=>face.points));}
const refinement = {
 ban1: [[[1,-jumbleAngle],[0,jumbleAngle],null,[1,jumbleAngle],[0,-jumbleAngle],null,[1,-jumbleAngle],[0,jumbleAngle],null]],
 ban2: [
   [[1,Math.PI],[1,-jumbleAngle],[0,jumbleAngle],null,[1,jumbleAngle],[0,-jumbleAngle],null],
   [[0,Math.PI],[0,jumbleAngle],[1,-jumbleAngle],null,[0,-jumbleAngle],[1,jumbleAngle],null],
 ],
};
refinement.plus=[...refinement.ban1,...refinement.ban2];
export const variants={base:'BiCopter',ban1:'BiCopter Ban1',ban2:'BiCopter Ban2',plus:'BiCopter Plus'};
const identity=[[1,0,0],[0,1,0],[0,0,1]];
function extraSplits(pieces,variant) {
 for(const sequence of refinement[variant]??[]) {
  let states=pieces.map(faces=>({faces,pose:identity}));
  for(const step of sequence) {
   if(step===null){
    for(const axis of axes) states=states.flatMap(({faces,pose})=>{
      const local=pose.map(v=>dot(v,axis));
      return split(faces,local,depth).map(part=>({faces:part,pose}));
    });
   } else {
    const [axis,angle]=step,normal=axes[axis];
    states=states.map(state=>{
      const loc=state.pose.map(v=>dot(v,normal));
      const ranges=supportOf(state.faces).map(p=>dot(p,loc)-depth);
      const high=Math.max(...ranges),low=Math.min(...ranges);
      if(low < -1e-7 && high>1e-7)throw Error('Swept split setup is blocked for '+variant);
      return high>1e-7?{faces:state.faces,pose:state.pose.map(v=>spin(v,normal,angle))}:state;
    });
   }
  }
  pieces=states.map(({faces})=>faces); // All stage turns are undone after the split.
 }
 return pieces;
}
export function buildPieces(variant='base') {
 const solid=bluntedBody();
 const groups=splitterAxes.reduce((panels,n)=>panels.flatMap(part=>split(part,n,depth)),[solid]).flatMap(faces=>{
  const center=mean(supportOf(faces));
  const region=[...axes,third].reduce((bits,n,i)=>bits+(dot(n,center)>depth?1<<i:0),0);
  return region?[faces.map(face=>({...face,color:face.outer?colors[paletteByRegion[region]]:colors[6]}))]:[];
 });
 return extraSplits(groups,variant).map(faces=>{
   const support=supportOf(faces), center=mean(support);
   return {faces:faces.map(face=>({...face,color:face.color??colors[6]})),support,center};
 });
}
