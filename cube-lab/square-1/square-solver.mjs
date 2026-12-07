import { Square1, readRing } from './puzzle.mjs?v=4';
import { action, stabilizer, solvePermutation, SolverLimitError, SolverUnreachableError } from '../gear-cube/stabilizer.mjs';

// Each solver instance has its own shape graph and cycle tables.
export const maxSolvedOrder = 7;

export class SquarePlanError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function makeSquareSolver(order) {
  if (!Number.isInteger(order) || order < 3) throw new RangeError('Invalid Square cut order.');

const home = new Square1(false, 3, order);
const slots = home.slots, half = slots / 2, mask = (1n << BigInt(slots)) - 1n;
const halfMask = (1n << BigInt(half)) - 1n;
const homeIds = home.rings.flatMap(readRing).map(({ id }) => id);
const rotate = (bits, shift) => ((bits << BigInt(shift)) | (bits >> BigInt(slots - shift))) & mask;
const size = homeIds.length;
const join = (a, b) => `${a},${b}`;
const split = key => key.split(',').map(BigInt);
const turn = (a, b) => ({ top: a, bottom: -b });
const slash = { slash: true };
const inverse = moves => moves.slice().reverse().map(move => move.slash ? slash : turn(-move.top, move.bottom));
const compose = (a, b) => a.map(id => b[id]);

function reflect(bits) {
  let reversed = 0n;
  for (let i = 0; i < half - 1; i++) reversed |= ((bits >> BigInt(i)) & 1n) << BigInt(half - 2 - i);
  return reversed;
}

function shape(ring) {
  let bits = 0n;
  for (let i = 0; i < slots; i++) if (ring[i] === ring[(i + 1) % slots]) bits |= 1n << BigInt(i);
  return bits;
}

function shapeGraph() {
  const canonical = new Map(), cuts = new Map();
  function align(bits) {
    let entry = canonical.get(bits);
    if (entry) return entry;
    let smallest = bits;
    for (let i = 1; i < slots; i++) { const next = rotate(bits, i); if (next < smallest) smallest = next; }
    for (let i = 0; i < slots; i++) {
      const rotated = rotate(smallest, (slots - i) % slots);
      if (!canonical.has(rotated)) canonical.set(rotated, { bits: smallest, shift: i });
    }
    return canonical.get(bits);
  }
  function offsets(bits) {
    if (!cuts.has(bits)) {
      const options = [];
      for (let shift = 0; shift < slots; shift++) {
        const rotated = rotate(bits, shift);
        if (rotated & ((1n << BigInt(half - 1)) | (1n << BigInt(slots - 1)))) continue;
        options.push({ shift, kept: rotated & ~halfMask, swapped: reflect(rotated & halfMask) });
      }
      cuts.set(bits, options);
    }
    return cuts.get(bits);
  }
  function* neighbors(key) {
    const [a, b] = split(key);
    for (const x of offsets(a)) for (const y of offsets(b)) {
      const top = align(x.kept | y.swapped), bottom = align(y.kept | x.swapped);
      yield { key: join(top.bits, bottom.bits), before: turn(x.shift, y.shift), after: turn(top.shift, bottom.shift) };
    }
  }
  const alignedHome = home.rings.map(ring => align(shape(ring)));
  return {
    align, neighbors, goal: join(...alignedHome.map(entry => entry.bits)),
    toHome: turn(...alignedHome.map(entry => -entry.shift)),
  };
}

function pathTo(nodes, key) {
  const edges = [];
  for (let edge; (edge = nodes.get(key)); key = edge.previous) edges.push(edge);
  return edges.reverse().flatMap(edge => [edge.before, slash, edge.after]);
}

function bridge(graph, start, check) {
  if (start === graph.goal) return [];
  const left = new Map([[start, null]]), right = new Map([[graph.goal, null]]);
  let a = [start], b = [graph.goal];
  while (a.length && b.length) {
    const forward = a.length <= b.length;
    const own = forward ? left : right, other = forward ? right : left;
    const next = [];
    for (const previous of forward ? a : b) for (const edge of graph.neighbors(previous)) {
      check();
      if (own.has(edge.key)) continue;
      own.set(edge.key, { ...edge, previous });
      if (other.has(edge.key)) return [...pathTo(left, edge.key), ...inverse(pathTo(right, edge.key))];
      next.push(edge.key);
    }
    if (forward) a = next;
    else b = next;
  }
  throw new SquarePlanError('UNREACHABLE', 'No legal path to the Square home shape.');
}

function apply(puzzle, moves) {
  for (const move of moves) {
    if (move.slash) {
      if (!puzzle.slash()) throw new Error('Square solver plan encountered a blocked slash.');
    } else puzzle.turn(move.top, move.bottom);
  }
}

const makePuzzle = state => Object.assign(new Square1(false, 3, order), state);
const occupancy = puzzle => puzzle.rings.flatMap(readRing).map(({ id }) => id);
const narrowWidth = Math.min(...home.pieces.map(piece => piece.width));
const bit = id => home.pieces[id].width === narrowWidth ? 1 : 2;

function parity(state) {
  let result = 0;
  for (let i = 0; i < size; i++) for (let j = 0; j < i; j++) {
    if (state[j] > state[i] && bit(state[j]) === bit(state[i])) result ^= bit(state[i]);
  }
  return result;
}

function shapeGenerators(graph, check) {
  const pool = [], seen = new Set(), phases = new Set([0]);
  function record(moves) {
    const puzzle = makePuzzle();
    apply(puzzle, moves);
    const positions = occupancy(puzzle);
    const forward = new Uint8Array(size);
    positions.forEach((source, target) => { forward[source] = target; });
    const phase = parity(positions) | (puzzle.flipped ? 4 : 0);
    if (pool.length >= 220 && phases.has(phase)) return;
    const key = String.fromCharCode(...forward, phase);
    if (seen.has(key) || (!phase && forward.every((to, from) => to === from))) return;
    seen.add(key);
    pool.push({ forward, moves, phase });
    for (const other of [...phases]) phases.add(other ^ phase);
  }
  record([turn(slots / 4, 0)]);
  record([turn(0, slots / 4)]);
  const nodes = new Map([[graph.goal, null]]);
  const fromHome = inverse([graph.toHome]);
  let layer = [graph.goal];
  let inspected = 0;
  for (let depth = 0; depth < 3; depth++) {
    const next = [];
    for (const previous of layer) {
      const prefix = pathTo(nodes, previous);
      for (const edge of graph.neighbors(previous)) {
        check();
        if (!nodes.has(edge.key)) {
          nodes.set(edge.key, { ...edge, previous });
          next.push(edge.key);
          continue;
        }
        record([...fromHome, ...prefix, edge.before, slash, edge.after,
          ...inverse(pathTo(nodes, edge.key)), graph.toHome]);
        if ((pool.length >= 220 && phases.size === 8) || ++inspected >= (order >= 4 ? 1_000_000 : 50_000)) return pool;
      }
    }
    layer = next;
  }
  return pool;
}

function findSeeds(pool) {
  const selected = new Map();
  const reversed = pool.map(action => {
    const map = new Uint8Array(size);
    action.forward.forEach((to, from) => { map[to] = from; });
    return map;
  });
  function inspect(perm, moves) {
    const changed = Array.from(perm.keys()).filter(i => perm[i] !== i);
    if (changed.length !== 3) return;
    const [a] = changed;
    const kind = bit(a);
    if (!selected.has(kind)) selected.set(kind, { triple: [a, perm[a], perm[perm[a]]], moves });
  }
  for (const [i, a] of pool.entries()) for (let j = i + 1; j < pool.length; j++) {
    const b = pool[j];
    const perm = compose(compose(compose(a.forward, b.forward), reversed[i]), reversed[j]);
    const changed = Array.from(perm.keys()).filter(id => perm[id] !== id);
    const describe = () => [...a.moves, ...b.moves, ...inverse(a.moves), ...inverse(b.moves)];
    if (changed.length === 3) inspect(perm, describe());
    else if (changed.length >= 5) {
      let power = perm;
      for (let repeats = 2; repeats <= 6; repeats++) {
        power = compose(power, perm);
        if (power.reduce((sum, to, from) => sum + Number(to !== from), 0) !== 3) continue;
        inspect(power, Array.from({ length: repeats }, describe).flat());
        break;
      }
    }
    if (selected.size === 2) return selected;
  }
  throw new Error('Square solver could not generate both wedge three-cycles.');
}

function setupTable(seed, pool, check) {
  const code = ([a, b, c]) => (a * size + b) * size + c;
  const nodes = new Map([[code(seed.triple), { triple: seed.triple }]]);
  for (const node of nodes.values()) for (const action of pool) {
    check();
    const triple = node.triple.map(id => action.forward[id]);
    const key = code(triple);
    if (!nodes.has(key)) nodes.set(key, { triple, node, action });
  }
  return (a, b, c) => {
    let node = nodes.get(code([a, b, c])) ?? nodes.get(code([b, c, a])) ?? nodes.get(code([c, a, b]));
    if (!node) throw new Error('Square solver could not position a wedge cycle.');
    const path = [];
    for (; node.node; node = node.node) path.push(node.action.moves);
    const setup = path.reverse().flat();
    return [...inverse(setup), ...seed.moves, ...setup];
  };
}

const graph = shapeGraph();
let tables, returnGroup;
function prepare(check) {
  const pool = shapeGenerators(graph, check);
  const seeds = findSeeds(pool);
  const cycles = new Map(Array.from(seeds, ([kind, seed]) => [kind, setupTable(seed, pool, check)]));
  const phases = new Map([[0, []]]);
  for (const [phase, path] of phases) for (const action of pool) {
    const next = phase ^ action.phase;
    if (!phases.has(next)) phases.set(next, [...path, ...action.moves]);
  }
  return { cycles, phases };
}

function solveWithCycles(puzzle, moves, check) {
  const { cycles, phases } = tables ??= prepare(check);
  const phase = parity(occupancy(puzzle)) | (puzzle.flipped ? 4 : 0);
  const correction = phases.get(phase);
  if (!correction) throw new Error(`Square solver could not match the wedge and slice parities.`);
  apply(puzzle, correction);
  moves.push(...correction);
  let stateIds = occupancy(puzzle);
  for (let a = stateIds.findIndex((id, index) => id !== index); a >= 0; a = stateIds.findIndex((id, index) => id !== index)) {
    check();
    const b = stateIds[a];
    const c = stateIds[b] === a ? stateIds.findIndex((id, index) => id !== index && index !== a && index !== b && bit(index) === bit(a)) : stateIds[b];
    const word = cycles.get(bit(a))(a, b, c);
    apply(puzzle, word);
    moves.push(...word);
    stateIds = occupancy(puzzle);
  }
  if (!puzzle.solved) throw new Error('Square solver solution did not solve the puzzle.');
}

function permutation(puzzle) {
  const map = new Uint16Array(size + 2);
  occupancy(puzzle).forEach((id, position) => { map[id] = position; });
  map[size] = size + Number(puzzle.flipped);
  map[size + 1] = size + Number(!puzzle.flipped);
  return map;
}

function prepareReturnGroup(check) {
  const nodes = new Map([[graph.goal, null]]), words = [], generators = [], seen = new Set();
  const fromHome = inverse([graph.toHome]);
  let inspected = 0, closed = true;
  function record(word) {
    const puzzle = makePuzzle();
    apply(puzzle, word);
    if (puzzle.rings.some((ring, i) => shape(ring) !== shape(home.rings[i]))) {
      throw new Error('Square return loop did not restore the home shape.');
    }
    const map = permutation(puzzle);
    if (map.every((to, from) => to === from)) return;
    const key = map.join(',');
    if (seen.has(key)) return;
    seen.add(key);
    for (const generator of action(map, words.length)) generators.push(generator);
    words.push(word);
  }
  search: for (const previous of nodes.keys()) {
    const prefix = [...fromHome, ...pathTo(nodes, previous)];
    // A symmetry can rotate wedges without changing the canonical key.
    split(previous).forEach((bits, ring) => {
      for (let shift = 1; shift < slots; shift++) {
        if (rotate(bits, shift) !== bits) continue;
        record([...prefix, ring === 0 ? turn(shift, 0) : turn(0, shift), ...inverse(prefix)]);
        break;
      }
    });
    for (const edge of graph.neighbors(previous)) {
      check();
      if (++inspected > 18_000 || words.length >= 128) {
        closed = false;
        break search;
      }
      if (!nodes.has(edge.key)) {
        nodes.set(edge.key, { ...edge, previous });
      } else {
        record([...prefix, edge.before, slash, edge.after,
          ...inverse(pathTo(nodes, edge.key)), graph.toHome]);
      }
    }
  }
  const base = Array.from({ length: size + 2 }, (_, i) => i);
  return { words, closed, table: generators.length ? stabilizer(generators, base, {
    check, maxMilliseconds: 4_000, maxEntries: 4_000_000,
  }) : null };
}

function solveWithReturnLoops(puzzle, moves, check) {
  let group, plan;
  try {
    group = returnGroup ??= prepareReturnGroup(check);
    if (!group.table) throw new SolverUnreachableError();
    plan = solvePermutation(permutation(puzzle), group.table, { check, maxMoves: 100_000 });
  } catch (error) {
    if (error instanceof SolverLimitError) throw new SquarePlanError('LIMIT', error.message);
    if (!(error instanceof SolverUnreachableError)) throw error;
    if (group.closed) throw new SquarePlanError('UNREACHABLE', 'The Square wedge permutation or slash parity is unreachable.');
    throw new SquarePlanError('LIMIT', 'The Square solver reached its return-loop search limit.');
  }
  for (const id of plan) {
    check();
    const { words } = group;
    const word = id % 2 ? inverse(words[id >> 1]) : words[id >> 1];
    if (moves.length + word.length > 300_000) {
      throw new SquarePlanError('LIMIT', 'The Square solver reached its move limit.');
    }
    apply(puzzle, word);
    moves.push(...word);
  }
}

function shortPlan(puzzle, check) {
  // Unique wedge IDs let us test an exact ring alignment before exploring its shape graph.
  const alignHome = rings => rings.map((ring, layer) => {
    const goal = home.rings[layer];
    const first = goal.findIndex((id, i) => id !== goal[(i + slots - 1) % slots]);
    const start = ring.findIndex((id, i) => id === goal[first] && id !== ring[(i + slots - 1) % slots]);
    const shift = (first - start + slots) % slots;
    return start >= 0 && ring.every((id, i) => id === goal[(i + shift) % slots]) ? shift : null;
  });
  if (!puzzle.flipped) {
    const shifts = alignHome(puzzle.rings);
    return shifts.includes(null) ? null : [turn(...shifts)];
  }
  const cuts = bits => Array.from({ length: slots }, (_, shift) => shift).filter(shift =>
    !(rotate(bits, shift) & ((1n << BigInt(half - 1)) | (1n << BigInt(slots - 1)))));
  const [top, bottom] = puzzle.rings.map(ring => cuts(shape(ring)));
  for (const a of top) for (const b of bottom) {
    check();
    const draft = makePuzzle({ top: puzzle.top, bottom: puzzle.bottom, flipped: puzzle.flipped });
    const setup = turn(a, b);
    apply(draft, [setup, slash]);
    const shifts = alignHome(draft.rings);
    if (!shifts.includes(null)) return [setup, slash, turn(...shifts)];
  }
  return null;
}

return function solveSquare(state, milliseconds = 4_000) {
  const puzzle = makePuzzle({ top: state.top.slice(), bottom: state.bottom.slice(), flipped: state.flipped });
  if (puzzle.solved) return [];
  const deadline = performance.now() + milliseconds;
  const check = () => {
    if (performance.now() > deadline) {
      throw new SquarePlanError('LIMIT', 'The Square solver reached its search time limit.');
    }
  };
  const direct = shortPlan(puzzle, check);
  if (direct) {
    apply(puzzle, direct);
    if (!puzzle.solved) throw new Error('Square short solution did not solve the puzzle.');
    return direct;
  }
  const aligned = puzzle.rings.map(ring => graph.align(shape(ring)));
  const moves = [turn(...aligned.map(entry => entry.shift)),
    ...bridge(graph, join(...aligned.map(entry => entry.bits)), check), graph.toHome];
  apply(puzzle, moves);
  if (puzzle.solved) return moves;
  if (order <= maxSolvedOrder) {
    const trial = makePuzzle({ top: puzzle.top, bottom: puzzle.bottom, flipped: puzzle.flipped });
    const fastMoves = moves.slice();
    try {
      solveWithCycles(trial, fastMoves, check);
      return fastMoves;
    } catch (error) {
      if (error.code === 'LIMIT') throw error;
    }
  }
  solveWithReturnLoops(puzzle, moves, check);
  if (!puzzle.solved) throw new Error('Square solver solution did not solve the puzzle.');
  return moves;
};

}
