import { apply, corners, centers, home, moves, isSolved } from './model.mjs';

const key = state => String.fromCharCode(...state);
function patterns(slots) {
  const initial = slots.map(i => home[i]);
  const local = new Int8Array(home.length).fill(-1);
  slots.forEach((i, j) => { local[i] = j; });
  const maps = moves.map(({ pull }) => slots.map(i => local[pull[i]]));
  const states = [initial];
  const ids = new Map([[key(initial), 0]]);
  const distances = [0], transitions = [];
  for (let i = 0; i < states.length; i++) {
    for (const map of maps) {
      const next = map.map(j => states[i][j]);
      const code = key(next);
      if (!ids.has(code)) {
        ids.set(code, states.length);
        states.push(next);
        distances.push(distances[i] + 1);
      }
      transitions.push(ids.get(code));
    }
  }
  return { ids, distance: Uint8Array.from(distances), next: Uint16Array.from(transitions) };
}

let tables;
function prepare() {
  if (!tables) {
    const c = patterns(corners), m = patterns(centers);
    if (c.ids.size !== 8748 || m.ids.size !== 11520) {
      throw new Error(`Unexpected Skewb Ultimate position count (${c.ids.size} × ${m.ids.size}).`);
    }
    tables = [c, m];
  }
  return tables;
}
export function statistics() {
  const [c, m] = prepare();
  return { cornerPatterns: c.ids.size, centerPatterns: m.ids.size };
}

export function solveUltimate(input, report = () => {}) {
  if (!(Array.isArray(input) || ArrayBuffer.isView(input)) || input.length !== home.length ||
      !Array.from(input).every(color => Number.isInteger(color) && color >= 0 && color < 12)) {
    throw new Error('Invalid Skewb Ultimate facelets.');
  }
  if (isSolved(input)) return [];
  report(.04, 'Preparing corner and center move tables');
  const [c, m] = prepare();
  const first = [c.ids.get(key(corners.map(i => input[i]))), m.ids.get(key(centers.map(i => input[i])))];
  if (first.some(i => i === undefined)) throw new Error('This Skewb Ultimate state is not reachable.');

  // Both projections are exact lower bounds. A solution exists no deeper
  // than 14 moves, the known diameter of this physical puzzle.
  const path = [];
  function search(a, b, left, priorAxis) {
    if (!a && !b) return true;
    if (!left || Math.max(c.distance[a], m.distance[b]) > left) return false;
    for (let i = 0; i < moves.length; i++) {
      if ((i >> 1) === priorAxis) continue;
      path.push(i);
      if (search(c.next[8 * a + i], m.next[8 * b + i], left - 1, i >> 1)) return true;
      path.pop();
    }
    return false;
  }

  const min = Math.max(c.distance[first[0]], m.distance[first[1]]);
  for (let depth = min; depth <= 14; depth++) {
    report(.15 + .82 * (depth - min) / Math.max(1, 15 - min), `Checking solutions up to ${depth} turns`);
    if (search(...first, depth, -1)) {
      const sequence = path.map(i => ({ axis: moves[i].axis, direction: moves[i].direction }));
      const result = sequence.reduce((state, { axis, direction }) => apply(state, axis, direction), input);
      if (!isSolved(result)) throw new Error('Skewb Ultimate solution did not replay.');
      report(1, 'Solution verified');
      return sequence;
    }
  }
  throw new Error('This Skewb Ultimate state is not reachable.');
}
