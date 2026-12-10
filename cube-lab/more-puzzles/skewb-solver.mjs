function project(state, slots) {
  return String.fromCharCode(...slots.map(slot => state[slot]));
}

function apply(state, permutation) {
  let next = '';
  for (const source of permutation) next += state[source];
  return next;
}

function invert(permutation) {
  const inverse = [];
  for (let i = 0; i < permutation.length; i++) inverse[permutation.charCodeAt(i)] = i;
  return inverse;
}
const inverseWord = word => word.slice().reverse().map(move => move ^ 1);

function pathTo(state, records) {
  const word = [];
  for (let record = records.get(state); record?.previous !== undefined; record = records.get(record.previous)) {
    word.push(record.move);
  }
  return word.reverse();
}

function orbit(home, permutations) {
  const queue = [home];
  const records = new Map([[home, null]]);
  for (const previous of queue) {
    for (const [move, permutation] of permutations.entries()) {
      const next = apply(previous, permutation);
      if (records.has(next)) continue;
      records.set(next, { previous, move, depth: (records.get(previous)?.depth ?? 0) + 1 });
      queue.push(next);
    }
  }
  return records;
}

function slicePermutation(permutation, slots) {
  return slots.map(slot => slots.indexOf(permutation[slot]));
}

function actionsFor(puzzle, corners, centers) {
  const snapshot = puzzle.state.slice();
  const labels = Uint8Array.from({ length: puzzle.home.length }, (_, i) => i);
  const actions = [];
  try {
    for (const turn of puzzle.moves) for (const direction of [1, -1]) {
      puzzle.state.set(labels);
      puzzle.turn(turn, direction);
      const permutation = puzzle.state;
      actions.push({ corners: slicePermutation(permutation, corners), centers: slicePermutation(permutation, centers) });
    }
  } finally {
    puzzle.state.set(snapshot);
  }
  return actions;
}

function buildTables(actions, homeCorners, homeCenters) {
  // Use one cap per diagonal. These moves leave one tetrahedron of corners
  // in place. A pair of complementary caps rotates the entire puzzle.
  const baseMoves = actions.flatMap((_, move) => (move & 2) === 0 ? [move] : []);
  const rotations = orbit(homeCorners, baseMoves.map(move =>
    actions[move + 2].corners.map(i => actions[move].corners[i])));
  const frames = [...rotations.keys()].map(position =>
    pathTo(position, rotations).flatMap(index => [baseMoves[index], baseMoves[index] + 2]));
  const centersOnly = baseMoves.map(move => actions[move].centers);
  const centerDistances = orbit(homeCenters, centersOnly);
  const centerCount = centerDistances.size;
  const queue = [homeCorners];
  const corners = new Map([[homeCorners, { center: homeCenters, depth: 0 }]]);
  const macros = [], permutations = [];
  let kernel = orbit(homeCenters, permutations);
  for (const previous of queue) {
    const record = corners.get(previous);
    for (const move of baseMoves) {
      const action = actions[move];
      const next = apply(previous, action.corners);
      const center = kernel.size < centerCount ? apply(record.center, action.centers) : null;
      const destination = corners.get(next);
      if (!destination) {
        corners.set(next, { previous, move, center, depth: record.depth + 1 });
        queue.push(next);
      } else if (center !== null && center !== destination.center) {
        // Two paths to the same corner arrangement differ only in the centers.
        const relation = apply(center, invert(destination.center));
        if (kernel.has(relation)) continue;
        const inverse = invert(relation);
        const word = [...pathTo(previous, corners), move, ...inverseWord(pathTo(next, corners))];
        macros.push(word, inverseWord(word));
        permutations.push([...relation].map(value => value.charCodeAt(0)), inverse);
        kernel = orbit(homeCenters, permutations);
      }
    }
  }
  return { corners, kernels: kernel, macros, frames, baseMoves, centerDistances };
}

function shortFinish(corners, centers, actions, tables, fallback) {
  const { baseMoves, centerDistances } = tables;
  const distance = (a, b) => Math.max(tables.corners.get(a).depth, centerDistances.get(b)?.depth ?? 0);
  const word = [];
  function search(a, b, remaining, last) {
    const estimate = distance(a, b);
    if (estimate > remaining) return false;
    if (!estimate) return true;
    for (const move of baseMoves) {
      if ((move >> 1) === last) continue;
      const action = actions[move];
      word.push(move);
      if (search(apply(a, action.corners), apply(b, action.centers), remaining - 1, move >> 1)) return true;
      word.pop();
    }
    return false;
  }
  for (let limit = distance(corners, centers); limit < fallback.length; limit++) {
    if (search(corners, centers, limit, -1)) return word;
  }
  return fallback;
}

function simplify(word) {
  const output = [];
  for (const move of word) {
    const last = output.at(-1);
    if (last === undefined || (last >> 1) !== (move >> 1)) output.push(move);
    else {
      output.pop();
      if (last === move) output.push(move ^ 1);
    }
  }
  return output;
}

// Exact distances for the corner stickers and the centers under all eight
// caps. Each bounds the full cap-turn distance, so their maximum drives an
// optimal IDA* over every cap. A whole-puzzle reorientation costs two cap
// turns here, which the framed base-cap plan pays up front; searching all
// caps lets the reorientation hide inside the solve.
function fullTables(actions, homeCorners, homeCenters) {
  // Integer move tables keep the search free of string work.
  const table = home => {
    const states = [home], index = new Map([[home, 0]]), next = [];
    const perms = actions.map(action => action[home === homeCorners ? 'corners' : 'centers']);
    const codes = new Uint16Array(home.length), buffer = new Uint16Array(home.length);
    for (let i = 0; i < states.length; i++) {
      const current = states[i];
      for (let j = 0; j < codes.length; j++) codes[j] = current.charCodeAt(j);
      for (let move = 0; move < actions.length; move++) {
        const perm = perms[move];
        for (let j = 0; j < buffer.length; j++) buffer[j] = codes[perm[j]];
        const state = String.fromCharCode.apply(null, buffer);
        let id = index.get(state);
        if (id === undefined) { id = states.length; index.set(state, id); states.push(state); }
        next.push(id);
      }
    }
    const moves = Int32Array.from(next), depth = new Uint8Array(states.length).fill(255);
    depth[0] = 0;
    for (let frontier = [0], d = 0; frontier.length; d++) {
      const following = [];
      for (const id of frontier) for (let move = 0; move < actions.length; move++) {
        const to = moves[id * actions.length + move];
        if (depth[to] === 255) { depth[to] = d + 1; following.push(to); }
      }
      frontier = following;
    }
    return { index, moves, depth };
  };
  return { corners: table(homeCorners), centers: table(homeCenters) };
}

const stop = Symbol('stop');
function optimalWord(cornerState, centerState, actions, full, bound, deadline) {
  const { corners, centers } = full, count = actions.length;
  const a0 = corners.index.get(cornerState), b0 = centers.index.get(centerState);
  if (a0 === undefined || b0 === undefined) return null;
  const estimate = (a, b) => Math.max(corners.depth[a], centers.depth[b]);
  const word = [];
  let nodes = 0;
  function search(a, b, remaining, last) {
    const value = estimate(a, b);
    if (value > remaining) return false;
    if (!value) return true;
    if ((++nodes & 4095) === 0 && performance.now() > deadline) throw stop;
    for (let move = 0; move < count; move++) {
      const turn = move >> 1;
      // Same cap twice never helps; the two caps of one axis commute.
      if (turn === last || ((turn ^ 1) === last && turn < last)) continue;
      word.push(move);
      if (search(corners.moves[a * count + move], centers.moves[b * count + move], remaining - 1, turn)) return true;
      word.pop();
    }
    return false;
  }
  try {
    for (let limit = estimate(a0, b0); limit < bound; limit++) {
      if (search(a0, b0, limit, -1)) return word;
    }
  } catch (error) {
    if (error !== stop) throw error;
  }
  return null;
}

let cached;
export function solveSkewb(puzzle, state = puzzle.state, { milliseconds = 1_500 } = {}) {
  if (puzzle.home.length !== 30 || puzzle.moves.length !== 8 || state.length !== 30) {
    throw new RangeError('The Skewb solver needs a standard two-layer sticker snapshot.');
  }
  const counts = new Uint8Array(6);
  for (const color of state) {
    if (!Number.isInteger(color) || color < 0 || color >= counts.length) throw new RangeError('Invalid Skewb sticker color.');
    counts[color]++;
  }
  if (counts.some(count => count !== 5)) throw new RangeError('Each Skewb color needs five stickers.');
  if (puzzle.home.every((color, i) => color === state[i])) return [];

  const corners = [], centers = [];
  puzzle.stickers.forEach((tile, i) => (tile.polygon.length === 3 ? corners : centers).push(i));
  const actions = actionsFor(puzzle, corners, centers);
  const homeCorners = project(puzzle.home, corners);
  const homeCenterLabels = centers.map((_, i) => i);
  const homeCenters = String.fromCharCode(...homeCenterLabels);
  const signature = JSON.stringify([actions, homeCorners, homeCenters]);
  if (cached?.signature !== signature) cached = { signature, ...buildTables(actions, homeCorners, homeCenters) };
  const position = project(state, corners);
  const framed = cached.frames.map(frame => ({
    frame,
    corners: frame.reduce((current, move) => apply(current, actions[move].corners), position),
  })).find(({ corners }) => cached.corners.has(corners));
  if (!framed) throw new Error('Invalid Skewb corner arrangement.');
  const cornerWord = inverseWord(pathTo(framed.corners, cached.corners));
  const centerLabels = new Map(centers.map((slot, i) => [puzzle.home[slot], i]));
  const originalCenter = String.fromCharCode(...centers.map(slot => centerLabels.get(state[slot])));
  const framedCenter = framed.frame.reduce((current, move) => apply(current, actions[move].centers), originalCenter);
  let center = framedCenter;
  for (const move of cornerWord) center = apply(center, actions[move].centers);
  if (!cached.kernels.has(center)) throw new Error('Invalid Skewb center arrangement.');
  const centerWord = inverseWord(pathTo(center, cached.kernels).flatMap(move => cached.macros[move]));
  const finish = shortFinish(framed.corners, framedCenter, actions, cached, simplify([...cornerWord, ...centerWord]));
  const framedWord = simplify([...framed.frame, ...finish]);
  cached.full ??= fullTables(actions, homeCorners, homeCenters);
  const word = optimalWord(position, originalCenter, actions, cached.full, framedWord.length,
    performance.now() + milliseconds) ?? framedWord;
  return word.map(move => ({ turn: puzzle.moves[move >> 1], direction: move & 1 ? -1 : 1 }));
}
