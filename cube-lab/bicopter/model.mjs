import { axes, buildPieces, depth, dot, jumbleAngle, spin, variants } from './geometry.mjs';
import { compose, deltas, exactIdentity, poseData, poseKey, readPose, toFloat } from './exact-poses.mjs';
const params=new URLSearchParams(globalThis.location?.search);
const requested=params.get('variant');
const allowed=params.get('research')==='1';
export const variant=allowed&&Object.hasOwn(variants,requested)?requested:'base';
export const title=variants[variant];
export const pieces=buildPieces(variant);
export { axes, jumbleAngle, spin } from './geometry.mjs';
export const stops=[0,Math.PI,jumbleAngle,-jumbleAngle,Math.PI-jumbleAngle,Math.PI+jumbleAngle];
const angles=['0°','180°','+70.5°','−70.5°','+109.5°','−109.5°'];
const tau=Math.PI*2;
export const angleDelta=(from,to)=>((stops[to]-stops[from]+3*Math.PI)%tau)-Math.PI;
export const moveLabel=({axis,to})=>`${axis===0?'A':'B'} → ${angles[to]}`;
const exactMatrices=[], matrices=[], matrixIds=new Map(), transitions=new Map();
function register(matrix) {
 const key=poseKey(matrix);
 if(!matrixIds.has(key)){
   matrixIds.set(key,matrices.length);
   matrices.push(toFloat(matrix));
   exactMatrices.push(matrix);
 }
 return matrixIds.get(key);
}
register(exactIdentity);
export const transform=(p,matrix)=>matrix[0].map((_,i)=>matrix.reduce((a,v,k)=>a+v[i]*p[k],0));
const relations=pieces.map(()=>[]);
function classify(id,pose,axis) {
 let row=relations[id][pose];
 if(!row)row=relations[id][pose]=[undefined,undefined];
 if(row[axis]!==undefined)return row[axis];
 const local=matrices[pose].map(v=>dot(v,axes[axis]));
 let before=false,after=false;
 for(const p of pieces[id].support) {
  const gap=dot(local,p)-depth;
  before||=gap< -1e-7; after||=gap>1e-7;
  if(before&&after)return row[axis]=-1;
 }
 return row[axis]=Number(after);
}
export function homePacked() {return Array(pieces.length+2).fill(0);}
export function turnPacked(state,{axis,to}) {
 if(!Number.isInteger(axis)||axis<0||axis>1||!Number.isInteger(to)||to<0||to>=stops.length||to===state[axis])return null;
 const flags=pieces.map((_,id)=>classify(id,state[id+2],axis));
 if(flags.includes(-1)||!flags.includes(1))return null;
 const result=state.slice(), from=state[axis];
 result[axis]=to;
 const delta=deltas[axis][from][to];
 for(let i=0;i<pieces.length;i++)if(flags[i]){
  const pose=state[i+2], key=pose+':'+axis+':'+from+':'+to;
  let next=transitions.get(key);
  if(next===undefined){next=register(compose(delta,exactMatrices[pose]));transitions.set(key,next);}
  result[i+2]=next;
 }
 return result;
}
export const packedKey=state=>String.fromCharCode(...state.flatMap(i=>[i&65535,i>>>16]));
export const solvedPacked=state=>state.every(i=>i===0);
export function available(state) {
 return axes.flatMap((_,axis)=>{
  const flags=pieces.map((_,id)=>classify(id,state[id+2],axis));
  if(flags.includes(-1)||!flags.includes(1))return [];
  return stops.flatMap((_,to)=>to===state[axis]?[]:[{axis,to}]);
 });
}
export function snapshot(state){
 return { version:1, rotor:state.slice(0,2),pieces:state.slice(2).map(id=>poseData(exactMatrices[id])) };
}
export function invert(state,move){return {axis:move.axis,to:state[move.axis]};}

export function load(snapshot) {
 const invalid=()=>{throw Error('Invalid BiCopter snapshot.');};
 const {version,rotor,pieces:poses}=snapshot??{};
 if(version!==1||!Array.isArray(rotor)||rotor.length!==2||rotor.some(i=>!Number.isInteger(i)||i<0||i>=stops.length)||
    !Array.isArray(poses)||poses.length!==pieces.length)invalid();
 const exact=poses.map(readPose);
 if(exact.some(value=>value===null))invalid();
 const state=rotor.concat(exact.map(register));
 if(!available(state).length)invalid();
 return state;
}
export function scramble(state,count,random=Math.random) {
 const initial=state,moves=[];
 while(moves.length<count) {
  const previous=moves.at(-1), options=available(state);
  const switching=options.filter(move=>move.axis!==previous?.axis);
  const permitted=switching.length?switching:options.filter(move=>
    move.to!==previous?.from||options.length===1);
  if(!permitted.length)break;
  const move=permitted[Math.floor(random()*permitted.length)];
  moves.push({...move,from:state[move.axis]});
  state=turnPacked(state,move);
 }
 if(count>0&&solvedPacked(state)){
  const draft=moves.slice(0,-1).reduce(turnPacked,initial), last=moves.at(-1);
  const alternative=available(draft).find(move=>move.axis!==last?.axis||move.to!==last?.to);
  if(alternative)moves[moves.length-1]={...alternative,from:draft[alternative.axis]};
 }
 return moves;
}
export const poseOf=(state,piece)=>matrices[state[piece+2]];
export function movingPieces(state,axis) {
 const flags=pieces.map((_,id)=>classify(id,state[id+2],axis));
 return flags.includes(-1)||!flags.includes(1)?null:flags;
}
