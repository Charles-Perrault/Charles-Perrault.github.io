import { Cube, faceCoordinates, parseMoves } from '../cube.mjs';

export const faceNames = 'URFDLB';
export const faces = faceCoordinates;
export const radius = 0.85;
export const offset = radius / 2.8;
export const diskStep = Math.PI / 10;
const EPS = 1e-7;
export const dot = (a,b) => a.reduce((s,x,i) => s+x*b[i],0);
export const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x];
export const rotate = (v,n,t) => {
  const c=Math.cos(t),s=Math.sin(t),d=dot(v,n),k=cross(n,v);
  return v.map((x,i)=>c*x+s*k[i]+(1-c)*d*n[i]);
};
export const onFace = (face, [u,v]) => {
  const {normal,col,row} = faces[face];
  return normal.map((n,i)=>n+u*col[i]+v*row[i]);
};
const line = (phase,i) => [Math.cos((phase+4*i)*diskStep),Math.sin((phase+4*i)*diskStep)];
function split(poly,n,d) {
  const a=[],b=[];
  for(let i=0;i<poly.length;i++){
    const p=poly[i],q=poly[(i+1)%poly.length], x=dot(p,n)-d,y=dot(q,n)-d;
    if(x>=-EPS) a.push(p);
    if(x<=EPS) b.push(p);
    if(x*y < -EPS*EPS) {
      const t=x/(x-y),v=p.map((s,j)=>s+t*(q[j]-s));
      a.push(v);b.push(v);
    }
  }
  return [a,b];
}
const circle = Array.from({length:120},(_,i)=>[radius*Math.cos(2*Math.PI*i/120),radius*Math.sin(2*Math.PI*i/120)]);
export const diskPolygons = [];
for(let phase=0;phase<4;phase++){
  let shapes=[{mask:0,poly:circle}];
  for(let i=0;i<5;i++) shapes=shapes.flatMap(({mask,poly})=>split(poly,line(phase,i),offset)
    .map((p,side)=>({mask:mask | (side ? 0 : 1<<i),poly:p})).filter(p=>p.poly.length>=3));
  diskPolygons.push(shapes.sort((a,b)=>a.mask-b.mask).map(({mask,poly})=>({
    mask,poly,center:poly.reduce((a,p)=>a.map((x,i)=>x+p[i]/poly.length),[0,0]),
  })));
}
const masks = diskPolygons[0].map(x=>x.mask);
export const slots = masks.length;
const index = new Map(masks.map((m,i)=>[m,i]));
const mod = (p,n) => ((p%n)+n)%n;
const rotateMask = (mask,k) => {
  k=mod(k,5);
  return ((mask<<k)|(mask>>(5-k)))&31;
};
const neighbor = (f,g)=>dot(faces[f].normal,faces[g].normal)===0;
const local = (face, v)=>[dot(v,faces[face].col), dot(v,faces[face].row)];
function required(f,g){
  // In plane g, the slice boundary has outward normal toward f.
  const [u,v]=local(g,faces[f].normal);
  return mod(Math.round(Math.atan2(v,u)/diskStep),4);
}
export const alignment = faces.map((_,f)=>faces.map((_,g)=>neighbor(f,g)?required(f,g):-1));
const corePull=[];
const ids=Uint8Array.from({length:54},(_,i)=>i);
for(const name of faceNames) for(const suffix of ['',"'"]){
  const cube=new Cube(3,Array.from({length:6},(_,i)=>ids.slice(i*9,(i+1)*9)));
  cube.apply(parseMoves(name+suffix,3)[0]);
  corePull.push(ids.map(i=>cube.stickerAt(Math.floor(i/9),Math.floor(i%9/3),i%3)));
}
const discPull=faces.map(({normal},f)=>[1,-1].map(direction=>{
  const pull=Uint8Array.from({length:6*slots},(_,i)=>i);
  const angle=-direction*Math.PI/2;
  for(let g=0;g<6;g++){
    const p=alignment[f][g]; if(p<0) continue;
    const target=rotate(faces[g].normal,normal,angle);
    const h=faces.findIndex(x=>dot(x.normal,target)>.999);
    const q=alignment[f][h];
    const oldChord=Math.round(Math.atan2(...local(g,normal).reverse())/diskStep);
    const cap=mod(Math.round((oldChord-p)/4),5);
    for(let i=0;i<slots;i++){
      if(!(masks[i] & (1<<cap))) continue;
      const map=line(p,0);
      const tangent=faces[g].col.map((x,j)=>x*map[0]+faces[g].row[j]*map[1]);
      const [u,v]=local(h,rotate(tangent,normal,angle));
      const k=mod(Math.round((Math.atan2(v,u)/diskStep-q)/4),5);
      pull[h*slots+index.get(rotateMask(masks[i],k))]=g*slots+i;
    }
  }
  if(new Set(pull).size!==pull.length) throw new Error(`Nonbijective disc transfer ${f} ${direction}`);
  return pull;
}));
export function home(){
  return { core:ids.slice(), disks:Uint8Array.from({length:6*slots},(_,i)=>Math.floor(i/slots)), phase:new Uint8Array(6) };
}
export const unlocked=(state,face)=>alignment[face].every((p,g)=>p<0||state.phase[g]===p);
export const solved = s=>s.core.every((x,i)=>Math.floor(x/9)===Math.floor(i/9))&&s.disks.every((x,i)=>x===Math.floor(i/slots))&&s.phase.every(x=>x===0);
export function turn(state,{kind,face,direction}){
  if(!Number.isInteger(face)||face<0||face>5||(direction!==1&&direction!==-1)) throw new RangeError('Invalid Pentacle move');
  if(kind==='layer'){
    if(!unlocked(state,face)) throw new Error('Rotate the surrounding discs to align the cuts.');
    return {core:corePull[face*2+(direction<0?1:0)].map(i=>state.core[i]),disks:discPull[face][direction<0?1:0].map(i=>state.disks[i]),phase:state.phase.slice()};
  }
  if(kind!=='disc')throw new RangeError('Invalid Pentacle move type');
  const phase=state.phase.slice(), disks=state.disks.slice();
  const next=phase[face]+direction;
  phase[face]=mod(next,4);
  const span=(next-phase[face])/4;
  if(span) for(let i=0;i<slots;i++)disks[face*slots+index.get(rotateMask(masks[i],span))]=state.disks[face*slots+i];
  return {core:state.core.slice(),disks,phase};
}
export const reverse = word => word.slice().reverse().map(m=>({...m,direction:-m.direction}));
export function alignFor(state,face){
  const plan=[];
  alignment[face].forEach((target,g)=>{
    if(target<0)return;
    let delta=mod(target-state.phase[g],4);
    if(delta>2)delta-=4;
    for(let i=0;i<Math.abs(delta);i++)plan.push({kind:'disc',face:g,direction:Math.sign(delta)});
  });
  return plan;
}
export const apply=(state,word)=>word.reduce(turn,state);
export const layerMove=(face,direction=1)=>({kind:'layer',face,direction});
export const discMove=(face,direction=1)=>({kind:'disc',face,direction});
export function scramble(start, count=18,random=Math.random){
  let state=start;const moves=[];
  for(let i=0;i<count;i++){
    const f=Math.floor(random()*6),g=Math.floor(random()*6);
    const word=[...alignFor(state,f),layerMove(f,random()<.5?1:-1),discMove(g,random()<.5?1:-1)];
    state=apply(state,word);moves.push(...word);
  }
  return moves;
}
