// Commutator planner for high-order FTO positions.
//
// The upstream constructive solver fixes each piece orbit with one fixed seed
// commutator (usually 10 turns) conjugated by a breadth-first setup. This
// planner keeps the same piece model and core search, but:
//  * collects every 4-turn commutator [a, b] that 3-cycles some orbit and
//    orders the orbits so that a commutator may also disturb orbits that are
//    solved later (only one orbit per coupled group needs a longer, pure
//    commutator, generated on demand);
//  * runs a multi-source shortest-path search over 3-cycle positions, so each
//    cycle uses the cheapest (seed + setup) pair instead of one fixed seed;
//  * chooses cycles greedily by pieces solved per turn, counting turns after
//    cancellation with the plan so far and crediting pieces the same cycle
//    happens to solve in orbits that are still to come;
//  * merges and cancels adjacent turns on the same or parallel axes.
import { commutator, geometry, coreWord, independentCoreGroups } from './constructive-solver.mjs?v=shorter-1';

const at = (map, id) => map.get(id) ?? id;
const reverse = word => word.slice().reverse().map(v => v ^ 1);
const INF = 0x3fffffff;
// Orbits whose shortest seed is longer than this get nested seeds first.
const SHORT_SEED = 10;
// Smallest pair commutators kept per orbit as the base of nested seeds (fewer
// above size 12, where the number of orbits makes nesting the cold-start cost).
const NEST_PAIRS = 24, NEST_PAIRS_LARGE = 8;
// Candidate cycles re-scored per step, and the weight of pieces solved in
// later orbits relative to pieces solved in the current orbit.
const CANDIDATES = 12, BONUS = 0.5;

// Turns on parallel axes (axis and 7 - axis) with layers ≤ size / 2 act on
// disjoint slabs and commute, so a run of them collapses to one net amount per
// slice. Cancelling a whole run lets the surrounding runs merge in turn.
class TurnStack {
  constructor(familyOf) { this.familyOf = familyOf; this.blocks = []; this.length = 0; }
  static push(blocks, familyOf, id) {
    const move = id >> 1, family = familyOf[move];
    let top = blocks.at(-1), delta = 0;
    if (!top || top.family !== family) blocks.push(top = { family, amounts: new Map() });
    const previous = top.amounts.get(move) ?? 0, amount = (previous + (id & 1 ? 2 : 1)) % 3;
    if (amount) top.amounts.set(move, amount); else top.amounts.delete(move);
    delta += Boolean(amount) - Boolean(previous);
    if (!top.amounts.size) blocks.pop();
    return delta;
  }
  push(word) { for (const id of word) this.length += TurnStack.push(this.blocks, this.familyOf, id); }
  // Length change if `word` were appended, without changing the stack.
  cost(word) {
    const depth = Math.min(this.blocks.length, word.length);
    const tail = this.blocks.slice(this.blocks.length - depth).map(b => ({ family: b.family, amounts: new Map(b.amounts) }));
    let delta = 0;
    for (const id of word) delta += TurnStack.push(tail, this.familyOf, id);
    return delta;
  }
  moves(model) {
    const result = [];
    for (const { amounts } of this.blocks) {
      for (const move of [...amounts.keys()].sort((a, b) => a - b)) {
        result.push({ ...model.moves[2 * move], direction: amounts.get(move) === 1 ? 1 : -1 });
      }
    }
    return result;
  }
}

export function simplifyMoves(moves) {
  const ids = new Map(), familyOf = [];
  const stack = new TurnStack(familyOf);
  const table = [];
  for (const move of moves) {
    const key = move.axis * 4096 + move.layer;
    if (!ids.has(key)) { ids.set(key, familyOf.length); familyOf.push(Math.min(move.axis, 7 - move.axis)); table.push({ axis: move.axis, layer: move.layer, direction: 1 }, null); }
    stack.push([2 * ids.get(key) + (move.direction > 0 ? 0 : 1)]);
  }
  return stack.moves({ moves: table });
}

function seedLibrary(model, onSeed) {
  const { pieces, pieceOf, orbitOf, orbits } = model;
  const local = new Int32Array(pieces.length);
  for (const orbit of orbits) orbit.pieces.forEach((piece, i) => { local[piece] = i; });
  const seen = orbits.map(() => new Map());
  function add(orbit, triple, word, deps, map) {
    const [a, b, c] = triple;
    // Rotations describe the same cycle; store one canonical rotation.
    const t = a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b];
    const code = (local[t[0]] * 64 + local[t[1]]) * 64 + local[t[2]];
    let list = seen[orbit].get(code);
    if (!list) seen[orbit].set(code, list = []);
    for (const other of list) {
      if (other.deps.length === deps.length && other.deps.every((d, i) => d === deps[i]) && other.word.length <= word.length) return;
    }
    const seed = { orbit, triple: t, word, deps, map };
    list.push(seed);
    onSeed(seed);
  }
  // Returns the non-core orbits touched and records every orbit that the
  // permutation 3-cycles as a seed (none when a core piece moves).
  function record(perm, word) {
    const { forward } = perm;
    const affected = new Map();
    let core = false;
    for (const sticker of forward.keys()) {
      const piece = pieceOf[sticker], id = orbitOf[piece];
      if (orbits[id].core) { core = true; continue; }
      let set = affected.get(id);
      if (!set) affected.set(id, set = new Set());
      set.add(piece);
    }
    const seeded = [];
    if (core) return { touched: [...affected.keys()], seeded };
    for (const [id, changed] of affected) {
      if (changed.size !== 3) continue;
      const destination = piece => pieceOf[at(forward, pieces[piece][0])];
      const [a] = changed, b = destination(a), c = destination(b);
      if (a === b || a === c || b === c || destination(c) !== a) continue;
      let twisted = false;
      for (const piece of changed) for (const s of pieces[piece]) {
        if (at(forward, at(forward, at(forward, s))) !== s) twisted = true;
      }
      if (twisted) continue;
      const deps = [...affected.keys()].filter(other => other !== id).sort((x, y) => x - y);
      add(id, [a, b, c], word, deps, forward);
      add(id, [a, c, b], reverse(word), deps, perm.backward);
      seeded.push(id);
    }
    return { touched: [...affected.keys()], seeded };
  }
  // Powers of a commutator can isolate its 3-cycles when the other affected
  // pieces move in cycles of a different length (needed on odd orders, where
  // some orbits are always disturbed together).
  function examine(perm, word) {
    const found = record(perm, word);
    const seenSticker = new Set(), cycles = [];
    for (const start of perm.forward.keys()) {
      if (seenSticker.has(start)) continue;
      const cycle = [];
      let sticker = start;
      do { cycle.push(sticker); seenSticker.add(sticker); sticker = perm.forward.get(sticker); } while (sticker !== start);
      cycles.push(cycle);
    }
    if (cycles.every(cycle => cycle.length === cycles[0].length)) return found;
    for (const repeat of [2, 3, 4, 5, 6, 8, 9, 10, 12]) {
      if (!cycles.some(cycle => repeat % cycle.length === 0)) continue;
      const forward = new Map(), backward = new Map();
      for (const cycle of cycles) {
        if (repeat % cycle.length === 0) continue;
        cycle.forEach((sticker, i) => {
          const to = cycle[(i + repeat) % cycle.length];
          forward.set(sticker, to);
          backward.set(to, sticker);
        });
      }
      if (forward.size) record({ forward, backward }, Array.from({ length: repeat }, () => word).flat());
    }
    return found;
  }
  return { examine };
}

// Orders the orbits from last to first. An orbit can be solved before the
// orbits already placed (which are solved later) when one of its seeds only
// disturbs those. Each step places the orbit with the shortest, most plentiful
// available seeds; unmet-dependency counters keep this linear in the seeds.
class Scheduler {
  constructor(orbits) {
    this.pending = new Set();
    orbits.forEach((orbit, id) => { if (!orbit.core) this.pending.add(id); });
    this.placed = new Uint8Array(orbits.length);
    this.waiting = orbits.map(() => []);
    this.length = new Int32Array(orbits.length).fill(INF);
    this.count = new Int32Array(orbits.length);
    this.ready = new Int32Array(orbits.length);
    this.seeds = orbits.map(() => []);
    this.order = [];
  }
  available(id, size) {
    this.ready[id]++;
    if (size < this.length[id]) { this.length[id] = size; this.count[id] = 1; }
    else if (size === this.length[id]) this.count[id]++;
  }
  add(seed) {
    const { orbit: id, deps } = seed;
    if (!this.pending.has(id)) return;
    this.seeds[id].push(seed);
    const unmet = deps.filter(other => !this.placed[other]);
    if (!unmet.length) { this.available(id, seed.word.length); return; }
    const entry = { id, size: seed.word.length, unmet: unmet.length };
    for (const other of unmet) this.waiting[other].push(entry);
  }
  // Places orbits until none has an acceptable seed. Returns true when done.
  run(limit) {
    while (this.pending.size) {
      let best = -1;
      for (const id of this.pending) {
        if (this.length[id] > limit || this.length[id] === INF) continue;
        if (best < 0 || this.length[id] < this.length[best] ||
            (this.length[id] === this.length[best] && this.count[id] > this.count[best])) best = id;
      }
      if (best < 0) return false;
      this.pending.delete(best);
      this.placed[best] = 1;
      this.order.push(best);
      for (const entry of this.waiting[best]) {
        if (!--entry.unmet && this.pending.has(entry.id)) this.available(entry.id, entry.size);
      }
      this.waiting[best] = null;
    }
    return true;
  }
}

// Multi-source shortest paths over ordered triples of orbit slots. A node
// (x, y, z) means "the cycle x→y→z is available"; its cost is the seed length
// plus two turns per setup move.
function cycleTable(model, orbitId, available) {
  const { pieces, actions, pieceOf } = model;
  const slots = model.orbits[orbitId].pieces, N = slots.length;
  const local = new Map(slots.map((id, i) => [id, i]));
  const rows = new Map();
  for (const [move, action] of actions.entries()) {
    const row = slots.map(id => local.get(pieceOf[at(action.forward, pieces[id][0])]));
    if (row.every((target, i) => target === i)) continue;
    const key = row.join(',');
    if (!rows.has(key)) rows.set(key, { move, row });
  }
  const rowList = [...rows.values()];
  const size = N * N * N;
  const cost = new Int32Array(size).fill(INF), parent = new Int32Array(size).fill(-1);
  const via = new Int32Array(size).fill(-1), seedOf = new Array(size);
  const buckets = [];
  const code = (a, b, c) => (a * N + b) * N + c;
  function set(a, b, c, value, from, move, seed) {
    const id = code(a, b, c);
    if (cost[id] <= value) return;
    for (const r of [id, code(b, c, a), code(c, a, b)]) {
      cost[r] = value; parent[r] = from; via[r] = move; seedOf[r] = seed;
    }
    (buckets[value] ??= []).push(id);
  }
  for (const seed of available) {
    const [a, b, c] = seed.triple.map(id => local.get(id));
    set(a, b, c, seed.word.length, -1, -1, seed);
  }
  for (let value = 0; value < buckets.length; value++) {
    const bucket = buckets[value];
    if (!bucket) continue;
    for (const id of bucket) {
      if (cost[id] !== value) continue;
      const a = Math.floor(id / (N * N)), b = Math.floor(id / N) % N, c = id % N;
      for (const { move, row } of rowList) set(row[a], row[b], row[c], value + 2, id, move, seedOf[id]);
    }
  }
  // Setup turns applied after the seed (their inverses come first).
  function setup(id) {
    const after = [];
    for (let node = id; parent[node] >= 0; node = parent[node]) after.push(via[node]);
    return after.reverse();
  }
  function word(id) {
    const after = setup(id);
    return [...reverse(after), ...seedOf[id].word, ...after];
  }
  return { slots, N, cost, word, setup, seed: id => seedOf[id] };
}

let cached;

function prepare(size) {
  if (cached?.size === size) return cached;
  cached = null;
  const model = geometry(size);
  const { actions, orbits } = model;
  const core = orbits.filter(orbit => orbit.core);
  const scheduler = new Scheduler(orbits);
  const { examine } = seedLibrary(model, seed => scheduler.add(seed));
  const axisOf = id => model.moves[id].axis;
  // Small-support commutators touching each orbit, kept for nesting.
  const touching = orbits.map(() => []);
  for (let i = 0; i < actions.length; i++) for (let j = i + 1; j < actions.length; j++) {
    const a = axisOf(i), b = axisOf(j);
    if (a === b || a === 7 - b) continue;
    const pair = commutator(actions[i], actions[j]);
    if (!pair.forward.size) continue;
    const found = examine(pair, pair.word);
    for (const id of found.touched) touching[id].push(pair);
  }
  for (const [id, list] of touching.entries()) {
    list.sort((x, y) => x.forward.size - y.forward.size);
    touching[id] = list.slice(0, size > 12 ? NEST_PAIRS_LARGE : NEST_PAIRS);
  }
  // The last orbit of each coupled group needs a commutator that disturbs no
  // pending orbit: nest a small pair commutator with one more turn.
  const generators = actions.filter((_, i) => !(i & 1)), expanded = new Set();
  function expand(id) {
    expanded.add(id);
    for (const pair of touching[id]) {
      for (const turn of generators) {
        const result = commutator(pair, turn);
        if (result.forward.size) examine(result, result.word);
      }
    }
  }
  while (!scheduler.run(SHORT_SEED)) {
    let pick = -1;
    for (const id of scheduler.pending) {
      if (expanded.has(id) || !touching[id].length) continue;
      if (pick < 0 || touching[id][0].forward.size < touching[pick][0].forward.size) pick = id;
    }
    if (pick < 0) {
      if (!scheduler.run(INF)) return null;
      break;
    }
    expand(pick);
  }
  const rank = new Int32Array(orbits.length).fill(-1);
  scheduler.order.forEach((id, i) => { rank[id] = i; });
  const plans = scheduler.order.map(id => {
    const available = scheduler.seeds[id].filter(seed => seed.deps.every(other => rank[other] >= 0 && rank[other] < rank[id]));
    const table = cycleTable(model, id, available);
    return { id, table };
  }).reverse();
  const familyOf = model.moves.filter((_, i) => !(i & 1)).map(({ axis }) => Math.min(axis, 7 - axis));
  cached = { size, model, plans, familyOf, coreGroups: independentCoreGroups(model, core) };
  return cached;
}

export function plannedSolution(size, input, report = () => {}) {
  const prepared = prepare(size);
  if (!prepared) return null;
  const { model, plans, coreGroups, familyOf } = prepared;
  const { pieces, pieceOf, orbitOf, home, actions } = model;
  const state = input.slice(), stack = new TurnStack(familyOf);
  function perform(word) {
    for (const id of word) {
      const { stickers } = actions[id];
      const reverseDirection = id & 1;
      for (let i = 0; i < stickers.length; i += 3) {
        const a = stickers[i], b = stickers[i + 1 + reverseDirection], c = stickers[i + 2 - reverseDirection];
        const last = state[c];
        state[c] = state[b];
        state[b] = state[a];
        state[a] = last;
      }
    }
    stack.push(word);
  }
  // Correct stickers gained outside `orbit` (weighted per piece) if the cycle
  // `id` of `table` were applied now.
  function bonus(table, id, orbit) {
    const after = table.setup(id), { map } = table.seed(id);
    let total = 0;
    for (const [from, to] of map) {
      let src = from, dst = to;
      for (const move of after) { src = at(actions[move].forward, src); dst = at(actions[move].forward, dst); }
      const piece = pieceOf[src];
      if (orbitOf[piece] === orbit) continue;
      total += ((state[src] === home[dst]) - (state[src] === home[src])) / pieces[piece].length;
    }
    return total;
  }
  const total = coreGroups.length + plans.length;
  let completed = 0;
  if (total) report(completed, total);
  for (const group of coreGroups) {
    const word = coreWord(model, state, group);
    if (!word) return null;
    perform(word);
    report(++completed, total);
  }
  const candidates = [];
  for (const { id: orbit, table } of plans) {
    const { slots, N, cost } = table;
    const keyOf = (values, id) => pieces[id].map(i => values[i]).sort().join(',');
    const names = new Map(), name = key => names.get(key) ?? names.set(key, names.size).get(key);
    const want = slots.map(id => name(keyOf(home, id)));
    const cur = slots.map(id => name(keyOf(state, id)));
    for (let guard = 0; guard < 4 * N; guard++) {
      if (cur.every((value, i) => value === want[i])) break;
      candidates.length = 0;
      for (let a = 0; a < N; a++) {
        const rightA = cur[a] === want[a];
        for (let b = a + 1; b < N; b++) for (let c = a + 1; c < N; c++) {
          if (b === c) continue;
          const id = (a * N + b) * N + c, price = cost[id];
          if (price >= INF) continue;
          // Cycle a→b→c: b receives cur[a], c receives cur[b], a receives cur[c].
          const gain = (cur[a] === want[b]) + (cur[b] === want[c]) + (cur[c] === want[a])
            - rightA - (cur[b] === want[b]) - (cur[c] === want[c]);
          if (gain > 0) candidates.push({ id, gain, price, ratio: gain / price });
        }
      }
      if (!candidates.length) return null;
      candidates.sort((x, y) => y.ratio - x.ratio || x.price - y.price);
      let best = null, bestScore = -Infinity;
      for (const candidate of candidates.slice(0, CANDIDATES)) {
        const word = table.word(candidate.id);
        const turns = Math.max(1, stack.cost(word));
        const score = (candidate.gain + BONUS * bonus(table, candidate.id, orbit)) / turns;
        if (score > bestScore) { best = { ...candidate, word }; bestScore = score; }
      }
      perform(best.word);
      const a = Math.floor(best.id / (N * N)), b = Math.floor(best.id / N) % N, c = best.id % N;
      [cur[a], cur[b], cur[c]] = [cur[c], cur[a], cur[b]];
    }
    if (!cur.every((value, i) => value === want[i])) return null;
    report(++completed, total);
  }
  if (!state.every((color, sticker) => color === home[sticker])) return null;
  return stack.moves(model);
}
