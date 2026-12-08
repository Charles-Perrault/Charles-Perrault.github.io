// Guan Yang's Dreidel Cube: six outer quarter turns and eight 60°
// vertex caps. Cuts are flat in this digital model. Each vertex cap is
// partitioned in both its aligned and its half-step orientation.
const E=1e-7, signs=[-1,1], unitAxes=[[1,0,0],[0,1,0],[0,0,1]];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const add=(a,b)=>a.map((x,i)=>x+b[i]);
export const sub=(a,b)=>a.map((x,i)=>x-b[i]);
export const scale=(a,s)=>a.map(x=>x*s);
export const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const normalize=v=>scale(v,1/Math.hypot(...v));
export const mean=v=>scale(v.reduce(add,[0,0,0]),1/v.length);
const tuples=signs.flatMap(x=>signs.flatMap(y=>signs.map(z=>[x,y,z])));
const faceLabels=['L','R','D','U','B','F'], inks=['#ff9437','#e74c58','#f3d347','#f0eee8','#4274de','#3ab477'];
export const axes=[
  ...unitAxes.flatMap((n,j)=>signs.map((s,k)=>({n:scale(n,s),d:1/3,label:faceLabels[2*j+k],step:Math.PI/2,kind:'face'}))),
  ...tuples.map(p=>({n:normalize(p),d:2/Math.sqrt(3),label:[p[1]>0?'U':'D',p[0]>0?'R':'L',p[2]>0?'F':'B'].join(''),step:Math.PI/3,kind:'cap'})),
];
const faceAxes=axes.slice(0,6);
const same=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<E);
export function rotate(v,n,theta){
  const c=Math.cos(theta),s=Math.sin(theta);
  return add(add(scale(v,c),scale(cross(n,v),s)),scale(n,dot(v,n)*(1-c)));
}
function unique(v){return v.filter((p,i)=>v.findIndex(q=>same(p,q))===i);}
function clean(v){
  const u=unique(v);
  if(u.length<3)return [];
  // Sliced convex polygons can contain redundant collinear vertices.
  return u.filter((p,i)=>Math.hypot(...cross(sub(p,u[(i+u.length-1)%u.length]),sub(u[(i+1)%u.length],p)))>E);
}
const vertices=f=>unique(f.flatMap(a=>a.v));
function clip(f,n,d,tag=-1) {
  const pts=vertices(f), distances=pts.map(p=>dot(n,p)-d);
  if(Math.max(...distances)<=E) return f;
  if(Math.min(...distances)>=-E) return null;
  const out=[], cut=[];
  for(const {v,tag} of f){
    const next=[];
    for(let i=0;i<v.length;i++){
      const a=v[i],b=v[(i+1)%v.length], da=dot(n,a)-d, db=dot(n,b)-d;
      if(da<=E) next.push(a);
      if(Math.abs(da)<=E) cut.push(a);
      if((da< -E&&db>E)||(da>E&&db< -E)){
        const p=add(a,scale(sub(b,a),da/(da-db)));next.push(p);cut.push(p);
      }
    }
    const polygon=clean(next);
    if(polygon.length>=3)out.push({v:polygon,tag});
  }
  const cap=unique(cut), c=mean(cap), u=normalize(sub(cap[0],c)), w=cross(n,u);
  const angle=p=>Math.atan2(dot(sub(p,c),w),dot(sub(p,c),u));
  const ring=clean(cap.sort((a,b)=>angle(a)-angle(b)));
  if(ring.length>=3)out.push({v:ring,tag});
  return out;
}
function split(f,n,d){
  const under=clip(f,n,d), over=clip(f,scale(n,-1),-d);
  return [under,over].filter(Boolean);
}
function initialHull(){
  return faceAxes.flatMap(({n})=>{
    const j=n.findIndex(x=>x), u=unitAxes[(j+1)%3], w=cross(n,u);
    const corners=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([x,y])=>add(n,add(scale(u,x),scale(w,y))));
    return corners.map((a,i)=>({v:[scale(n,1.5),a,corners[(i+1)%4]],tag:-1}));
  });
}
const rotations=axes.map(({n,step})=>[-1,1].map(s=>unitAxes.map(v=>rotate(v,n,s*step))));
const I=unitAxes; export const transform=(p,m)=>[
  p[0]*m[0][0]+p[1]*m[1][0]+p[2]*m[2][0],
  p[0]*m[0][1]+p[1]*m[1][1]+p[2]*m[2][1],
  p[0]*m[0][2]+p[1]*m[1][2]+p[2]*m[2][2],
];
export const matKey=m=>m.flat().map(x=>Math.round(1e7*x)).join(',');
const freeze=m=>m.map(r=>r.map(x=>Math.abs(x)<1e-10?0:x));
function makePieces(){
  const aligned=axes.reduce((fs,{n,d})=>fs.flatMap(f=>split(f,n,d)),[initialHull()]);
  let out=[];
  for(const f of aligned){
    const c=mean(vertices(f));
    const cap=axes.slice(6).find(({n,d})=>dot(c,n)>d+E);
    let chunks=[f];
    if(cap){
      for(const {n,d} of axes)chunks=chunks.flatMap(s=>split(s,rotate(n,cap.n,-cap.step),d));
    }
    for(const chunk of chunks){
      const solid=faceAxes.reduce((s,{n},i)=>s&&clip(s,n,1,i),chunk);
      if(!solid)continue;
      const colored=solid.filter(({tag})=>tag>=0);
      if(!colored.length)continue;
      const v=vertices(solid);
      out.push({v, faces:solid, colored, anchor:mean(v)});
    }
  }
  return out;
}
export const pieces=makePieces();
const dirs=[-1,1];
export const moves=axes.flatMap((_,axis)=>dirs.map(direction=>Object.freeze({axis,direction})));
export const validMove=m=>Number.isInteger(m?.axis)&&m.axis>=0&&m.axis<axes.length&&dirs.includes(m.direction);
export const inverse=({axis,direction})=>({axis,direction:-direction});
export const angle=({axis,direction})=>axes[axis].step*direction;
export const label=({axis,direction})=>axes[axis].label+(direction>0?'′':'');
export const solved=Object.freeze({poses:pieces.map(()=>I)});
const cache=new WeakMap();
export function layer(state,axis){
  if(!axes[axis])return null;
  let all=cache.get(state);
  if(!all)cache.set(state,all=[]);
  if(all[axis]!==undefined)return all[axis];
  const {n,d}=axes[axis], captured=[];
  for(const [i,p] of pieces.entries()){
    const r=state.poses[i].map(c=>dot(c,n)); let low=false,high=false;
    for(const v of p.v){
      const q=dot(v,r)-d; low||=q< -E;high||=q>E;
      if(low&&high)return all[axis]=null;
    }
    if(high)captured.push(i);
  }
  return all[axis]=captured.length?captured:null;
}
export function turn(state,move){
  if(!validMove(move))return null;
  const ids=layer(state,move.axis);
  if(!ids)return null;
  const poses=state.poses.slice(), R=rotations[move.axis][Number(move.direction>0)];
  for(const id of ids)poses[id]=freeze(poses[id].map(p=>transform(p,R)));
  return {poses};
}
export const stateKey=state=>state.poses.map(matKey).join(';');
const centerPoseKeys=faceAxes.map(({n,step})=>new Set(
  Array.from({length:4},(_,i)=>matKey(I.map(v=>rotate(v,n,i*step)))),
));
export const isSolved=state=>state.poses.every((m,i)=>{
  const p=pieces[i];return p.colored.length===1?centerPoseKeys[p.colored[0].tag].has(matKey(m)):matKey(m)===matKey(I);
});
export function fromState(data){
  if(!Array.isArray(data?.poses)||data.poses.length!==pieces.length)throw RangeError('Invalid Dreidel Cube state');
  const positions=new Set();
  const poses=data.poses.map((m,i)=>{
    if(!Array.isArray(m)||m.length!==3||m.some(v=>!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))
      ||m.some((v,i)=>m.some((w,j)=>Math.abs(dot(v,w)-Number(i===j))>E))
      ||Math.abs(dot(m[0],cross(m[1],m[2]))-1)>E)throw RangeError('Invalid Dreidel Cube orientation');
    const piece=pieces[i], position=transform(piece.anchor,m).map(x=>Math.round(1e7*x)).join(',');
    if(positions.has(position))throw RangeError('Dreidel Cube pieces overlap');
    positions.add(position);
    if(piece.colored.length===1&&!centerPoseKeys[piece.colored[0].tag].has(matKey(m)))throw RangeError('Invalid Dreidel center pose');
    return m.map(v=>v.slice());
  });
  return {poses};
}
export function scramble(state=solved,length=20,random=Math.random){
  const word=[];
  for(let i=0;i<length;i++){
    const allowed=moves.filter(m=>m.axis!==word.at(-1)?.axis&&layer(state,m.axis));
    if(!allowed.length)break;
    const m=allowed[Math.floor(random()*allowed.length)];
    word.push(m);state=turn(state,m);
  }
  return word;
}
export function faces(state,preview=null,fraction=0){
  const captured=new Set(preview?layer(state,preview.axis)??[]:[]);
  return pieces.flatMap((piece,id)=>piece.faces.map(({v,tag})=>{
    const tr=p=>{
      const q=transform(p,state.poses[id]);
      return captured.has(id)?rotate(q,axes[preview.axis].n,angle(preview)*fraction):q;
    };
    const vs=v.map(tr), normal=normalize(cross(sub(vs[1],vs[0]),sub(vs[2],vs[0])));
    return {id,tag,normal,anchor:mean(vs),vertices:vs,color:inks[tag]??'#171b24'};
  }));
}
