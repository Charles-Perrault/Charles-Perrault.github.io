import { faceCoordinates, solvedColors } from '../cube.mjs';

export const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
export const normals = faceCoordinates.map(f => f.normal);
export const faceOf = normal => normals.findIndex(n => dot(n, normal) === 1);
export function rotate(vector, axis, angle) {
  const result = [...vector], i = (axis + 1) % 3, j = (axis + 2) % 3;
  const c = Math.cos(angle), s = Math.sin(angle);
  result[i] = vector[i]*c - vector[j]*s;
  result[j] = vector[i]*s + vector[j]*c;
  return result;
}
const quarter = (vector, axis) => rotate(vector, axis, Math.PI/2).map(Math.round);

// Only corners/edges and their 48 visible stickers exist. The three tunnels
// meet at the origin; no center or core geometry or color is persisted.
export const cells = [];
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
  const cell = [x, y, z];
  if (cell.filter(Boolean).length >= 2) cells.push(cell);
}
export const stickers = [];
const stickerAt = new Map();
const key = (face, cell) => face + ':' + cell.join(',');
for (const [face, {normal, row, col}] of faceCoordinates.entries()) {
  for (const [r,c] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
    const cell = normal.map((n,i) => n + r*row[i] + c*col[i]);
    stickerAt.set(key(face, cell), stickers.length);
    stickers.push({face,cell});
  }
}
export function colorAt(state, face, cell) { return state[stickerAt.get(key(face, cell))]; }
export const home = Object.freeze(stickers.map(({face}) => solvedColors[face]));

const quarterPermutations = [0,1,2].map(axis => [0,1,2].map(layer =>
  stickers.map(({face,cell}, index) => cell[axis] + 1 !== layer ? index :
    stickerAt.get(key(faceOf(quarter(normals[face],axis)),quarter(cell,axis))))));

const initialFrame = Object.freeze([...solvedColors]);
const frames = [initialFrame];
for (const frame of frames) for (const axis of [0,1,2]) {
  const next = [];
  for (const [face,color] of frame.entries()) next[faceOf(quarter(normals[face],axis))] = color;
  if (!frames.some(f => f.every((v,i) => v === next[i]))) frames.push(Object.freeze(next));
}
export const colorFrames = Object.freeze(frames);

export const inverseMove = move => ({ ...move, turns: -move.turns });
export function legalMove({axis,layer,endLayer = layer,turns}) {
  return Number.isInteger(axis) && axis >= 0 && axis < 3 &&
    Number.isInteger(layer) && layer >= 0 && Number.isInteger(endLayer) && endLayer >= layer && endLayer <= 2 &&
    [-2,-1,1,2].includes(turns);
}
export function applyMove(state, move) {
  if (!legalMove(move)) throw new RangeError('Invalid Void Cube layer turn.');
  const {axis,layer,endLayer = layer,turns} = move;
  let next = state.slice();
  for (let n = (turns + 4) % 4; n > 0; n--) {
    const before = next;
    next = before.slice();
    for (const [i, {cell}] of stickers.entries()) if (cell[axis] + 1 >= layer && cell[axis] + 1 <= endLayer) {
      next[quarterPermutations[axis][cell[axis] + 1][i]] = before[i];
    }
  }
  return next;
}

export function isSolved(state) {
  return colorFrames.some(frame => stickers.every(({face},i) => state[i] === frame[face]));
}

export function scrambleMoves(random = Math.random, count = 25) {
  const moves = [];
  for (let i = 0; i < count; i++) {
    const axes = [0,1,2].filter(axis => axis !== moves.at(-1)?.axis);
    moves.push({
      axis: axes[Math.floor(random()*axes.length)],
      layer: Math.floor(random()*3),
      turns: [-1,1,2][Math.floor(random()*3)],
    });
  }
  return moves;
}
