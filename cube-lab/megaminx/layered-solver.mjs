import { LayeredMinx } from './layered-minx.mjs?v=4';
import { dot, faces, stickers as megaminxStickers } from './puzzle.mjs';
import { solveMegaminx } from './solver.mjs?v=4';
import { simplify } from './solver-model.mjs';
import { greedyCenterMoves } from './greedy-centers.mjs?v=3';
import { minxSymmetries, transformWord } from './minx-symmetry.mjs';

const symmetryCache = new Map();
const inverse = word => word.slice().reverse().map(move => move ^ 1);
const commutator = (a, b) => [...a, ...b, ...inverse(a), ...inverse(b)];
const destination = (action, slot) => action.get(slot) ?? slot;
const parallelAxes = faces.map((normal, face) => Math.min(face, faces.findIndex(other => dot(normal, other) < -0.999999)));

// AB and BA can only differ on the overlap of the two moves and its preimages.
function commutation(a, b) {
  const overlap = [];
  const [small, large] = a.forward.size < b.forward.size ? [a, b] : [b, a];
  for (const id of small.forward.keys()) {
    if (large.forward.has(id)) overlap.push(id);
  }
  const affected = new Set();
  for (const id of overlap) {
    affected.add(id);
    affected.add(destination(a.backward, id));
    affected.add(destination(b.backward, id));
  }
  const forward = new Map(), backward = new Map();
  for (const from of affected) {
    const after = destination(b.forward, destination(a.forward, from));
    const to = destination(b.backward, destination(a.backward, after));
    if (from === to) continue;
    forward.set(from, to);
    backward.set(to, from);
  }
  return { forward, backward, word: commutator(a.word, b.word) };
}

function rigidPieces(puzzle, actions) {
  const groups = new Map();
  const pieceOf = new Int32Array(puzzle.stickers.length);
  for (const [id, { bands }] of puzzle.stickers.entries()) {
    const key = String.fromCharCode(...bands);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  }
  const pieces = [...groups.values()];
  pieces.forEach((slots, i) => slots.forEach(id => { pieceOf[id] = i; }));
  const orbitOf = new Int32Array(pieces.length).fill(-1);
  const orbits = [];
  for (const [root, slots] of pieces.entries()) {
    if (orbitOf[root] !== -1) continue;
    const orbit = { pieces: [root], turns: new Set(), seeds: [], core: slots.length === 3 ||
      (slots.length === 2 && puzzle.stickers[slots[0]].bands.every(band => band < 2)) };
    const id = orbits.push(orbit) - 1;
    orbitOf[root] = id;
    for (const piece of orbit.pieces) {
      const slot = pieces[piece][0];
      // Every sticker on a rigid piece has the same slice memberships.
      for (const [face, layer] of puzzle.stickers[slot].bands.entries()) {
        if (!layer) continue;
        const turn = face * puzzle.depth + layer - 1;
        orbit.turns.add(turn);
        const next = pieceOf[destination(actions[turn].forward, slot)];
        if (orbitOf[next] !== -1) continue;
        orbitOf[next] = id;
        orbit.pieces.push(next);
      }
    }
    orbit.turns = [...orbit.turns].sort((a, b) => a - b);
  }
  return { pieces, pieceOf, orbits, orbitOf };
}

function projection(puzzle) {
  const core = new Map();
  for (const [id, { face, bands }] of puzzle.stickers.entries()) {
    if (bands.some(band => band > 1)) continue;
    const outer = [...bands].flatMap((band, i) => band === 1 ? [i] : []);
    core.set([face, ...outer].join(','), id);
  }
  return Uint8Array.from(megaminxStickers, ({ face, layerFaces }) => {
    const id = core.get([face, ...layerFaces].join(','));
    return id === undefined ? face : puzzle.state[id];
  });
}

function findSeeds(model, actions, depth) {
  const { pieces, orbits, orbitOf, pieceOf } = model;
  const store = action => {
    const moved = new Map();
    for (const slot of action.forward.keys()) {
      const piece = pieceOf[slot], orbit = orbitOf[piece];
      if (orbits[orbit].core) return;
      if (!moved.has(orbit)) moved.set(orbit, new Set());
      moved.get(orbit).add(piece);
    }
    for (const [ordinal, involved] of moved) {
      if (involved.size !== 3) continue;
      const [a] = involved;
      const b = pieceOf[destination(action.forward, pieces[a][0])];
      const c = pieceOf[destination(action.forward, pieces[b][0])];
      if (a === b || b === c || a === c || pieceOf[destination(action.forward, pieces[c][0])] !== a) continue;
      const conflicts = [...moved.keys()].filter(id => id !== ordinal);
      const seeds = orbits[ordinal].seeds;
      if (!seeds.some(seed => seed.conflicts.length === conflicts.length &&
        seed.conflicts.every(id => conflicts.includes(id)) && seed.action.word.length <= action.word.length)) {
        seeds.push({ action, cycle: [a, b, c], conflicts });
      }
    }
  };
  const inner = actions.filter((_, id) => id % depth !== 0);
  // Rotating the entire puzzle preserves types. A single reference face
  // therefore supplies the commutator setups for all depths.
  for (let face = 1; face < 12; face++) {
    const across = actions[face * depth];
    const outerPair = commutation(actions[0], across);
    if (outerPair.forward.size) for (const turn of inner) store(commutation(outerPair, turn));
    for (let layer = 1; layer < depth; layer++) {
      const cross = commutation(actions[0], actions[face * depth + layer]);
      if (!cross.forward.size) continue;
      store(cross);
      for (const turn of inner) store(commutation(cross, turn));
    }
  }
}

// Eight-move commutators [A, B C B^-1]: A is a slice of the reference face,
// B a face turn near it and C any slice. Keep a few of the shortest per orbit.
function findConjugateSeeds(model, actions, depth, perOrbit = 6) {
  const { pieces, orbits, orbitOf, pieceOf } = model;
  const found = orbits.map(() => new Map());
  const inv = action => ({ forward: action.backward, backward: action.forward, word: inverse(action.word) });
  // [A, B C B^-1] without materialising the conjugate: X = B C B^-1 maps
  // x to b^-1(c(b(x))), so it moves x exactly when C moves b(x).
  const commuteConjugate = (a, b, c) => {
    const overlap = [];
    for (const x of a.forward.keys()) if (c.forward.has(destination(b.forward, x))) overlap.push(x);
    if (!overlap.length) return null;
    const xForward = x => destination(b.backward, destination(c.forward, destination(b.forward, x)));
    const xBackward = x => destination(b.backward, destination(c.backward, destination(b.forward, x)));
    const affected = new Set();
    for (const id of overlap) {
      affected.add(id);
      affected.add(destination(a.backward, id));
      affected.add(xBackward(id));
    }
    const forward = new Map(), backward = new Map();
    for (const from of affected) {
      const to = xBackward(destination(a.backward, xForward(destination(a.forward, from))));
      if (from === to) continue;
      forward.set(from, to);
      backward.set(to, from);
    }
    if (!forward.size) return null;
    return { forward, backward, word: commutator(a.word, [...b.word, ...c.word, ...inverse(b.word)]) };
  };
  const store = action => {
    const moved = new Map();
    for (const slot of action.forward.keys()) {
      const piece = pieceOf[slot], orbit = orbitOf[piece];
      if (orbits[orbit].core) return;
      if (!moved.has(orbit)) moved.set(orbit, new Set());
      moved.get(orbit).add(piece);
    }
    for (const [ordinal, involved] of moved) {
      if (involved.size !== 3) continue;
      const [a] = involved;
      const b = pieceOf[destination(action.forward, pieces[a][0])];
      const c = pieceOf[destination(action.forward, pieces[b][0])];
      if (a === b || b === c || a === c || pieceOf[destination(action.forward, pieces[c][0])] !== a) continue;
      const conflicts = [...moved.keys()].filter(id => id !== ordinal).sort((x, y) => x - y);
      const start = [a, b, c].indexOf(Math.min(a, b, c));
      const cycle = [0, 1, 2].map(i => [a, b, c][(start + i) % 3]);
      const key = cycle.join(',') + '|' + conflicts.join(',');
      if (!found[ordinal].has(key)) found[ordinal].set(key, { action, cycle, conflicts });
    }
  };
  // Rotations about face 0 fix every A and permute its neighbours, and
  // expandSeeds adds all rotated images later, so one neighbour suffices.
  const near = [0, faces.findIndex((normal, face) => face && dot(normal, faces[0]) > 0.3)];
  const setups = near.flatMap(face => [actions[face * depth], inv(actions[face * depth])]);
  const slices = actions.flatMap(action => [action, inv(action)]);
  // Only slices that move some b(x), x moved by A, can give a nontrivial
  // commutator, so index the slices by the stickers they move.
  const movers = new Map();
  actions.forEach((action, i) => {
    for (const slot of action.forward.keys()) {
      if (!movers.has(slot)) movers.set(slot, []);
      movers.get(slot).push(i);
    }
  });
  const mark = new Int32Array(actions.length).fill(-1);
  let stamp = 0;
  for (let layer = 0; layer < depth; layer++) for (const a of [actions[layer], inv(actions[layer])]) {
    for (const b of setups) {
      const candidates = [];
      stamp++;
      for (const x of a.forward.keys()) {
        for (const i of movers.get(destination(b.forward, x)) ?? []) {
          if (mark[i] === stamp) continue;
          mark[i] = stamp;
          candidates.push(i);
        }
      }
      candidates.sort((x, y) => x - y);
      for (const i of candidates) for (const c of [slices[2 * i], slices[2 * i + 1]]) {
        const result = commuteConjugate(a, b, c);
        if (result && result.forward.size <= 24) store(result);
      }
    }
  }
  orbits.forEach((orbit, id) => {
    const extra = [...found[id].values()].sort((x, y) => x.conflicts.length - y.conflicts.length);
    // Spread the picks over conflict sets so every orbit keeps usable options.
    const picked = [], byConflicts = new Map();
    for (const seed of extra) {
      const k = seed.conflicts.join(',');
      const count = byConflicts.get(k) ?? 0;
      if (count >= perOrbit) continue;
      byConflicts.set(k, count + 1);
      picked.push(seed);
    }
    orbit.seeds.push(...picked);
  });
}

function colorKeys(model, orbit) {
  const { pieces } = model;
  const orientation = new Map();
  if (pieces[orbit.pieces[0]].length === 2) {
    // A wing never flips within its orbit. Follow one sticker to choose
    // a consistent orientation for the ordered pair of colors.
    const [first] = pieces[orbit.pieces[0]];
    const pending = [first];
    orientation.set(model.pieceOf[first], first);
    for (const id of pending) for (const action of model.actions) {
      const next = destination(action.forward, id), piece = model.pieceOf[next];
      if (orientation.has(piece)) continue;
      orientation.set(piece, next);
      pending.push(next);
    }
  }
  const keys = (state, piece) => {
    const slots = pieces[piece];
    if (slots.length === 1) return state[slots[0]];
    const first = orientation.get(piece), second = slots.find(id => id !== first);
    return state[first] * 12 + state[second];
  };
  return keys;
}

function assignTargets(model, puzzle, orbit, rotateTargets = false) {
  const { home } = model, keys = colorKeys(model, orbit);
  const destinations = new Int16Array(orbit.pieces.length);
  const missing = [];
  const targets = new Map();
  for (const [i, piece] of orbit.pieces.entries()) {
    const color = keys(puzzle.state, piece), expected = keys(home, piece);
    destinations[i] = i;
    if (color === expected) continue;
    if (!targets.has(expected)) targets.set(expected, []);
    targets.get(expected).push(i);
    missing.push([i, color]);
  }
  if (rotateTargets) for (const slots of targets.values()) {
    if (slots.length > 1) slots.unshift(slots.pop());
  }
  for (const [i, color] of missing) {
    const target = targets.get(color)?.pop();
    if (target === undefined) throw new Error('The colors do not match this layer orbit');
    destinations[i] = target;
  }
  let odd = false;
  for (let i = 0; i < destinations.length; i++) for (let j = 0; j < i; j++) {
    if (destinations[j] > destinations[i]) odd = !odd;
  }
  if (odd) {
    if (model.pieces[orbit.pieces[0]].length !== 1) throw new Error('Unexpected wing permutation parity');
    const [a, b] = orbit.pieces.flatMap((piece, i) => orbit.pieces.slice(i + 1)
      .flatMap((other, j) => keys(puzzle.state, piece) === keys(puzzle.state, other) ? [[i, i + j + 1]] : []))
      .sort(([x, y], [u, v]) => Number(destinations[x] === x) + Number(destinations[y] === y) -
        Number(destinations[u] === u) - Number(destinations[v] === v))[0];
    [destinations[a], destinations[b]] = [destinations[b], destinations[a]];
  }
  return destinations;
}

function cycleTable(model, orbit, seed) {
  const ids = new Map(orbit.pieces.map((piece, i) => [piece, i]));
  const size = ids.size, square = size * size;
  const pack = (a, b, c) => a * square + b * size + c;
  const moves = [];
  const seen = new Set();
  for (const i of orbit.turns) for (const direction of [0, 1]) {
    const action = model.actions[i];
    const perm = direction ? action.backward : action.forward;
    const row = Uint8Array.from(orbit.pieces, piece =>
      ids.get(model.pieceOf[destination(perm, model.pieces[piece][0])]));
    if (row.every((value, j) => value === j)) continue;
    const signature = String.fromCharCode(...row);
    if (seen.has(signature)) continue;
    seen.add(signature);
    moves.push({ turn: i * 2 + direction, row });
  }
  const roots = seed.cycle.map(piece => ids.get(piece));
  const signature = [...seen].join('') + String.fromCharCode(...roots);
  let search = model.cycleCache.get(signature);
  if (!search) {
    search = buildCycleTable(moves.map(move => move.row), roots, size);
    if (model.cycleCache.size >= 24) model.cycleCache.delete(model.cycleCache.keys().next().value);
    model.cycleCache.set(signature, search);
  }
  const { parents, via, distance } = search;
  const word = (a, b, c) => {
    let key = pack(a, b, c);
    const setup = [];
    while (parents[key] > 0) {
      setup.push(moves[via[key]].turn ^ 1);
      key = parents[key] - 1;
    }
    if (!parents[key]) throw new Error('Unsupported three-cycle');
    return [...setup, ...(parents[key] === -1 ? seed.action.word : inverse(seed.action.word)), ...inverse(setup)];
  };
  return { score: (a, b, c) => distance[pack(a, b, c)], word };
}

function buildCycleTable(rows, roots, size) {
  const square = size * size;
  const pack = (a, b, c) => a * square + b * size + c;
  // A conjugation transports a three-cycle while leaving its other orbit
  // effects unchanged up to relabeling. Search only this orbit's three slots.
  const parents = new Int32Array(size ** 3);
  const via = new Uint16Array(parents.length);
  const distance = new Uint8Array(parents.length).fill(255);
  const queue = new Int32Array(parents.length);
  let tail = 0;
  for (let i = 0; i < 3; i++) for (const direction of [0, 1]) {
    const key = pack(...[i, i + (direction ? 2 : 1), i + (direction ? 1 : 2)]
      .map(j => roots[j % 3]));
    parents[key] = -1 - direction;
    distance[key] = 0;
    queue[tail++] = key;
  }
  for (let head = 0; head < tail; head++) {
    const key = queue[head];
    const a = Math.floor(key / square), b = Math.floor(key / size) % size, c = key % size;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const next = pack(row[a], row[b], row[c]);
      if (distance[next] !== 255) continue;
      parents[next] = key + 1;
      via[next] = i;
      distance[next] = distance[key] + 1;
      queue[tail++] = next;
    }
  }
  return { parents, via, distance };
}

// options.legacyFinish (tests only) skips the improved finisher.
export function solveLayeredMinx(size, state, report = () => {}, onMoves = () => {}, options = {}) {
  const puzzle = new LayeredMinx(size);
  if (state.length !== puzzle.state.length) throw new Error('Layer count does not match the puzzle');
  puzzle.state = state.slice();
  if (puzzle.solved) return [];
  const stages = [];
  let generated = 0;
  const decode = move => ({
    face: Math.floor((move >> 1) / puzzle.depth),
    layer: (move >> 1) % puzzle.depth + 1,
    direction: move % 2 ? -1 : 1,
  });
  const recordStage = (name, moves) => {
    if (moves.length) stages.push({ name, moves });
    generated += moves.length;
  };
  const addStage = (name, moves) => {
    if (moves.length) onMoves(name, moves);
    recordStage(name, moves);
  };
  if (size >= 4) {
    report('Greedy centers');
    recordStage('Greedy centers', greedyCenterMoves(puzzle,
      (stage, count) => report(stage, { generated: count }),
      moves => onMoves('Greedy centers', moves)));
    if (puzzle.solved) return stages;
  }
  report('Corners and middle edges', { generated });
  const coreName = 'Corners and middle edges';
  const core = solveMegaminx(projection(puzzle), () => {}, (_, moves) => {
    for (const { face, direction } of moves) puzzle.turn(face, direction);
    onMoves(coreName, moves);
  }).flatMap(stage => stage.moves);
  recordStage(coreName, core);
  if (puzzle.solved) return stages;

  report('Generating slice algorithms', { generated });
  const afterCore = puzzle.state.slice();
  try {
    if (options.legacyFinish) throw new Error('Legacy finisher requested');
    const finish = improvedFinish(puzzle, decode, report, generated);
    addStage('Wings and centers', finish);
    return stages;
  } catch {
    // Keep the upstream finisher as a verified fallback.
    report('Fallback slice finisher', { generated });
    puzzle.state.set(afterCore);
    legacyFinish(size, puzzle, decode, report, generated, addStage, recordStage, onMoves);
    return stages;
  }
}

function improvedFinish(puzzle, decode, report, generated) {
  const actions = facesFor(puzzle);
  const model = { ...rigidPieces(puzzle, actions), actions, cycleCache: new Map(), cacheLimit: 4,
    home: Uint8Array.from(puzzle.stickers, tile => tile.face) };
  findSeeds(model, actions, puzzle.depth);
  findConjugateSeeds(model, actions, puzzle.depth);
  const { orbits } = model;
  // Symmetries depend only on the size; reuse them across solves in the worker.
  const symmetryKey = puzzle.state.length;
  if (!symmetryCache.has(symmetryKey)) symmetryCache.set(symmetryKey, minxSymmetries(puzzle));
  const symmetries = symmetryCache.get(symmetryKey);
  model.symmetries = symmetries;
  model.depth = puzzle.depth;
  expandSeeds(model, symmetries, puzzle.depth);
  orbits.forEach(orbit => orbit.entries.forEach((entry, i) => { entry.index = i; }));
  // Coupled center orbits go before pure cycles can overwrite their working space.
  const order = orbits.flatMap((orbit, id) => {
    if (orbit.core || orbit.pieces.length === 1) return [];
    orbit.seeds.sort((a, b) => a.conflicts.length - b.conflicts.length || a.action.word.length - b.action.word.length);
    return [{ id, priority: orbit.seeds[0]?.conflicts.length ?? Infinity }];
  }).sort((a, b) => b.priority - a.priority);
  const start = puzzle.state.slice();
  const finish = finishOrbits(puzzle, model, order, decode, report, generated);
  // Verify the exact move list that will be committed.
  puzzle.state.set(start);
  for (const { face, direction, layer } of finish) puzzle.turn(face, direction, layer);
  if (!puzzle.solved) throw new Error('The generated solution did not verify');
  return finish;
}

// Upstream finisher, kept verbatim as the fallback path.
function legacyFinish(size, puzzle, decode, report, generated, addStage, recordStage, onMoves) {
  const actions = facesFor(puzzle);
  const model = { ...rigidPieces(puzzle, actions), actions, cycleCache: new Map(),
    home: Uint8Array.from(puzzle.stickers, tile => tile.face) };
  const beforeBatch = puzzle.depth >= 3 ? puzzle.state.slice() : null;
  let batch = [];
  if (beforeBatch) {
    report('Batching center cycles', { generated });
    batch = batchCenters(puzzle, model, decode);
    if (puzzle.solved) {
      addStage('Batched centers', batch);
      return;
    }
  }
  findSeeds(model, actions, puzzle.depth);
  const { orbits } = model;
  const order = orbits.flatMap((orbit, id) => {
    if (orbit.core || orbit.pieces.length === 1) return [];
    orbit.seeds.sort((a, b) => a.conflicts.length - b.conflicts.length || a.action.word.length - b.action.word.length);
    return [{ id, priority: orbit.seeds[0]?.conflicts.length ?? Infinity }];
  }).sort((a, b) => b.priority - a.priority);
  const compareFinishes = batch.length > 0 && size <= 50;
  if (!compareFinishes && batch.length) onMoves('Batched centers', batch);
  const batchedFinish = legacyFinishOrbits(puzzle, model, order, decode, report, generated + batch.length,
    compareFinishes ? null : moves => onMoves('Wings and centers', moves));
  let finish = batchedFinish;
  if (compareFinishes) {
    puzzle.state.set(beforeBatch);
    report('Comparing finish without batches', { generated });
    const directFinish = legacyFinishOrbits(puzzle, model, order, decode, report, generated);
    if (directFinish.length <= batch.length + batchedFinish.length) {
      finish = directFinish;
      batch = [];
    }
  }
  const save = compareFinishes ? addStage : recordStage;
  save('Batched centers', batch);
  save('Wings and centers', finish);
}

function legacyFinishOrbits(puzzle, model, order, decode, report, generated, commit = null) {
  const { orbits } = model;
  const done = new Set();
  let pending = [];
  const published = [];
  const publish = turns => {
    const moves = turns.map(decode);
    for (const move of moves) published.push(move);
    if (moves.length) commit(moves);
  };
  const orbitStart = performance.now();
  let lastUpdate = orbitStart;
  for (const [i, { id }] of order.entries()) {
    const orbit = orbits[id];
    const offsets = assignTargets(model, puzzle, orbit);
    if (offsets.some((target, j) => target !== j)) {
      const seed = orbit.seeds.find(candidate => candidate.conflicts.every(other => !done.has(other)));
      if (!seed) throw new Error('Could not generate an insertion for this orbit');
      const table = cycleTable(model, orbit, seed);
      let word = planOrbit(offsets.slice(), table, seed, puzzle.depth);
      if (!seed.conflicts.length && model.pieces[orbit.pieces[0]].length === 1) {
        const alternative = assignTargets(model, puzzle, orbit, true);
        if (alternative.some((target, i) => target !== offsets[i])) {
          const candidate = planOrbit(alternative, table, seed, puzzle.depth);
          if (candidate.length < word.length) word = candidate;
        }
      }
      for (const turn of word) {
        const { face, direction, layer } = decode(turn);
        puzzle.turn(face, direction, layer);
      }
      pending.push(...word);
    }
    if (commit && pending.length >= 2048) {
      pending = simplifySlices(pending, puzzle.depth);
      if (pending.length > 128) {
        publish(pending.slice(0, -128));
        pending = pending.slice(-128);
      }
    }
    done.add(id);
    const completed = i + 1, now = performance.now();
    if (now - lastUpdate >= 150 || completed === order.length) {
      lastUpdate = now;
      report(`Slice orbit ${completed.toLocaleString()} of ${order.length.toLocaleString()}`, {
        generated: generated + published.length + pending.length,
        completed, total: order.length,
        remainingSeconds: (now - orbitStart) / completed * (order.length - completed) / 1000,
      });
    }
  }
  if (!puzzle.solved) throw new Error('The generated solution did not verify');
  const tail = simplifySlices(pending, puzzle.depth);
  if (!commit) return tail.map(decode);
  publish(tail);
  return published;
}

// Every symmetry of the dodecahedron carries a seed commutator to another
// seed of the same length. Using all images as BFS roots shortens setups.
function expandSeeds(model, symmetries, depth) {
  const { orbits, orbitOf, pieceOf, pieces } = model;
  const found = orbits.map(() => new Map());
  for (const orbit of orbits) for (const seed of orbit.seeds) for (const g of symmetries) {
    const map = piece => pieceOf[g.perm[pieces[piece][0]]];
    const cycle = seed.cycle.map(map);
    const target = orbitOf[cycle[0]];
    const conflicts = seed.conflicts.map(id => orbitOf[map(orbits[id].pieces[0])]).sort((a, b) => a - b);
    const start = cycle.indexOf(Math.min(...cycle));
    const canonical = [0, 1, 2].map(i => cycle[(start + i) % 3]);
    const key = canonical.join(',') + '|' + conflicts.join(',');
    const known = found[target].get(key);
    if (known && known.word.length <= seed.action.word.length) continue;
    found[target].set(key, { word: transformWord(seed.action.word, g, depth), cycle: canonical, conflicts });
  }
  orbits.forEach((orbit, id) => { orbit.entries = [...found[id].values()]; });
}

function orbitRows(model, orbit) {
  const ids = new Map(orbit.pieces.map((piece, i) => [piece, i]));
  const moves = [];
  const seen = new Set();
  for (const i of orbit.turns) for (const direction of [0, 1]) {
    const action = model.actions[i];
    const perm = direction ? action.backward : action.forward;
    const row = Uint8Array.from(orbit.pieces, piece =>
      ids.get(model.pieceOf[destination(perm, model.pieces[piece][0])]));
    if (row.every((value, j) => value === j)) continue;
    const signature = String.fromCharCode(...row);
    if (seen.has(signature)) continue;
    seen.add(signature);
    moves.push({ turn: i * 2 + direction, row });
  }
  return { ids, moves };
}

// Cheapest conjugated seed for every three-cycle of one orbit, where
// cost = seed length + 2 x setup length (a multi-source Dijkstra). A cycle,
// its rotations and its inverse share one cost (invert the seed), so the
// search runs over unordered triples a < b < c and tracks the orientation.
function seedTable(model, orbitId, entries) {
  const orbit = model.orbits[orbitId];
  const key = orbitId + ':' + entries.map(entry => entry.index).join(',');
  let table = model.cycleCache.get(key);
  if (table) return table;
  if (!orbit.rows) orbit.rows = orbitRows(model, orbit);
  const rotations = orbitRotations(model, orbit);
  table = rotations ? classTable(model, orbit, entries, rotations) : fullTable(orbit, entries);
  if (model.cycleCache.size >= model.cacheLimit) model.cycleCache.delete(model.cycleCache.keys().next().value);
  model.cycleCache.set(key, table);
  return table;
}

// Sorted key times two, plus the parity of (x, y, z) against sorted order.
function tripleKey(size) {
  const square = size * size;
  return (x, y, z) => {
    let t, odd = 0;
    if (x > y) { t = x; x = y; y = t; odd ^= 1; }
    if (y > z) { t = y; y = z; z = t; odd ^= 1; }
    if (x > y) { t = x; x = y; y = t; odd ^= 1; }
    return (x * square + y * size + z) * 2 + odd;
  };
}

// The 60 rotations act on every non-core orbit simply transitively (exactly
// one rotation carries a piece to any other). Returns the piece maps, or null
// when an orbit does not have that shape.
function orbitRotations(model, orbit) {
  if (orbit.rotations !== undefined) return orbit.rotations;
  orbit.rotations = null;
  const { ids } = orbit.rows;
  const n = ids.size;
  const syms = [], maps = [];
  const toZero = new Int16Array(n).fill(-1);
  for (const g of model.symmetries) {
    if (g.flip) continue;
    const map = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const j = ids.get(model.pieceOf[g.perm[model.pieces[orbit.pieces[i]][0]]]);
      if (j === undefined) return null;
      map[i] = j;
    }
    const source = map.indexOf(0);
    if (toZero[source] !== -1) return null;
    toZero[source] = syms.length;
    syms.push(g);
    maps.push(map);
  }
  if (toZero.some(g => g < 0)) return null;
  orbit.rotations = { syms, maps, toZero };
  return orbit.rotations;
}

// The same search on classes of triples under rotation. Costs are rotation
// invariant (rows and entries are closed under rotation), so each class is
// represented by its sorted triple (0, y, z) and words are carried between
// class members by transformWord: about 60 times fewer states.
function classTable(model, orbit, entries, { syms, maps, toZero }) {
  const { ids, moves } = orbit.rows;
  const n = ids.size, depth = model.depth;
  let cg = 0, cp = 0;
  // Class key of the ordered cycle (x, y, z); cg is the rotation taking it to
  // (0, u, v) and cp the parity of (0, u, v) against sorted order.
  const canon = (x, y, z) => {
    let best = Infinity;
    for (let r = 0; r < 3; r++) {
      const g = toZero[x], map = maps[g], u = map[y], v = map[z];
      const key = u < v ? u * n + v : v * n + u;
      if (key < best) { best = key; cg = g; cp = u > v ? 1 : 0; }
      const t = x; x = y; y = z; z = t;
    }
    return best;
  };
  const total = n * n;
  const parents = new Int32Array(total);
  const via = new Uint16Array(total);
  const sym = new Uint8Array(total);
  const orient = new Uint8Array(total);
  const cost = new Uint8Array(total).fill(255);
  const roots = [];
  for (const [e, { word, cycle }] of entries.entries()) {
    const k = canon(ids.get(cycle[0]), ids.get(cycle[1]), ids.get(cycle[2]));
    if (cost[k] <= word.length) continue;
    if (cost[k] === 255) roots.push(k);
    cost[k] = word.length;
    orient[k] = cp;
    sym[k] = cg;
    parents[k] = -1 - e;
  }
  roots.sort((a, b) => cost[a] - cost[b]);
  const queue = new Int32Array(total);
  let head = 0, tail = 0, r = 0;
  for (;;) {
    let k;
    if (r < roots.length && (head === tail || cost[roots[r]] <= cost[queue[head]])) {
      k = roots[r++];
      if (parents[k] > 0) continue;
    } else if (head < tail) k = queue[head++];
    else break;
    const next = cost[k] + 2;
    if (next >= 255) continue;
    const y = (k / n) | 0, z = k % n, o = orient[k];
    for (let i = 0; i < moves.length; i++) {
      const row = moves[i].row;
      const m = canon(row[0], row[y], row[z]);
      if (cost[m] <= next || (cost[m] !== 255 && parents[m] >= 0)) continue;
      cost[m] = next;
      orient[m] = o ^ cp;
      sym[m] = cg;
      parents[m] = k + 1;
      via[m] = i;
      queue[tail++] = m;
    }
  }
  // Expand class costs to every unordered triple for fast scoring.
  const sortKey = tripleKey(n);
  const full = new Uint8Array(n ** 3).fill(255);
  for (let k = 0; k < total; k++) {
    if (cost[k] === 255) continue;
    const y = (k / n) | 0, z = k % n;
    for (const map of maps) full[sortKey(map[0], map[y], map[z]) >> 1] = cost[k];
  }
  const memo = new Map();
  const classWord = k => {
    let word = memo.get(k);
    if (word) return word;
    const p = parents[k];
    const base = p < 0 ? entries[-p - 1].word
      : [moves[via[k]].turn ^ 1, ...classWord(p - 1), moves[via[k]].turn];
    word = transformWord(base, syms[sym[k]], depth);
    memo.set(k, word);
    return word;
  };
  const word = (a, b, c) => {
    const k = canon(a, b, c);
    if (cost[k] === 255) throw new Error('Unsupported three-cycle');
    const g = cg, flip = cp ^ orient[k];
    const base = classWord(k);
    return transformWord(flip ? inverse(base) : base, syms[toZero[maps[g][0]]], depth);
  };
  return { score: (a, b, c) => full[sortKey(a, b, c) >> 1], word };
}

function fullTable(orbit, entries) {
  const { ids, moves } = orbit.rows;
  const size = ids.size;
  const sortKey = tripleKey(size), square = size * size;
  const total = size ** 3;
  const parents = new Int32Array(total);
  const via = new Uint16Array(total);
  const orient = new Uint8Array(total);
  const cost = new Uint8Array(total).fill(255);
  const roots = [];
  for (const [e, { word, cycle }] of entries.entries()) {
    const [x, y, z] = cycle.map(piece => ids.get(piece));
    const packed = sortKey(x, y, z), k = packed >> 1;
    if (cost[k] <= word.length) continue;
    if (cost[k] === 255) roots.push(k);
    cost[k] = word.length;
    orient[k] = packed & 1;
    parents[k] = -1 - e;
  }
  roots.sort((a, b) => cost[a] - cost[b]);
  const rowCount = moves.length;
  const flat = new Uint8Array(rowCount * size);
  moves.forEach(({ row }, i) => flat.set(row, i * size));
  const queue = new Int32Array(total);
  let head = 0, tail = 0, r = 0;
  for (;;) {
    let k;
    // Merge the sorted roots with the FIFO queue; both pop in cost order.
    if (r < roots.length && (head === tail || cost[roots[r]] <= cost[queue[head]])) {
      k = roots[r++];
      if (parents[k] > 0) continue; // improved and queued through a setup
    } else if (head < tail) k = queue[head++];
    else break;
    const next = cost[k] + 2;
    if (next >= 255) continue;
    const a = (k / square) | 0, b = ((k / size) | 0) % size, c = k % size, o = orient[k];
    for (let i = 0, base = 0; i < rowCount; i++, base += size) {
      const packed = sortKey(flat[base + a], flat[base + b], flat[base + c]), n = packed >> 1;
      // Only unseen triples and roots not yet expanded can still improve.
      if (cost[n] <= next || (cost[n] !== 255 && parents[n] >= 0)) continue;
      cost[n] = next;
      orient[n] = o ^ (packed & 1);
      parents[n] = k + 1;
      via[n] = i;
      queue[tail++] = n;
    }
  }
  const word = (a, b, c) => {
    const packed = sortKey(a, b, c);
    let k = packed >> 1;
    if (cost[k] === 255) throw new Error('Unsupported three-cycle');
    const flip = (packed & 1) ^ orient[k];
    const setup = [];
    while (parents[k] > 0) {
      setup.push(moves[via[k]].turn ^ 1);
      k = parents[k] - 1;
    }
    const seed = entries[-parents[k] - 1].word;
    return [...setup, ...(flip ? inverse(seed) : seed), ...inverse(setup)];
  };
  return { score: (a, b, c) => cost[sortKey(a, b, c) >> 1], word };
}

// Keep the few cheapest candidates by table price; the final pick also counts
// how many moves cancel against the end of the sequence planned so far.
function makeShortlist(limit) {
  const items = [];
  return {
    items,
    worst: () => items.length < limit ? Infinity : items[items.length - 1].price,
    add(price, a, b, c, gain) {
      if (items.length >= limit && price >= items[items.length - 1].price) return;
      let i = items.length;
      if (items.length < limit) items.push(null); else i--;
      while (i > 0 && items[i - 1].price > price) { items[i] = items[i - 1]; i--; }
      items[i] = { price, a, b, c, gain };
    },
  };
}

function pickCycle(list, table, tail, depth) {
  let best = null;
  for (const item of list.items) {
    const word = table.word(item.a, item.b, item.c);
    const merged = simplifySlices(tail.concat(word), depth);
    const price = (merged.length - tail.length) / item.gain;
    if (!best || price < best.price) best = { ...item, word, merged, price };
  }
  return best;
}

const shortlistSize = 6, tailSize = 16;

// Wings are all distinct, so their targets are fixed.
function planWings(offsets, table, depth, prefix = []) {
  const sequence = [];
  let tail = prefix.slice(-tailSize);
  for (;;) {
    const open = [...offsets.keys()].filter(j => offsets[j] !== j);
    if (!open.length) return simplifySlices(sequence, depth);
    const list = makeShortlist(shortlistSize);
    for (const a of open) {
      const b = offsets[a];
      for (const c of open) {
        if (c === a || c === b) continue;
        const score = table.score(a, b, c);
        if (score === 255) continue;
        const gain = 1 + Number(offsets[b] === c) + Number(offsets[c] === a);
        const price = score / gain;
        if (price < list.worst()) list.add(price, a, b, c, gain);
      }
    }
    const best = pickCycle(list, table, tail, depth);
    if (!best) throw new Error('Could not place the remaining orbit pieces');
    const { a, b, c } = best;
    sequence.push(...best.word);
    tail = best.merged.slice(-tailSize);
    [offsets[b], offsets[c], offsets[a]] = [offsets[a], offsets[b], offsets[c]];
  }
}

// Centers of one color are interchangeable: choose each three-cycle by the
// colors it fixes, so most cycles place three centers instead of two.
function planCenters(colors, homes, table, depth, prefix = []) {
  const n = colors.length;
  const byHome = new Map();
  for (let i = 0; i < n; i++) {
    if (!byHome.has(homes[i])) byHome.set(homes[i], []);
    byHome.get(homes[i]).push(i);
  }
  const sequence = [];
  let tail = prefix.slice(-tailSize);
  for (;;) {
    const list = makeShortlist(shortlistSize);
    let wrong = 0;
    for (let a = 0; a < n; a++) {
      const x = colors[a];
      if (x === homes[a]) continue;
      wrong++;
      for (const b of byHome.get(x)) {
        const bWas = Number(colors[b] === homes[b]);
        for (let c = 0; c < n; c++) {
          if (c === a || c === b) continue;
          const gain = 1 + Number(colors[b] === homes[c]) + Number(colors[c] === homes[a]) - bWas - Number(colors[c] === homes[c]);
          if (gain <= 0) continue;
          const score = table.score(a, b, c);
          if (score === 255) continue;
          const price = score / gain;
          if (price < list.worst()) list.add(price, a, b, c, gain);
        }
      }
    }
    if (!wrong) return simplifySlices(sequence, depth);
    const best = pickCycle(list, table, tail, depth);
    if (!best) throw new Error('Could not place the remaining orbit pieces');
    const { a, b, c } = best;
    sequence.push(...best.word);
    tail = best.merged.slice(-tailSize);
    [colors[b], colors[c], colors[a]] = [colors[a], colors[b], colors[c]];
  }
}

function finishOrbits(puzzle, model, order, decode, report, generated, commit = null) {
  const { orbits } = model;
  const done = new Set();
  let pending = [];
  const published = [];
  const publish = turns => {
    const moves = turns.map(decode);
    for (const move of moves) published.push(move);
    if (moves.length) commit(moves);
  };
  const orbitStart = performance.now();
  let lastUpdate = orbitStart;
  for (const [i, { id }] of order.entries()) {
    const orbit = orbits[id];
    const isCenter = model.pieces[orbit.pieces[0]].length === 1;
    const colors = Uint8Array.from(orbit.pieces, piece => puzzle.state[model.pieces[piece][0]]);
    const homes = Uint8Array.from(orbit.pieces, piece => model.home[model.pieces[piece][0]]);
    const unsolved = isCenter ? colors.some((color, j) => color !== homes[j]) : null;
    const offsets = isCenter ? null : assignTargets(model, puzzle, orbit);
    if (isCenter ? unsolved : offsets.some((target, j) => target !== j)) {
      const entries = orbit.entries.filter(entry => entry.conflicts.every(other => !done.has(other)));
      if (!entries.length) throw new Error('Could not generate an insertion for this orbit');
      const table = seedTable(model, id, entries);
      const prefix = simplifySlices(pending.slice(-64), puzzle.depth);
      const word = isCenter ? planCenters(colors, homes, table, puzzle.depth, prefix) : planWings(offsets, table, puzzle.depth, prefix);
      for (const turn of word) {
        const { face, direction, layer } = decode(turn);
        puzzle.turn(face, direction, layer);
      }
      pending.push(...word);
    }
    if (commit && pending.length >= 2048) {
      pending = simplifySlices(pending, puzzle.depth);
      // Keep a tail so upcoming orbits can still cancel nearby moves.
      if (pending.length > 128) {
        publish(pending.slice(0, -128));
        pending = pending.slice(-128);
      }
    }
    done.add(id);
    const completed = i + 1, now = performance.now();
    if (now - lastUpdate >= 150 || completed === order.length) {
      lastUpdate = now;
      report(`Slice orbit ${completed.toLocaleString()} of ${order.length.toLocaleString()}`, {
        generated: generated + published.length + pending.length,
        completed, total: order.length,
        remainingSeconds: (now - orbitStart) / completed * (order.length - completed) / 1000,
      });
    }
  }
  if (!puzzle.solved) throw new Error('The generated solution did not verify');
  const tail = simplifySlices(pending, puzzle.depth);
  if (!commit) return tail.map(decode);
  publish(tail);
  return published;
}

function planOrbit(offsets, table, seed, depth) {
  const sequence = [];
  for (;;) {
    const open = [...offsets.keys()].filter(j => offsets[j] !== j);
    if (!open.length) return simplifySlices(sequence, depth);
    let best, cost = Infinity;
    for (const a of open) {
      const b = offsets[a];
      for (const c of open) {
        if (c === a || c === b) continue;
        const distance = table.score(a, b, c);
        if (distance === 255) continue;
        const gain = 1 + Number(offsets[b] === c) + Number(offsets[c] === a);
        const price = (seed.action.word.length + 2 * distance) / gain;
        if (price < cost) { best = [a, b, c]; cost = price; }
      }
    }
    if (!best) throw new Error('Could not place the remaining orbit pieces');
    const [a, b, c] = best;
    sequence.push(...table.word(a, b, c));
    [offsets[b], offsets[c], offsets[a]] = [offsets[a], offsets[b], offsets[c]];
  }
}

// Parallel slice turns commute. Keep each run in first-seen order while
// cancelling powers modulo five, including when an entire run disappears.
function simplifySlices(sequence, depth) {
  const runs = [];
  for (const turn of sequence) {
    const slice = turn >> 1, axis = parallelAxes[Math.floor(slice / depth)];
    let run = runs.at(-1);
    if (run?.axis !== axis) {
      run = { axis, powers: new Map() };
      runs.push(run);
    }
    const previous = run.powers.get(slice) ?? 0;
    const power = (previous + (turn % 2 ? -1 : 1) + 7) % 5 - 2;
    if (power) run.powers.set(slice, power);
    else run.powers.delete(slice);
    if (!run.powers.size) runs.pop();
  }
  const result = [];
  for (const { powers } of runs) {
    for (const [slice, power] of powers) {
      for (let i = 0; i < Math.abs(power); i++) result.push(slice * 2 + Number(power < 0));
    }
  }
  return result;
}

function facesFor(puzzle) {
  return Array.from({ length: 12 * puzzle.depth }, (_, i) => {
    const entries = puzzle.permutation(Math.floor(i / puzzle.depth), i % puzzle.depth + 1);
    const forward = new Map(), backward = new Map();
    for (let j = 0; j < entries.length; j += 2) {
      forward.set(entries[j], entries[j + 1]);
      backward.set(entries[j + 1], entries[j]);
    }
    return { forward, backward, word: [i * 2] };
  });
}

function combineSlices(turns) {
  const forward = new Map(), backward = new Map();
  const word = [];
  // These turns are distinct slices along one axis, so their supports are disjoint.
  for (const turn of turns) {
    for (const [from, to] of turn.forward) forward.set(from, to);
    for (const [from, to] of turn.backward) backward.set(from, to);
    word.push(...turn.word);
  }
  return { forward, backward, word };
}

function batchCenters(puzzle, model, decode) {
  const { depth, state } = puzzle;
  const { actions, home, pieces, pieceOf, orbitOf } = model;
  const moves = [];
  for (let face = 1; face < 12; face++) {
    for (let layer = 1; layer < depth; layer++) {
      const cross = commutation(actions[0], actions[face * depth + layer]);
      if (!cross.forward.size) continue;
      for (const reversed of [false, true]) {
        const turns = [], expected = new Map(), usedOrbits = new Set();
        let totalGain = 0;
        for (let slice = 1; slice < depth; slice++) {
          const turn = actions[slice];
          const single = commutation(cross, turn);
          const forward = reversed ? single.backward : single.forward;
          if (forward.size !== 3) continue;
          const IDs = [...forward.keys()];
          const orbit = orbitOf[pieceOf[IDs[0]]];
          if (usedOrbits.has(orbit) || IDs.some(id => pieces[pieceOf[id]].length !== 1 || orbitOf[pieceOf[id]] !== orbit)) continue;
          let gain = 0;
          for (const [from, to] of forward) gain += Number(state[from] === home[to]) - Number(state[from] === home[from]);
          if (gain <= 0) continue;
          turns.push(turn);
          totalGain += gain;
          usedOrbits.add(orbit);
          for (const [from, to] of forward) expected.set(from, to);
        }
        if (turns.length < 2 || totalGain < turns.length * 2) continue;
        const batch = commutation(cross, combineSlices(turns));
        const actual = reversed ? batch.backward : batch.forward;
        if (actual.size !== expected.size || [...expected].some(([from, to]) => actual.get(from) !== to)) continue;
        for (const move of simplify(reversed ? inverse(batch.word) : batch.word).map(decode)) {
          puzzle.turn(move.face, move.direction, move.layer);
          moves.push(move);
        }
      }
    }
  }
  return moves;
}

export function generateCenterCommutators(size) {
  const puzzle = new LayeredMinx(size);
  const { depth } = puzzle;
  const actions = facesFor(puzzle);
  const model = rigidPieces(puzzle, actions);
  const results = new Map();

  function record(action) {
    const cycles = new Map();
    for (const [slot, to] of action.forward) {
      const piece = model.pieceOf[slot];
      if (model.pieces[piece].length !== 1) return;
      const orbit = model.orbitOf[piece];
      if (!cycles.has(orbit)) cycles.set(orbit, new Map());
      cycles.get(orbit).set(slot, to);
    }
    if (!cycles.size) return;
    for (const changes of cycles.values()) {
      if (changes.size !== 3) return;
      const a = changes.keys().next().value;
      const b = changes.get(a), c = changes.get(b);
      if (changes.get(c) !== a) return;
    }
    const signature = [...action.forward].sort(([a], [b]) => a - b).join(';');
    const word = simplify(action.word);
    if (!results.has(signature) || results.get(signature).word.length > word.length) results.set(signature, {
      word,
      cycles: [...cycles].map(([orbit, changes]) => {
        const a = changes.keys().next().value, b = changes.get(a);
        return { orbit, stickers: [a, b, changes.get(b)] };
      }),
    });
    return [...cycles.keys()];
  }

  for (let face = 1; face < 12; face++) {
    for (let layer = 0; layer < depth; layer++) {
      const cross = commutation(actions[0], actions[face * depth + layer]);
      if (!cross.forward.size) continue;
      record(cross);
      for (let axis = 0; axis < 12; axis++) {
        const batch = [], included = new Set();
        for (let first = 1; first < depth; first++) {
          const a = actions[axis * depth + first];
          if (!a.forward.size) continue;
          const isolated = record(commutation(cross, a));
          if (isolated && isolated.every(orbit => !included.has(orbit))) {
            batch.push(a);
            for (const orbit of isolated) included.add(orbit);
          }
          for (let second = first + 1; second < depth; second++) {
            const b = actions[axis * depth + second];
            record(commutation(cross, combineSlices([a, b])));
          }
        }
        if (batch.length > 2) record(commutation(cross, combineSlices(batch)));
      }
    }
  }

  return [...results.values()].map(({ word, cycles }) => ({
    moves: word.map(turn => ({
      face: Math.floor((turn >> 1) / depth),
      layer: (turn >> 1) % depth + 1,
      direction: turn % 2 ? -1 : 1,
    })),
    cycles,
  })).sort((a, b) => b.cycles.length - a.cycles.length || a.moves.length - b.moves.length);
}
