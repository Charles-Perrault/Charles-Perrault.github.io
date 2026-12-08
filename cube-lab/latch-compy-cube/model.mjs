import { CompyCube } from '../compy-cube/model.mjs';
import { latchFaces } from './geometry.mjs';
import { dinoCorners as corners, dinoSlots as slots, dinoMoves as moves, dinoDestinations, dinoCornerContains as incident, rotateDinoVector } from '../dino-cube/model.mjs';
export { corners, moves, cornerName, contains } from '../compy-cube/model.mjs';
export { latchFaces as faces } from './geometry.mjs';

const axes = [0,1,2];
const unit = (axis,sign) => axes.map(i => i===axis ? sign : 0);
const cross = ([x,y,z],[a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];
const dot = (a,b) => a.reduce((s,v,i) => s+v*b[i],0);
export const movedSlots = corners.map((_, c) => slots.flatMap((__,i)=>incident(c,i)?[i]:[]));
const slotOf = v => slots.findIndex(s=>String(s)===String(v));
// Transport a sticker from one edge slot to every other one. A Dino edge never
// flips independently, so these transported normals are a consistent frame.
const orbitNormal = [unit(1,-1)], queue=[0];
for(const i of queue)for(const [c] of corners.entries())if(incident(c,i)){
  const j=slotOf(rotateDinoVector(slots[i],c,1)), n=rotateDinoVector(orbitNormal[i],c,1);
  if(!orbitNormal[j]){ orbitNormal[j]=n; queue.push(j); }
  else if(String(orbitNormal[j])!==String(n))throw Error('Inconsistent Compy edge frame.');
}
const edgeTangent = slots.map((s,i)=>cross(orbitNormal[i],s.map((v,j)=>v-orbitNormal[i][j])));
const colors = { R:[1,0,0], O:[-1,0,0], W:[0,1,0], Y:[0,-1,0], G:[0,0,1], B:[0,0,-1] };
const vector = names=>axes.map(i=>[...names].reduce((s,c)=>s+colors[c][i],0));
// Visible handedness and active circle, read from the solved museum
// photographs and cross-checked against the pCubes edge/sticker pairs.
// Direction is right-hand about the outward corner diagonal (CW => -1).
const latchHome = [
  ['WG','W','RWG',-1], ['WO','W','OWG',-1],
  ['RW','R','RWG',-1], ['RB','R','RWB',-1],
  ['WB','B','RWB',-1], ['BO','B','OWB',-1],
  ['RY','Y','RYB',1], ['BY','Y','OYB',1],
  ['YG','G','OYG',1], ['RG','G','RYG',1],
  ['OY','O','OYB',1], ['OG','O','OYG',1],
];
export const latchByPiece = Array(12);
for(const [edge,face,corner,direction] of latchHome){
  const slot = slotOf(vector(edge));
  const end = dot(edgeTangent[slot],vector(corner));
  const orbit = dot(orbitNormal[slot],colors[face])===1 ? 0 : 1;
  latchByPiece[slot]={type: (end>0?2:0)+Number(direction>0), orbit, end, direction};
}
export const homeTypes = latchByPiece.map(l=>l.type);
export const endAt = movedSlots.map((ss,c)=>ss.map(s=>dot(edgeTangent[s],corners[c])>0?2:0));
export function legalDirection(c, getType){
  let mask=0;
  for(let j=0;j<3;j++){
    const type=getType(movedSlots[c][j]);
    if((type&2)===endAt[c][j]) mask|=1<<(type&1);
  }
  // 0 is blocked; 1/2 are clockwise/counterclockwise; 3 is free.
  return mask===0?3:mask===3?0:mask;
}
export const destinations = dinoDestinations;
export class LatchCompyCube extends CompyCube {
  moveMask(c){ return legalDirection(c, i=>homeTypes[this.edges.permutation[i]]); }
  legal(move){return Boolean(Number.isInteger(move?.corner) && corners[move.corner] && (move.direction===1||move.direction===-1) &&
    this.moveMask(move.corner)&(move.direction>0?2:1)); }
  turn(move){
    if(!this.legal(move) || (move.count!==undefined && move.count!==1 && move.count!==2))return false;
    super.turn(move);
    if(move.count===2)super.turn(move);
    return true;
  }
  legalMoves(){ return moves.filter(m=>this.legal(m)); }
  scramble(random=Math.random,length=24){
    if(!Number.isSafeInteger(length)||length<0) throw RangeError('Enter a nonnegative whole scramble length.');
    const copy=new LatchCompyCube(this.edges.permutation,this.twists), plan=[];
    while(plan.length<length){
      const all=copy.legalMoves(), previous=plan.at(-1);
      const other=all.filter(m=>m.corner!==previous?.corner);
      const choices=other.length?other:all;
      if(!choices.length)break;
      const move=choices[Math.floor(random()*choices.length)];
      copy.turn(move);
      plan.push(move);
    }
    return plan;
  }
  get faces(){
    const key = ({kind,id,normal})=>kind+':'+id+':'+normal;
    const colors=new Map(super.faces.map(f=>[key(f),f.color]));
    return latchFaces.map(face=>{
      const f={...face,color:colors.get(key(face))};
      if(f.kind!=='edge')return f;
      const latch=latchByPiece[this.edges.permutation[f.id]];
      const orbit=dot(orbitNormal[f.id],f.normal)===1?0:1;
      if(orbit!==latch.orbit)return f;
      const end=corners.find(c=>c.every((v,i)=>slots[f.id][i]===0||v===slots[f.id][i])&&dot(edgeTangent[f.id],c)===latch.end);
      return {...f, latch: { axis:end, direction:latch.direction }};
    });
  }
}
