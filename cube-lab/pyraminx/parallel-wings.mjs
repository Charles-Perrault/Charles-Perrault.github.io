// Parallel wing commutators.
//
// For axes a != b and slice sets X (axis a) and M (axis b), the commutator
// [X, M] moves wing pieces only through the pairs (l in X, m in M) with
// l + m in {N+1, N+2}: each such pair 3-cycles three wing pieces of one orbit,
// independently of the others. Pairs with a larger sum only disturb ordinary
// center stickers, which are solved afterwards anyway. Pairs that would touch
// the core (middle edges with l = m, or a face center when 3l = 2N+1+p) are
// never activated together. The usable pairs form a zigzag path
// a:l -- b:N+1-l -- a:l+1 -- b:N-l ..., so a DP picks roles (+, -, unused)
// for every layer that maximises "wing stickers fixed - lambda * turns".
import { Geometry } from './geometry.mjs';

const modelCache = new Map();

export function buildModel(size) {
  if (modelCache.has(size)) return modelCache.get(size);
  const N = size, g = new Geometry(size);
  const run = (word, s) => { for (const [a, l, d] of word) s = g.map(a, l, d, s); return s; };
  const isWing = s => {
    if (g.kind(s) !== 2) return false;
    const q = [0, 1, 2, 3].map(v => g.q[4 * s + v]).filter(v => v > 0);
    return q[0] !== q[1];
  };
  // Face-center layer: pair (a:f, b:f) would touch a face center.
  const forbidden = [];
  for (let f = 2; f < N; f++) if (3 * f === 2 * N + 1 || 3 * f === 2 * N + 2) forbidden.push(f);
  const groups = [];
  for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
    // Path vertices: [axis, layer]. Start from the a-layer with the largest
    // layer whose partner set is smallest: a:N-1 -- b:2 -- a:N-2 -- b:3 ...
    // Edges: a:l -- b:m when l + m in {N+1, N+2}.
    // b:2 -- a:N-1 -- b:3 -- a:N-2 -- ... -- b:N-1 -- a:2
    const vertices = [];
    for (let i = 0; 2 + i < N; i++) {
      vertices.push([b, 2 + i]);
      vertices.push([a, N - 1 - i]);
    }
    const edges = vertices.length - 1;
    // cycles[e][dU][dV] for order [U-axis-a ..]: 6 stickers as 2 x 3-cycles.
    const cycles = new Int32Array(Math.max(0, edges) * 24).fill(-1);
    const blocked = new Uint8Array(Math.max(0, edges));
    for (let e = 0; e < edges; e++) {
      const [ua, ul] = vertices[e], [va, vl] = vertices[e + 1];
      const sum = ul + vl;
      if (sum !== N + 1 && sum !== N + 2) { blocked[e] = 1; continue; }
      if (ul === vl) { blocked[e] = 1; continue; }
      const [la, ll] = ua === a ? [ua, ul] : [va, vl];
      const [mb, ml] = ua === a ? [va, vl] : [ua, ul];
      for (let dx = 0; dx < 2; dx++) for (let dm = 0; dm < 2; dm++) {
        const X = [la, ll, dx ? -1 : 1], M = [mb, ml, dm ? -1 : 1];
        const word = [X, M, [la, ll, -X[2]], [mb, ml, -M[2]]];
        const pq = [N - ll, N - ml];
        const found = [];
        for (let face = 0; face < 4; face++) {
          if (face === la || face === mb) continue;
          const q = [0, 0, 0, 0];
          q[la] = pq[0]; q[mb] = pq[1];
          if (q[la] + q[mb] > N - 1 || q[la] + q[mb] < N - 2) continue;
          const p = g.id(face, q[0], q[1], q[2], q[3]);
          const c0 = run([[la, ll, -X[2]]], p), c2 = run([[mb, ml, -M[2]]], p);
          // cycle X^-1(p) -> p -> M^-1(p)
          if (run(word, c0) !== p || run(word, p) !== c2 || run(word, c2) !== c0) continue;
          if (!isWing(c0) || !isWing(p) || !isWing(c2)) continue;
          found.push(c0, p, c2);
        }
        if (found.length !== 6) { blocked[e] = 1; continue; }
        cycles.set(found, e * 24 + (dx * 2 + dm) * 6);
      }
    }
    // Vertex roles: X (axis a) or M (axis b) follow from the vertex axis.
    groups.push({ a, b, vertices, cycles, blocked });
  }
  void forbidden;
  const refs = Array.from({ length: g.total }, () => []);
  for (const [gi, group] of groups.entries()) {
    for (let e = 0; e + 1 < group.vertices.length; e++) {
      if (group.blocked[e]) continue;
      const touched = new Set();
      for (let j = 0; j < 24; j++) if (group.cycles[e * 24 + j] >= 0) touched.add(group.cycles[e * 24 + j]);
      for (const s of touched) refs[s].push(gi, e);
    }
  }
  const model = { g, groups, refs, forbidden };
  modelCache.set(size, model);
  return model;
}

// Greedy: repeatedly apply the best (optionally conjugated) parallel wing
// commutator. A conjugating setup S (one slice turn) is tried only once the
// unconjugated candidates are exhausted at the current lambda.
export function solveWingsParallel(puzzle, onMoves = () => {}, options = {}) {
  const { size, state, faceArea } = puzzle;
  const { g, groups, forbidden } = buildModel(size);
  const lambdas = options.lambdas ?? [1.2, 0.8, 0.5, 0.3, 0.2];
  const setupBelow = options.setupBelow ?? -1;
  const home = s => (s / faceArea) | 0;
  const setups = [];
  for (let axis = 0; axis < 4; axis++) for (let layer = 2; layer < size; layer++) {
    for (const direction of [1, -1]) setups.push({ axis, layer, direction });
  }
  const buffers = groups.map(group => new Int8Array(Math.max(0, group.vertices.length - 1) * 8));
  const fill = (group, out, setup) => {
    const { cycles, blocked } = group;
    const edges = group.vertices.length - 1;
    const map = setup ? s => g.map(setup.axis, setup.layer, -setup.direction, s) : null;
    for (let e = 0; e < edges; e++) for (let j = 0; j < 4; j++) {
      if (blocked[e]) { out[e * 8 + j] = out[e * 8 + 4 + j] = -100; continue; }
      let forward = 0, backward = 0;
      for (let t = 0; t < 2; t++) {
        const base = e * 24 + j * 6 + t * 3;
        let c0 = cycles[base], c1 = cycles[base + 1], c2 = cycles[base + 2];
        if (map) { c0 = map(c0); c1 = map(c1); c2 = map(c2); }
        const x = state[c0], y = state[c1], z = state[c2];
        const h0 = home(c0), h1 = home(c1), h2 = home(c2);
        const before = (x === h0) + (y === h1) + (z === h2);
        forward += (x === h1) + (y === h2) + (z === h0) - before;
        backward += (x === h2) + (y === h0) + (z === h1) - before;
      }
      out[e * 8 + j] = forward;
      out[e * 8 + 4 + j] = backward;
    }
  };
  const evaluate = (group, out, lambda) => {
    const { vertices, a, blocked } = group;
    const n = vertices.length;
    let top = -Infinity, pick = null;
    const masks = forbidden.length ? [0, 1] : [-1];
    const backs = new Uint8Array(n * 3);
    for (const mask of masks) for (let o = 0; o < 2; o++) {
      // A mask disables either the a-side or the b-side copy of the
      // face-center layer, so that pair is never active.
      const disabled = i => mask >= 0 && forbidden.includes(vertices[i][1]) && (mask === 0) === (vertices[i][0] === a);
      let p0 = 0, p1 = disabled(0) ? -Infinity : -2 * lambda, p2 = p1;
      for (let i = 1; i < n; i++) {
        const off = disabled(i);
        const uIsA = vertices[i - 1][0] === a;
        const base = (i - 1) * 8 + o * 4;
        const isBlocked = blocked[i - 1];
        const prev = [p0, p1, p2], cur = [0, 0, 0];
        for (let rv = 0; rv < 3; rv++) {
          if (rv && off) { cur[rv] = -Infinity; continue; }
          let bestValue = -Infinity, arg = 0;
          for (let ru = 0; ru < 3; ru++) {
            let w = 0;
            if (ru && rv) {
              if (isBlocked) w = -1e9;
              else w = uIsA ? out[base + (ru - 1) * 2 + rv - 1] : out[base + (rv - 1) * 2 + ru - 1];
            }
            const value = prev[ru] + w;
            if (value > bestValue) { bestValue = value; arg = ru; }
          }
          cur[rv] = bestValue - (rv ? 2 * lambda : 0);
          backs[i * 3 + rv] = arg;
        }
        [p0, p1, p2] = cur;
      }
      const last = [p0, p1, p2];
      let arg = 0;
      for (let r = 1; r < 3; r++) if (last[r] > last[arg]) arg = r;
      if (last[arg] > top) {
        const roles = new Uint8Array(n);
        roles[n - 1] = arg;
        for (let i = n - 1; i > 0; i--) roles[i - 1] = backs[i * 3 + roles[i]];
        top = last[arg];
        pick = { o, roles };
      }
    }
    return { value: top, pick };
  };

  let total = 0;
  const invert = list => list.map(move => ({ ...move, direction: -move.direction }));
  for (const lambda of lambdas) {
    for (;;) {
      let found = null, top = 1e-9;
      for (const [gi, group] of groups.entries()) {
        fill(group, buffers[gi], null);
        const { value, pick } = evaluate(group, buffers[gi], lambda);
        if (value > top) { top = value; found = { group, pick, setup: null }; }
      }
      if (!found && lambda <= setupBelow) {
        for (const setup of setups) for (const [gi, group] of groups.entries()) {
          fill(group, buffers[gi], setup);
          const { value, pick } = evaluate(group, buffers[gi], lambda);
          if (value - 2 * lambda > top) { top = value - 2 * lambda; found = { group, pick, setup }; }
        }
      }
      if (!found) break;
      const { group: { a, vertices }, pick: { o, roles }, setup } = found;
      const X = [], M = [];
      for (let i = 0; i < vertices.length; i++) {
        if (!roles[i]) continue;
        const [axis, layer] = vertices[i];
        (axis === a ? X : M).push({ axis, layer, direction: roles[i] === 1 ? 1 : -1 });
      }
      if (!X.length || !M.length) break;
      let word = o === 0 ? [...X, ...M, ...invert(X), ...invert(M)] : [...M, ...X, ...invert(M), ...invert(X)];
      if (setup) word = [setup, ...word, ...invert([setup])];
      for (const { axis, layer, direction } of word) puzzle.turn(axis, layer, direction);
      total += word.length;
      onMoves(word);
    }
  }
  return total;
}
