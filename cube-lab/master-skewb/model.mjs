import { rotateDinoVector as rotate } from '../dino-cube/model.mjs';
import {
  RexCube, rexCorners as skewbCorners, rexMoves as skewbMoves, rexNormals as normals,
  rexCornerName as skewbCornerName, rexPieceMoves, rexDestinations, rexColors,
  rexEdges, rexPetals,
} from '../rex-cube/model.mjs';
export {skewbCorners,skewbMoves,skewbCornerName};

const dot=(p,q)=>p.reduce((n,x,i)=>n+x*q[i],0);
const interpolate=(p,q,t)=>p.map((x,i)=>x+(q[i]-x)*t);
const same=(p,q)=>p.every((x,i)=>Math.abs(x-q[i])<1e-7);
const axisIds=[0,1,2], signs=[-1,1];
// On [-1,1]³, a C150 cut lies 150/360 of the way along the body
// diagonal from the corner to its opposite: 3 - 6(150/360) = .5.
export const skewbCut=.5;
const CLIP=skewbCut;
// Eight opposing, planar shallow cuts; unlike curved Rex surfaces these
// leave a distinct three-sticker corner at every vertex.
function clip(poly,axis,sign){
  const out=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length];
    const d1=(dot(a,axis)-CLIP)*sign,d2=(dot(b,axis)-CLIP)*sign;
    if(d1>=-1e-10)out.push(a);
    if((d1>1e-10&&d2< -1e-10)||(d2>1e-10&&d1< -1e-10))out.push(interpolate(a,b,d1/(d1-d2)));
  }
  return out;
}
function faceRegions(face){
  const normal=normals[face], n=face>>1, u=(n+1)%3,v=(n+2)%3;
  const p=(a,b)=>normal.map((x,i)=>i===u?a:i===v?b:x);
  const corners=[p(-1,-1),p(1,-1),p(1,1),p(-1,1)];
  if(!(face%2))corners.reverse();
  let regions=[corners];
  for(const corner of skewbCorners)regions=regions.flatMap(poly=>signs.map(sign=>clip(poly,corner,sign)).filter(p=>p.length>=3));
  return regions.map(vertices=>{
    const anchor=axisIds.map(i=>vertices.reduce((sum,p)=>sum+p[i],0)/vertices.length);
    const touchesVertex=vertices.find(q=>q.every(x=>Math.abs(x)>1-1e-7));
    const edge=rexEdges.findIndex(q=>dot(q,normal)>0&&same(anchor.map((x,i)=>i===n?x:Math.abs(x)<1e-7?0:Math.sign(x)),q));
    const tip=skewbCorners.findIndex(q=>q.every((x,i)=>Math.sign(anchor[i])===x));
    const piece=touchesVertex?42+skewbCorners.findIndex(q=>same(q,touchesVertex)):
      Math.abs(anchor[u])+Math.abs(anchor[v])<1e-7?12+face:edge>=0?edge:
      18+rexPetals.findIndex(p=>p.face===face&&p.tip===tip);
    if(piece<0||piece>=50)throw Error('Unrecognized Master Skewb piece geometry');
    return {piece,face,normal,vertices,anchor};
  });
}
export const skewbSurfaces=Object.freeze(normals.flatMap((_,i)=>faceRegions(i)));
if(skewbSurfaces.length!==78||new Set(skewbSurfaces.map(s=>s.piece+':'+s.face)).size!==78)throw Error('Bad Master Skewb surface partition');
export const skewbPieceMoves=(piece,corner)=>piece<42?rexPieceMoves(piece,corner):dot(skewbCorners[piece-42],skewbCorners[corner])>CLIP;
export const cornerSurfaces=skewbSurfaces.filter(({piece})=>piece>=42);
const cornerAt=new Map(cornerSurfaces.map(({piece,face},i)=>[piece+':'+face,i]));
export const cornerDestinations=skewbMoves.map(({corner,direction})=>cornerSurfaces.map(({piece,face,normal},i)=>{
  if(!skewbPieceMoves(piece,corner))return i;
  const nextCorner=skewbCorners.findIndex(q=>same(q,rotate(skewbCorners[piece-42],corner,direction)));
  const nextFace=normals.findIndex(q=>same(q,rotate(normal,corner,direction)));
  return cornerAt.get((42+nextCorner)+':'+nextFace);
}));
export const homeCorner=Object.freeze(cornerSurfaces.map((_,i)=>i));
export {rexDestinations};
export class MasterSkewb {
  constructor({permutation,corners=homeCorner}={}){
    this.rex=new RexCube(permutation);
    if(corners.length!==24||new Set(corners).size!==24||corners.some(x=>!Number.isInteger(x)||x<0||x>=24))throw RangeError('Invalid Master Skewb corner state');
    this.corners=Array.from(corners);
  }
  get solved(){
    return this.rex.solved&&this.corners.every((i,k)=>
      cornerSurfaces[i].face===this.rex.permutation[12+cornerSurfaces[k].face]-12);
  }
  get faces(){
    const bySlot=new Map(this.rex.faces.map(s=>[s.piece+':'+s.face,s.color]));
    return skewbSurfaces.map(s=>({...s,color:s.piece<42?bySlot.get(s.piece+':'+s.face):rexColors[cornerSurfaces[this.corners[cornerAt.get(s.piece+':'+s.face)]].face]}));
  }
  snapshot(){return {...this.rex.snapshot(),corners:this.corners.slice()};}
  turn(move){
    if(!this.rex.turn(move))return false;
    const target=cornerDestinations[move.corner*2+Number(move.direction>0)], next=[];
    target.forEach((j,i)=>{next[j]=this.corners[i];});this.corners=next;
    return true;
  }
  scramble(random,length){return this.rex.scramble(random,length);}
}
