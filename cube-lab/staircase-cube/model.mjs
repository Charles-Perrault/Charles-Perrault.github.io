// Each solid octant is a rigid carrier. A complete detent can only send
// an octant to another octant, and no move splits a carrier. This is an
// exact reduction to eight ordinary 2×2 corner poses, not a history solver.
import {dot,rotateOn} from '../shape-mods/geometry.mjs';
import {faceCoordinates,solvedColors} from '../cube.mjs';
const basis=[[1,0,0],[0,1,0],[0,0,1]],pm=[-1,1], turns=[1,-1,2];
export const octants=pm.flatMap(x=>pm.flatMap(y=>pm.map(z=>[x,y,z])));
const key=p=>p.join(',');
export const carrierId=([x,y,z])=>4*Number(x>0)+2*Number(y>0)+Number(z>0);
export const transform=(p,m)=>m[0].map((_,j)=>p.reduce((n,v,i)=>n+v*m[i][j],0));
const compose=(a,b)=>a.map(v=>transform(v,b));
const quarter=(axis,n)=>basis.map(v=>rotateOn(v,axis,n*Math.PI/2).map(Math.round));
const orientations=[basis],rotIds=new Map([[key(basis),0]]);
for(const pose of orientations)for(let axis=0;axis<3;axis++){
  const next=compose(pose,quarter(axis,1)),k=key(next);
  if(!rotIds.has(k)){rotIds.set(k,orientations.length);orientations.push(next);}
}
export {orientations};
export const moves=basis.flatMap((_,axis)=>pm.flatMap((side,j)=>turns.map(turns=>({
  axis,side,turns,label:['L','R','D','U','B','F'][2*axis+j]+(turns===-1?"'":turns===2?'2':''),
}))));
const byLabel=new Map(moves.map(m=>[m.label,m]));
export const moveFromLabel=label=>byLabel.get(label);
export const inverse=m=>moves.find(p=>p.axis===m.axis&&p.side===m.side&&p.turns===(m.turns===2?2:-m.turns));
export const angle=m=>-m.side*m.turns*Math.PI/2;
export const createState=()=>new Uint8Array(8);
export const isSolved=state=>state.length===8&&state.every(v=>v===state[0]);
const slots=orientations.map(m=>octants.map(p=>transform(p,m)));
export function affected(state,id,{axis,side}){return slots[state[id]][id][axis]===side;}
export function turn(state,move){
  const m=byLabel.get(move?.label??move);
  if(!m)return null;
  const rotation=quarter(m.axis,-m.side*m.turns);
  return state.map((pose,id)=>affected(state,id,m)?rotIds.get(key(compose(orientations[pose],rotation))):pose);
}
export function fromState(snapshot){
  if(!(Array.isArray(snapshot)||ArrayBuffer.isView(snapshot))||snapshot.length!==8||
    !Array.from(snapshot).every(i=>Number.isInteger(i)&&i>=0&&i<24)||
    new Set(Array.from(snapshot,(pose,id)=>carrierId(slots[pose][id]))).size!==8){
    throw RangeError('Invalid shape carrier poses.');
  }
  return Uint8Array.from(snapshot);
}
export function virtualCube(state){
  const bySlot=new Uint8Array(8);
  state.forEach((pose,id)=>{bySlot[carrierId(slots[pose][id])]=id;});
  return {
    stickerAt(face,row,col){
      const {normal,row:r,col:c}=faceCoordinates[face];
      const point=normal.map((v,i)=>v+(2*row-1)*r[i]+(2*col-1)*c[i]);
      const id=bySlot[carrierId(point)],m=orientations[state[id]];
      const homeNormal=m.map(v=>dot(v,normal));
      return solvedColors[faceCoordinates.findIndex(s=>dot(s.normal,homeNormal)===1)];
    }
  };
}
export function scramble(length=30,random=Math.random){
  const word=[];
  for(let i=0;i<length;i++){
    const legal=moves.filter(m=>m.axis!==word.at(-1)?.axis);
    word.push(legal[Math.min(legal.length-1,Math.floor(random()*legal.length))]);
  }
  return word;
}
