import { HOME, key, decode, apply, canFlip, invert, isSolved, validate } from './model.mjs';
let cache;
// Reverse BFS visits exactly the legal component of solved. Treat any nonzero
// ring rotation as one move and any legal 180° flip as one move; the stored
// inverse action follows a shortest path without needing scramble history.
export function buildTable(report = () => {}) {
  if (cache) return cache;
  const start = key(HOME), parents = new Map([[start, -1]]), queue = [start];
  for (let head = 0; head < queue.length; head++) {
    if (head && head % 32768 === 0) report(head);
    const state = decode(queue[head]);
    for (let move = canFlip(state) ? 0 : 1; move < 12; move++) {
      const next = key(apply(state, move));
      if (!parents.has(next)) {
        parents.set(next, invert(move));
        queue.push(next);
      }
    }
  }
  cache = parents;
  return cache;
}
export function solve(snapshot, report) {
  let state = validate(snapshot);
  if (isSolved(state)) return [];
  const parents = buildTable(report), moves = [];
  for (;;) {
    const move = parents.get(key(state));
    if (move === undefined) throw Error('Unreachable Floppy Super Square-1 state.');
    if (move === -1) break;
    moves.push(move);
    state = apply(state, move);
  }
  if (!isSolved(state)) throw Error('Floppy Super Square-1 solution did not replay to solved.');
  return moves;
}
