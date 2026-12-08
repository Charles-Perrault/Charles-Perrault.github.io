import solids from '../more-puzzles/solids.mjs';
import { add, dot, rotate, scale } from '../fto/renderer.mjs';

const eps = 1e-8;
const sub = (a, b) => add(a, scale(b, -1));
const unit = p => scale(p, 1 / Math.hypot(...p));
const mean = p => scale(p.reduce(add), 1 / p.length);
export const axes = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(unit);
export const turnAngle = 2 * Math.PI / 3;

function clip(polygon, normal, sign) {
  const result = [];
  for (const [i, a] of polygon.entries()) {
    const b = polygon[(i + 1) % polygon.length];
    const x = sign * dot(a, normal), y = sign * dot(b, normal);
    if (x >= -eps) result.push(a);
    if ((x > eps && y < -eps) || (x < -eps && y > eps)) result.push(add(a, scale(sub(b, a), x / (x - y))));
  }
  return result;
}

const rad = Math.sqrt(3);
const mask = point => axes.reduce((bits, normal, axis) => bits | (Number(dot(point, normal) > 0) << axis), 0);
export const stickers = solids.dodecahedron.flatMap(([normal, , surface], face) => {
  let polys = [surface.map(p => scale(p, 1 / rad))];
  for (const axis of axes) polys = polys.flatMap(poly => {
    if (poly.every(p => dot(p, axis) >= -eps) || poly.every(p => dot(p, axis) <= eps)) return [poly];
    return [clip(poly, axis, 1), clip(poly, axis, -1)];
  });
  return polys.map(polygon => {
    const center = mean(polygon);
    return { face, normal, polygon, center, mask: mask(center) };
  });
});
const byMask = Map.groupBy(stickers.keys(), id => stickers[id].mask);
export const pieces = [...byMask.values()];
export const corners = pieces.filter(piece => piece.length === 3).flat();
export const centers = pieces.filter(piece => piece.length === 4).flat();
export const home = Uint8Array.from(stickers, sticker => sticker.face);
export const moves = axes.flatMap((normal, axis) => [1, -1].map(direction => ({
  axis, direction,
  pull: Uint8Array.from(stickers, ({ center, mask: bits }, id) => {
    if (!(bits & (1 << axis))) return id;
    const point = rotate(center, normal, -direction * turnAngle);
    const found = stickers.findIndex(other => Math.hypot(...sub(other.center, point)) < eps);
    if (found < 0) throw new Error('Invalid dodecahedral turn geometry');
    return found;
  }),
})));
export function apply(state, axis, direction) {
  return moves[2 * axis + Number(direction < 0)].pull.map(i => state[i]);
}
export function isSolved(state) {
  return home.every((color, i) => state[i] === color);
}
export function scramble(length = 24, random = Math.random) {
  const sequence = [];
  let prior = -1;
  for (let i = 0; i < length; i++) {
    let axis = Math.floor(random() * (prior < 0 ? 4 : 3));
    if (prior >= 0 && axis >= prior) axis++;
    sequence.push({ axis, direction: random() < .5 ? -1 : 1 });
    prior = axis;
  }
  return sequence;
}
