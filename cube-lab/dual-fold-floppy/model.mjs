import {add,cross,rotate,scale} from '../hexashift/solid.mjs';
const unitAxes=[[1,0,0],[0,1,0],[0,0,1]];
const normals=unitAxes.flatMap(n=>[n,scale(n,-1)]);
export const axes=unitAxes.slice(0,2);
export const moves=axes.flatMap((n,axis)=>[1,-1,2].map((steps,i)=>({
  n,axis,steps,kind:'face',angle:steps*Math.PI/2,label:'RU'[axis]+(steps===2?'2':steps===1?'':"'"),inverse:axis*3+[1,0,2][i],
})));
const exact=(p,n,angle)=>rotate(p,n,angle).map(x=>Math.round(x));
const matrixKey=m=>m.flat().join(',');
const frames=[unitAxes],index=new Map([[matrixKey(unitAxes),0]]);
for(const frame of frames)for(const {n,angle} of moves){
  const target=frame.map(e=>exact(e,n,angle)),id=matrixKey(target);
  if(!index.has(id)){index.set(id,frames.length);frames.push(target);}
}
if(frames.length!==24)throw Error('The cube rotation group must have 24 frames.');
export function poseVector(p,frame){
  const basis=frames[frame];
  return [0,1,2].map(i=>p.reduce((n,x,j)=>n+x*basis[j][i],0));
}
const transition=frames.map(basis=>moves.map(({n,angle})=>index.get(matrixKey(basis.map(e=>exact(e,n,angle))))));

export const pieces=[];
for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
  if(x!==1&&y!==1)continue;
  const center=[x,y,z];
  const faces=normals.map((normal,color)=>{
    const k=color>>1,u=unitAxes[(k+1)%3],v=cross(normal,u);
    const plane=add(center,scale(normal,.5));
    const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>add(add(plane,scale(u,a*.5)),scale(v,b*.5)));
    return {points,normal,color:center[k]*normal[k]===1?color:null};
  });
  pieces.push({id:pieces.length,center,faces,vertices:faces.flatMap(face=>face.points)});
}
export const home=()=>pieces.map(()=>0);
export const solved=state=>state.every(o=>o===0);
export function valid(state){
  return Array.isArray(state)&&state.length===pieces.length&&state.every(q=>Number.isInteger(q)&&q>=0&&q<24)&&
    new Set(state.map((q,i)=>poseVector(pieces[i].center,q).join(','))).size===pieces.length;
}
const locations=pieces.map(piece=>frames.map((_,frame)=>poseVector(piece.center,frame)));
export function single(part,frame,move){
  return locations[part][frame][moves[move].axis]===1?transition[frame][move]:frame;
}
export function moving(state,move){
  return moves[move]?state.map((q,i)=>Number(locations[i][q][moves[move].axis]===1)):null;
}
export function canTurn(state,move){return Boolean(moving(state,move)?.includes(1));}
export const legal=state=>moves.flatMap((_,i)=>canTurn(state,i)?[i]:[]);
export function turn(state,move){
  if(!canTurn(state,move))return null;
  return state.map((q,i)=>single(i,q,move));
}
export function shapeKey(state){return state.map((q,i)=>locations[i][q].join(',')).sort().join(';');}
