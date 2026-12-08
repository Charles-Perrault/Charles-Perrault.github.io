// Working axes are the archive's mutually orthogonal diagonal cut normals.
// Matrices lie in O (the signed permutation rotations) or one of 3
// R_axis(45°) O cosets. Their entries are exactly 0, ±1, ±sqrt(1/2).
const base=[[1,0,0],[0,1,0],[0,0,1]];
const perms=[[0,1,2],[1,2,0],[2,0,1],[1,0,2],[2,1,0],[0,2,1]];
const frame=(matrix,p)=>matrix[0].map((_,i)=>matrix.reduce((v,col,j)=>v+p[j]*col[i],0));
const matrixKey=m=>m.flat().map(v=>Math.round(v*100)).join(',');
function spin(p,a,n){
 const theta=Math.PI*n/4,c=Math.cos(theta),s=Math.sin(theta),b=(a+1)%3,d=(a+2)%3,q=p.slice();
 q[b]=c*p[b]-s*p[d];q[d]=s*p[b]+c*p[d];return q;
}
const cube=perms.flatMap((p,i)=>Array.from({length:8},(_,s)=>{
 const signs=p.map((_,k)=>s&(1<<k)?-1:1);
 return signs.reduce((a,b)=>a*b)===(i<3?1:-1)?base.map((_,j)=>p.map((k,i)=>j===k?signs[i]:0)):null;
}).filter(Boolean));
const matrices=[...cube,...base.flatMap((_,axis)=>cube.map(m=>m.map(p=>spin(p,axis,1))))];
const matrixId=new Map(matrices.map((m,i)=>[matrixKey(m),i]));
if(matrixId.size!==96)throw Error('Noncanonical Bump and Grind orientation group.');
export const poseVector=(p,i)=>frame(matrices[i],p);
const rotated=Array.from({length:3},(_,axis)=>Array.from({length:8},(_,n)=>matrices.map(m=>matrixId.get(matrixKey(m.map(p=>spin(p,axis,n)))))));
const norm=(points)=>{
 const p=points[0],a=points[1].map((v,i)=>v-p[i]),b=points[2].map((v,i)=>v-p[i]);
 const cross=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const l=Math.hypot(...cross);return cross.map(v=>v/l);
};
const mean=points=>points[0].map((_,i)=>points.reduce((s,p)=>s+p[i],0)/points.length);
const bounds=[[-1.24,.76],[-.76,1.24],[-1.24,.76]];
const colors=[[1,0,0],[1,.50,.04],[.02,.20,.93],[.02,.67,.04],[1,.96,.03],[.95,.95,.93]];
const dark=[.08,.09,.108];
const clip=(points,axis,sign)=>{
 const out=[];
 for(const [i,p] of points.entries()){
  const q=points[(i+1)%points.length],pSide=sign*p[axis],qSide=sign*q[axis];
  if(pSide>=-1e-12)out.push(p);
  if(pSide*qSide<-1e-12){
   const f=pSide/(pSide-qSide);out.push(p.map((v,j)=>v+f*(q[j]-v)));
  }
 }
 return out;
};
function polygon(sx,sy,sz){
 const [[x0,x1],[y0,y1]]=bounds,angle=sz===1?.5:-.5;
 return clip(clip([[x0,y0,0],[x1,y0,0],[x1,y1,0],[x0,y1,0]].map(p=>spin(p,2,angle)),0,sx),1,sy);
}
export const pieces=[-1,1].flatMap(sx=>[-1,1].flatMap(sy=>[-1,1].map(sz=>{
 const signs=[sx,sy,sz],poly=polygon(...signs), z0=sz<0?bounds[2][0]:0,z1=sz>0?bounds[2][1]:0;
 const faces=[{points:poly.map(([x,y])=>[x,y,z0]).reverse(),normal:[0,0,-1],color:sz<0?colors[4]:dark},
  {points:poly.map(([x,y])=>[x,y,z1]),normal:[0,0,1],color:sz>0?colors[5]:dark}];
 for(const [i,p] of poly.entries()){
  const q=poly[(i+1)%poly.length],points=[[p[0],p[1],z0],[q[0],q[1],z0],[q[0],q[1],z1],[p[0],p[1],z1]];
  const midpoint=spin(mean(points),2,sz===1?-.5:.5);
  const color=colors[bounds.slice(0,2).flat().findIndex((value,i)=>Math.abs(midpoint[i>>1]-value)<1e-8)]??dark;
  faces.push({points,normal:norm(points),color});
 }
 return {signs,center:mean(faces.flatMap(f=>f.points)),faces};
})));
export const moves=base.flatMap((axis,axisId)=>[-1,1].flatMap((layer,i)=>[1,2,3,4,5,6,7].map(steps=>({
 axis,axisId,layer,steps,group:axisId*2+i,quarter:steps===1,
 radians:(steps>4?steps-8:steps)*Math.PI/4,
 label:`${['X−','X+','Y−','Y+','Z−','Z+'][axisId*2+i]} ${(steps>4?steps-8:steps)*45}°`,
 inverse:(axisId*2+i)*7+7-steps
}))));
const support=pieces.map(({signs})=>matrices.map(m=>base.map((_,axis)=>{
 const values=m.map((p,i)=>p[axis]*signs[i]);
 const positive=values.some(v=>v>1e-9),negative=values.some(v=>v<-1e-9);
 return positive&&negative?0:positive?1:-1;
})));
const coneKey=pieces.map(({signs})=>matrices.map(m=>frame(m,signs).map(v=>Math.round(v*100)).join(',')));
export const aligned=()=>pieces.map(()=>0);
export const resetPhase=rotated[2][7][0];
export const home=()=>pieces.map(({signs})=>signs[2]>0?resetPhase:0);
export const solved=state=>state.every((p,i)=>p===(pieces[i].signs[2]>0?resetPhase:0));
export function moving(state,id){
 const move=moves[id];if(!move)return null;
 const signs=state.map((pose,i)=>support[i][pose][move.axisId]);
 if(signs.includes(0)||!signs.includes(move.layer))return null;
 return signs.map(s=>s===move.layer);
}
// TurnAxesWithLayer=0 attaches the archive's axis frame to the negative
// half. Normalize that whole-frame motion: a negative-half turn becomes the
// inverse positive-half turn with all physical cuts unchanged in this frame.
export const effectiveMove=id=>moves[id].layer===1?id:moves[id+7].inverse;
export function turn(state,id){
 if(!moving(state,id))return null;
 id=effectiveMove(id);
 const move=moves[id],flags=moving(state,id);
 const table=rotated[move.axisId][move.steps];
 const next=state.map((pose,i)=>flags[i]?table[pose]:pose);
 return next.some(p=>p===undefined)?null:next;
}
export const shape=state=>base.flatMap((_,i)=>moving(state,i*14)?[i]:[]);
export function validState(state){
 if(!Array.isArray(state)||state.length!==pieces.length||state.some(p=>!Number.isInteger(p)||p<0||p>=96)||
 new Set(state.map((p,i)=>coneKey[i][p])).size!==pieces.length)return false;
 const axes=shape(state);
 if(axes.length===3)return state.every(p=>p<24);
 if(axes.length!==1)return false;
 const axis=axes[0];
 return state.every((p,i)=>support[i][p][axis]===-1?p<24:
   p>=24*(axis+1)&&p<24*(axis+2));
}
export function scramble(state,length,random=Math.random){
 const out=[];
 for(let i=0;i<length;i++){
  const choices=moves.flatMap((_,id)=>id!==moves[out.at(-1)]?.inverse&&moving(state,id)&&!(i===length-1&&solved(turn(state,id)))?[id]:[]);
  const id=choices[Math.floor(choices.length*random())];out.push(id);state=turn(state,id);
 }
 return out;
}
const representative=[1,1,1];
const homePose=pieces.map(({signs})=>cube.findIndex(m=>frame(m,representative).every((v,i)=>v===signs[i])));
const markerComposition=cube.map(m=>cube.map(n=>matrixId.get(matrixKey(n.map(p=>frame(m,p))))));
export const pointers=state=>state.map((p,i)=>markerComposition[p][homePose[i]]);
export const permutation=id=>{
 const move=moves[id];
 return Uint16Array.from({length:24},(_,marker)=>frame(cube[marker],representative)[move.axisId]===move.layer?rotated[move.axisId][move.steps][marker]:marker);
};
