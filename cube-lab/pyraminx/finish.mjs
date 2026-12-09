// Finishing passes: solve whatever wing / center orbits the parallel phases
// left, one orbit at a time, with many short seed commutators per orbit.
import { buildModel as centerModel } from './parallel-centers.mjs';
import { buildModel as wingModel } from './parallel-wings.mjs';
import { orbitOf, solveOrbit } from './orbit-solver.mjs';

const orbitCache = new Map();

function orbitIds(g) {
  if (orbitCache.has(g.size)) return orbitCache.get(g.size);
  const ids = new Int32Array(g.total).fill(-1), orbits = [];
  for (let s = 0; s < g.total; s++) {
    if (ids[s] >= 0) continue;
    const orbit = orbitOf(g, s, new Set());
    for (const t of orbit) ids[t] = orbits.length;
    orbits.push(orbit);
  }
  const result = { ids, orbits };
  orbitCache.set(g.size, result);
  return result;
}

const move = (axis, layer, direction) => ({ axis, layer, direction });
const flip = m => ({ ...m, direction: -m.direction });

function unsolvedOrbits(puzzle, g, kindWanted, accept) {
  const { ids, orbits } = orbitIds(g);
  const open = new Set();
  for (let s = 0; s < g.total; s++) {
    if (puzzle.state[s] === Math.floor(s / puzzle.faceArea)) continue;
    if (g.kind(s) !== kindWanted || !accept(s)) continue;
    open.add(ids[s]);
  }
  return { ids, orbits, open };
}

export function finishWings(puzzle, onMoves) {
  const { g, groups } = wingModel(puzzle.size);
  const isWing = s => {
    const q = [0, 1, 2, 3].map(v => g.q[4 * s + v]).filter(v => v > 0);
    return q[0] !== q[1];
  };
  const { ids, orbits, open } = unsolvedOrbits(puzzle, g, 2, isWing);
  if (!open.size) return true;
  const seeds = new Map([...open].map(id => [id, []]));
  for (const { a, vertices, cycles, blocked } of groups) {
    for (let e = 0; e + 1 < vertices.length; e++) {
      if (blocked[e]) continue;
      const [x, m] = vertices[e][0] === a ? [vertices[e], vertices[e + 1]] : [vertices[e + 1], vertices[e]];
      for (let j = 0; j < 4; j++) {
        const base = e * 24 + j * 6;
        const list = seeds.get(ids[cycles[base]]);
        if (!list) continue;
        const X = move(x[0], x[1], j & 2 ? -1 : 1), M = move(m[0], m[1], j & 1 ? -1 : 1);
        const c = [0, 1].map(t => [cycles[base + 3 * t], cycles[base + 3 * t + 1], cycles[base + 3 * t + 2]]);
        list.push({ cycles: c, word: [X, M, flip(X), flip(M)] });
        list.push({ cycles: c.map(([p, q, r]) => [p, r, q]), word: [M, X, flip(M), flip(X)] });
      }
    }
  }
  let ok = true;
  for (const id of open) ok = solveOrbit(puzzle, g, orbits[id], seeds.get(id), onMoves) && ok;
  return ok;
}

export function finishCenters(puzzle, onMoves) {
  const { g, groups } = centerModel(puzzle.size);
  const isCenter = s => {
    const q = [0, 1, 2, 3].map(v => g.q[4 * s + v]).filter(v => v > 0);
    return !(q[0] === q[1] && q[1] === q[2]);
  };
  const { ids, orbits, open } = unsolvedOrbits(puzzle, g, 3, isCenter);
  if (!open.size) return true;
  const seeds = new Map([...open].map(id => [id, []]));
  for (const { a, b, m, dB, path, cycles } of groups) {
    for (let e = 0; e + 1 < path.length; e++) for (let j = 0; j < 8; j++) {
      const base = e * 24 + j * 3;
      if (cycles[base] < 0) continue;
      const list = seeds.get(ids[cycles[base]]);
      if (!list) continue;
      const orient = j >> 2, dx = (j >> 1) & 1, dz = j & 1;
      const X = move(a, orient ? path[e + 1] : path[e], dx ? -1 : 1);
      const Z = move(a, orient ? path[e] : path[e + 1], dz ? -1 : 1);
      const B = move(b, m, dB), Bi = flip(B);
      const c = [cycles[base], cycles[base + 1], cycles[base + 2]];
      list.push({ cycles: [c], word: [X, B, Z, Bi, flip(X), B, flip(Z), Bi] });
      list.push({ cycles: [[c[0], c[2], c[1]]], word: [B, Z, Bi, X, B, flip(Z), Bi, flip(X)] });
    }
  }
  let ok = true;
  for (const id of open) ok = solveOrbit(puzzle, g, orbits[id], seeds.get(id), onMoves) && ok;
  return ok;
}
