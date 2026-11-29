import { inTurn } from './model.mjs?v=5';

const identityUnlessMoved = (map, id) => map.get(id) ?? id;
const inverse = word => word.slice().reverse().map(id => id ^ 1);

function movesFromGeometry(puzzle) {
  const save = puzzle.state.slice(), actions = [];
  try {
    for (const turn of puzzle.moves) {
      puzzle.state.forEach((_, id) => { puzzle.state[id] = id & 255; });
      puzzle.turn(turn, 1);
      const low = puzzle.state.slice();
      puzzle.state.forEach((_, id) => { puzzle.state[id] = id >> 8; });
      puzzle.turn(turn, 1);
      const forward = new Map(), backward = new Map();
      puzzle.state.forEach((high, to) => {
        const from = low[to] | high << 8;
        if (from !== to) {
          forward.set(from, to);
          backward.set(to, from);
        }
      });
      const id = actions.length;
      actions.push({ forward, backward, word: [id] }, { forward: backward, backward: forward, word: [id ^ 1] });
    }
  } finally {
    puzzle.state.set(save);
  }
  return actions;
}

function orbitsOf(count, destination, actions) {
  const orbitOf = new Int32Array(count).fill(-1), orbits = [];
  for (let id = 0; id < count; id++) {
    if (orbitOf[id] !== -1) continue;
    const orbit = [id], index = orbits.length;
    orbitOf[id] = index;
    for (const member of orbit) for (const action of actions) {
      const target = destination(member, action.forward);
      if (orbitOf[target] !== -1) continue;
      orbitOf[target] = index;
      orbit.push(target);
    }
    orbits.push(orbit);
  }
  return { orbitOf, orbits };
}

function geometry(puzzle) {
  const actions = movesFromGeometry(puzzle), groups = new Map();
  for (const [id, sticker] of puzzle.stickers.entries()) {
    const key = puzzle.moves.map(move => Number(inTurn(sticker.center, move))).join('');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  }
  const pieces = [...groups.values()], pieceOf = new Uint16Array(puzzle.state.length);
  pieces.forEach((slots, id) => slots.forEach(sticker => { pieceOf[sticker] = id; }));
  const { orbitOf, orbits } = orbitsOf(pieces.length,
    (piece, map) => pieceOf[identityUnlessMoved(map, pieces[piece][0])], actions);
  const { orbitOf: stickerOrbit } = orbitsOf(puzzle.state.length,
    (id, map) => identityUnlessMoved(map, id), actions);
  for (const stickers of pieces) stickers.sort((a, b) => stickerOrbit[a] - stickerOrbit[b]);
  return { actions, pieces, pieceOf, orbits, orbitOf, stickerOrbit };
}

function commutator(a, b) {
  const [small, large] = a.forward.size < b.forward.size ? [a, b] : [b, a];
  const candidates = new Set();
  for (const from of small.forward.keys()) {
    if (!large.forward.has(from)) continue;
    candidates.add(from);
    candidates.add(a.backward.get(from));
    candidates.add(b.backward.get(from));
  }
  const forward = new Map(), backward = new Map();
  for (const from of candidates) {
    let to = from;
    for (const map of [a.forward, b.forward, a.backward, b.backward]) to = identityUnlessMoved(map, to);
    if (to === from) continue;
    forward.set(from, to);
    backward.set(to, from);
  }
  return { forward, backward, word: [...a.word, ...b.word, ...inverse(a.word), ...inverse(b.word)] };
}

function findSchedule({ actions, pieces, pieceOf, orbits, orbitOf }) {
  const generators = actions.filter((_, i) => !(i & 1));
  const seeds = orbits.map(() => new Map());
  function record({ forward, word }) {
    const affected = new Map();
    for (const sticker of forward.keys()) {
      const piece = pieceOf[sticker], orbit = orbitOf[piece];
      if (!affected.has(orbit)) affected.set(orbit, new Set());
      affected.get(orbit).add(piece);
    }
    for (const [orbit, changed] of affected) {
      if (changed.size !== 3) continue;
      const [piece] = changed, a = pieces[piece][0], b = forward.get(a), c = forward.get(b);
      if (new Set([piece, pieceOf[b], pieceOf[c]]).size !== 3 || forward.get(c) !== a) continue;
      const dependencies = [...affected.keys()].filter(other => other !== orbit).sort((x, y) => x - y);
      const key = dependencies.join(',');
      const choices = seeds[orbit].get(key) ?? new Map();
      if (choices.size >= 512) continue;
      seeds[orbit].set(key, choices);
      const first = Math.min(a, b, c);
      const cycle = (first === a ? [a, b, c] : first === b ? [b, c, a] : [c, a, b]).join(',');
      if (!choices.has(cycle)) choices.set(cycle, { a, b, c, dependencies, word });
    }
  }
  function schedule() {
    const pending = new Set(orbits.flatMap((orbit, id) => orbit.length > 1 ? [id] : []));
    const steps = [];
    while (pending.size) {
      const count = pending.size;
      for (const orbit of pending) {
        const choices = [...seeds[orbit].values()].flatMap(group => {
          const seed = group.values().next().value;
          return seed.dependencies.every(other => !pending.has(other)) ? [...group.values()] : [];
        });
        if (!choices.length) continue;
        steps.push({ orbit, choices });
        pending.delete(orbit);
      }
      if (count === pending.size) return null;
    }
    return steps.reverse();
  }
  const pairs = [];
  for (const [i, a] of generators.entries()) for (const b of generators.slice(i + 1)) {
    const pair = commutator(a, b);
    if (!pair.forward.size) continue;
    record(pair);
    pairs.push(pair);
  }
  let result = schedule();
  if (result) return result;
  for (const pair of pairs) for (const turn of generators) record(commutator(pair, turn));
  return schedule();
}

function cycleFinder(model, members, seeds, flippable) {
  const anchors = members.flatMap(piece => flippable ? model.pieces[piece] : [model.pieces[piece][0]]);
  const n = anchors.length;
  const idOf = new Int16Array(model.pieceOf.length).fill(-1);
  anchors.forEach((sticker, id) => { idOf[sticker] = id; });
  const rows = new Map();
  for (const [move, { forward }] of model.actions.entries()) {
    const row = Uint8Array.from(anchors, sticker => idOf[identityUnlessMoved(forward, sticker)]);
    if (row.every((target, id) => target === id)) continue;
    const key = row.join(',');
    if (!rows.has(key)) rows.set(key, { row, move });
  }
  const code = (a, b, c) => (a * n + b) * n + c;
  const before = new Int32Array(n ** 3).fill(-1), byMove = new Uint16Array(before.length);
  const roots = new Map(), queue = [];
  for (const { a, b, c, word } of seeds) {
    for (const [triple, sequence] of [[[a, b, c], word], [[a, c, b], inverse(word)]]) {
      for (let i = 0; i < 3; i++) {
        const node = code(idOf[triple[i]], idOf[triple[(i + 1) % 3]], idOf[triple[(i + 2) % 3]]);
        if (before[node] >= 0) continue;
        roots.set(node, sequence);
        before[node] = node;
        queue.push(node);
      }
    }
  }
  let head = 0;
  return function find(a, b, c) {
    let node = code(idOf[a], idOf[b], idOf[c]);
    while (before[node] < 0 && head < queue.length) {
      const id = queue[head++];
      const x = Math.floor(id / (n * n)), y = Math.floor(id / n) % n, z = id % n;
      for (const { row, move } of rows.values()) {
        const next = code(row[x], row[y], row[z]);
        if (before[next] >= 0) continue;
        before[next] = id;
        byMove[next] = move;
        queue.push(next);
      }
    }
    if (before[node] < 0) throw new Error('No compatible three-cycle for this Tuttminx orbit.');
    const undo = [];
    for (; node !== before[node]; node = before[node]) undo.push(byMove[node] ^ 1);
    return [...undo, ...roots.get(node), ...inverse(undo)];
  };
}

function placement(members, pieces, home, state, flippable) {
  const key = (piece, colors) => {
    const values = pieces[piece].map(slot => colors[slot]);
    return (flippable ? values.sort((a, b) => a - b) : values).join(',');
  };
  const wanted = members.map(piece => key(piece, home)), current = members.map(piece => key(piece, state));
  const target = current.map((value, i) => value === wanted[i] ? i : -1);
  const free = new Set(target.keys());
  target.forEach(id => free.delete(id));
  for (const [i, id] of target.entries()) {
    if (id >= 0) continue;
    const position = [...free].find(j => current[i] === wanted[j]);
    if (position === undefined) throw new Error('Tuttminx orbit contains invalid colors.');
    target[i] = position;
    free.delete(position);
  }
  let odd = false;
  target.forEach((id, i) => { for (let j = 0; j < i; j++) if (target[j] > id) odd = !odd; });
  if (odd) {
    const i = current.findIndex((value, j) => current.indexOf(value) < j);
    if (i < 0) throw new Error('Tuttminx orbit has invalid parity.');
    const j = current.indexOf(current[i]);
    [target[i], target[j]] = [target[j], target[i]];
  }
  return target;
}

export function solveHigherTutt(puzzle, input) {
  const order = puzzle.moves.length / 32 + 1;
  if (order < 3 || order > 5 || input.length !== puzzle.home.length) {
    throw new Error('Choose a three-, four-, or five-layer Tuttminx to solve.');
  }
  return solveByOrbits(puzzle, input);
}

export function solveHigherRedi(puzzle, input) {
  if (input.length !== puzzle.home.length || input.length > 65_536) {
    throw new Error('This Redi sticker count is unsupported.');
  }
  return solveByOrbits(puzzle, input, true);
}

function solveByOrbits(puzzle, input, alignCorners = false) {
  if (input.every((value, id) => value === puzzle.home[id])) return [];
  const model = geometry(puzzle);
  const { pieces, actions, orbits, stickerOrbit } = model;
  const home = puzzle.home;
  const toMoves = word => word.map(id => ({ turn: puzzle.moves[id >> 1], direction: id & 1 ? -1 : 1 }));
  for (const [id, action] of actions.entries()) {
    if (home.every((color, to) => color === input[identityUnlessMoved(action.backward, to)])) return toMoves([id]);
  }
  for (const [first, a] of actions.entries()) for (const [second, b] of actions.entries()) {
    if (second === (first ^ 1)) continue;
    if (home.every((color, to) => {
      const middle = identityUnlessMoved(b.backward, to);
      return color === input[identityUnlessMoved(a.backward, middle)];
    })) return toMoves([first, second]);
  }
  const schedule = findSchedule(model);
  if (!schedule) throw new Error('Could not find a complete piece-orbit schedule.');
  let state = input.slice(), buffer = input.slice();
  const word = [];
  function execute(sequence) {
    for (const id of sequence) {
      buffer.set(state);
      for (const [from, to] of actions[id].forward) buffer[to] = state[from];
      [state, buffer] = [buffer, state];
      if (word.at(-1) === (id ^ 1)) word.pop();
      else word.push(id);
    }
  }
  if (alignCorners) {
    const corners = orbits.filter(members => members.length === 1 && pieces[members[0]].length === 3)
      .map(([piece]) => {
        const slots = pieces[piece];
        return { slots, moves: actions.flatMap(({ forward }, id) => forward.has(slots[0]) ? [id] : []) };
      }).sort((a, b) => a.moves.length - b.moves.length);
    const fixed = [];
    for (const { slots, moves } of corners) {
      if (slots.some(slot => state[slot] !== home[slot])) {
        const move = moves.find(id => {
          const { backward } = actions[id];
          return fixed.every(slot => !backward.has(slot)) &&
            slots.every(slot => state[identityUnlessMoved(backward, slot)] === home[slot]);
        });
        if (move === undefined) throw new Error('Invalid Redi corner orientation.');
        execute([move]);
      }
      fixed.push(...slots);
    }
  }
  for (const { orbit, choices } of schedule) {
    const members = orbits[orbit], slots = members.map(piece => pieces[piece]);
    const [first, second] = slots[0];
    const flippable = slots[0].length === 2 && stickerOrbit[first] === stickerOrbit[second];
    const find = cycleFinder(model, members, choices, flippable);
    const target = placement(members, pieces, home, state, flippable);
    for (let a = target.findIndex((id, i) => id !== i); a >= 0; a = target.findIndex((id, i) => id !== i)) {
      const b = target[a], c = target[b] === a ? target.findIndex((id, i) => id !== i && i !== a && i !== b) : target[b];
      const from = flippable ? slots[a].find(sticker => state[sticker] === home[slots[b][0]]) : slots[a][0];
      const third = flippable && target[b] === c ?
        slots[c].find(sticker => home[sticker] === state[slots[b][0]]) : slots[c][0];
      execute(find(from, slots[b][0], third));
      [target[a], target[b], target[c]] = [target[c], target[a], target[b]];
    }
    if (!flippable) continue;
    const flipped = slots.filter(([slot]) => state[slot] !== home[slot]);
    if (flipped.length % 2) throw new Error('Tuttminx edge orientation has invalid parity.');
    for (let i = 0; i < flipped.length; i += 2) {
      const [a, b] = [flipped[i], flipped[i + 1]];
      const [c] = slots.find(edge => edge !== a && edge !== b);
      execute(find(a[0], b[1], c));
      execute(inverse(find(a[0], b[0], c)));
    }
  }
  if (state.some((color, id) => color !== home[id])) throw new Error('Could not verify the higher-order solution.');
  return toMoves(word);
}
