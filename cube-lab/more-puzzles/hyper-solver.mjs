// Adapter for Don Hatch's NdSolve (MagicCube4D, https://superliminal.com/cube/).
import { hypercube } from './model.mjs?v=6';

const colors = 'aAbBcCdD';
const centerOffset = 13;

function centerFrame(puzzle, state) {
  const centers = Array.from({ length: 8 }, (_, face) => 27 * face + centerOffset);
  const home = centers.map(id => puzzle.home[id]).join('');
  const start = centers.map(id => state[id]).join('');
  const turns = puzzle.moves.filter(({ layer }) => layer === 1).flatMap(turn =>
    [1, -1].map(direction => ({
      turn, direction,
      targets: centers.map(id => centers.indexOf(puzzle.destination(id, turn, direction))),
    })));
  const reached = new Map([[start, []]]);
  for (const [key, plan] of reached) {
    if (key === home) return plan;
    for (const { turn, direction, targets } of turns) {
      const next = [];
      targets.forEach((to, from) => { next[to] = key[from]; });
      const frame = next.join('');
      if (!reached.has(frame)) reached.set(frame, [...plan, { turn, direction }]);
    }
  }
  throw new Error('This 4D cube has an invalid center orientation.');
}

function stickerOrder() {
  const entries = [];
  for (let cell = 0; cell < 8; cell++) for (let i = 0; i < 27; i++) {
    const axis = cell >> 1;
    const tangential = [Math.floor(i / 9), Math.floor(i / 3) % 3, i % 3];
    let next = 0, key = 0;
    for (let j = 0; j < 4; j++) {
      const coord = axis === j ? (cell % 2 ? 0 : 4) : 1 + tangential[next++];
      key = 5 * key + coord;
    }
    entries.push({ key, sticker: cell * 27 + i });
  }
  return entries.sort((a, b) => a.key - b.key).map(({ sticker }) => sticker);
}

const stickerIds = stickerOrder();

export function solveHypercube(input, solveMoves) {
  const draft = hypercube(3);
  if (input.length !== draft.state.length) throw new Error('The 4D solver requires three layers.');
  draft.state.set(input);
  const plan = centerFrame(draft, input);
  for (const { turn, direction } of plan) draft.turn(turn, direction);
  const text = stickerIds.map(id => colors[draft.state[id]]).join('');
  const result = solveMoves(text).trim();
  const fields = result ? result.split(',').map(Number) : [];
  if (fields.length % 5) throw new Error('Unexpected 4D solution notation.');
  for (let i = 0; i < fields.length; i += 5) {
    const [c, sign, from, to, mask] = fields.slice(i, i + 5);
    const a = Math.min(from, to), b = Math.max(from, to);
    const direction = from === a ? 1 : -1;
    for (let bit = 0; bit < 3; bit++) {
      if (!(mask & 1 << bit)) continue;
      const layer = sign < 0 ? bit : 2 - bit;
      const turn = draft.moves.find(move => move.a === a && move.b === b && move.c === c && move.layer === layer);
      if (!turn) throw new Error('The 4D solver returned an unavailable turn.');
      draft.turn(turn, direction);
      plan.push({ turn, direction });
    }
  }
  if (draft.state.some((value, id) => value !== draft.home[id])) throw new Error('Could not verify the 4D solution.');
  return plan.map(({ turn, direction }) => ({ index: draft.moves.indexOf(turn), direction }));
}
