// Exact signed lattice for Oskar van Deventer’s irreversibly latched 2×2×2.
const permutes=[[0,1,2],[1,2,0],[2,0,1],[1,0,2],[2,1,0],[0,2,1]];
const frames=[];
for(const [i,perm] of permutes.entries())for(let mask=0;mask<8;mask++){
 const sign=perm.map((_,j)=>mask&(1<<j)?-1:1);
 if(sign.reduce((a,b)=>a*b)!==(i<3?1:-1))continue;
 frames.push({perm,sign});
}
export const poseVector=(p,pose)=>p.map((_,j)=>frames[pose].sign[j]*p[frames[pose].perm[j]]);
const basis=[[1,0,0],[0,1,0],[0,0,1]];
const code=points=>points.flat().join(',');
const byMatrix=new Map(frames.map((_,i)=>[code(basis.map(v=>poseVector(v,i))),i]));
const rotate90=(p,axis)=>p.map((v,j)=>j===axis?v:j===(axis+1)%3?-p[(axis+2)%3]:p[(axis+1)%3]);
const compose=(a,b)=>composition[a][b];
const composition=frames.map((_,a)=>frames.map((_,b)=>byMatrix.get(code(basis.map(v=>poseVector(poseVector(v,b),a))))));
const rotations=basis.map((_,axis)=>{
 const q=byMatrix.get(code(basis.map(p=>rotate90(p,axis))));
 return [0,q,compose(q,q),compose(q,compose(q,q))];
});
const palette=[[.88,.23,.26],[.93,.48,.15],[.16,.42,.86],[.17,.64,.32],[.97,.82,.14],[.95,.95,.92]];
const lattice=[-1,1], size=.963;
const dark=[.075,.085,.104];
export const pieces=lattice.flatMap(x=>lattice.flatMap(y=>lattice.map(z=>{
 const center=[x,y,z];
 const faces=basis.flatMap((_,axis)=>[-1,1].map((sign,index)=>{
  const normal=basis[axis].map(v=>v*sign), a=(axis+1)%3,b=(axis+2)%3;
  const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
   const p=center.slice();p[axis]+=sign*size;p[a]+=u*size;p[b]+=v*size;return p;
  });
  const painted=center[axis]===sign;
  return {points,normal,color:painted?palette[axis*2+index]:dark};
 }));
 return {center,faces};
})));
const position=(id,pose)=>positions[id][pose];
const positions=pieces.map(({center})=>frames.map((_,i)=>poseVector(center,i)));
export const moves=basis.flatMap((normal,axisId)=>[-1,1].map((layer,i)=>({
 axis:normal.map(v=>v*layer),axisId,layer,steps:-layer,
 radians:-Math.PI/2,label:['L','R','D','U','B','F'][axisId*2+i],quarter:true,group:axisId
})));
export const home=()=>({poses:pieces.map(()=>0),locked:-1});
export const solved=state=>state.poses.every(pose=>pose===0);
export const validState=state=>[-1,0,1,2].includes(state?.locked)&&Array.isArray(state?.poses)&&
 state.poses.length===pieces.length&&state.poses.every(pose=>Number.isInteger(pose)&&pose>=0&&pose<24)&&
 new Set(state.poses.map((pose,i)=>code(position(i,pose)))).size===pieces.length&&
 (state.locked!==-1||solved(state));
export function moving(state,id){
 const move=moves[id];
 if(!move||state.locked===move.axisId)return null;
 return state.poses.map((pose,i)=>position(i,pose)[move.axisId]===move.layer);
}
export function turn(state,id){
 const move=moves[id], flags=moving(state,id);
 if(!flags)return null;
 const rotation=rotations[move.axisId][(move.steps+4)%4];
 return {poses:state.poses.map((pose,i)=>flags[i]?compose(rotation,pose):pose),locked:move.axisId};
}
export function scramble(state,length,random=Math.random){
 const path=[];
 for(let i=0;i<length;i++){
  const options=moves.flatMap((move,id)=>moving(state,id)&&!(i===length-1&&solved(turn(state,id)))?[id]:[]);
  const move=options[Math.floor(random()*options.length)];
  path.push(move);state=turn(state,move);
 }
 return path;
}
const representative=[1,1,1];
const alignment=pieces.map(({center})=>frames.findIndex((_,pose)=>code(poseVector(representative,pose))===code(center)));
export const pointers=state=>state.poses.map((pose,i)=>compose(pose,alignment[i]));
export const permutation=id=>{
 const move=moves[id], rotation=rotations[move.axisId][(move.steps+4)%4];
 return Uint16Array.from({length:24},(_,marker)=>poseVector(representative,marker)[move.axisId]===move.layer?compose(rotation,marker):marker);
};
// Geometric preimage for backwards BFS; this is not a playable turn.
export function predecessor(state,id,lock){
 if(moves[id].axisId!==state.locked||lock===state.locked)return null;
 const move=moves[id],inverse=rotations[move.axisId][(-move.steps+4)%4];
 return {locked:lock,poses:state.poses.map((pose,i)=>position(i,pose)[move.axisId]===move.layer?compose(inverse,pose):pose)};
}
export const markerSlots=Array.from({length:24},(_,i)=>pieces.findIndex(({center})=>code(center)===code(poseVector(representative,i))));
