import { hypercube } from './model.mjs?v=7';

// Score insertions on the sticker state. A 4D bar runs along one local
// coordinate of a cubic cell, and a block is a local n-by-n slice.
export function planHyperBlocks(size, input) {
  const puzzle = hypercube(size);
  const { home, moves } = puzzle;
  if (input.length !== home.length) throw new Error('Invalid 4D sticker count.');
  let state = input.slice();
  const area = size ** 3;
  let budget = 3_000_000;
  const result = [];
  const mismatches = values => values.reduce((count, color, id) => count + Number(color !== home[id]), 0);
  let bestRemaining = mismatches(state), bestLength = 0;
  const actions = moves.flatMap((turn, index) => [1, -1].map(direction => ({ turn, index, direction })));
  const scratch = [state.slice(), state.slice()];
  function apply(word) {
    let before = state;
    for (const [i, id] of word.entries()) {
      const { turn, direction } = actions[id], after = scratch[i % 2];
      for (let from = 0; from < before.length; from++) after[puzzle.destination(from, turn, direction)] = before[from];
      before = after;
    }
    return before;
  }
  const locked = new Set();
  function score(values, cell) {
    let correct = 0, bars = 0, blocks = 0, total = 0;
    for (let id = 0; id < values.length; id++) {
      const face = home[id], match = values[id] === face;
      if (!match && locked.has(face)) return -Infinity;
      if (match) total++;
      if (face === cell && match) correct++;
    }
    if (cell < 0) return total;
    const offset = cell * area;
    for (let slice = 0; slice < size; slice++) {
      let filled = 0;
      for (let row = 0; row < size; row++) {
        const start = offset + (slice * size + row) * size;
        let count = 0;
        for (let i = 0; i < size; i++) count += Number(values[start + i] === cell);
        if (count === size) { bars++; filled++; }
      }
      if (filled === size) blocks++;
    }
    return correct * (1 + 3 / size) + bars / size + blocks + total / (values.length + 1);
  }
  function improve(cell, commutators) {
    let best = score(state, cell), selected;
    function consider(word) {
      const cost = (word.length + 1) * state.length;
      if (cost > budget) return;
      budget -= cost;
      const value = score(apply(word), cell);
      if (value <= best) return;
      best = value;
      selected = word;
    }
    for (let a = 0; a < actions.length && budget >= state.length * (commutators ? 5 : 2); a++) {
      if (!commutators) { consider([a]); continue; }
      for (let b = 0; b < actions.length && budget >= state.length * 5; b++) {
        const x = actions[a].turn, y = actions[b].turn;
        if (x === y || (x.a === y.a && x.b === y.b && x.c === y.c)) continue;
        consider([a, b, a ^ 1, b ^ 1]);
      }
    }
    if (!selected) return false;
    state = apply(selected).slice();
    for (const id of selected) {
      const { index, direction } = actions[id];
      result.push({ index, direction });
    }
    const remaining = mismatches(state);
    if (remaining < bestRemaining) {
      bestRemaining = remaining;
      bestLength = result.length;
    }
    return true;
  }
  while (improve(-1, false)) { /* Greedy placement */ }
  for (const cell of [0, 2, 3, 4, 5, 6, 7, 1]) {
    budget = 3_000_000;
    while (!state.subarray(cell * area, (cell + 1) * area).every(color => color === cell)) {
      if (!improve(cell, false) && !improve(cell, true)) break;
    }
    if (state.subarray(cell * area, (cell + 1) * area).every(color => color === cell)) locked.add(cell);
  }
  return { moves: result.slice(0, bestLength), remaining: bestRemaining };
}
