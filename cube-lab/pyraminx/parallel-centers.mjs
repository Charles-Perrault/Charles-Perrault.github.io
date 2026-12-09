// Parallel center commutators.
//
// For axes a != b, a turn B = (b, m, dB) and two disjoint sets of a-axis
// slices X and Z, the commutator [X, B Z B'] only moves center stickers:
// every pair (l in X, k in Z) with l + k + m in {2N+1, 2N+2} contributes one
// independent 3-cycle (in the center orbit with coordinates N-l, N-m, N-k),
// and no other sticker moves. One commutator therefore costs
// 2|X| + 2|Z| + 4 turns but can fix a 3-cycle in many orbits at once.
//
// The layers that can pair form a path (l -- s-l -- l+1 -- s-l-1 ...), so the
// best choice of roles (X / Z / unused, with a direction each) for a fixed
// (a, b, m, dB) is a small dynamic program over that path. A greedy loop picks
// the commutator with the best "stickers fixed - lambda * turns" score.
import { Geometry } from './geometry.mjs';

const modelCache = new Map();

export function buildModel(size, { brute = false } = {}) {
  if (!brute && modelCache.has(size)) return modelCache.get(size);
  const g = new Geometry(size);
  const N = size;
  const groups = [];
  // Closed form (checked against bruteCycle by validate-pair.mjs): with p the
  // sticker on face d at q[a] = N-l, q[b] = N-m, q[c] = N-k, where d is the
  // face whose p is carried by B onto the k-slice, the commutator cycles
  // p -> Y^-1(p) -> X^-1(p) -> p.
  const ids = [0, 0], q = [0, 0, 0, 0];
  const fastCycle = (a, b, m, dB, l, dl, k, dk) => {
    const alpha = N - l, beta = N - m, gamma = N - k;
    const parity = N - 1 - alpha - beta - gamma;
    if (parity < 0 || parity > 1) return null;
    if (alpha === beta && beta === gamma) return null;
    let n = 0, hit = -1;
    for (let d = 0; d < 4; d++) {
      if (d === a || d === b) continue;
      const c = 6 - a - b - d;
      q[0] = q[1] = q[2] = q[3] = 0;
      q[a] = alpha; q[b] = beta; q[c] = gamma;
      const p = ids[n] = g.id(d, q[0], q[1], q[2], q[3]);
      const t = g.map(b, m, dB, p);
      if (hit < 0 && g.face[t] !== a && g.q[4 * t + a] === gamma) hit = p;
      n++;
    }
    if (hit < 0) return null;
    const yi = g.map(b, m, -dB, g.map(a, k, -dk, g.map(b, m, dB, hit)));
    const xi = g.map(a, l, -dl, hit);
    // Start the cycle where the brute-force search would have.
    for (const s of ids) {
      if (s === hit) return [hit, yi, xi];
      if (s === yi) return [yi, xi, hit];
      if (s === xi) return [xi, hit, yi];
    }
    return [hit, yi, xi];
  };
  const bruteCycle = (a, b, m, dB, l, dl, k, dk) => {
    const alpha = N - l, beta = N - m, gamma = N - k;
    const parity = N - 1 - alpha - beta - gamma;
    if (parity < 0 || parity > 1) return null;
    if (alpha === beta && beta === gamma) return null; // face centers belong to the core
    // Allocation-free evaluation of X, Y = B Z B', and the commutator X Y X' Y'.
    const fx = s => g.map(a, l, dl, s), fxi = s => g.map(a, l, -dl, s);
    const fy = s => g.map(b, m, -dB, g.map(a, k, dk, g.map(b, m, dB, s)));
    const fyi = s => g.map(b, m, -dB, g.map(a, k, -dk, g.map(b, m, dB, s)));
    const w = s => fyi(fxi(fy(fx(s))));
    const cand = [0, 0, 0, 0, 0], moved = [0, 0, 0, 0, 0];
    for (let d = 0; d < 4; d++) {
      if (d === a || d === b) continue;
      const c = 6 - a - b - d;
      q[0] = q[1] = q[2] = q[3] = 0;
      q[a] = alpha; q[b] = beta; q[c] = gamma;
      const p = g.id(d, q[0], q[1], q[2], q[3]);
      cand[0] = p; cand[1] = fx(p); cand[2] = fxi(p); cand[3] = fy(p); cand[4] = fyi(p);
      let n = 0;
      for (let i = 0; i < 5; i++) {
        const s = cand[i];
        let dup = false;
        for (let j = 0; j < i; j++) if (cand[j] === s) { dup = true; break; }
        if (!dup && w(s) !== s) moved[n++] = s;
      }
      if (n !== 3) continue;
      const c0 = moved[0], c1 = w(c0), c2 = w(c1);
      const has = s => s === moved[0] || s === moved[1] || s === moved[2];
      if (w(c2) !== c0 || !has(c1) || !has(c2)) continue;
      return [c0, c1, c2];
    }
    return null;
  };
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
    if (a === b) continue;
    for (let m = 2; m < N; m++) for (const dB of [1, -1]) {
      const s0 = 2 * N + 1 - m;
      // Build the pairing graph on layers 2..N-1 and walk its paths.
      const neighbours = new Map();
      for (let u = 2; u < N; u++) for (const sum of [s0, s0 + 1]) {
        const v = sum - u;
        if (v <= u || v >= N || v < 2) continue;
        (neighbours.get(u) ?? neighbours.set(u, []).get(u)).push(v);
        (neighbours.get(v) ?? neighbours.set(v, []).get(v)).push(u);
      }
      const seen = new Set(), paths = [];
      for (const start of neighbours.keys()) {
        if (seen.has(start) || neighbours.get(start).length > 1) continue;
        const path = [start];
        seen.add(start);
        for (let current = start; ;) {
          const next = neighbours.get(current).find(v => !seen.has(v));
          if (next === undefined) break;
          seen.add(next);
          path.push(next);
          current = next;
        }
        if (path.length > 1) paths.push(path);
      }
      for (const path of paths) {
        // cycles[e][orient][dX][dZ] -> 3 positions; orient 0: X = path[e], Z = path[e+1].
        const cycles = new Int32Array((path.length - 1) * 24).fill(-1);
        let usable = false;
        for (let e = 0; e + 1 < path.length; e++) {
          for (let orient = 0; orient < 2; orient++) {
            const l = orient ? path[e + 1] : path[e], k = orient ? path[e] : path[e + 1];
            for (let dx = 0; dx < 2; dx++) for (let dz = 0; dz < 2; dz++) {
              const cycle = (brute ? bruteCycle : fastCycle)(a, b, m, dB, l, dx ? -1 : 1, k, dz ? -1 : 1);
              if (!cycle) continue;
              usable = true;
              cycles.set(cycle, e * 24 + orient * 12 + dx * 6 + dz * 3);
            }
          }
        }
        if (usable) groups.push({ a, b, m, dB, path: Int32Array.from(path), cycles });
      }
    }
  }
  // Reverse index: position -> list of (group, edge).
  const refs = Array.from({ length: g.total }, () => []);
  for (const [gi, group] of groups.entries()) {
    const edges = group.path.length - 1;
    for (let e = 0; e < edges; e++) {
      const touched = new Set();
      for (let j = 0; j < 24; j++) {
        const s = group.cycles[e * 24 + j];
        if (s >= 0) touched.add(s);
      }
      for (const s of touched) refs[s].push(gi, e);
    }
  }
  const model = { g, groups, refs };
  if (!brute) modelCache.set(size, model);
  return model;
}

// Roles: 0 unused, 1 X+, 2 X-, 3 Z+, 4 Z-.
export function solveCentersParallel(puzzle, onMoves = () => {}, options = {}) {
  const { size, state, faceArea } = puzzle;
  const { groups, refs } = buildModel(size);
  const lambdas = options.lambdas ?? [0.8, 0.5, 0.3, 0.15];
  const home = s => (s / faceArea) | 0;
  // gains[group][edge][order][orient][dx][dz] (order 0: [X,Y], 1: inverse)
  const gainOf = (c0, c1, c2, reverse) => {
    const x = state[c0], y = state[c1], z = state[c2];
    const h0 = home(c0), h1 = home(c1), h2 = home(c2);
    const before = (x === h0) + (y === h1) + (z === h2);
    const after = reverse ? (x === h2) + (y === h0) + (z === h1) : (x === h1) + (y === h2) + (z === h0);
    return after - before;
  };
  const gains = groups.map(group => new Int8Array((group.path.length - 1) * 16));
  const refreshEdge = (gi, e) => {
    const { cycles } = groups[gi], out = gains[gi];
    for (let j = 0; j < 8; j++) {
      const base = e * 24 + j * 3;
      const c0 = cycles[base];
      if (c0 < 0) { out[e * 16 + j] = -100; out[e * 16 + 8 + j] = -100; continue; }
      out[e * 16 + j] = gainOf(c0, cycles[base + 1], cycles[base + 2], false);
      out[e * 16 + 8 + j] = gainOf(c0, cycles[base + 1], cycles[base + 2], true);
    }
  };
  for (let gi = 0; gi < groups.length; gi++) for (let e = 0; e + 1 < groups[gi].path.length; e++) refreshEdge(gi, e);

  // Edge weight between roles ru (path[e]) and rv (path[e+1]) for order o.
  const weight = (gi, e, o, ru, rv) => {
    if (!ru || !rv) return 0;
    const uX = ru <= 2, vX = rv <= 2;
    if (uX === vX) return 0;
    const out = gains[gi];
    if (uX) return out[e * 16 + o * 8 + (ru - 1) * 2 + (rv - 3)]; // orient 0, dx, dz
    return out[e * 16 + o * 8 + 4 + (rv - 1) * 2 + (ru - 3)]; // orient 1: X = path[e+1]
  };
  const best = new Float64Array(groups.length);
  const choice = new Array(groups.length);
  let longest = 2;
  for (const group of groups) longest = Math.max(longest, group.path.length);
  const prev = new Float64Array(5), cur = new Float64Array(5);
  const backs = new Uint8Array(longest * 5);
  const evaluate = (gi, lambda) => {
    const { path } = groups[gi];
    const n = path.length, out = gains[gi];
    let top = -Infinity, pick = null;
    for (let o = 0; o < 2; o++) {
      // DP over path vertices.
      prev[0] = 0;
      for (let r = 1; r < 5; r++) prev[r] = -2 * lambda;
      for (let i = 1; i < n; i++) {
        const row = (i - 1) * 16 + o * 8;
        for (let rv = 0; rv < 5; rv++) {
          let bestValue = -Infinity, arg = 0;
          for (let ru = 0; ru < 5; ru++) {
            let w = 0;
            if (ru && rv) {
              const uX = ru <= 2, vX = rv <= 2;
              if (uX !== vX) w = uX ? out[row + (ru - 1) * 2 + (rv - 3)] : out[row + 4 + (rv - 1) * 2 + (ru - 3)];
            }
            const value = prev[ru] + w;
            if (value > bestValue) { bestValue = value; arg = ru; }
          }
          cur[rv] = bestValue - (rv ? 2 * lambda : 0);
          backs[i * 5 + rv] = arg;
        }
        prev.set(cur);
      }
      let arg = 0;
      for (let r = 1; r < 5; r++) if (prev[r] > prev[arg]) arg = r;
      const value = prev[arg] - 4 * lambda;
      if (value > top) {
        const roles = new Uint8Array(n);
        roles[n - 1] = arg;
        for (let i = n - 1; i > 0; i--) roles[i - 1] = backs[i * 5 + roles[i]];
        top = value;
        pick = { o, roles };
      }
    }
    best[gi] = top;
    choice[gi] = pick;
  };

  const all = [];
  let total = 0;
  // Lazy greedy: groups whose gains changed are only re-evaluated when they
  // reach the top of the (stale) ranking, or when nothing positive is left.
  const lazy = options.lazy ?? size > 20;
  const stale = new Uint8Array(groups.length);
  for (const lambda of lambdas) {
    for (let gi = 0; gi < groups.length; gi++) evaluate(gi, lambda);
    stale.fill(0);
    for (;;) {
      let gi = -1, top = 1e-9;
      for (let i = 0; i < groups.length; i++) if (best[i] > top) { top = best[i]; gi = i; }
      if (gi < 0) {
        let any = false;
        for (let i = 0; i < groups.length; i++) if (stale[i]) { stale[i] = 0; evaluate(i, lambda); any = true; }
        if (any) continue;
        break;
      }
      if (stale[gi]) { stale[gi] = 0; evaluate(gi, lambda); continue; }
      const { a, b, m, dB, path } = groups[gi];
      const { o, roles } = choice[gi];
      const X = [], Z = [];
      for (let i = 0; i < path.length; i++) {
        const r = roles[i];
        if (!r) continue;
        const move = { axis: a, layer: path[i], direction: r === 1 || r === 3 ? 1 : -1 };
        (r <= 2 ? X : Z).push(move);
      }
      if (!X.length || !Z.length) { best[gi] = -Infinity; continue; }
      const invert = list => list.map(move => ({ ...move, direction: -move.direction }));
      const B = { axis: b, layer: m, direction: dB }, Bi = { axis: b, layer: m, direction: -dB };
      const Y = [B, ...Z, Bi], Yi = [B, ...invert(Z), Bi];
      const word = o === 0 ? [...X, ...Y, ...invert(X), ...Yi] : [...Y, ...X, ...Yi, ...invert(X)];
      // Positions touched: the cycles of the active edges.
      const touched = new Set();
      for (let e = 0; e + 1 < path.length; e++) {
        const ru = roles[e], rv = roles[e + 1];
        if (!ru || !rv || (ru <= 2) === (rv <= 2)) continue;
        const j = ru <= 2 ? (ru - 1) * 2 + (rv - 3) : 4 + (rv - 1) * 2 + (ru - 3);
        const base = e * 24 + j * 3;
        for (let t = 0; t < 3; t++) touched.add(groups[gi].cycles[base + t]);
      }
      for (const { axis, layer, direction } of word) puzzle.turn(axis, layer, direction);
      all.push(...word);
      total += word.length;
      onMoves(word);
      const dirty = new Set();
      for (const s of touched) {
        const list = refs[s];
        for (let i = 0; i < list.length; i += 2) { refreshEdge(list[i], list[i + 1]); dirty.add(list[i]); }
      }
      for (const d of dirty) {
        if (lazy && d !== gi) stale[d] = 1;
        else evaluate(d, lambda);
      }
    }
  }
  return total;
}
