// Per-orbit 3-cycle solver used to finish what the parallel phases leave.
//
// Seeds are short commutators that 3-cycle pieces of one orbit (one or more
// sticker-level 3-cycles, e.g. two for a wing piece cycle). A breadth-first
// search over conjugating setups maps every seed to the 3-cycles it can reach,
// recording the cheapest word for each. A greedy loop then applies the cycle
// with the best "stickers fixed per turn", judging stickers by color only (so
// twin pieces and repeated center colors are used to our advantage).

export function orbitOf(g, start, seen) {
  const size = g.size, orbit = [start];
  seen.add(start);
  for (let i = 0; i < orbit.length; i++) {
    const s = orbit[i];
    for (let axis = 0; axis < 4; axis++) {
      const value = g.q[4 * s + axis];
      if (!value || g.face[s] === axis) continue;
      const layer = size - value;
      if (layer < 1) continue;
      for (const direction of [1, -1]) {
        const t = g.map(axis, layer, direction, s);
        if (!seen.has(t)) { seen.add(t); orbit.push(t); }
      }
    }
  }
  return orbit;
}

export function solveOrbit(puzzle, g, startOrbit, seeds, onMoves, maxNodes = 20000) {
  const { state, faceArea } = puzzle;
  // Seeds may also move stickers of companion orbits (the second sticker of a
  // wing piece); work on the union of all orbits they touch.
  const orbit = startOrbit.slice(), member = new Set(orbit);
  for (const seed of seeds) for (const cycle of seed.cycles) for (const s of cycle) {
    if (!member.has(s)) orbit.push(...orbitOf(g, s, member));
  }
  const n = orbit.length;
  const col = new Int32Array(n), hm = new Int32Array(n);
  for (let i = 0; i < n; i++) hm[i] = (orbit[i] / faceArea) | 0;
  const read = () => { for (let i = 0; i < n; i++) col[i] = state[orbit[i]]; };
  const solved = () => { for (let i = 0; i < n; i++) if (col[i] !== hm[i]) return false; return true; };
  read();
  if (solved() || !seeds.length) return solved();
  const index = new Map(orbit.map((s, i) => [s, i]));
  const width = seeds[0].cycles.length * 3;
  const transitions = [];
  const layers = new Set();
  for (const s of orbit) for (let axis = 0; axis < 4; axis++) {
    const value = g.q[4 * s + axis];
    if (value && g.face[s] !== axis && g.size - value >= 1) layers.add(axis * 1048576 + g.size - value);
  }
  for (const key of layers) for (const direction of [1, -1]) {
    transitions.push({ axis: Math.floor(key / 1048576), layer: key % 1048576, direction });
  }
  const T = transitions.length;
  // table[t * n + i]: local index the sticker at orbit[i] comes from... i.e.
  // conjugating by setup move t (applied first) moves positions by its inverse.
  const table = new Int32Array(T * n);
  for (let t = 0; t < T; t++) {
    const { axis, layer, direction } = transitions[t];
    for (let i = 0; i < n; i++) table[t * n + i] = index.get(g.map(axis, layer, -direction, orbit[i]));
  }
  const cap = Math.min(maxNodes, n * n * n);
  const cyc = new Int32Array(cap * width), seedOf = new Int32Array(cap), parent = new Int32Array(cap);
  const moveOf = new Int32Array(cap), depth = new Int32Array(cap);
  const seen = new Uint8Array(n * n * n);
  let count = 0;
  for (let si = 0; si < seeds.length && count < cap; si++) {
    const seed = seeds[si];
    if (seed.cycles.length * 3 !== width) continue;
    const flat = seed.cycles.flat().map(s => index.get(s));
    if (flat.some(v => v === undefined)) continue;
    const key = (flat[0] * n + flat[1]) * n + flat[2];
    if (seen[key]) continue;
    seen[key] = 1;
    cyc.set(flat, count * width);
    seedOf[count] = si; parent[count] = -1; moveOf[count] = -1; depth[count] = 0;
    count++;
  }
  for (let start = 0, end = count; start < end && count < cap; start = end, end = count) {
    for (let node = start; node < end && count < cap; node++) {
      const base = node * width;
      for (let t = 0; t < T && count < cap; t++) {
        const row = t * n;
        const k0 = table[row + cyc[base]], k1 = table[row + cyc[base + 1]], k2 = table[row + cyc[base + 2]];
        const key = (k0 * n + k1) * n + k2;
        if (seen[key]) continue;
        seen[key] = 1;
        const out = count * width;
        for (let j = 0; j < width; j++) cyc[out + j] = table[row + cyc[base + j]];
        seedOf[count] = seedOf[node]; parent[count] = node; moveOf[count] = t; depth[count] = depth[node] + 1;
        count++;
      }
    }
  }
  const pieces = width / 3;
  for (let guard = 0; guard < 4 * n && !solved(); guard++) {
    let best = -1, price = 0;
    for (let node = 0; node < count; node++) {
      // Judge whole pieces: the k-th entries of all cycles form one piece.
      const base = node * width;
      let gain = 0;
      for (let k = 0; k < 3; k++) {
        const from = (k + 2) % 3;
        let before = 1, after = 1;
        for (let c = base; c < base + width; c += 3) {
          const h = hm[cyc[c + k]];
          if (col[cyc[c + k]] !== h) before = 0;
          if (col[cyc[c + from]] !== h) after = 0;
        }
        gain += after - before;
      }
      if (gain <= 0) continue;
      const ratio = gain * pieces / (seeds[seedOf[node]].word.length + 2 * depth[node]);
      if (ratio > price) { price = ratio; best = node; }
    }
    if (best < 0) break;
    const setup = [];
    for (let node = best; moveOf[node] >= 0; node = parent[node]) setup.push(transitions[moveOf[node]]);
    const inverse = setup.slice().reverse().map(move => ({ ...move, direction: -move.direction }));
    const word = [...setup, ...seeds[seedOf[best]].word, ...inverse];
    for (const { axis, layer, direction } of word) puzzle.turn(axis, layer, direction);
    onMoves(word.map(move => ({ ...move })));
    read();
  }
  return solved();
}
