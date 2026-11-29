import { canPlanLargerHypercube, hypercube } from './model.mjs?v=9';
import { solveHyperCorners } from './hyper-corners.mjs';
import { solveHypercube } from './hyper-solver.mjs?v=2';
import { solveMoves } from './ndsolve.mjs';

const invert = word => word.slice().reverse().map(move => move ^ 1);
const commutator = (a, b) => [...a, ...b, ...invert(a), ...invert(b)];
const nested = (a, b, c) => commutator(commutator([a], [b]), [c]);

// These pairs of setup words share just one moving piece. Their
// commutators cycle three pieces in one orbit and fix every other orbit.
const seedsByWidth = {
  3: commutator(nested(0, 24, 0), nested(0, 26, 70)),
  2: commutator(nested(0, 24, 2), nested(0, 26, 74)),
  1: commutator(nested(2, 18, 4), nested(0, 66, 90)),
};
const mixedSeeds = {
  '2:1': commutator(nested(0, 30, 4), nested(0, 32, 94)),
  '1:1': commutator(nested(2, 22, 4), nested(2, 78, 54)),
  '1:2': commutator(nested(2, 34, 4), nested(4, 44, 88)),
};

function midpointProjection(puzzle, input) {
  const { n } = puzzle, mid = (n - 1) / 2;
  const coordinates = [0, mid, n - 1];
  const state = Uint8Array.from({ length: 216 }, (_, id) => {
    const cell = Math.floor(id / 27), offset = id % 27;
    const [a, b, c] = [Math.floor(offset / 9), Math.floor(offset / 3) % 3, offset % 3].map(i => coordinates[i]);
    return input[((cell * n + a) * n + b) * n + c];
  });
  if (state.every((value, id) => value === Math.floor(id / 27))) return [];
  return solveHypercube(state, solveMoves, 3).map(({ index, direction }) => ({
    index: Math.floor(index / 3) * n + coordinates[index % 3],
    direction,
  }));
}

function seedFor(size, width, middles) {
  if (size === 4) return seedsByWidth[width];
  if (middles > 0) return mixedSeeds[`${width}:${middles}`];
  const layers = [0, 1, 3, 4];
  return seedsByWidth[width].map(move =>
    2 * (Math.floor(move / 8) * size + layers[(move >> 1) % 4]) + (move & 1));
}

function model(puzzle) {
  const size = puzzle.n, area = size ** 3, count = puzzle.home.length;
  const pieces = [], positions = [];
  const Index = count <= 65_536 ? Uint16Array : Uint32Array;
  const pieceOf = new Index(count);
  const positionIds = new Map();
  for (let sticker = 0; sticker < count; sticker++) {
    const cell = Math.floor(sticker / area), offset = sticker % area;
    const coordinates = [Math.floor(offset / size ** 2), Math.floor(offset / size) % size, offset % size];
    coordinates.splice(cell >> 1, 0, cell % 2 ? 0 : size - 1);
    const key = coordinates.join(',');
    if (!positionIds.has(key)) {
      positionIds.set(key, pieces.length);
      pieces.push([]);
      positions.push(coordinates);
    }
    const piece = positionIds.get(key);
    pieceOf[sticker] = piece;
    pieces[piece].push(sticker);
  }
  const actions = puzzle.moves.flatMap(move => [1, -1].map(direction =>
    Index.from(puzzle.home, (_, id) => puzzle.destination(id, move, direction))));
  const orbits = [], included = new Set();
  const orbitOf = new Uint32Array(pieces.length);
  for (let piece = 0; piece < pieces.length; piece++) {
    if (included.has(piece)) continue;
    const orbit = [piece];
    included.add(piece);
    for (const source of orbit) for (const action of actions) {
      orbitOf[source] = orbits.length;
      const target = pieceOf[action[pieces[source][0]]];
      if (included.has(target)) continue;
      included.add(target);
      orbit.push(target);
    }
    orbits.push(orbit);
  }
  return { size, area, count, pieces, positions, pieceOf, actions, orbits, orbitOf };
}

function isolatedSeeds(geometry) {
  const { size, count, pieces, pieceOf, actions, orbitOf } = geometry;
  const seeds = new Map();
  // A rotation preserves each coordinate's distance from the midpoint.
  // Lift the small recipes by choosing which radii their layers address.
  const last = size - 1, middle = last / 2;
  const realRadii = Array.from({ length: Math.ceil(middle) - 1 }, (_, id) => id + 1);
  const radii = Number.isInteger(middle) ? [...realRadii, middle] : realRadii;
  const signed = layer => layer === last - layer ? [layer] : [layer, last - layer];
  function record(sourceSize, params, layers) {
    const ids = params.map((id, i) =>
      2 * (Math.floor(id / (2 * sourceSize)) * size + layers[i]) + (id & 1));
    const word = commutator(nested(...ids.slice(0, 3)), nested(...ids.slice(3)));
    let orbit;
    const affected = new Set();
    for (let from = 0; from < count; from++) {
      let to = from;
      for (const move of word) to = actions[move][to];
      if (to === from) continue;
      const piece = pieceOf[from], group = orbitOf[piece];
      if ((orbit !== undefined && orbit !== group) || seeds.has(group)) return;
      if (pieceOf[to] === piece) return;
      orbit = group;
      affected.add(piece);
      if (affected.size > 3) return;
      let twice = to;
      for (const move of word) twice = actions[move][twice];
      for (const move of word) twice = actions[move][twice];
      if (twice !== from) return;
    }
    if (affected.size === 3 && pieces[affected.values().next().value].length < 4) seeds.set(orbit, word);
  }
  function lift(sourceSize, params, choices) {
    const layers = [];
    function visit(i) {
      if (i === params.length) {
        record(sourceSize, params, layers);
        return;
      }
      for (const layer of choices[(params[i] >> 1) % sourceSize]) {
        layers.push(layer);
        visit(i + 1);
        layers.pop();
      }
    }
    visit(0);
  }
  for (const x of realRadii) {
    const choices = [[0], [x], [last - x], [last]];
    for (const params of [[0, 24, 0, 0, 26, 70], [0, 24, 2, 0, 26, 74], [2, 18, 4, 0, 66, 90]]) {
      lift(4, params, choices);
    }
    for (const y of radii) {
      if (x === y) continue;
      const choices = [[0], [x], signed(y), [last - x], [last]];
      for (const params of [[0, 30, 4, 0, 32, 94], [2, 22, 4, 2, 78, 54], [2, 34, 4, 4, 44, 88]]) {
        lift(5, params, choices);
      }
      for (const z of radii) {
        if (z === x || z === y) continue;
        // A face piece can have three distinct inner radii. Change one
        // selector in the two-radius recipe and check which side it isolates.
        for (const i of signed(x)) for (const j of signed(y)) for (const k of signed(z)) {
          for (const layers of [[i, k, j, i, last, j], [i, i, j, k, last, j], [k, i, j, i, last, j],
            [i, i, j, i, last, k], [i, i, k, i, last, j]]) {
            record(5, [2, 22, 4, 2, 78, 54], layers);
          }
        }
      }
    }
  }
  return seeds;
}

function supportsOrientation(orbit, geometry) {
  const { size, positions, pieces, area } = geometry;
  const slots = pieces[orbit[0]];
  if (slots.length === 1) return false;
  if (slots.length > 2) return true;
  const axes = slots.map(slot => Math.floor(slot / area) >> 1);
  const inner = positions[orbit[0]].filter((_, axis) => !axes.includes(axis));
  const [a, b] = inner.map(value => Math.abs(2 * value - (size - 1)));
  return a === b || a === 0 || b === 0;
}

function placement(orbit, geometry, state, home) {
  const { size, area, pieces, positions } = geometry;
  const width = pieces[orbit[0]].length;
  const needsHandedness = width === 3 || (width === 2 && !supportsOrientation(orbit, geometry));
  function label(id, colors) {
    const slots = pieces[id];
    const byColor = slots.slice().sort((a, b) => colors[a] - colors[b]);
    const key = byColor.map(slot => colors[slot]).join(',');
    if (!needsHandedness) return key;

    // With distinct noncentral inner radii, the signed inner axes and
    // the colored normals form a figure with fixed handedness.
    const basis = byColor.map(slot => Math.floor(slot / area));
    const inner = [0, 1, 2, 3].filter(axis => basis.every(face => (face >> 1) !== axis));
    inner.sort((a, b) => Math.abs(2 * positions[id][a] - (size - 1)) - Math.abs(2 * positions[id][b] - (size - 1)));
    for (const axis of inner) basis.push(2 * axis + Number(positions[id][axis] < size / 2));
    let odd = false;
    for (const [i, value] of basis.entries()) {
      if (value % 2) odd = !odd;
      for (let j = 0; j < i; j++) if (basis[j] > value) odd = !odd;
    }
    return `${key}:${Number(odd)}`;
  }
  const current = orbit.map(piece => label(piece, state));
  const wanted = orbit.map(piece => label(piece, home));
  const target = current.map((key, index) => key === wanted[index] ? index : -1);
  const free = new Set(orbit.keys());
  for (const index of target) free.delete(index);
  for (let i = 0; i < target.length; i++) {
    if (target[i] >= 0) continue;
    const to = [...free].find(index => wanted[index] === current[i]);
    if (to === undefined) throw new Error('The 4D pieces do not match this cube.');
    target[i] = to;
    free.delete(to);
  }
  let odd = false;
  for (let i = 0; i < target.length; i++) for (let j = 0; j < i; j++) {
    if (target[j] > target[i]) odd = !odd;
  }
  if (odd) {
    const j = current.findIndex((key, i) => current.indexOf(key) !== i);
    if (j < 0) throw new Error('The 4D piece orbit has invalid parity.');
    const i = current.indexOf(current[j]);
    [target[i], target[j]] = [target[j], target[i]];
  }
  return target;
}

function cycleFinder(stickers, geometry, seed) {
  const { count, pieceOf, actions } = geometry;
  const length = stickers.length, square = length ** 2;
  const local = new Int16Array(count).fill(-1);
  stickers.forEach((id, i) => { local[id] = i; });
  const maps = actions.map(action => Uint16Array.from(stickers, sticker => local[action[sticker]]));
  const active = stickers.map((_, i) => maps.flatMap((map, move) => map[i] !== i ? [move] : []));
  const afterSeed = sticker => seed.reduce((id, move) => actions[move][id], sticker);
  const first = stickers.find(id => pieceOf[afterSeed(id)] !== pieceOf[id]);
  const second = afterSeed(first), third = afterSeed(second);
  const affected = new Set([pieceOf[first], pieceOf[second], pieceOf[third]]);
  if (affected.size !== 3 || afterSeed(third) !== first) throw new Error('Invalid 4D three-cycle.');
  for (let id = 0; id < count; id++) {
    if (!affected.has(pieceOf[id]) && afterSeed(id) !== id) throw new Error('The 4D three-cycle changes another piece.');
  }
  const code = (a, b, c) => a * square + b * length + c;
  const root = code(local[first], local[second], local[third]);
  const parent = new Int32Array(length ** 3).fill(-1);
  const via = new Uint16Array(parent.length), queue = new Uint32Array(parent.length);
  parent[root] = root;
  queue[0] = root;
  let head = 0, tail = 1;
  const reverseSeed = invert(seed);
  return (a, b, c) => {
    const x = local[a], y = local[b], z = local[c];
    const targets = [code(x, y, z), code(y, z, x), code(z, x, y), code(x, z, y), code(z, y, x), code(y, x, z)];
    while (head < tail && targets.every(key => parent[key] < 0)) {
      const key = queue[head++];
      const i = Math.floor(key / square), j = Math.floor(key / length) % length, k = key % length;
      function visit(id) {
        const map = maps[id];
        const next = code(map[i], map[j], map[k]);
        if (parent[next] >= 0) return;
        parent[next] = key;
        via[next] = id;
        queue[tail++] = next;
      }
      for (const id of active[i]) visit(id);
      for (const id of active[j]) if (maps[id][i] === i) visit(id);
      for (const id of active[k]) if (maps[id][i] === i && maps[id][j] === j) visit(id);
    }
    const found = targets.findIndex(key => parent[key] >= 0);
    if (found < 0) throw new Error('No setup found for this 4D three-cycle.');
    const undo = [];
    for (let key = targets[found]; key !== root; key = parent[key]) undo.push(via[key] ^ 1);
    return [...undo, ...(found < 3 ? seed : reverseSeed), ...invert(undo)];
  };
}

export function solveLargerHypercube(input, size, report = () => {}) {
  if (!canPlanLargerHypercube(size)) throw new Error('This 4D size exceeds the solver’s move-table memory budget.');
  const puzzle = hypercube(size);
  if (input.length !== puzzle.home.length) throw new Error('Invalid 4D sticker count.');
  if (input.every((value, id) => value === puzzle.home[id])) return [];
  report('Solving the outer projection');
  const first = size % 2 === 0 ? solveHyperCorners(puzzle, input) : midpointProjection(puzzle, input);
  puzzle.state.set(input);
  for (const { index, direction } of first) puzzle.turn(puzzle.moves[index], direction);

  const geometry = model(puzzle);
  const { actions, pieces, positions, orbits, pieceOf } = geometry;
  if (size > 5) report('Building isolated commutators');
  const generated = size > 5 ? isolatedSeeds(geometry) : null;
  const state = puzzle.state.slice();
  const word = [];
  function execute(sequence, affected) {
    const updates = affected.map(from => {
      const to = sequence.reduce((id, move) => actions[move][id], from);
      if (!affected.includes(to)) throw new Error('The 4D insertion did not stay in its three slots.');
      return { to, color: state[from] };
    });
    for (const { to, color } of updates) state[to] = color;
    for (const move of sequence) {
      if (word.at(-1) === (move ^ 1)) word.pop();
      else if (word.at(-1) === move && word.at(-2) === move) word.splice(-2, 2, move ^ 1);
      else word.push(move);
    }
  }
  for (const [group, orbit] of orbits.entries()) {
    const slots = orbit.map(id => pieces[id]), width = slots[0].length;
    if (slots.every(piece => piece.every(id => state[id] === puzzle.home[id]))) continue;
    report(`Piece group ${group + 1}/${orbits.length}`, group / orbits.length);
    const middles = size === 5 ? positions[orbit[0]].filter(coordinate => coordinate === 2).length : 0;
    const seed = generated ? generated.get(group) : seedFor(size, width, middles);
    if (!seed) throw new Error('No isolated three-cycle for this 4D piece orbit.');
    const target = placement(orbit, geometry, state, puzzle.home);
    const orient = supportsOrientation(orbit, geometry);
    const stickers = orient || width === 1 ? slots.flat() : [slots[0][0]];
    if (!orient && width > 1) {
      const seen = new Set(stickers);
      for (const anchor of stickers) for (const action of actions) {
        const next = action[anchor];
        if (seen.has(next)) continue;
        seen.add(next);
        stickers.push(next);
      }
    }
    let anchors = slots.map(piece => piece[0]);
    if (!orient && width > 1) {
      const byPiece = new Map(stickers.map(slot => [pieceOf[slot], slot]));
      anchors = orbit.map(piece => byPiece.get(piece));
    }
    const cycle = cycleFinder(stickers, geometry, seed);
    for (let a = target.findIndex((to, i) => to !== i); a >= 0; a = target.findIndex((to, i) => to !== i)) {
      const b = target[a], c = target[b] === a ? target.findIndex((to, i) => to !== i && i !== a && i !== b) : target[b];
      execute(cycle(anchors[a], anchors[b], anchors[c]), [...slots[a], ...slots[b], ...slots[c]]);
      [target[a], target[b], target[c]] = [target[c], target[a], target[b]];
    }
    if (!orient) continue;
    const last = slots.at(-1), c = last[0];
    for (const piece of slots.slice(0, -1)) {
      const b = piece[0];
      if (state[b] === puzzle.home[b]) continue;
      const helper = slots.find(other => other !== piece && other !== last), a = helper[0];
      const source = piece.find(id => state[id] === puzzle.home[b]);
      const affected = [...helper, ...piece, ...last];
      execute(invert(cycle(a, source, c)), affected);
      execute(cycle(a, b, c), affected);
    }
  }
  if (!state.every((value, id) => value === puzzle.home[id])) throw new Error('The larger 4D solution did not verify.');
  return [...first, ...word.map(move => ({ index: move >> 1, direction: move % 2 ? -1 : 1 }))];
}
