// Search directly on sticker colors. The turn tables contain only the
// affected slice, so evaluating a move does not copy the cube.
export function searchHighCube(draft, report = () => {}) {
  const { n, dimensions, state, home, moves, permutationFor, turn } = draft;
  const initial = state.slice();
  const area = n ** (dimensions - 1);
  const maxAffected = area + (2 * dimensions - 2) * area / n;
  const deadline = performance.now() + 15_000;
  const expired = () => performance.now() >= deadline;
  const mismatch = () => state.reduce((sum, color, id) => sum + Number(color !== home[id]), 0);
  const apply = ({ index, direction }, sign = 1) => turn(moves[index], sign * direction);

  function wrongLayers() {
    const layers = Array.from({ length: dimensions }, () => new Uint32Array(n));
    let total = 0;
    for (let id = 0; id < state.length; id++) {
      if (state[id] === home[id]) continue;
      total++;
      const face = Math.floor(id / area), normal = face >> 1;
      let offset = id % area;
      for (let axis = dimensions - 1; axis >= 0; axis--) {
        if (axis === normal) layers[axis][face % 2 ? 0 : n - 1]++;
        else {
          layers[axis][offset % n]++;
          offset = Math.floor(offset / n);
        }
      }
    }
    return { layers, total };
  }

  // Every wrong sticker in a two-turn solution lies on at least one of
  // those slices. At least one of the slices therefore contains our witness.
  function twoTurnSlices() {
    const dimensionsMask = (1 << dimensions) - 1;
    let witness, second;
    const point = new Uint32Array(dimensions);
    for (let id = 0; id < state.length; id++) {
      if (state[id] === home[id]) continue;
      const face = Math.floor(id / area), normal = face >> 1;
      let offset = id % area;
      for (let axis = dimensions - 1; axis >= 0; axis--) {
        if (axis === normal) point[axis] = face % 2 ? 0 : n - 1;
        else {
          point[axis] = offset % n;
          offset = Math.floor(offset / n);
        }
      }
      if (!witness) {
        witness = point.slice();
        second = Array.from({ length: dimensions }, () => ({ mask: dimensionsMask, point: null }));
        continue;
      }
      for (let axis = 0; axis < dimensions; axis++) {
        const pair = second[axis];
        if (!pair.mask || point[axis] === witness[axis]) continue;
        if (!pair.point) pair.point = point.slice();
        else for (let other = 0; other < dimensions; other++) {
          if (point[other] !== pair.point[other]) pair.mask &= ~(1 << other);
        }
      }
    }
    if (!witness || second.some(pair => !pair.point)) return null;
    const slices = new Set();
    for (let axis = 0; axis < dimensions; axis++) {
      const pair = second[axis];
      if (!pair.mask) continue;
      slices.add(axis * n + witness[axis]);
      for (let other = 0; other < dimensions; other++) {
        if (pair.mask & (1 << other)) slices.add(other * n + pair.point[other]);
      }
    }
    return slices;
  }

  function candidateMoves(positiveOnly, previous, remaining) {
    const lastTurn = remaining === 1;
    const slices = remaining === 2 ? twoTurnSlices() : null;
    const coverage = positiveOnly || lastTurn ? wrongLayers() : null;
    const candidates = [];
    let best = 0;
    const eligible = coverage ? moves.flatMap(({ c, layer }, index) => {
      const count = coverage.layers[c][layer];
      return count && (!lastTurn || count === coverage.total) ? [{ index, count }] : [];
    }).sort((a, b) => b.count - a.count) : null;
    for (let i = 0; i < (eligible?.length ?? moves.length); i++) {
      if (expired()) break;
      const index = eligible ? eligible[i].index : i;
      const move = moves[index];
      if (slices && !slices.has(move.c * n + move.layer)) continue;
      if (positiveOnly && eligible[i].count <= best) break;
      const prior = previous && moves[previous.index];
      // The order of adjacent turns on disjoint parallel slices is arbitrary.
      if (prior && prior.a === move.a && prior.b === move.b && prior.c === move.c && prior.layer > move.layer) continue;
      const [sources, targets] = permutationFor(move);
      for (const direction of [1, -1]) {
        if (previous?.index === index && previous.direction !== direction) continue;
        const [from, to] = direction > 0 ? [sources, targets] : [targets, sources];
        let gain = 0, changed = false;
        for (let i = 0; i < from.length; i++) {
          const source = state[from[i]], before = state[to[i]], wanted = home[to[i]];
          if (source === before) continue;
          changed = true;
          gain += Number(before !== wanted) - Number(source !== wanted);
        }
        if (changed && (!positiveOnly || gain > 0)) {
          candidates.push({ index, direction, gain });
          best = Math.max(best, gain);
        }
        if (lastTurn && gain === coverage.total) return [{ index, direction, gain }];
      }
    }
    return candidates.sort((a, b) => b.gain - a.gain);
  }

  function depthSearch(remaining, wrong, route) {
    if (!wrong) return true;
    if (expired() || remaining === 0 || wrong > remaining * maxAffected) return false;
    const candidates = candidateMoves(false, route.at(-1), remaining);
    for (const move of candidates) {
      const next = wrong - move.gain;
      if (next > (remaining - 1) * maxAffected) break;
      apply(move);
      route.push(move);
      if (depthSearch(remaining - 1, next, route)) return true;
      route.pop();
      apply(move, -1);
      if (expired()) return false;
    }
    return false;
  }

  const greedy = [];
  let wrong = mismatch();
  report('Searching the current sticker state');
  while (wrong && greedy.length < 128 && !expired()) {
    const best = candidateMoves(true)[0];
    if (!best) break;
    apply(best);
    greedy.push(best);
    wrong -= best.gain;
  }
  if (!wrong) return greedy;

  // Try a short extension when a good-looking move sequence stalls.
  if (greedy.length && !expired()) {
    for (let depth = 1; depth <= 2 && !expired(); depth++) {
      const extension = [];
      if (depthSearch(depth, wrong, extension)) return greedy.concat(extension);
    }
  }

  // Preserve several plausible ways to undo a light mix. A turn that
  // restores the most stickers immediately can put another slice in its way.
  const width = Math.max(1, Math.min(14, Math.floor(8_000_000 / state.length)));
  const beamDeadline = Math.min(deadline, performance.now() + 6500);
  const decoder = new TextDecoder();
  state.set(initial);
  let frontier = [{ snapshot: initial, route: [], wrong: mismatch() }];
  for (let depth = 1; depth <= 30 && frontier.length && performance.now() < beamDeadline; depth++) {
    report('Exploring candidate turn ' + depth);
    const proposals = [];
    for (const node of frontier) {
      if (performance.now() >= beamDeadline) break;
      state.set(node.snapshot);
      const choices = candidateMoves(false, node.route.at(-1)).slice(0, width);
      for (const move of choices) {
        if (move.gain === node.wrong) {
          apply(move);
          return [...node.route, move];
        }
        proposals.push({ node, move, wrong: node.wrong - move.gain });
      }
    }
    proposals.sort((a, b) => a.wrong - b.wrong);
    frontier = [];
    const seen = new Set();
    for (const { node, move, wrong } of proposals) {
      state.set(node.snapshot);
      apply(move);
      const key = decoder.decode(state);
      if (seen.has(key)) continue;
      seen.add(key);
      frontier.push({ snapshot: state.slice(), route: [...node.route, move], wrong });
      if (frontier.length >= width) break;
    }
  }
  state.set(initial);
  wrong = mismatch();
  for (let depth = Math.ceil(wrong / maxAffected); !expired(); depth++) {
    report('Searching up to ' + depth + ' turns');
    const route = [];
    if (depthSearch(depth, wrong, route)) return route;
  }
  throw new Error('No solution found in the search window. Larger orders currently work best with light scrambles.');
}
