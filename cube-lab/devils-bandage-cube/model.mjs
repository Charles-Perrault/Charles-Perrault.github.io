// The CuberGirl's Devil's Bandage Cube, pCubes coordinates x=R, y=U, z=F.
// All five dominoes attach an edge to its own fixed-frame face center.
export const bandages = [
  [[0,-1,0],[1,-1,0]], // D and DR
  [[-1,1,0],[0,1,0]],  // UL and U
  [[0,0,1],[0,1,1]],   // F and UF
  [[0,-1,-1],[0,0,-1]],// DB and B
  [[1,0,0],[1,0,1]],   // R and FR
];
const faces = [['U', 1, 1], ['D', 1, -1], ['R', 0, 1], ['L', 0, -1], ['F', 2, 1], ['B', 2, -1]];
const coordinates = [-1, 0, 1];
const coordinateKey = p => p.join(',');
const on = (axis, side, a, b) => {
  const pos = [0, 0, 0];
  pos[axis] = side;
  pos[(axis + 1) % 3] = a;
  pos[(axis + 2) % 3] = b;
  return pos;
};
export const stickers = faces.flatMap(([face, axis, side]) => coordinates.flatMap(a =>
  coordinates.map(b => ({ position: on(axis, side, a, b), normal: on(axis, side, 0, 0), face }))));
const byPos = new Map();
for (let i = 0; i < stickers.length; i++) {
  const key = coordinateKey(stickers[i].position);
  if (!byPos.has(key)) byPos.set(key, []);
  byPos.get(key).push(i);
}
const positionIds = new Map([...byPos.keys()].map((key, i) => [key, i]));
const stickerCubies = Uint8Array.from(stickers, ({ position }) => positionIds.get(coordinateKey(position)));
const cubieCoords = [...byPos.keys()].map(key => key.split(',').map(Number));
const stickerAt = new Map(stickers.map(({ position, normal }, i) => [`${coordinateKey(position)}|${coordinateKey(normal)}`, i]));
const representatives = bandages.map(group => group.map(pos => byPos.get(coordinateKey(pos))[0]));
export const createState = () => Uint8Array.from(stickers, (_, i) => i);
export const isCanonical = state => state.length === stickers.length && state.every((v, i) => v === i);
const rotate = (v, axis, quarter) => {
  const u = v.slice(), a = (axis + 1) % 3, b = (axis + 2) % 3;
  for (let i = 0; i < (quarter + 4) % 4; i++) [u[a], u[b]] = [-u[b], u[a]];
  return u;
};
const signedLayers=[
  ...faces.map(([face,axis,side])=>[face,axis,side,-side]),
  ['M',0,0,1],['E',1,0,1],['S',2,0,-1],
];
export const moves=signedLayers.flatMap(([face,axis,side,sense])=>[1,-1,2].map(turns=>{
  const label=face+(turns===-1?"'":turns===2?'2':'');
  const quarter=sense*turns;
  const map=Uint8Array.from(stickers,({position,normal},i)=>{
    if(position[axis]!==side)return i;
    return stickerAt.get(`${coordinateKey(rotate(position,axis,quarter))}|${coordinateKey(rotate(normal,axis,quarter))}`);
  });
  return {face,axis,side,turns,quarter,label,map};
}));
export const faceMoves=moves.filter(m=>m.side!==0);
const lookup=new Map(moves.map(m=>[m.label,m]));
export const normalize=move=>lookup.get(typeof move==='string'?move:move?.label);
export const inverseMove=move=>{
  const m=normalize(move);
  return lookup.get(m.face+(m.turns===2?'2':m.turns===1?"'":''));
};
const identity=[[1,0,0],[0,1,0],[0,0,1]], matrices=[identity],seen=new Set([String(identity)]);
const transform=(p,m)=>m[0].map((_,i)=>p.reduce((s,v,j)=>s+v*m[j][i],0));
for(const matrix of matrices)for(let axis=0;axis<3;axis++){
  const rotated=matrix.map(v=>rotate(v,axis,1)),key=String(rotated);
  if(!seen.has(key)){seen.add(key);matrices.push(rotated);}
}
const frames=matrices.map(matrix=>({
  matrix,
  map:Uint8Array.from(stickers,({position,normal})=>stickerAt.get(
    `${coordinateKey(transform(position,matrix))}|${coordinateKey(transform(normal,matrix))}`)),
}));
const centers=stickers.flatMap(({position},i)=>position.filter(Boolean).length===1?[i]:[]);
export const centerFrame=state=>frames.find(({map})=>centers.every(i=>state[map[i]]===i));
export const reframe=(state,frame)=>Uint8Array.from(frame.map,to=>state[to]);
export const isSolved=state=>state.length===stickers.length&&frames.some(({map})=>map.every((to,from)=>state[to]===from));
export function moveInWorld(move,{matrix}){
  const axis=matrix[move.axis].findIndex(Boolean),side=move.side*matrix[move.axis][axis];
  return faceMoves.find(m=>m.axis===axis&&m.side===side&&m.turns===move.turns);
}
export const inversePermutation = permutation => {
  const inverse = permutation.slice();
  permutation.forEach((v, i) => inverse[v] = i);
  return inverse;
};
export const composePermutation = (a, b) => a.map(value => b[value]);

export function bandagePose(forward) {
  return representatives.map(group => group.map(sticker => stickerCubies[forward[sticker]]));
}
export const poseKey = pose => String.fromCharCode(...pose.flat());
export function canTurnPose(pose, { axis, side }) {
  return pose.every(group => group.every(p => (cubieCoords[p][axis]===side)===(cubieCoords[group[0]][axis]===side)));
}
export function canTurn(state, move) {
  const next = normalize(move);
  return Boolean(next && canTurnPose(bandagePose(inversePermutation(state)), next));
}
export function turn(state, move) {
  const next = normalize(move);
  if (!next || !canTurn(state, next)) return false;
  const copy = state.slice();
  next.map.forEach((dst, src) => state[dst] = copy[src]);
  return true;
}
export function legalMoves(state) {
  const pose = bandagePose(inversePermutation(state));
  return moves.filter(move => canTurnPose(pose, move));
}
export function scramble(state, length = 30, random = Math.random) {
  const draft = Uint8Array.from(state), result = [];
  for (let i = 0; i < length; i++) {
    const legal = legalMoves(draft), choices = legal.filter(move => move.face !== result.at(-1)?.face);
    const pool = choices.length ? choices : legal;
    const next = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
    if (!next) break;
    turn(draft, next);
    result.push({ face: next.face, axis: next.axis, side: next.side, turns: next.turns, quarter: next.quarter, label: next.label });
  }
  return result;
}

export function fromState(snapshot) {
  if (!validState(snapshot)) throw RangeError('Invalid Devil’s Bandage Cube sticker state.');
  return Uint8Array.from(snapshot);
}
export function validState(state) {
  if (!(Array.isArray(state) || ArrayBuffer.isView(state)) || state.length !== stickers.length ||
    !Array.from(state).every(v => Number.isInteger(v) && v >= 0 && v < stickers.length) ||
    new Set(state).size !== stickers.length || !centerFrame(state)) return false;
  // Rigid center frame, contiguous physical cubelets, and matching cubie types.
  for (const slots of byPos.values()) {
    if (slots.length === 1) {
      if (stickers[state[slots[0]]].position.filter(Boolean).length !== 1) return false;
    } else {
      const source = stickers[state[slots[0]]].position;
      if (source.filter(Boolean).length !== slots.length || !slots.every(i => stickerCubies[state[i]] === stickerCubies[state[slots[0]]])) return false;
    }
  }
  return true;
}
