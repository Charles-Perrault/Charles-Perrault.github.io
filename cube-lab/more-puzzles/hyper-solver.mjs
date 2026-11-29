// Adapter for Don Hatch's NdSolve (MagicCube4D, https://superliminal.com/cube/).
import { hypercube } from './model.mjs?v=6';

const colors = 'aAbBcCdD';
const centerOffset = 13;

function findFrame(start, home, turns) {
  const reached = new Map([[start, []]]);
  for (const [key, plan] of reached) {
    if (key === home) return plan;
    for (const { sequence, targets } of turns) {
      const next = [];
      targets.forEach((to, from) => { next[to] = key[from]; });
      const frame = next.join('');
      if (!reached.has(frame)) reached.set(frame, [...plan, ...sequence]);
    }
  }
  throw new Error('This 4D cube has an invalid center orientation.');
}

function centerFrame(puzzle, state) {
  const centers = Array.from({ length: 8 }, (_, face) => 27 * face + centerOffset);
  const home = centers.map(id => puzzle.home[id]).join('');
  const start = centers.map(id => state[id]).join('');
  const turns = puzzle.moves.filter(({ layer }) => layer === 1).flatMap(turn =>
    [1, -1].map(direction => ({
      sequence: [{ turn, direction }],
      targets: centers.map(id => centers.indexOf(puzzle.destination(id, turn, direction))),
    })));
  return findFrame(start, home, turns);
}

function pocketFrame(puzzle) {
  const area = puzzle.n ** 3;
  const home = '01234567';
  const start = Array.from({ length: 8 }, (_, face) => puzzle.state[face * area]).join('');
  const turns = puzzle.moves.filter(({ layer }) => layer === 0).flatMap(turn =>
    [1, -1].map(direction => {
      const { a, b, c } = turn;
      const sequence = puzzle.moves.filter(move => move.a === a && move.b === b && move.c === c)
        .map(move => ({ turn: move, direction }));
      const targets = Array.from({ length: 8 }, (_, face) => {
        let id = face * area;
        for (const { turn: slice } of sequence) {
          const next = puzzle.destination(id, slice, direction);
          if (next !== id) { id = next; break; }
        }
        return Math.floor(id / area);
      });
      return { sequence, targets };
    }));
  return findFrame(start, home, turns);
}

function stickerOrder(n) {
  const entries = [];
  for (let cell = 0; cell < 8; cell++) for (let i = 0; i < n ** 3; i++) {
    const axis = cell >> 1;
    const tangential = [Math.floor(i / n ** 2), Math.floor(i / n) % n, i % n];
    let next = 0, key = 0;
    for (let j = 0; j < 4; j++) {
      const coord = axis === j ? (cell % 2 ? 0 : n + 1) : 1 + tangential[next++];
      key = (n + 2) * key + coord;
    }
    entries.push({ key, sticker: cell * n ** 3 + i });
  }
  return entries.sort((a, b) => a.key - b.key).map(({ sticker }) => sticker);
}

export function solveHypercube(input, solveMoves, n = 3) {
  const draft = hypercube(n);
  if ((n !== 2 && n !== 3) || input.length !== draft.state.length) throw new Error('The 4D endgame needs two or three layers.');
  draft.state.set(input);
  const plan = n === 3 ? centerFrame(draft, input) : [];
  for (const { turn, direction } of plan) draft.turn(turn, direction);
  const text = stickerOrder(n).map(id => colors[draft.state[id]]).join('');
  const result = solveMoves(text).trim();
  const fields = result ? result.split(',').map(Number) : [];
  if (fields.length % 5) throw new Error('Unexpected 4D solution notation.');
  for (let i = 0; i < fields.length; i += 5) {
    const [c, sign, from, to, mask] = fields.slice(i, i + 5);
    const a = Math.min(from, to), b = Math.max(from, to);
    const direction = from === a ? 1 : -1;
    for (let bit = 0; bit < n; bit++) {
      if (!(mask & 1 << bit)) continue;
      const layer = sign < 0 ? bit : n - 1 - bit;
      const turn = draft.moves.find(move => move.a === a && move.b === b && move.c === c && move.layer === layer);
      if (!turn) throw new Error('The 4D solver returned an unavailable turn.');
      draft.turn(turn, direction);
      plan.push({ turn, direction });
    }
  }
  if (n === 2) {
    for (const move of pocketFrame(draft)) {
      plan.push(move);
      draft.turn(move.turn, move.direction);
    }
  }
  if (draft.state.some((value, id) => value !== draft.home[id])) throw new Error('Could not verify the 4D solution.');
  return plan.map(({ turn, direction }) => ({ index: draft.moves.indexOf(turn), direction }));
}
