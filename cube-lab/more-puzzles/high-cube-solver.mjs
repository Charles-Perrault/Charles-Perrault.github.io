import { highCube } from './high-cube.mjs?v=4';
import { solveMoves } from './ndsolve.mjs';
import { searchHighCube } from './high-cube-search.mjs?v=2';

const colors = 'aAbBcCdDeEfFgGhHiIjJ';

// NdSolve reads stickers in lexicographic order on the expanded lattice.
function stickerOrder(n, dimensions) {
  const area = n ** (dimensions - 1);
  const stickers = [];
  for (let cell = 0; cell < 2 * dimensions; cell++) {
    const normal = cell >> 1;
    for (let index = 0; index < area; index++) {
      let offset = index, key = 0;
      const point = Array(dimensions);
      for (let axis = dimensions - 1; axis >= 0; axis--) {
        if (axis === normal) point[axis] = cell % 2 ? 0 : n + 1;
        else {
          point[axis] = 1 + (offset % n);
          offset = Math.floor(offset / n);
        }
      }
      for (const coordinate of point) key = (n + 2) * key + coordinate;
      stickers.push({ key, id: cell * area + index });
    }
  }
  return stickers.sort((a, b) => a.key - b.key).map(({ id }) => id);
}

function shortSolution(draft, state) {
  const turns = draft.moves.flatMap((_, index) => [
    { index, direction: 1 }, { index, direction: -1 },
  ]);
  const decoder = new TextDecoder();
  const key = () => decoder.decode(draft.state);
  const turn = ({ index, direction }, sign = 1) => draft.turn(draft.moves[index], direction * sign);
  const nearHome = new Map([[key(), []]]);
  for (const first of turns) {
    turn(first);
    const position = key();
    if (!nearHome.has(position)) nearHome.set(position, [{ index: first.index, direction: -first.direction }]);
    turn(first, -1);
  }
  draft.state.set(state);
  const direct = nearHome.get(key());
  if (direct) return direct;
  for (const first of turns) {
    turn(first);
    const finish = nearHome.get(key());
    turn(first, -1);
    if (finish) return [first, ...finish];
  }
  for (const first of turns) {
    turn(first);
    for (const second of turns) {
      if (first.index === second.index && first.direction !== second.direction) continue;
      turn(second);
      const finish = nearHome.get(key());
      turn(second, -1);
      if (finish) return [first, second, ...finish];
    }
    turn(first, -1);
  }
  return null;
}

export function solveHighCube(dimensions, state, n = 2, report) {
  const draft = highCube(n, dimensions);
  if (state.length !== draft.state.length) throw new Error('Invalid sticker count.');
  if (draft.home.every((color, id) => color === state[id])) return [];
  if (n > 3) {
    draft.state.set(state);
    const plan = searchHighCube(draft, report);
    if (draft.state.some((color, id) => color !== draft.home[id])) throw new Error('The searched solution did not verify.');
    return plan.map(({ index, direction }) => ({ index, direction }));
  }
  if (n === 2) {
    const short = shortSolution(draft, state);
    if (short) return short;
  } else draft.state.set(state);

  const plan = [];
  const turnIndex = new Map(draft.moves.map(({ a, b, c, layer }, index) => [
    [a, b, c, layer].join(','), index,
  ]));
  const apply = (from, to, sliceAxis, layer) => {
    const index = turnIndex.get([Math.min(from, to), Math.max(from, to), sliceAxis, layer].join(','));
    if (index === undefined) throw new Error('The solver returned an unavailable turn.');
    const direction = from < to ? 1 : -1;
    draft.turn(draft.moves[index], direction);
    const previous = plan.at(-1);
    if (previous?.index === index && previous.direction === -direction) plan.pop();
    else if (previous?.index === index && plan.at(-2)?.index === index) {
      plan.pop();
      plan[plan.length - 1] = { index, direction: -direction };
    } else plan.push({ index, direction });
  };
  const area = n ** (dimensions - 1);
  const rotate = (from, to) => {
    let sliceAxis = 0;
    while (sliceAxis === from || sliceAxis === to) sliceAxis++;
    for (let layer = 0; layer < n; layer++) apply(from, to, sliceAxis, layer);
  };
  function alignFrame(offset) {
    for (let axis = 0; axis + 1 < dimensions; axis++) {
      let face = 0;
      while (face < 2 * dimensions && draft.state[face * area + offset] !== 2 * axis) face++;
      const source = face >> 1;
      if (source < axis || source >= dimensions) throw new Error('Invalid solved frame.');
      if (source === axis) {
        if (face % 2) { rotate(axis, axis + 1); rotate(axis, axis + 1); }
      } else if (face % 2) rotate(axis, source);
      else rotate(source, axis);
    }
  }
  // The fixed centers establish NdSolve's frame on odd orders.
  if (n === 3) alignFrame((area - 1) / 2);
  const input = stickerOrder(n, dimensions).map(id => colors[draft.state[id]]).join('');
  const result = solveMoves(input).trim();
  const fields = result ? result.split(',').map(Number) : [];
  if (fields.length % 5) throw new Error('Invalid solver move list.');
  for (let i = 0; i < fields.length; i += 5) {
    const [sliceAxis, sign, from, to, mask] = fields.slice(i, i + 5);
    for (let bit = 0; bit < n; bit++) {
      if (mask & (1 << bit)) apply(from, to, sliceAxis, sign < 0 ? bit : n - 1 - bit);
    }
  }

  // A pocket cube can be solved in a rotated frame. Turn both slices
  // together to put each uniform face back at its original axis and sign.
  if (!draft.state.every((color, id) => color === draft.state[Math.floor(id / area) * area])) {
    throw new Error('The solver did not produce uniform faces.');
  }
  alignFrame(0);
  if (draft.state.some((color, id) => color !== draft.home[id])) {
    throw new Error('The solution did not restore the original sticker colors.');
  }
  return plan;
}
