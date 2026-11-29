import { inTurn } from './model.mjs?v=5';

const inverse = word => word.slice().reverse().map(id => id ^ 1);
const commutator = (a, b) => [...a, ...b, ...inverse(a), ...inverse(b)];

function permutations(puzzle) {
  const live = puzzle.state.slice();
  const actions = [];
  try {
    for (const turn of puzzle.moves) {
      // The simulator stores bytes. Track the two bytes of every sticker ID
      // separately to recover the same permutation the renderer will replay.
      puzzle.state.forEach((_, i) => { puzzle.state[i] = i & 255; });
      puzzle.turn(turn, 1);
      const low = puzzle.state.slice();
      puzzle.state.forEach((_, i) => { puzzle.state[i] = i >> 8; });
      puzzle.turn(turn, 1);
      const forward = new Uint16Array(live.length), backward = new Uint16Array(live.length);
      puzzle.state.forEach((high, to) => {
        const from = low[to] | high << 8;
        forward[from] = to;
        backward[to] = from;
      });
      actions.push(forward, backward);
    }
  } finally {
    puzzle.state.set(live);
  }
  return actions;
}

function geometry(puzzle) {
  const groups = new Map();
  for (const [id, sticker] of puzzle.stickers.entries()) {
    const key = puzzle.moves.map(move => Number(inTurn(sticker.center, move))).join('');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  }
  const pieces = [...groups.values()];
  const pieceOf = new Uint16Array(puzzle.state.length);
  pieces.forEach((slots, id) => slots.forEach(sticker => { pieceOf[sticker] = id; }));
  const pentagonal = sticker => puzzle.moves[puzzle.home[sticker]].order === 5;
  const groupsByType = [[], [], []];
  for (const [piece, slots] of pieces.entries()) {
    if (slots.length === 1) continue;
    const anchor = slots.find(pentagonal);
    const type = slots.length === 3 ? 2 : anchor === undefined ? 0 : 1;
    groupsByType[type].push({ piece, anchors: anchor === undefined ? slots : [anchor] });
  }
  if (groupsByType.map(group => group.length).join(',') !== '30,60,60') {
    throw new Error('The solver needs the standard Tuttminx geometry.');
  }
  const typeOf = new Int8Array(pieces.length).fill(-1);
  groupsByType.forEach((group, type) => group.forEach(({ piece }) => { typeOf[piece] = type; }));
  return { pieces, pieceOf, typeOf, groupsByType, actions: permutations(puzzle) };
}

function seedCycles({ pieces, pieceOf, typeOf, actions }) {
  const seeds = [[], [], []];
  function record(word, cornerOnly = false) {
    const forward = new Uint16Array(pieces.length);
    const changed = [new Set(), new Set(), new Set()];
    for (let i = 0; i < pieces.length; i++) {
      if (typeOf[i] < 0) continue;
      const sticker = pieces[i][0];
      let to = sticker;
      for (const move of word) to = actions[move][to];
      if (to !== sticker) changed[typeOf[i]].add(i);
      forward[i] = to;
    }
    if (!changed[0].size && !changed[1].size && !changed[2].size) return false;
    for (const [type, targets] of changed.entries()) {
      if ((cornerOnly && type < 2) || targets.size !== 3 ||
          changed.some((set, other) => other < type && set.size) ||
          (type === 0 && changed[1].size)) continue;
      const [a] = targets, b = pieceOf[forward[a]], c = pieceOf[forward[b]];
      if (a === b || a === c || b === c || pieceOf[forward[c]] !== a) continue;
      seeds[type].push({ piece: a, word });
    }
    return true;
  }

  const pairs = [];
  for (let a = 0; a < actions.length; a += 2) {
    for (let b = a + 2; b < actions.length; b += 2) {
      const word = commutator([a], [b]);
      if (record(word)) pairs.push(word);
    }
  }
  for (const a of pairs) {
    for (let b = 0; b < actions.length; b += 2) {
      record(commutator(a, [b]), true);
    }
  }
  if (seeds.some(group => !group.length)) throw new Error('Could not construct the Tuttminx three-cycles.');
  return seeds;
}

function cycleFinder(model, group, seeds) {
  const { actions, pieces } = model;
  const ids = group.flatMap(({ anchors }) => anchors);
  const local = new Int16Array(actions[0].length).fill(-1);
  ids.forEach((sticker, id) => { local[sticker] = id; });
  const rows = actions.map(action => Uint8Array.from(ids, sticker => local[action[sticker]]));
  const n = ids.length;
  function position(a, b, c) { return (a * n + b) * n + c; }
  const before = new Int32Array(n ** 3).fill(-1), byMove = new Uint8Array(before.length);
  const queues = [], roots = new Map();
  for (const seed of seeds.slice().sort((a, b) => a.word.length - b.word.length)) {
    const a = pieces[seed.piece].find(sticker => local[sticker] >= 0);
    const destination = sticker => seed.word.reduce((from, move) => actions[move][from], sticker);
    const b = destination(a), c = destination(b);
    const forward = [local[a], local[b], local[c]], backward = [local[a], local[c], local[b]];
    for (const [i, triple] of [forward, backward].entries()) {
      for (let offset = 0; offset < 3; offset++) {
        const start = position(triple[offset], triple[(offset + 1) % 3], triple[(offset + 2) % 3]);
        if (roots.has(start)) continue;
        roots.set(start, i === 0 ? seed.word : inverse(seed.word));
        before[start] = start;
        (queues[seed.word.length / 2] ??= []).push(start);
      }
    }
  }
  const scores = new Uint8Array(before.length).fill(255);
  for (const [root, word] of roots) scores[root] = word.length / 2;
  let rank = 0, head = 0;
  const cost = target => {
    while (rank < scores[target]) {
      const queue = queues[rank];
      if (!queue || head === queue.length) {
        if (rank >= queues.length) return Infinity;
        rank++;
        head = 0;
        continue;
      }
      const node = queue[head++];
      if (scores[node] !== rank) continue;
      const last = node % n, middle = Math.floor(node / n) % n;
      const first = Math.floor(node / (n * n));
      for (const [move, row] of rows.entries()) {
        const next = position(row[first], row[middle], row[last]);
        if (scores[next] <= rank + 1) continue;
        scores[next] = rank + 1;
        before[next] = node;
        byMove[next] = move;
        (queues[rank + 1] ??= []).push(next);
      }
    }
    return scores[target] * 2;
  };
  function find(first, second, third) {
    const target = position(local[first], local[second], local[third]);
    if (!Number.isFinite(cost(target))) throw new Error('No compatible Tuttminx setup for this position.');
    const undo = [];
    let node = target;
    for (; node !== before[node]; node = before[node]) undo.push(byMove[node] ^ 1);
    return [...undo, ...roots.get(node), ...inverse(undo)];
  }
  find.cost = (first, second, third) => cost(position(local[first], local[second], local[third]));
  return find;
}

function compact(word, moves, actions) {
  const commutes = moves.map((_, a) => moves.map((_, b) => {
    const first = actions[2 * a], second = actions[2 * b];
    return first.every((from, to) => first[second[to]] === second[from]);
  }));
  const runs = [];
  for (const id of word) {
    const face = id >> 1, delta = id & 1 ? -1 : 1, order = moves[face].order;
    let i = runs.length - 1;
    while (i >= 0 && runs[i].face !== face && commutes[face][runs[i].face]) i--;
    if (runs[i]?.face !== face) {
      runs.push({ face, angle: delta });
      continue;
    }
    const halfway = order >> 1;
    const last = runs[i];
    last.angle = ((last.angle + delta + halfway + order) % order) - halfway;
    if (!last.angle) runs.splice(i, 1);
  }
  return runs.flatMap(({ face, angle }) =>
    Array.from({ length: Math.abs(angle) }, () => face * 2 + Number(angle < 0)));
}

const prepared = new WeakMap();

function moved(state, sources) {
  const result = new Uint8Array(state.length);
  for (let i = 0; i < result.length; i++) result[i] = state[sources[i]];
  return result;
}

function solveNearby(home, input, model) {
  const { actions } = model;
  const key = state => String.fromCharCode(...state);
  function explore(state, visit, tryPairs = () => true) {
    visit(state, []);
    for (const [first, action] of actions.entries()) {
      const once = moved(state, action);
      visit(once, [first ^ 1]);
    }
    if (!tryPairs()) return;
    for (const [first, action] of actions.entries()) {
      const once = moved(state, action);
      for (const [second, next] of actions.entries()) {
        if (second === (first ^ 1)) continue;
        visit(moved(once, next), [first ^ 1, second ^ 1]);
      }
    }
  }
  if (!model.fromHome) {
    model.fromHome = new Map();
    explore(home, (state, word) => {
      const id = key(state);
      if (!model.fromHome.has(id)) model.fromHome.set(id, inverse(word));
    });
  }
  let best;
  explore(input, (state, word) => {
    if (best?.length <= word.length) return;
    const tail = model.fromHome.get(key(state));
    if (tail && (!best || word.length + tail.length < best.length)) best = [...word, ...tail];
  }, () => !best || best.length > 2);
  return best;
}

export function solveTutt(puzzle, input) {
  if (puzzle.moves.length !== 32 || puzzle.state.length !== 392 || input.length !== puzzle.state.length) {
    throw new Error('Choose the standard two-layer Tuttminx to solve.');
  }
  if (input.every((color, sticker) => color === puzzle.home[sticker])) return [];
  const model = prepared.get(puzzle) ?? geometry(puzzle);
  prepared.set(puzzle, model);
  const toTurns = solution => solution.map(id => ({ turn: puzzle.moves[id >> 1], direction: id & 1 ? -1 : 1 }));
  const nearby = solveNearby(puzzle.home, input, model);
  if (nearby) return toTurns(nearby);
  if (!model.finders) {
    const seeds = seedCycles(model);
    model.finders = model.groupsByType.map((group, type) => cycleFinder(model, group, seeds[type]));
  }
  const { pieces, groupsByType, actions, finders } = model;
  let state = input.slice();
  const word = [];
  const key = (piece, colors) => pieces[piece].map(sticker => colors[sticker]).sort((a, b) => a - b).join(',');
  function execute(sequence) {
    for (const id of sequence) state = moved(state, actions[id ^ 1]);
    word.push(...sequence);
  }

  // Hexagon-only edges can flip in pairs. Fix them before the other edges,
  // then solve corners after both edge stages have finished disturbing them.
  for (const [type, group] of groupsByType.entries()) {
    const find = finders[type], home = new Map(group.map(({ piece }, id) => [key(piece, puzzle.home), id]));
    const target = group.map(({ piece }) => home.get(key(piece, state)));
    if (target.includes(undefined) || new Set(target).size !== group.length) {
      throw new Error('Tuttminx pieces do not match a legal color state.');
    }
    function candidate(a, b, c, fixes) {
      const second = group[b].anchors[0];
      let first = group[a].anchors[0], third = group[c].anchors[0];
      if (type === 0) {
        // Orient the two edges being placed while cycling them. When
        // joining two transpositions, only the first edge reaches home.
        if (state[first] !== puzzle.home[second]) first = group[a].anchors[1];
        if (target[b] === c && state[second] !== puzzle.home[third]) third = group[c].anchors[1];
      }
      const cost = find.cost(first, second, third) / (fixes === 1 ? 1 : 1.5);
      return { a, b, c, first, second, third, cost };
    }
    while (target.some((value, i) => value !== i)) {
      const misplaced = [...target.keys()].filter(i => target[i] !== i);
      let best;
      for (const a of misplaced) {
        const b = target[a], c = target[b];
        if (c !== a) {
          const option = candidate(a, b, c, target[c] === a ? 3 : 2);
          if (!best || option.cost < best.cost) best = option;
        } else {
          for (const c of misplaced) {
            if (c === a || c === b) continue;
            const option = candidate(a, b, c, 1);
            if (!best || option.cost < best.cost) best = option;
          }
        }
      }
      if (!best) throw new Error('Tuttminx piece permutation has invalid parity.');
      const { a, b, c, first, second, third } = best;
      execute(find(first, second, third));
      [target[a], target[b], target[c]] = [target[c], target[a], target[b]];
    }
    if (type !== 0) continue;
    const flipped = group.filter(({ anchors: [first] }) => state[first] !== puzzle.home[first]);
    if (flipped.length % 2) throw new Error('Tuttminx edge orientation has invalid parity.');
    for (let i = 0; i < flipped.length; i += 2) {
      const [a, b] = [flipped[i], flipped[i + 1]];
      const { sticker: c } = group.reduce((best, edge) => {
        if (edge === a || edge === b) return best;
        for (const anchor of edge.anchors) {
          const cost = find.cost(a.anchors[0], b.anchors[1], anchor) +
            find.cost(a.anchors[0], b.anchors[0], anchor);
          if (cost < best.cost) best = { cost, sticker: anchor };
        }
        return best;
      }, { cost: Infinity });
      execute(find(a.anchors[0], b.anchors[1], c));
      execute(inverse(find(a.anchors[0], b.anchors[0], c)));
    }
  }

  const solution = compact(word, puzzle.moves, actions);
  state = input.slice();
  for (const id of solution) state = moved(state, actions[id ^ 1]);
  if (!state.every((color, sticker) => color === puzzle.home[sticker])) {
    throw new Error('Could not verify the Tuttminx solution.');
  }
  return toTurns(solution);
}
