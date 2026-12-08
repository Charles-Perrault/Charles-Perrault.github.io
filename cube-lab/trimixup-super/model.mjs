import { geometry, normals2, radialRows, relation } from './geometry.mjs';
import { transformPoint } from './field.mjs';
export const pieces=geometry();
const mod=x=>((x%18)+18)%18;
const compose=(after,before)=>{
 const flip=(after/18)|0;
 return mod(after%18+(flip?-1:1)*(before%18))+18*(flip^((before/18)|0));
};
export function poseVector([x,y,z],orientation){
 const theta=(orientation%18)*Math.PI/9,c=Math.cos(theta),s=Math.sin(theta);
 if(orientation>=18){y=-y;z=-z;}
 return [c*x-s*y,s*x+c*y,z];
}
export const moves=[];
for(let layer=0;layer<3;layer++){
 const names=['Bottom','Middle','Top'],start=moves.length;
 for(let phase=1;phase<9;phase++)moves.push({
  kind:'axial', layer, orientation:2*phase, radians:(phase>4?phase-9:phase)*2*Math.PI/9, axis:[0,0,1],
  label:names[layer]+' '+(phase>4?phase-9:phase)*40+'°',inverse:start+8-phase,
 });
}
for(let side=0;side<3;side++) for(const direction of [1,-1]){
 moves.push({ kind:'side',side,direction,axis:[...normals2[side].map(v=>v*direction),0],radians:Math.PI,
  orientation:18+mod(9-12*side),label:'ABC'[side]+(direction===1?'+':'−')+' 180°',inverse:moves.length });
}
const signatures=pieces.map(piece=>Array.from({length:36},(_,orientation)=>{
  const footprint=piece.points.map(p=>transformPoint(p,orientation));
  const signs=radialRows.map(row=>footprint.map(point=>relation(row,point)));
  const layer=orientation>=18?2-piece.layer:piece.layer;
  return moves.map(move=>{
    if(move.kind==='axial')return Number(move.layer===layer);
    const plus=signs[move.side].includes(move.direction), minus=signs[move.side].includes(-move.direction);
    return plus&&minus?2:Number(plus);
  });
}));
export const home=()=>Array(pieces.length).fill(0);
export const solved=state=>state.every(x=>x===0);
export const validState=state=>Array.isArray(state)&&state.length===pieces.length&&state.every(x=>Number.isInteger(x)&&x>=0&&x<36);
export function moving(state,move){
 if(!moves[move])return null;
 const flags=state.map((orientation,i)=>signatures[i][orientation][move]);
 return flags.includes(2)||!flags.includes(1)?null:flags;
}
export const canTurn=(state,move)=>Boolean(moving(state,move));
export function turn(state,move){
 const flags=moving(state,move);
 return flags?state.map((orientation,i)=>flags[i]?compose(moves[move].orientation,orientation):orientation):null;
}
export const legal=state=>moves.flatMap((_,i)=>canTurn(state,i)?[i]:[]);
const guidance=new Map();
function alignmentChoices(state){
 const key=shapeKey(state);
 if(!guidance.has(key)){
  const hasSide=state=>moves.slice(24).some((_,i)=>canTurn(state,i+24));
  const next=legal(state).map(move=>({move,state:turn(state,move)}));
  guidance.set(key,[
    next.filter(({state})=>hasSide(state)).map(({move})=>move),
    next.filter(({state})=>legal(state).some(move=>hasSide(turn(state,move)))).map(({move})=>move),
  ]);
 }
 return guidance.get(key);
}
export function scramble(state,length,random=Math.random){
 const start=state, path=[];
 for(let i=0;i<length;i++){
  const previous=moves[path.at(-1)], options=legal(state).filter(move=>previous?.inverse!==move);
  const alternative=options.filter(move=>moves[move].kind!==previous?.kind||(previous.kind==='axial'?moves[move].layer!==previous.layer:moves[move].side!==previous.side));
  const candidates=alternative.length?alternative:options;
  const sides=candidates.filter(move=>moves[move].kind==='side');
  let pool=candidates;
  if(random()<.70){
    if(sides.length)pool=sides;
    else{
      for(const useful of alignmentChoices(state)){
        const allowed=candidates.filter(move=>useful.includes(move));
        if(allowed.length){pool=allowed;break;}
      }
    }
  }
  const move=pool[Math.floor(random()*pool.length)];
  path.push(move);state=turn(state,move);
 }
 if(path.length&&solved(state)){
  const draft=path.slice(0,-1).reduce(turn,start);
  const alternate=legal(draft).find(move=>move!==path.at(-1));
  if(alternate!==undefined)path[path.length-1]=alternate;
 }
 return path;
}
const ids=new Map();
const types=pieces.map((_,i)=>Array.from({length:36},(_,pose)=>{
 const key=Array.from({length:36},(_,after)=>signatures[i][compose(after,pose)].join('')).join(',');
 if(!ids.has(key))ids.set(key,ids.size);
 return ids.get(key);
}));
export const shapeKey=state=>state.map((pose,i)=>types[i][pose]).sort((a,b)=>a-b).join(',');
// Transport each rigid piece to the local coordinate frame of a representative
// with the same cut signatures up to rotation. This includes all orientations
// that look geometrically symmetric but can still have different stickers.
const groups=new Map();
const frames=types.map(orientations=>{
  const key=orientations.toSorted((a,b)=>a-b).join(',');
  if(!groups.has(key))groups.set(key,groups.size);
  return groups.get(key);
});
const representatives=Array.from(groups.values(),frame=>frames.indexOf(frame));
const alignments=frames.map((frame,id)=>types[representatives[frame]].indexOf(types[id][0]));
const homeClasses=new Set(frames.map((frame,id)=>frame+':'+types[id][0]));
const positions=[];
for(const [frame,id] of representatives.entries()) {
  types[id].forEach((signature,orientation)=>{
    if(homeClasses.has(frame+':'+signature))positions.push({frame,id,orientation});
  });
}
const positionIDs=new Map(positions.map(({frame,orientation},i)=>[frame+':'+orientation,i]));
export const homePointers=frames.map((frame,id)=>positionIDs.get(frame+':'+alignments[id]));
export function statePointers(state) {
  return state.map((orientation,id)=>positionIDs.get(frames[id]+':'+compose(orientation,alignments[id])));
}
export function loopPermutation(sequence) {
  return Uint16Array.from(positions,({frame,id,orientation})=>{
    for(const move of sequence) {
      const relation=signatures[id][orientation][move];
      if(relation===2)throw Error('Closed shape walk would cut a piece.');
      if(relation===1)orientation=compose(moves[move].orientation,orientation);
    }
    const value=positionIDs.get(frame+':'+orientation);
    if(value===undefined)throw Error('Closed shape walk did not return to its initial shape.');
    return value;
  });
}
