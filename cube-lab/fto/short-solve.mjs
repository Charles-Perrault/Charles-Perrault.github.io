import { faces, Octahedron } from './puzzle.mjs?v=2';

const inverse = word => word.slice().reverse().map(move => ({ ...move, direction: -move.direction }));
const key = state => String.fromCharCode(...state);

// Stickers moved by each slice (as bitsets) and the slices that move each
// sticker, per size. A position within four turns of home only differs from
// it inside the union of four slice supports; if no four slices cover the
// misplaced stickers, the search below cannot succeed and is skipped.
const supports = new Map();
function sliceSupports(size) {
  if (supports.has(size)) return supports.get(size);
  // Label stickers by (index mod 256, index div 256) so that a sticker keeps
  // both labels only when the turn leaves it in place.
  const probe = new Octahedron(size), count = probe.state.length, words = Math.ceil(count / 32);
  const low = Uint8Array.from({ length: count }, (_, i) => i & 255);
  const high = Uint8Array.from({ length: count }, (_, i) => i >> 8);
  const sets = [], coverers = Array.from({ length: count }, () => []);
  for (let axis = 0; axis < faces.length; axis++) for (let layer = 1; layer <= probe.depth; layer++) {
    const set = new Uint32Array(words);
    for (const labels of [low, high]) {
      probe.state.set(labels);
      probe.turn(axis, layer, 1);
      probe.state.forEach((label, i) => { if (label !== labels[i]) set[i >> 5] |= 1 << (i & 31); });
    }
    for (let i = 0; i < count; i++) if (set[i >> 5] >>> (i & 31) & 1) coverers[i].push(sets.length);
    sets.push(set);
  }
  const result = { sets, coverers, words };
  supports.set(size, result);
  return result;
}

function coverable({ sets, coverers }, misplaced, depth) {
  let first = -1;
  for (let w = 0; w < misplaced.length && first < 0; w++) {
    if (misplaced[w]) first = 32 * w + 31 - Math.clz32(misplaced[w] & -misplaced[w]);
  }
  if (first < 0) return true;
  if (!depth) return false;
  for (const slice of coverers[first]) {
    const rest = misplaced.map((bits, w) => bits & ~sets[slice][w]);
    if (coverable({ sets, coverers }, rest, depth - 1)) return true;
  }
  return false;
}

// A bounded search for lightly scrambled inner slices, independent of move history.
export function shortSolution(size, state) {
  if (size > 12) return null;
  const draft = new Octahedron(size);
  const support = sliceSupports(size), misplaced = new Uint32Array(support.words);
  for (let i = 0; i < state.length; i++) if (state[i] !== draft.state[i]) misplaced[i >> 5] |= 1 << (i & 31);
  if (!coverable(support, misplaced, 4)) return null;
  const turns = faces.flatMap((_, axis) => Array.from({ length: draft.depth }, (_, i) =>
    [1, -1].map(direction => ({ axis, layer: i + 1, direction }))).flat());
  const build = (start, visit) => {
    if (visit(key(start), [])) return true;
    for (const first of turns) {
      draft.state.set(start);
      draft.turn(first.axis, first.layer, first.direction);
      if (visit(key(draft.state), [first])) return true;
      const after = draft.state.slice();
      for (const second of turns) {
        if (first.axis === second.axis && first.layer === second.layer) continue;
        draft.state.set(after);
        draft.turn(second.axis, second.layer, second.direction);
        if (visit(key(draft.state), [first, second])) return true;
      }
    }
    return false;
  };
  const home = new Map();
  build(draft.state.slice(), (position, word) => {
    if ((home.get(position)?.length ?? Infinity) > word.length) home.set(position, word);
  });
  let solution = null;
  build(state, (position, word) => {
    const toHome = home.get(position);
    if (!toHome) return false;
    const candidate = [...word, ...inverse(toHome)];
    if (!solution || candidate.length < solution.length) solution = candidate;
    return candidate.length <= 2;
  });
  if (!solution) return null;
  draft.state.set(state);
  for (const { axis, layer, direction } of solution) draft.turn(axis, layer, direction);
  return draft.solved ? solution : null;
}
