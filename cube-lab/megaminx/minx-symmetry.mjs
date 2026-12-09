import { add, cross, dot, faces, rotate, scale, step, unit } from './puzzle.mjs';

const epsilon = 1e-6;
const bin = (point, normal) => `${normal},${Math.round(point[0] * 1e7)},${Math.round(point[1] * 1e7)},${Math.round(point[2] * 1e7)}`;
const reflect = (v, m) => add(v, scale(m, -2 * dot(v, m)));
const faceIndex = v => faces.findIndex(candidate => dot(candidate, v) > 1 - epsilon);

// The 120 symmetries of the dodecahedron as relabelings of faces and stickers.
// A turn (face f, layer l, direction d) maps to (faceMap[f], l, flip ? -d : d),
// and the permutation of a transformed word is perm ∘ P ∘ perm⁻¹.
export function minxSymmetries(puzzle, { reflections = true } = {}) {
  const lookup = (point, face) => {
    const id = puzzle.byPoint.get(bin(point, face));
    if (id === undefined) throw new Error('Symmetry lookup failed');
    return id;
  };
  const generator = map => {
    const faceMap = Int8Array.from(faces, normal => faceIndex(map(normal)));
    if ([...faceMap].some(face => face < 0)) return null;
    const perm = Int32Array.from(puzzle.stickers, tile => lookup(map(tile.point), faceMap[tile.face]));
    return { faceMap, perm };
  };
  const gens = [
    { ...generator(v => rotate(v, faces[0], -step)), flip: false },
    { ...generator(v => rotate(v, faces[1], -step)), flip: false },
  ];
  if (reflections) {
    for (let j = 1; j < 12; j++) {
      const m = unit(cross(faces[0], faces[j]));
      const mirror = generator(v => reflect(v, m));
      if (mirror) { gens.push({ ...mirror, flip: true }); break; }
    }
  }
  const identity = { faceMap: Int8Array.from(faces, (_, i) => i), perm: Int32Array.from(puzzle.stickers, (_, i) => i), flip: false };
  const seen = new Map([[identity.faceMap.join(','), identity]]);
  const list = [identity];
  for (let i = 0; i < list.length; i++) {
    const g = list[i];
    for (const h of gens) {
      // h after g
      const faceMap = Int8Array.from(g.faceMap, f => h.faceMap[f]);
      const key = faceMap.join(',') + (g.flip !== h.flip ? 'm' : '');
      if (seen.has(key)) continue;
      const perm = Int32Array.from(g.perm, id => h.perm[id]);
      const element = { faceMap, perm, flip: g.flip !== h.flip };
      seen.set(key, element);
      list.push(element);
    }
  }
  return list;
}

export function transformWord(word, symmetry, depth) {
  return word.map(turn => {
    const slice = turn >> 1, face = Math.floor(slice / depth), layer = slice % depth;
    return (symmetry.faceMap[face] * depth + layer) * 2 + ((turn & 1) ^ Number(symmetry.flip));
  });
}
