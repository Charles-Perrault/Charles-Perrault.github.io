import { cart, createPieces, diagonals, dot, shallow } from './geometry.mjs';
export const pieces=createPieces();
const axisVectors=[...cart,...diagonals];
const permutations=[[0,1,2],[1,2,0],[2,0,1],[1,0,2],[2,1,0],[0,2,1]];
const transformations=[];
for(let index=0;index<permutations.length;index++) for(let flags=0;flags<8;flags++) {
  const sign=cart.map((_,i)=>(flags&(1<<i))?-1:1);
  if(sign.reduce((x,y)=>x*y)!==(index<3?1:-1))continue;
  transformations.push({perm:permutations[index],sign});
}
export function transform(p,i) {
  const {perm,sign}=transformations[i];
  return p.map((_,k)=>sign[k]*p[perm[k]]);
}
const identityPoints=cart.flat();
const identity=transformations.findIndex((_,i)=>cart.flatMap(p=>transform(p,i)).every((v,k)=>v===identityPoints[k]));
const code=points=>points.flat().join(',');
const transformIndex=new Map(transformations.map((_,i)=>[code(cart.map(p=>transform(p,i))),i]));
export const spin=(p,n,theta)=>{
  const c=Math.cos(theta),s=Math.sin(theta),d=dot(p,n)*(1-c);
  return p.map((x,i)=>x*c+n[i]*d+(n[(i+1)%3]*p[(i+2)%3]-n[(i+2)%3]*p[(i+1)%3])*s);
};
const composition=transformations.map((_,from)=>transformations.map((_,by)=>transformIndex.get(code(cart.map(x=>transform(transform(x,from),by))))));
export const moves=[];
for(let axis=0;axis<axisVectors.length;axis++) for(const side of [1,-1]) {
  const n=axisVectors[axis].map(x=>x*side), offset=axis<3?0:shallow;
  const amounts=axis<3 ? [1,-1,2]:[1,-1];
  const center=(axis<3?'XYZ'[axis]:'ABCD'[axis-3])+(side===1?'+':'−');
  const order=axis<3?4:3, pivot=moves.length;
  for(const amount of amounts){
    const theta=amount*2*Math.PI/order;
    const rotation=transformIndex.get(code(cart.map(p=>spin(p,n,theta).map(Math.round))));
    moves.push({n,theta,axis,side,offset,rotation,amount,order, label:center+(amount===1?'':amount===2?' 180°':' ↶'),inverse:pivot+(amount===1?1:amount===2?2:0)});
  }
}
const classify=(support,{n,offset})=>{
  let inside=false,outside=false;
  for(const p of support){
    const d=dot(p,n)-offset;
    if(d>1e-6) outside=true;
    if(d< -1e-6) inside=true;
    if(inside&&outside)return 2;
  }
  return outside?1:0;
};
const signatures = pieces.map(piece=>transformations.map((_,orientation)=>{
  const support=piece.support.map(p=>transform(p,orientation));
  return moves.map(move=>classify(support,move));
}));
const fingerprintIds=new Map();
const type=pieces.map((_,id)=>transformations.map((_,at)=>{
  const key=composition[at].map(by=>signatures[id][by].join('')).join('');
  if(!fingerprintIds.has(key))fingerprintIds.set(key,fingerprintIds.size);
  return fingerprintIds.get(key);
}));
export const home = () => Array(pieces.length).fill(identity);
export const solved=state=>state.every(i=>i===identity);
export const shapeKey=state=>state.map((at,id)=>type[id][at]).sort((a,b)=>a-b).join(',');
export function movingSides(state,move){
  if(!moves[move])throw Error('Unknown Circle Pyramorphix Plus turn.');
  const flags=state.map((at,id)=>signatures[id][at][move]);
  return flags.includes(2) || !flags.includes(1) ? null : flags;
}
export function canTurn(state,move){
  if(!moves[move])return false;
  let any=false;
  for(let i=0;i<state.length;i++){
    const relation=signatures[i][state[i]][move];
    if(relation===2)return false;
    any||=relation===1;
  }
  return any;
}
export function turn(state,move){
  const flags=movingSides(state,move);
  if(!flags)return null;
  const by=moves[move].rotation;
  return state.map((at,id)=>flags[id]?composition[at][by]:at);
}
export function scramble(state,n,random=Math.random){
  const sequence=[];
  while(sequence.length<n){
    const inverse=moves[sequence.at(-1)]?.inverse;
    const legal=moves.map((_,i)=>i).filter(i=>i!==inverse&&canTurn(state,i));
    if(!legal.length)break;
    const move=legal[Math.floor(random()*legal.length)];
    sequence.push(move);
    state=turn(state,move);
  }
  return sequence;
}

// Transport each rigid piece to the local coordinate frame of a representative
// with the same cut signatures up to rotation. This includes all orientations
// that look geometrically symmetric but can still have different stickers.
const groups=new Map();
const frames=type.map(orientations=>{
  const key=orientations.toSorted((a,b)=>a-b).join(',');
  if(!groups.has(key))groups.set(key,groups.size);
  return groups.get(key);
});
const representatives=Array.from(groups.values(),frame=>frames.indexOf(frame));
const alignments=frames.map((frame,id)=>type[representatives[frame]].indexOf(type[id][identity]));
const homeClasses=new Set(frames.map((frame,id)=>frame+':'+type[id][identity]));
const positions=[];
for(const [frame,id] of representatives.entries()) {
  type[id].forEach((signature,orientation)=>{
    if(homeClasses.has(frame+':'+signature))positions.push({frame,id,orientation});
  });
}
const positionIDs=new Map(positions.map(({frame,orientation},i)=>[frame+':'+orientation,i]));
export const homePointers=frames.map((frame,id)=>positionIDs.get(frame+':'+alignments[id]));
export function statePointers(state) {
  return state.map((orientation,id)=>positionIDs.get(frames[id]+':'+composition[alignments[id]][orientation]));
}
export function loopPermutation(sequence) {
  return Uint16Array.from(positions,({frame,id,orientation})=>{
    for(const move of sequence) {
      const relation=signatures[id][orientation][move];
      if(relation===2)throw Error('Closed shape walk would cut a piece.');
      if(relation===1)orientation=composition[orientation][moves[move].rotation];
    }
    const value=positionIDs.get(frame+':'+orientation);
    if(value===undefined)throw Error('Closed shape walk did not return to its initial shape.');
    return value;
  });
}
export const validState=state=>Array.isArray(state)&&state.length===pieces.length&&state.every(i=>Number.isInteger(i)&&i>=0&&i<transformations.length);
