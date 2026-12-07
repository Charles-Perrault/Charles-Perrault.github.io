/**
 * The six-color Dino Cube is a corner-turning cube with 12 edge pieces,
 * no visible rotating centers, and no independent edge flips.
 * See https://www.jaapsch.net/puzzles/dinocube.htm and the original
 * six-color museum photos in TwistyDino6Color.pdf.
 */
const signs = [-1, 1];
const axes = [0, 1, 2];
const freezeVectors = vectors => Object.freeze(vectors.map(Object.freeze));
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const cross = ([x,y,z], [a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];

export const dinoCorners = freezeVectors(signs.flatMap(x => signs.flatMap(y => signs.map(z => [x,y,z]))));
export const dinoSlots = freezeVectors(axes.flatMap(zero => signs.flatMap(a => signs.map(b => {
  const slot = [0,0,0];
  slot[(zero+1)%3] = a;
  slot[(zero+2)%3] = b;
  return slot;
}))));
const byCoord = new Map(dinoSlots.map((p, i) => [String(p),i]));
const normals = freezeVectors(axes.flatMap(axis => signs.map(sign => axes.map(i => i===axis?sign:0))));
export const dinoColors = Object.freeze(['#ff8b38','#e74b50','#f6d64d','#f8f6ee','#477ed5','#37ab70']);

export function dinoCornerName(corner) {
  const [x,y,z] = dinoCorners[corner];
  return (y>0?'U':'D') + (x>0?'R':'L') + (z>0?'F':'B');
}

export function dinoCornerContains(corner, slot) {
  return Boolean(dinoCorners[corner] && dinoSlots[slot]?.every((n,i) => n===0 || n===dinoCorners[corner][i]));
}

// Conjugate (x,y,z)->(z,x,y) by the corner's signs. An odd reflection
// reverses handedness, so include its determinant in the cyclic direction.
export function rotateDinoVector(vector, corner, direction) {
  const s = dinoCorners[corner];
  const forwards = direction * s[0] * s[1] * s[2] === 1;
  return axes.map(i => {
    const j = (i + (forwards?2:1)) % 3;
    return s[i] * s[j] * vector[j] || 0;
  });
}

export const dinoMoves = Object.freeze(dinoCorners.flatMap((_,corner) =>
  signs.map(direction=>Object.freeze({corner,direction}))));
const moveId = ({corner,direction}) => 2*corner+Number(direction===1);
export const dinoDestinations = Object.freeze(dinoMoves.map(({corner,direction}) =>
  Object.freeze(dinoSlots.map((slot,i)=>dinoCornerContains(corner,i)
    ? byCoord.get(String(rotateDinoVector(slot,corner,direction))) : i))));

export const dinoFaces = Object.freeze(dinoSlots.flatMap((position,slot) => {
  const along = position.indexOf(0);
  const edge = signs.map(s => position.map((x,i)=> i===along?s:x));
  const colorFaces = normals.map((normal,i)=>({normal,i})).filter(({normal})=>dot(position,normal)===1);
  return colorFaces.map(({normal,i})=>{
    const vertices = [edge[0],edge[1],normal];
    if(dot(cross(sub(vertices[1],vertices[0]),sub(vertices[2],vertices[0])),normal)<0) vertices.reverse();
    return Object.freeze({slot,normal,face:i,vertices:freezeVectors(vertices)});
  });
}));

// The signed motions have two sticker orbits, each with exactly one
// sticker on every edge slot. That orbit is the invariant which fixes
// a piece's visible orientation from the edge permutation alone.
const stickerAt = new Map(dinoFaces.map(({slot,normal},i)=>[slot+':'+normal,i]));
const stickerOrbit = Array(24).fill(-1);
const homeColors = Array.from({length:12},()=>[]);
let orbitCount=0;
for (const start of dinoFaces.keys()) {
  if(stickerOrbit[start]>=0) continue;
  const group = orbitCount++, queue=[start];
  const visitedSlots = new Set();
  stickerOrbit[start]=group;
  for (const i of queue) {
    const {slot,normal,face}=dinoFaces[i];
    if(visitedSlots.has(slot)) throw Error('Dino edge unexpectedly has a flip.');
    visitedSlots.add(slot);
    homeColors[slot][group]=face;
    for (const [turn, {corner,direction}] of dinoMoves.entries()) {
      if (!dinoCornerContains(corner,slot)) continue;
      const moved=stickerAt.get(dinoDestinations[turn][slot]+':'+rotateDinoVector(normal,corner,direction));
      if(moved===undefined) throw Error('Dino turn left its exterior geometry.');
      if(stickerOrbit[moved]>=0) continue;
      stickerOrbit[moved]=group;
      queue.push(moved);
    }
  }
  if(queue.length!==12) throw Error('Dino sticker orbit does not cover the cube.');
}
if(orbitCount!==2) throw Error('Dino cube must have two distinct sticker orbits.');

const home = Object.freeze(dinoSlots.map((_,i)=>i));
export function isEvenDinoPermutation(p) {
  if (!(Array.isArray(p)||p instanceof Uint8Array) || p.length!==12 ||
      !Array.from(p).every(n => Number.isInteger(n) && n>=0 && n<12) || new Set(p).size!==12) return false;
  let parity=0;
  for(let i=0;i<12;i++) for(let j=0;j<i;j++) if(p[j]>p[i]) parity^=1;
  return parity===0;
}

export class DinoCube {
  constructor(permutation=home) {
    if(!isEvenDinoPermutation(permutation)) throw RangeError('Dino Cube needs an even permutation of its twelve edges.');
    this.permutation=Array.from(permutation);
  }
  snapshot() { return {permutation:this.permutation.slice()}; }
  get canonical() { return this.permutation.every((piece,slot)=>piece===slot); }
  get solved() {
    const seen=Array(6).fill(-1);
    return dinoFaces.every(({slot,face},i)=>{
      const ink=homeColors[this.permutation[slot]][stickerOrbit[i]];
      if(seen[face]<0) seen[face]=ink;
      return seen[face]===ink;
    });
  }
  get faces() {
    return dinoFaces.map((face,i)=>({...face,color:dinoColors[homeColors[this.permutation[face.slot]][stickerOrbit[i]]]}));
  }
  turn(move) {
    if(!Number.isInteger(move?.corner) || !dinoCorners[move.corner] || !signs.includes(move.direction)) return false;
    const next=this.permutation.slice();
    dinoDestinations[moveId(move)].forEach((dest,slot)=>{next[dest]=this.permutation[slot];});
    this.permutation=next;
    return true;
  }
  scramble(random=Math.random,length=24) {
    if(!Number.isSafeInteger(length)||length<0) throw RangeError('Enter a nonnegative whole scramble length.');
    const plan=[];
    while(plan.length<length){
      const previous=plan.at(-1)?.corner;
      let corner=Math.floor(random()*(previous===undefined?8:7));
      if(previous!==undefined && corner>=previous) corner++;
      plan.push({corner,direction:random()<.5?-1:1});
    }
    return plan;
  }
}
