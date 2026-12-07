import { add, cross, dot, scale } from '../shape-mods/geometry.mjs';

const radius = 1.2, ring = radius * Math.sqrt(8) / 3, base = -radius / 3;
export const duoCorners = [
  [0, radius, 0], [-ring * Math.sqrt(3) / 2, base, ring / 2],
  [ring * Math.sqrt(3) / 2, base, ring / 2], [0, base, -ring],
];
export const duoAxes = duoCorners.map(point => scale(point, 1 / radius));
export const duoCornerName = corner => ['U', 'L', 'R', 'B'][corner];
export const paint = ['#f0d541', '#2682e7', '#22a858', '#e4414e'];
export const rotation = 2 * Math.PI / 3;
export function rotate(point, axis, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return add(add(scale(point, c), scale(cross(axis, point), s)), scale(axis, dot(axis, point) * (1 - c)));
}

const midpoint = (x, y) => scale(add(x,y), .5);
const list = [0,1,2,3];
export const tiles = list.flatMap(face => {
  const corners = list.filter(vertex => vertex !== face);
  const [a,b,c] = corners.map(vertex => duoCorners[vertex]);
  const ab = midpoint(a,b), bc = midpoint(b,c), ca = midpoint(c,a);
  const normal = scale(duoAxes[face], -1);
  return [{face, corner: null, normal, vertices:[ab,bc,ca]},
    ...[[a,ab,ca],[b,bc,ab],[c,ca,bc]].map((vertices, i) => ({face, corner:corners[i], normal, vertices}))];
});
export const home = Uint8Array.from(tiles, ({face}) => face);
export function duoCornerContains(corner, slot) {
  const {face, corner: tileCorner} = tiles[slot];
  // Four fixed-position corner pieces (three stickers each); when one twists,
  // the three triangular centers around it cycle. There are no edge pieces.
  return tileCorner === corner || (tileCorner === null && face !== corner);
}

export const moves = list.flatMap(corner => [-1,1].map(direction => ({corner, direction})));
const actions = moves.map(({corner, direction}) => {
  const axis = duoAxes[corner];
  const permutation = duoCorners.map(point => {
    const result = rotate(point, axis, direction * rotation);
    return duoCorners.findIndex(other => dot(other, result) > radius ** 2 - 1e-8);
  });
  const mapped = tiles.map(({face, corner:vertex}, slot) => {
    if (!duoCornerContains(corner, slot)) return slot;
    return tiles.findIndex(tile => tile.face === permutation[face] && tile.corner === vertex);
  });
  if (new Set(mapped).size !== tiles.length || mapped.some(i => i < 0)) throw new Error('Invalid Pyraminx Duo action.');
  return mapped;
});

export const isSolved = state => state.every((color, i) => color === home[i]);
export function apply(state, {corner, direction}) {
  if (!Number.isInteger(corner) || !duoAxes[corner] || (direction !== -1 && direction !== 1))
    throw new Error('Invalid Pyraminx Duo turn.');
  const moved = state.slice(), map = actions[2 * corner + Number(direction > 0)];
  map.forEach((to, from) => { moved[to] = state[from]; });
  return moved;
}

export class PyraminxDuo {
  constructor() { this.state = home.slice(); }
  get solved() { return isSolved(this.state); }
  get faces() { return tiles.map((tile, slot) => ({...tile, slot, color:paint[this.state[slot]]})); }
  snapshot() { return this.state.slice(); }
  turn(command) { this.state = apply(this.state, command); }
  scramble(random = Math.random, length = 12) {
    const word = [];
    let probe = this.state;
    let previous = -1;
    for (let i = 0; i < length; i++) {
      let corner = Math.floor(random() * (previous < 0 ? 4 : 3));
      if (previous >= 0 && corner >= previous) corner++;
      const command = {corner, direction:random() < .5 ? -1 : 1};
      word.push(command); probe = apply(probe, command); previous = corner;
    }
    // A scramble of a 324-state puzzle can accidentally be solved.
    if (isSolved(probe)) word.push({corner:(previous + 1) % 4, direction:1});
    return word;
  }
}
