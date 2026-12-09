// Coordinate model of an N-layer Pyraminx sticker grid. A sticker is
// described by its face and four barycentric coordinates q (q[face] = 0);
// a turn of `axis` at `layer` moves the stickers with q[axis] = size - layer
// (off the axis face) and permutes the other vertices like a rigid rotation.
import { faces, forEachTransfer } from './puzzle.mjs?v=2';

const rotationCache = new Map();

// rotation[axis][dir] maps vertex -> vertex (dir 0: direction 1, dir 1: -1).
function rotations() {
  if (rotationCache.has('r')) return rotationCache.get('r');
  const size = 2, area = 4;
  const result = [0, 1, 2, 3].map(axis => [1, -1].map(direction => {
    const map = [0, 1, 2, 3];
    forEachTransfer(size, axis, 1, direction, (from, to) => {
      map[Math.floor(from / area)] = Math.floor(to / area);
    });
    return map;
  }));
  rotationCache.set('r', result);
  return result;
}

export class Geometry {
  constructor(size) {
    this.size = size;
    const area = this.area = size * size;
    const total = this.total = 4 * area;
    this.face = new Uint8Array(total);
    this.q = new Int32Array(4 * total);
    this.parity = new Uint8Array(total);
    for (let face = 0; face < 4; face++) {
      const corners = faces[face].corners;
      for (let y = 0; y < size; y++) for (let x = 0; x < size - y; x++) for (let parity = 0; parity < 2; parity++) {
        const z = size - 1 - parity - x - y;
        if (z < 0) continue;
        const id = face * area + y * (2 * size - y) + 2 * x + parity;
        this.face[id] = face;
        this.parity[id] = parity;
        this.q[4 * id + corners[0]] = x;
        this.q[4 * id + corners[1]] = y;
        this.q[4 * id + corners[2]] = z;
      }
    }
    this.rot = rotations();
    // jump[(axis * 2 + dir) * 4 + face] -> [new face, source vertex of each
    // corner of the new face] (16 bytes per entry).
    this.jump = new Int8Array(32 * 4);
    for (let axis = 0; axis < 4; axis++) for (let dir = 0; dir < 2; dir++) {
      const r = this.rot[axis][dir], inverse = [0, 0, 0, 0];
      for (let v = 0; v < 4; v++) inverse[r[v]] = v;
      for (let f = 0; f < 4; f++) {
        const base = ((axis * 2 + dir) * 4 + f) * 4, nf = r[f], corners = faces[nf].corners;
        this.jump[base] = nf;
        for (let j = 0; j < 3; j++) this.jump[base + 1 + j] = inverse[corners[j]];
      }
    }
  }

  id(face, q0, q1, q2, q3) {
    const q = [q0, q1, q2, q3], corners = faces[face].corners, size = this.size;
    const x = q[corners[0]], y = q[corners[1]], parity = size - 1 - x - y - q[corners[2]];
    return face * this.area + y * (2 * size - y) + 2 * x + parity;
  }

  // Where the sticker at position s goes after the turn.
  map(axis, layer, direction, s) {
    const f = this.face[s], q = this.q, size = this.size;
    if (f === axis || q[4 * s + axis] !== size - layer) return s;
    const base = ((axis * 2 + (direction > 0 ? 0 : 1)) * 4 + f) * 4, jump = this.jump;
    const x = q[4 * s + jump[base + 1]], y = q[4 * s + jump[base + 2]], z = q[4 * s + jump[base + 3]];
    return jump[base] * this.area + y * (2 * size - y) + 2 * x + (size - 1 - x - y - z);
  }

  // Number of nonzero coordinates (1: tip/axial, 2: wing/edge, 3: center).
  kind(s) {
    let n = 0;
    for (let v = 0; v < 4; v++) n += Number(this.q[4 * s + v] > 0);
    return n;
  }
}
