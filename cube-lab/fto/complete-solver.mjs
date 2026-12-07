import { faces, Octahedron } from './puzzle.mjs?v=2';

function generators(model) {
  const identity = Uint32Array.from(model.state, (_, i) => i);
  model.state = identity.slice();
  model.buffer = identity.slice();
  const result = [];
  for (let axis = 0; axis < faces.length; axis++) for (let layer = 1; layer <= model.depth; layer++) {
    model.state.set(identity);
    model.turn(axis, layer, 1);
    const next = new Uint32Array(identity.length);
    model.state.forEach((source, target) => { next[source] = target; });
    const cycles = [];
    next.forEach((b, a) => { if (a < b && a < next[b]) cycles.push(a, b, next[b]); });
    result.push({axis, layer, cycles: Uint32Array.from(cycles)});
  }
  return result;
}

// Last resort for a position the reduction cannot handle. The worker can
// always be stopped by its caller; the search itself has no clock or depth
// cutoff. It keeps one mutable state and a DFS stack, not a frontier in memory.
export function completeSolution(size, input, report = () => {}) {
  const model = new Octahedron(size), goal = model.state.slice();
  const state = input.slice(), turns = generators(model), path = [];
  const maxAffected = Math.max(...turns.map(move => move.cycles.length));
  let mismatches = 0;
  for (let i = 0; i < goal.length; i++) if (goal[i] !== state[i]) mismatches++;
  if (!mismatches) return path;

  function apply(cycles, inverse) {
    for (let i = 0; i < cycles.length; i += 3) {
      const a = cycles[i], b = cycles[i + (inverse ? 2 : 1)], c = cycles[i + (inverse ? 1 : 2)];
      mismatches -= Number(state[a] !== goal[a]) + Number(state[b] !== goal[b]) + Number(state[c] !== goal[c]);
      const last = state[c];
      state[c] = state[b]; state[b] = state[a]; state[a] = last;
      mismatches += Number(state[a] !== goal[a]) + Number(state[b] !== goal[b]) + Number(state[c] !== goal[c]);
    }
  }
  function find(remaining, previous) {
    if (!mismatches) return true;
    if (mismatches > remaining * maxAffected) return false;
    for (let id = 0; id < turns.length; id++) {
      const { axis, layer, cycles } = turns[id];
      // Parallel slices commute; canonical sorting removes duplicate words.
      if (previous?.axis === axis && previous.layer >= layer) continue;
      for (const direction of [1, -1]) {
        apply(cycles, direction < 0);
        const move = { axis, layer, direction };
        path.push(move);
        if (find(remaining - 1, move)) return true;
        path.pop();
        apply(cycles, direction > 0);
      }
    }
    return false;
  }
  for (let depth = Math.ceil(mismatches / maxAffected); ; depth++) {
    report(`Searching the full sticker state · depth ${depth}`);
    if (find(depth, null)) return path;
  }
}
