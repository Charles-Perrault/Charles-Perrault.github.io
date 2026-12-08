import { geometry, normals2, radialRows, relation, turnPoint } from './geometry.mjs';
export const pieces=geometry();
const mod=x=>((x%6)+6)%6;
const compose=(after,before)=>{
 const flip=(after/6)|0;
 return mod(after%6+(flip?-1:1)*(before%6))+6*(flip^((before/6)|0));
};
export function poseVector([x,y,z],orientation){
 const theta=(orientation%6)*Math.PI/3,c=Math.cos(theta),s=Math.sin(theta);
 if(orientation>=6){y=-y;z=-z;}
 return [c*x-s*y,s*x+c*y,z];
}
export const moves=[];
for(let layer=0;layer<3;layer++){
 const names=['Bottom','Middle','Top'],start=moves.length;
 for(let phase=1;phase<6;phase++)moves.push({
  kind:'axial', layer, orientation:phase, radians:(phase>3?phase-6:phase)*Math.PI/3, axis:[0,0,1],
  label:names[layer]+' '+(phase>3?phase-6:phase)*60+'°',inverse:start+5-phase,
 });
}
for(let side=0;side<3;side++) for(const direction of [1,-1]){
 moves.push({ kind:'side',side,direction,axis:[...normals2[side].map(v=>v*direction),0],radians:Math.PI,
  orientation:6+mod(3-4*side),label:'ABC'[side]+(direction===1?'+':'−')+' 180°',inverse:moves.length });
}
function capture(piece,orientation,move){
 if(move.kind==='axial')return Number((orientation>=6?2-piece.layer:piece.layer)===move.layer);
 const row=radialRows[move.side], signs=piece.points.map(p=>relation(row,turnPoint(p,orientation%6,orientation>=6))*move.direction);
 const plus=signs.some(sign=>sign>0),minus=signs.some(sign=>sign<0);
 if(plus&&minus)return 2;
 return Number(plus);
}
const signatures=pieces.map(piece=>Array.from({length:12},(_,orientation)=>moves.map(move=>capture(piece,orientation,move))));
export const home=()=>Array(pieces.length).fill(0);
export const solved=state=>state.every(x=>x===0);
export const validState=state=>Array.isArray(state)&&state.length===pieces.length&&state.every(x=>Number.isInteger(x)&&x>=0&&x<12);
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
export function scramble(state,length,random=Math.random){
 const start=state, path=[];
 for(let i=0;i<length;i++){
  const previous=moves[path.at(-1)], options=legal(state).filter(move=>previous?.inverse!==move);
  const alternative=options.filter(move=>moves[move].kind!==previous?.kind||(previous.kind==='axial'?moves[move].layer!==previous.layer:moves[move].side!==previous.side));
  const candidates=alternative.length?alternative:options;
  const sides=candidates.filter(move=>moves[move].kind==='side');
  const pool=sides.length&&random()<.54?sides:candidates;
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
const types=pieces.map((_,i)=>Array.from({length:12},(_,pose)=>{
 const key=Array.from({length:12},(_,after)=>signatures[i][compose(after,pose)].join('')).join(',');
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
