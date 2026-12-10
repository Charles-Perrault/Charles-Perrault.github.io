// Reduction solver for split Square-N puzzles (orders 2..maxReductionOrder).
//
// Every generated Square order refines the Square-1 geometry: each Square-1
// corner is cut into `c` adjacent wedges and each edge into `e` wedges, and the
// slot count is k * 12. Once the wedges of every Square-1 piece sit together
// the position is a scaled Square-1 position, which the two-phase sq12phase
// search finishes in about a dozen slashes. A Square-1 slash never cuts inside
// such a block, so a block's internal wedge order is preserved; if any block
// is internally out of order at the end (the analogue of big-cube parity), a
// caller-provided home-shape finisher (the existing cycle solver) fixes it.
//
// Phase A ("grouping") is a bounded beam search over (turn, slash) steps. Its
// score counts adjacent same-block wedge boundaries, with a bonus when the
// order is already correct (forward in the home ring, mirrored in the other
// ring). Everything is time-bounded; callers keep their old solver as a
// fallback when this returns null.
import { Square1, readRing } from './puzzle.mjs?v=6';
import { solveSquare1 } from './solver.mjs?v=2';

export const maxReductionOrder = 7;
const cache = new Map();
export { geometry as reductionGeometry };

function geometry(order) {
  if (cache.has(order)) return cache.get(order);
  const home = new Square1(order === 2, 3, order);
  const slots = home.slots, half = slots / 2, k = slots / 12;
  if (!Number.isInteger(k) || home.ringCount !== 2) return null;
  const count = home.pieces.length;
  const fwd = new Int16Array(count).fill(-1), rev = new Int16Array(count).fill(-1);
  const homeRing = new Uint8Array(count), block = new Uint8Array(count);
  let joins = 0;
  home.rings.forEach((ring, layer) => {
    const runs = readRing(ring);
    const perQuarter = runs.length / 4;
    // Each quarter is `c` corner wedges then `e` edge wedges; the corner part is
    // two thirds of the quarter's width.
    for (let s = 0; s < 4; s++) {
      const quarter = runs.slice(s * perQuarter, (s + 1) * perQuarter);
      let width = 0;
      const blocks = [[], []];
      for (const run of quarter) {
        blocks[width < slots / 6 ? 0 : 1].push(run.id);
        width += run.width;
      }
      blocks.forEach((ids, type) => {
        ids.forEach((id, j) => {
          homeRing[id] = layer;
          block[id] = layer * 8 + 2 * s + type;
          if (j + 1 < ids.length) { fwd[id] = ids[j + 1]; rev[ids[j + 1]] = id; joins++; }
        });
      });
    }
  });
  const result = { home, slots, half, k, count, fwd, rev, homeRing, block, joins, width: home.pieces.map(piece => piece.width) };
  cache.set(order, result);
  return result;
}

// Value of a boundary a|b in ring `layer`: 2 for a correctly ordered join,
// 1 for two wedges of the same block in the wrong order, else 0.
function value(g, layer, a, b) {
  if (a === b || g.block[a] !== g.block[b]) return 0;
  return (g.homeRing[a] === layer ? g.fwd[a] : g.rev[a]) === b ? 2 : 1;
}

function measure(g, node) {
  const S = g.slots;
  let strict = 0, loose = 0;
  for (const [layer, ring] of [[0, node.top], [1, node.bottom]]) {
    for (let i = 0; i < S; i++) {
      const v = value(g, layer, ring[i], ring[i + 1 === S ? 0 : i + 1]);
      if (v) { loose++; if (v === 2) strict++; }
    }
  }
  node.strict = strict;
  node.loose = loose;
  node.score = strict + loose;
}

function cuts(g, ring) {
  const S = g.slots, h = g.half, out = [];
  for (let i = 0; i < h; i++) {
    const p = (i + S - 1) % S;
    if (ring[p] !== ring[i] && ring[i + h - 1] !== ring[i + h]) out.push(i, i + h);
  }
  return out;
}

function canonicalKey(ring) {
  const n = ring.length;
  let best = -1;
  for (let i = 0; i < n; i++) {
    if (ring[(i + n - 1) % n] === ring[i]) continue;
    if (best < 0 || ring[i] < ring[best]) best = i;
  }
  if (best < 0) best = 0;
  let key = '';
  for (let i = 0; i < n; i++) key += String.fromCharCode(ring[(i + best) % n] + 48);
  return key;
}

function reduced(g, ring) {
  // Rotate so that every k-slot cell holds one block, then read 12 classic cells.
  const S = g.slots, k = g.k;
  for (let r = 0; r < k; r++) {
    let ok = true;
    for (let u = 0; u < 12 && ok; u++) {
      const base = (u * k + r) % S;
      const id = g.block[ring[base]];
      for (let j = 1; j < k; j++) if (g.block[ring[(base + j) % S]] !== id) { ok = false; break; }
    }
    if (ok) return { shift: r, cells: Array.from({ length: 12 }, (_, u) => g.block[ring[(u * k + r) % S]]) };
  }
  return null;
}

const shortest = (steps, slots) => {
  const limit = slots / 2 - 1;
  return ((steps + limit) % slots + slots) % slots - limit;
};

// Score change of (turn so position it/ib starts each ring, then slash),
// computed from the four cut boundaries only: wedges inside a moved half keep
// their relation because a slash mirrors the half into the mirrored ring.
function gain(g, node, it, ib) {
  const S = g.slots, h = g.half, T = node.top, B = node.bottom;
  const t0 = T[it], th1 = T[(it + h - 1) % S], th = T[(it + h) % S], tm = T[(it + S - 1) % S];
  const b0 = B[ib], bh1 = B[(ib + h - 1) % S], bh = B[(ib + h) % S], bm = B[(ib + S - 1) % S];
  return value(g, 0, b0, th) + value(g, 0, tm, bh1) + value(g, 1, t0, bh) + value(g, 1, bm, th1)
    - value(g, 0, tm, t0) - value(g, 0, th1, th) - value(g, 1, bm, b0) - value(g, 1, bh1, bh);
}

function gainLoose(g, node, it, ib) {
  const S = g.slots, h = g.half, T = node.top, B = node.bottom;
  const t0 = T[it], th1 = T[(it + h - 1) % S], th = T[(it + h) % S], tm = T[(it + S - 1) % S];
  const b0 = B[ib], bh1 = B[(ib + h - 1) % S], bh = B[(ib + h) % S], bm = B[(ib + S - 1) % S];
  const v = (layer, a, b) => value(g, layer, a, b) ? 1 : 0;
  return v(0, b0, th) + v(0, tm, bh1) + v(1, t0, bh) + v(1, bm, th1)
    - v(0, tm, t0) - v(0, th1, th) - v(1, bm, b0) - v(1, bh1, bh);
}

function child(g, node, it, ib, Arr) {
  const S = g.slots, h = g.half, nt = new Arr(S), nb = new Arr(S);
  for (let j = 0; j < h; j++) {
    nt[j] = node.bottom[(h - 1 - j + ib) % S];
    nb[j] = node.top[(h - 1 - j + it) % S];
  }
  for (let j = h; j < S; j++) { nt[j] = node.top[(j + it) % S]; nb[j] = node.bottom[(j + ib) % S]; }
  return { top: nt, bottom: nb, flipped: !node.flipped, path: node, step: [it, ib] };
}

function bestGain(g, node) {
  const ct = cuts(g, node.top), cb = cuts(g, node.bottom);
  let best = -16;
  for (const it of ct) for (const ib of cb) { const v = gain(g, node, it, ib); if (v > best) best = v; }
  return best;
}

function merge(moves, S) {
  const merged = [];
  for (const move of moves) {
    const last = merged.at(-1);
    if (move.slash) {
      if (last?.slash) merged.pop(); else merged.push({ slash: true });
    } else if (last && !last.slash) {
      last.top = shortest(last.top + move.top, S);
      last.bottom = shortest(last.bottom + move.bottom, S);
      if (!last.top && !last.bottom) merged.pop();
    } else {
      const turn = { top: shortest(move.top, S), bottom: shortest(move.bottom, S) };
      if (turn.top || turn.bottom) merged.push(turn);
    }
  }
  return merged;
}

const slashCount = moves => moves.reduce((sum, move) => sum + Number(Boolean(move.slash)), 0);

export function parseWord(text) {
  return Array.from(text.matchAll(/\/|\((-?\d+),(-?\d+)\)/g), m => m[0] === '/' ? { slash: true } : { top: Number(m[1]), bottom: Number(m[2]) });
}
export const formatWord = moves => moves.map(m => m.slash ? '/' : `(${m.top},${m.bottom})`).join('');

// Pure block-order words: each entry permutes the wedges of the block of the
// given ring/type at quarter 0 of a home-shape position and nothing else.
const plans = new Map();
function blockPlans(order, entries) {
  if (plans.has(order)) return plans.get(order);
  const g = geometry(order);
  const byKind = new Map();
  for (const entry of entries) {
    const kind = entry.layer * 2 + entry.type;
    if (!byKind.has(kind)) byKind.set(kind, []);
    byKind.get(kind).push({ sigma: entry.sigma, word: parseWord(entry.word) });
  }
  // Cheapest generator sequence reaching every internal order (Dijkstra over S_m).
  const table = new Map();
  for (const [kind, gens] of byKind) {
    const m = gens[0].sigma.length, id = Array.from({ length: m }, (_, i) => i);
    const best = new Map([[id.join(), { cost: 0, seq: [] }]]);
    const queue = [id];
    while (queue.length) {
      queue.sort((a, b) => best.get(a.join()).cost - best.get(b.join()).cost);
      const tau = queue.shift(), here = best.get(tau.join());
      for (const gen of gens) {
        const next = tau.map((_, i) => tau[gen.sigma[i]]);
        const cost = here.cost + slashCount(gen.word);
        const key = next.join();
        if (!best.has(key) || best.get(key).cost > cost) { best.set(key, { cost, seq: [...here.seq, gen] }); queue.push(next); }
      }
    }
    table.set(kind, best);
  }
  const result = { g, table };
  plans.set(order, result);
  return result;
}

// Returns moves fixing a home-shape position whose blocks are all home, or null.
export function fixBlocks(order, state, entries) {
  if (!entries?.length) return null;
  const { g, table } = blockPlans(order, entries);
  const S = g.slots, q = S / 4;
  const puzzle = Object.assign(new Square1(order === 2, 3, order), { top: state.top.slice(), bottom: state.bottom.slice(), flipped: state.flipped });
  const moves = [];
  for (let layer = 0; layer < 2; layer++) for (let quarter = 0; quarter < 4; quarter++) for (let type = 0; type < 2; type++) {
    const home = g.home.rings[layer];
    const ids = [], slots = [];
    home.forEach((id, slot) => {
      if (g.block[id] !== layer * 8 + 2 * quarter + type) return;
      if (!ids.includes(id)) ids.push(id);
      slots.push(slot);
    });
    const ring = puzzle.rings[layer], seen = [];
    for (const slot of slots) if (seen.at(-1) !== ring[slot]) seen.push(ring[slot]);
    if (seen.length !== ids.length || seen.some(id => !ids.includes(id))) return null;
    const tau = seen.map(id => ids.indexOf(id));
    if (tau.every((v, i) => v === i)) continue;
    // We need generators whose composition maps tau to identity: tau∘σ1∘σ2… = id.
    const best = table.get(layer * 2 + type);
    if (!best) return null;
    const inverse = Array(tau.length);
    tau.forEach((v, i) => { inverse[v] = i; });
    const plan = best.get(inverse.join());
    if (!plan) return null;
    // Conjugating by a quarter turn moves a quarter-0 word to `quarter`.
    const turn = steps => layer === 0 ? { top: -steps, bottom: 0 } : { top: 0, bottom: steps };
    for (const gen of plan.seq) {
      const word = [turn(quarter * q), ...gen.word, turn(-quarter * q)];
      for (const move of word) if (!(move.slash ? puzzle.slash() : puzzle.turn(move.top, move.bottom))) return null;
      moves.push(...word);
    }
  }
  return puzzle.solved ? merge(moves, S) : null;
}

// finisher(state, deadline) -> flat move list solving a home-shape position
// whose blocks are home but internally permuted (or throws).
export function solveByReduction({ top, bottom, flipped }, order, {
  milliseconds = 1500, beam = 120, report = () => {}, finisher = null, parityCost = 14, extraDepth = 8, residual = false,
  library = null, restartAfter = 4,
} = {}) {
  if (!Number.isInteger(order) || order < 2 || order > maxReductionOrder) return null;
  if (library?.length && !finisher) {
    finisher = state => {
      const moves = fixBlocks(order, state, library);
      if (!moves) throw new Error('No block word');
      return moves;
    };
  }
  const g = geometry(order);
  if (!g) return null;
  const S = g.slots, J = g.joins, loose = Boolean(finisher || residual);
  const started = performance.now(), deadline = started + milliseconds;
  const Arr = g.count < 256 ? Uint8Array : Uint16Array;
  const keyOf = node => canonicalKey(node.top) + '|' + canonicalKey(node.bottom) + (node.flipped ? 1 : 0);
  const start = { top: Arr.from(top), bottom: Arr.from(bottom), flipped, path: null, step: null, depth: 0 };
  measure(g, start);
  const seen = new Set([keyOf(start)]);
  const goals = [];
  const goalKeys = new Set();
  const goalTest = node => {
    if (node.loose !== J) return false;
    if (!finisher && !residual && node.strict !== J) return false;
    const a = reduced(g, node.top), b = reduced(g, node.bottom);
    if (!a || !b) return false;
    const key = node.key ?? keyOf(node);
    if (goalKeys.has(key)) return false;
    goalKeys.add(key);
    goals.push({ node, a, b, estimate: node.depth + parityCost * (J - node.strict) });
    return true;
  };
  goalTest(start);
  report('Grouping split wedges');
  const stop = {};
  function finishDfs(node, d) {
    if (performance.now() > deadline) throw stop;
    const ct = cuts(g, node.top), cb = cuts(g, node.bottom);
    for (const it of ct) for (const ib of cb) {
      if (loose) {
        if (node.loose + gainLoose(g, node, it, ib) + 4 * (d - 1) < J) continue;
      } else if (node.score + gain(g, node, it, ib) + 8 * (d - 1) < 2 * J) continue;
      const next = child(g, node, it, ib, Arr);
      next.depth = node.depth + 1;
      measure(g, next);
      if (d === 1 ? goalTest(next) : finishDfs(next, d - 1)) return true;
    }
    return false;
  }
  const target = loose ? J : 2 * J;
  // Deterministic noise for restarts: a stalled beam restarts with jittered
  // ranks, which usually finds a different family of positions.
  let seed = 0x9e3779b9;
  const random = () => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0; return (seed >>> 0) / 4294967296; };
  try {
  for (let attempt = 0; attempt < 40 && !goals.length && performance.now() < deadline; attempt++) {
    let layer = [start], bestScore = start.score, stalled = 0, firstGoalDepth = goals.length ? 0 : -1;
    if (attempt) { seen.clear(); seen.add(keyOf(start)); }
    for (let depth = 0; depth < 60; depth++) {
      if (firstGoalDepth < 0 && stalled >= restartAfter) break;
      if (firstGoalDepth >= 0 && (depth - firstGoalDepth >= extraDepth || goals.some(goal => goal.node.strict === J))) break;
      if (performance.now() > deadline) break;
      const missing = target - Math.min(target, loose ? layer[0].loose : layer[0].score);
      if (firstGoalDepth < 0 && stalled >= 1 && missing <= 8) {
        for (const [d, roots] of [[1, 60], [2, 24], [3, 6]]) {
          if (missing > 8 * d) continue;
          for (const root of layer.slice(0, roots)) if (finishDfs(root, d)) break;
          if (goals.length || stalled < 2 * d) break;
        }
        if (goals.length) { firstGoalDepth = depth; continue; }
      }
      const options = [];
      for (const node of layer) {
        const ct = cuts(g, node.top), cb = cuts(g, node.bottom);
        for (const it of ct) for (const ib of cb) {
          options.push({ node, it, ib, score: node.score + gain(g, node, it, ib), cost: (it ? 1 : 0) + (ib ? 1 : 0) });
        }
      }
      options.sort((x, y) => y.score - x.score || x.cost - y.cost);
      const pool = [], local = new Set();
      for (const option of options) {
        if (pool.length >= beam * 3) break;
        const next = child(g, option.node, option.it, option.ib, Arr);
        const key = keyOf(next);
        if (seen.has(key) || local.has(key)) continue;
        local.add(key);
        next.key = key;
        next.depth = option.node.depth + 1;
        measure(g, next);
        pool.push(next);
      }
      if (performance.now() > deadline) break;
      // One-step lookahead breaks ties between equally scored positions.
      for (const next of pool) next.rank = next.score + 0.5 * Math.max(0, bestGain(g, next)) + (attempt ? 2.5 * random() : 0);
      pool.sort((x, y) => y.rank - x.rank);
      layer = pool.slice(0, beam);
      if (!layer.length) break;
      for (const node of layer) { seen.add(node.key); if (goalTest(node) && firstGoalDepth < 0) firstGoalDepth = depth + 1; }
      if (layer[0].score > bestScore) { bestScore = layer[0].score; stalled = 0; } else stalled++;
    }
  }
  } catch (error) {
    if (error !== stop) throw error;
  }
  if (!goals.length) return null;

  goals.sort((x, y) => x.estimate - y.estimate);
  let best = null;
  for (const goal of goals.slice(0, 4)) {
    if (best && performance.now() > deadline) break;
    if (best && goal.node.depth + 6 >= best.slashes) continue;
    const moves = [];
    for (let node = goal.node; node.path; node = node.path) {
      const [it, ib] = node.step;
      moves.push({ slash: true });
      moves.push({ top: shortest(-it, S), bottom: shortest(ib, S) });
    }
    moves.reverse();
    // Align the reduced cells with the slice, then solve the scaled Square-1.
    moves.push({ top: shortest(-goal.a.shift, S), bottom: shortest(goal.b.shift, S) });
    let stages;
    try {
      stages = solveSquare1({ top: goal.a.cells, bottom: goal.b.cells, flipped: goal.node.flipped }, () => {},
        { improveMs: 30, deadline: Math.max(deadline, performance.now() + 200) });
    } catch { continue; }
    for (const { moves: list } of stages) for (const move of list) {
      moves.push(move.slash ? { slash: true } : { top: move.top * g.k, bottom: move.bottom * g.k });
    }
    let merged = merge(moves, S);
    const check = Object.assign(new Square1(order === 2, 3, order), { top: Array.from(top), bottom: Array.from(bottom), flipped });
    let legal = true;
    for (const move of merged) if (!(move.slash ? check.slash() : check.turn(move.top, move.bottom))) { legal = false; break; }
    if (!legal) continue;
    if (!check.solved && residual) {
      const slashes = slashCount(merged);
      if (!best || slashes < best.slashes) best = { moves: merged, slashes, residual: { top: check.top.slice(), bottom: check.bottom.slice(), flipped: check.flipped } };
      continue;
    }
    if (!check.solved) {
      if (!finisher) continue;
      let rest;
      try {
        report('Fixing split wedge order');
        rest = finisher({ top: check.top.slice(), bottom: check.bottom.slice(), flipped: check.flipped });
      } catch { continue; }
      for (const move of rest) if (!(move.slash ? check.slash() : check.turn(move.top, move.bottom))) { legal = false; break; }
      if (!legal || !check.solved) continue;
      merged = merge([...merged, ...rest], S);
    }
    const slashes = slashCount(merged);
    if (!best || slashes < best.slashes || (slashes === best.slashes && merged.length < best.moves.length)) best = { moves: merged, slashes };
  }
  return best ? (residual ? best : best.moves) : null;
}
