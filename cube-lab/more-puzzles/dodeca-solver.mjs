const inverse = map => {
  const result = new Uint16Array(map.length);
  map.forEach((to, from) => { result[to] = from; });
  return result;
};
const compose = (a, b) => a.map(to => b[to]);
const commutator = (a, b) => ({
  map: compose(compose(compose(a.map, b.map), inverse(a.map)), inverse(b.map)),
  word: [...a.word, ...b.word, ...a.word.slice().reverse(), ...b.word.slice().reverse()],
});

function modelFor(puzzle) {
  const count = puzzle.state.length;
  const sets = new Map();
  puzzle.stickers.forEach(({ part }, sticker) => {
    if (!sets.has(part)) sets.set(part, []);
    sets.get(part).push(sticker);
  });
  const pieces = [...sets.values()], pieceOf = new Uint16Array(count);
  pieces.forEach((piece, id) => piece.forEach(sticker => { pieceOf[sticker] = id; }));
  const generators = puzzle.moves.map((turn, id) => {
    puzzle.reset();
    puzzle.state.set(Uint8Array.from({ length: count }, (_, i) => i));
    puzzle.turn(turn, 1);
    const low = puzzle.state.slice();
    puzzle.reset();
    puzzle.state.set(Uint8Array.from({ length: count }, (_, i) => i >> 8));
    puzzle.turn(turn, 1);
    if (puzzle.isJumbled()) throw new Error('Dodecacopter half-turn did not settle.');
    const map = Uint16Array.from(low, (byte, i) => byte | puzzle.state[i] << 8);
    // Half-turns are their own inverses, so the sticker readback is also the forward map.
    if (map.some((to, from) => map[to] !== from)) throw new Error('Invalid Dodecacopter half-turn.');
    return { map, word: [id] };
  });
  puzzle.reset();
  const orbitOf = new Int16Array(pieces.length).fill(-1), orbits = [];
  for (const [id] of pieces.entries()) {
    if (orbitOf[id] !== -1) continue;
    const members = [id];
    orbitOf[id] = orbits.length;
    for (const piece of members) for (const { map } of generators) {
      const dest = pieceOf[map[pieces[piece][0]]];
      if (orbitOf[dest] !== -1) continue;
      orbitOf[dest] = orbitOf[id];
      members.push(dest);
    }
    orbits.push({ members, width: pieces[id].length });
  }
  return { pieces, pieceOf, orbitOf, orbits, generators };
}

function buildSeeds(model) {
  const { pieces, pieceOf, orbitOf, orbits, generators } = model;
  // Rotors are flipped first. Petal commutators can disturb the corners and
  // the 60-piece orbit. Corners may disturb only the 60-piece orbit.
  const schedule = orbits.filter(orbit => orbit.members.length > 1)
    .sort((a, b) => a.members.length - b.members.length);
  const rank = new Map(schedule.map((orbit, i) => [orbit, i]));
  const seeds = new Map();
  function record(action) {
    const touched = new Map();
    action.map.forEach((to, from) => {
      if (from === to) return;
      const piece = pieceOf[from], orbit = orbits[orbitOf[piece]];
      if (!touched.has(orbit)) touched.set(orbit, new Set());
      touched.get(orbit).add(piece);
    });
    if ([...touched.keys()].some(orbit => orbit.members.length === 1)) return;
    for (const [orbit, changed] of touched) {
      if (seeds.has(orbit) || changed.size !== 3 ||
          [...touched.keys()].some(other => rank.get(other) < rank.get(orbit))) continue;
      const [piece] = changed;
      const a = pieces[piece][0], b = action.map[a], c = action.map[b];
      if (new Set([piece, pieceOf[b], pieceOf[c]]).size !== 3 || action.map[c] !== a) continue;
      seeds.set(orbit, { ...action, triple: [a, b, c] });
    }
  }
  const pairs = [];
  for (const [i, a] of generators.entries()) for (const b of generators.slice(i + 1)) {
    const pair = commutator(a, b);
    if (!pair.map.some((to, from) => to !== from)) continue;
    record(pair);
    pairs.push(pair);
  }
  for (const pair of pairs) {
    if (seeds.size === schedule.length) break;
    for (const generator of generators) record(commutator(pair, generator));
  }
  if (seeds.size !== schedule.length) throw new Error('Could not initialize all Dodecacopter commutators.');
  return { schedule, seeds };
}

function setupFinder(orbit, seed, model) {
  const { pieces, generators } = model;
  const stickers = orbit.members.flatMap(piece => pieces[piece]);
  const local = new Map(stickers.map((id, index) => [id, index]));
  const size = stickers.length, rowSize = size * size;
  const code = (a, b, c) => a * rowSize + b * size + c;
  const start = code(...seed.triple.map(id => local.get(id)));
  const prev = new Int32Array(size ** 3).fill(-1);
  const via = new Uint8Array(prev.length);
  const queue = new Uint32Array(prev.length);
  const maps = generators.map(({ map }) => stickers.map(id => local.get(map[id])));
  prev[start] = start;
  queue[0] = start;
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const index = queue[head], a = Math.floor(index / rowSize);
    const b = Math.floor(index / size) % size, c = index % size;
    for (const [move, map] of maps.entries()) {
      const next = code(map[a], map[b], map[c]);
      if (prev[next] !== -1) continue;
      prev[next] = index;
      via[next] = move;
      queue[tail++] = next;
    }
  }
  return (a, b, c) => {
    let index = code(local.get(a), local.get(b), local.get(c));
    if (prev[index] === -1) throw new Error('Could not place a Dodecacopter commutator.');
    const undo = [];
    while (index !== start) {
      undo.push(via[index]);
      index = prev[index];
    }
    return [...undo, ...seed.word, ...undo.slice().reverse()];
  };
}

function locatePieces(members, pieces, state, home) {
  const colorsOf = (values, piece) => pieces[piece].map(id => values[id]).sort((a, b) => a - b).join(',');
  const goal = members.map(piece => colorsOf(home, piece));
  const current = members.map(piece => colorsOf(state, piece));
  const target = current.map((key, i) => goal[i] === key ? i : -1);
  const free = new Set(goal.keys());
  for (const id of target) if (id >= 0) free.delete(id);
  for (const i of target.keys()) {
    if (target[i] >= 0) continue;
    const to = [...free].find(j => goal[j] === current[i]);
    if (to === undefined) throw new Error('The colors do not match a legal Dodecacopter state.');
    target[i] = to;
    free.delete(to);
  }
  let odd = false;
  for (const [i, to] of target.entries()) for (let j = 0; j < i; j++) if (target[j] > to) odd = !odd;
  if (odd) {
    const i = current.findIndex((key, j) => current.indexOf(key) !== j);
    if (i < 0) throw new Error('The Dodecacopter piece parity is invalid.');
    const j = current.indexOf(current[i]);
    [target[i], target[j]] = [target[j], target[i]];
  }
  return target;
}

// Search legal edge alignments from the current geometry. No turn history
// is required, and a failed branch never leaves the puzzle changed.
export function alignDodeca(puzzle) {
  if (!puzzle.isJumbled()) return [];
  const original = puzzle.snapshot(), word = [];
  const seen = new Map();
  let remaining = 3500;
  function search(depth, previousEdge) {
    if (!puzzle.isJumbled()) return true;
    if (!depth || --remaining <= 0) return false;
    const checkpoint = puzzle.snapshot();
    const key = previousEdge + ':' + checkpoint.poses.flat(2).map(x => Math.round(x * 1e6)).join(',');
    if ((seen.get(key) ?? -1) >= depth) return false;
    seen.set(key, depth);
    const candidates = puzzle.moves.flatMap(({ edge }) => edge === previousEdge ? [] : puzzle.options(edge));
    candidates.sort((a, b) => Math.abs(Math.sin(a.target)) - Math.abs(Math.sin(b.target)));
    for (const move of candidates) {
      puzzle.turn(move, 1);
      word.push({ index: move.edge, direction: 1, angle: move.angle });
      if (search(depth - 1, move.edge)) return true;
      word.pop();
      puzzle.restore(checkpoint);
      if (remaining <= 0) break;
    }
    return false;
  }
  for (let depth = 1; depth <= 6 && remaining > 0; depth++) {
    if (search(depth, -1)) return word;
  }
  puzzle.restore(original);
  throw new Error('Could not align all edges within the search limit.');
}

export function solveDodeca(puzzle, input) {
  if (!puzzle.isJumbled || puzzle.isJumbled() ||
      input.length !== puzzle.home.length) throw new Error('Select an unjumbled order-3 Dodecacopter.');
  const initial = Uint8Array.from(input), { home } = puzzle;
  if (initial.every((color, id) => color === home[id])) return [];
  const saved = puzzle.state.slice();
  let model;
  try {
    model = modelFor(puzzle);
  } finally {
    puzzle.reset();
    puzzle.state.set(saved);
  }
  const { pieces, generators } = model;
  const { schedule, seeds } = buildSeeds(model);
  let state = initial, buffer = initial.slice();
  const word = [];
  function apply(moves) {
    for (const move of moves) {
      const { map } = generators[move];
      state.forEach((color, from) => { buffer[map[from]] = color; });
      [state, buffer] = [buffer, state];
      if (word.at(-1) === move) word.pop();
      else word.push(move);
    }
  }
  for (const [move, { map }] of generators.entries()) {
    const rotor = model.orbits.find(({ members, width }) => members.length === 1 && width === 2 &&
      pieces[members[0]].some(id => map[id] !== id));
    if (!rotor) throw new Error('Could not identify a Dodecacopter rotor.');
    if (pieces[rotor.members[0]].some(id => state[id] !== home[id])) apply([move]);
  }

  for (const orbit of schedule) {
    const { members, width } = orbit;
    const target = locatePieces(members, pieces, state, home);
    const firstSticker = members.map(piece => pieces[piece][0]);
    if (width === 1 && target.every((to, i) => to === i)) continue;
    const setup = setupFinder(orbit, seeds.get(orbit), model);
    for (let a = target.findIndex((to, i) => to !== i); a >= 0; a = target.findIndex((to, i) => to !== i)) {
      const b = target[a];
      const c = target[b] === a ? target.findIndex((to, i) => to !== i && i !== a && i !== b) : target[b];
      if (c < 0) throw new Error('Could not finish the Dodecacopter permutation.');
      apply(setup(firstSticker[a], firstSticker[b], firstSticker[c]));
      [target[a], target[b], target[c]] = [target[c], target[a], target[b]];
    }
    if (width !== 3) continue;
    const anchor = members.at(-1);
    for (const piece of members.slice(0, -1)) {
      const [goal] = pieces[piece];
      if (state[goal] === home[goal]) continue;
      const source = pieces[piece].find(id => state[id] === home[goal]);
      const [a] = pieces[members.find(id => id !== piece && id !== anchor)];
      const [c] = pieces[anchor];
      // Replacing one orientation in an otherwise identical cycle twists
      // the selected corner and counter-twists the anchor in place.
      apply(setup(a, source, c).reverse());
      apply(setup(a, goal, c));
    }
  }
  if (!state.every((color, id) => color === home[id])) throw new Error('Could not verify the Dodecacopter solution.');
  return word.map(move => ({ turn: puzzle.moves[move], direction: 1 }));
}
