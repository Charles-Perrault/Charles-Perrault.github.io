// Jing is the rounded Halpern–Meier tetrahedron, not the ordinary Pyraminx
// with its independent tips: https://www.jaapsch.net/puzzles/pyraminx.htm
export const axes = ['U', 'L', 'R', 'B'];
export const colors = ['#efc346', '#418dcd', '#dd494f', '#30ab63'];
const inv = 1 / Math.sqrt(3);
export const vertices = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map(v => v.map(n => n * inv));
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const add = (a, b) => a.map((v, i) => v + b[i]);
export const sub = (a, b) => a.map((v, i) => v - b[i]);
export const scale = (v, t) => v.map(n => n * t);
export function rotate(point, normal, angle) {
  return add(add(scale(point, Math.cos(angle)), scale(cross(normal, point), Math.sin(angle))),
    scale(normal, dot(normal, point) * (1 - Math.cos(angle))));
}

function clip(polygon, n, sense) {
  const out = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const p = sense * dot(a, n), q = sense * dot(b, n);
    const inside = p >= -1e-9, nextInside = q >= -1e-9;
    if (inside) out.push(a);
    if (inside !== nextInside) out.push(add(a, scale(sub(b, a), p / (p - q))));
  }
  // Avoid duplicate cut-intersection points and zero-area triangles.
  return out.filter((p, i) => dot(sub(p, out[(i + 1) % out.length]), sub(p, out[(i + 1) % out.length])) > 1e-16);
}
const ids = Array.from(vertices, (_, i) => i);
const stickerAt = new Map();
export const stickers = ids.flatMap(face => {
  const corners = ids.filter(i => i !== face), normal = scale(vertices[face], -1);
  const triangle = corners.map(i => vertices[i]);
  if (dot(cross(sub(triangle[1], triangle[0]), sub(triangle[2], triangle[0])), normal) < 0) {
    [triangle[1], triangle[2]] = [triangle[2], triangle[1]];
  }
  return Array.from({ length: 7 }, (_, j) => {
    const flags = j + 1;
    const piece = corners.reduce((mask, axis, i) => mask | ((flags >> i & 1) << axis), 0);
    const polygon = corners.reduce((p, axis) => clip(p, vertices[axis], piece >> axis & 1 ? 1 : -1), triangle);
    if (polygon.length < 3) throw new Error('Degenerate Jing sticker geometry.');
    return { face, piece, normal, polygon };
  });
});
const pieceSlots = new Map();
stickers.forEach(({ face, piece }, slot) => {
  stickerAt.set(face * 16 + piece, slot);
  if (!pieceSlots.has(piece)) pieceSlots.set(piece, []);
  pieceSlots.get(piece).push(slot);
});
export const cornerSlots = ids.map(axis => pieceSlots.get(1 << axis));
export const edgeSlots = [3, 5, 6, 9, 10, 12].map(mask => pieceSlots.get(mask));
export const centerSlots = ids.map(face => stickerAt.get(face * 16 + (15 ^ (1 << face))));
export const createState = () => Uint8Array.from(stickers, (_, i) => i);
export const isSolved = state => state.length === stickers.length && state.every((v, i) => v === i);
export const moves = ids.flatMap(axis => [1, -1].map(direction => {
  const angle = -direction * 2 * Math.PI / 3;
  const nextVertex = vertices.map(vertex => {
    const point = rotate(vertex, vertices[axis], angle);
    return vertices.findIndex(candidate => dot(point, candidate) > 1 - 1e-8);
  });
  const map = createState();
  stickers.forEach(({ face, piece }, from) => {
    if (!(piece & 1 << axis)) return;
    const next = nextVertex.reduce((mask, to, index) => mask | ((piece >> index & 1) << to), 0);
    map[stickerAt.get(nextVertex[face] * 16 + next)] = from;
  });
  return { axis, direction, map };
}));
export function turn(state, { axis, direction }) {
  if (!Number.isInteger(axis) || axis < 0 || axis >= 4 || (direction !== 1 && direction !== -1)) return false;
  const prev = state.slice();
  moves[2 * axis + Number(direction < 0)].map.forEach((source, i) => state[i] = prev[source]);
  return true;
}
export function* scramble(random = Math.random, length = 20) {
  let previous = -1;
  for (let i = 0; i < length; i++) {
    let axis = Math.floor(random() * (previous < 0 ? 4 : 3));
    if (previous >= 0 && axis >= previous) axis++;
    yield { axis, direction: random() < .5 ? 1 : -1 };
    previous = axis;
  }
}
