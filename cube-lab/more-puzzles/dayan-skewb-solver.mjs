import { inTurn } from './model.mjs?v=10';

const compose = (first, second) => first.map(point => second[point]);
const invert = map => {
  const inverse = new Uint8Array(map.length);
  map.forEach((to, from) => { inverse[to] = from; });
  return inverse;
};

function actionsFor(puzzle) {
  const saved = puzzle.state.slice();
  const identity = Uint8Array.from(saved, (_, i) => i);
  const actions = [];
  try {
    for (const [index, turn] of puzzle.moves.entries()) {
      puzzle.state.set(identity);
      puzzle.turn(turn, 1);
      const backward = puzzle.state.slice();
      actions.push({ map: invert(backward), backward, word: { move: index * 2, length: 1 } });
      actions.push({ map: backward, backward: actions.at(-1).map, word: { move: index * 2 + 1, length: 1 } });
    }
  } finally {
    puzzle.state.set(saved);
  }
  return { identity, actions };
}

const empty = { length: 0 };
const backwards = word => !word.length ? word : word.inverse ?? { inverse: word, length: word.length };
function concatenate(...words) {
  const parts = words.filter(word => word.length);
  return parts.length < 2 ? parts[0] ?? empty : { parts, length: parts.reduce((n, word) => n + word.length, 0) };
}

function planWords(words, puzzle) {
  const pending = words.slice().reverse().map(word => [word, false]), runs = [];
  const perAxis = puzzle.moves.length / 4;
  while (pending.length) {
    const [word, reverse] = pending.pop();
    if (!word.length) continue;
    if (word.inverse) pending.push([word.inverse, !reverse]);
    else if (word.parts) {
      const parts = reverse ? word.parts : word.parts.slice().reverse();
      for (const part of parts) pending.push([part, reverse]);
    } else {
      const move = word.move ^ Number(reverse);
      const index = move >> 1, axis = Math.floor(index / perAxis);
      let run = runs.at(-1);
      if (run?.axis !== axis) {
        run = { axis, turns: new Map() };
        runs.push(run);
      }
      // Turns about the same diagonal commute, including overlapping cuts.
      const amount = ((run.turns.get(index) ?? 0) + (move & 1 ? 2 : 1)) % 3;
      if (amount) run.turns.set(index, amount);
      else run.turns.delete(index);
      if (!run.turns.size) runs.pop();
    }
  }
  return runs.flatMap(({ turns }) => [...turns].map(([index, amount]) => ({
    turn: puzzle.moves[index], direction: amount === 1 ? 1 : -1,
  })));
}

function baseOrder(puzzle, actions) {
  const groups = new Map();
  puzzle.stickers.forEach((tile, id) => {
    const key = puzzle.moves.map(turn => Number(inTurn(tile.center, turn))).join('');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  });
  const orbitSizes = new Uint8Array(puzzle.state.length);
  for (let i = 0; i < orbitSizes.length; i++) {
    if (orbitSizes[i]) continue;
    const orbit = new Set([i]);
    for (const point of orbit) for (const { map } of actions) orbit.add(map[point]);
    for (const point of orbit) orbitSizes[point] = orbit.size;
  }
  return [...groups.values()].sort((a, b) => b.length - a.length || orbitSizes[a[0]] - orbitSizes[b[0]]).flat();
}

function transversal(point, generators, identity) {
  const paths = new Map([[point, { map: identity, backward: identity, word: empty }]]);
  const frontier = new Set([point]);
  while (frontier.size) {
    let current, path;
    for (const candidate of frontier) {
      const entry = paths.get(candidate);
      if (!path || entry.word.length < path.word.length) { current = candidate; path = entry; }
    }
    frontier.delete(current);
    for (const action of generators) {
      const target = action.map[current];
      const length = path.word.length + action.word.length;
      if ((paths.get(target)?.word.length ?? Infinity) <= length) continue;
      const map = compose(path.map, action.map);
      paths.set(target, { map, backward: invert(map), word: concatenate(path.word, action.word) });
      frontier.add(target);
    }
  }
  return paths;
}

function shortRelations(actions, base) {
  const generators = actions.filter((_, i) => !(i & 1));
  const groups = base.map(() => new Map()), pairs = [], triples = [];
  const alternatives = base.length > 78 ? 2 : 4;
  const seen = new Set(), roots = new Map();
  const orbitOf = new Uint8Array(base.length).fill(255);
  let orbitCount = 0;
  for (const start of base) {
    if (orbitOf[start] !== 255) continue;
    const points = new Set([start]);
    for (const point of points) for (const { map } of generators) points.add(map[point]);
    for (const point of points) orbitOf[point] = orbitCount;
    orbitCount++;
  }
  function actionFor(map, word) {
    return { map, backward: invert(map), word };
  }
  function register(action) {
    const { map, word } = action, first = base.findIndex(point => map[point] !== point);
    if (first < 0 || first < 4) return false;
    const key = String.fromCharCode(...map);
    if (seen.has(key)) return false;
    seen.add(key);
    const group = groups[first], target = map[base[first]];
    const bucket = group.get(target) ?? [];
    if (bucket.length < alternatives) {
      bucket.push(action);
      group.set(target, bucket);
    } else if (word.length < bucket.at(-1).word.length) {
      bucket.pop();
      bucket.push(action);
    }
    bucket.sort((a, b) => a.word.length - b.word.length);
    return true;
  }
  function compareRoot(action) {
    const counts = new Uint8Array(orbitCount);
    let support = 0;
    action.map.forEach((to, from) => {
      if (to !== from) { counts[orbitOf[from]]++; support++; }
    });
    if (!support || support > 12) return;
    const signature = String.fromCharCode(...counts);
    if ((roots.get(signature)?.word.length ?? Infinity) > action.word.length) roots.set(signature, action);
  }
  function comm(a, b) {
    const map = compose(compose(compose(a.map, b.map), a.backward), b.backward);
    return actionFor(map, concatenate(a.word, b.word, backwards(a.word), backwards(b.word)));
  }
  function powers(action) {
    const touched = action.map.reduce((count, to, from) => count + Number(to !== from), 0);
    if (!touched) return;
    register(action);
    if (touched <= 12) compareRoot(action);
    const done = new Uint8Array(action.map.length), cycles = [];
    for (let start = 0; start < done.length; start++) {
      if (done[start] || action.map[start] === start) continue;
      const cycle = [];
      for (let point = start; !done[point]; point = action.map[point]) { done[point] = 1; cycle.push(point); }
      cycles.push(cycle);
    }
    const counts = new Set(cycles.map(cycle => cycle.length));
    if (counts.size < 2) return;
    for (const count of counts) {
      const map = action.map.map((_, i) => i);
      for (const cycle of cycles) cycle.forEach((from, i) => { map[from] = cycle[(i + count) % cycle.length]; });
      if (map.reduce((sum, to, from) => sum + Number(to !== from), 0) >= touched) continue;
      const powered = actionFor(map, concatenate(...Array(count).fill(action.word)));
      register(powered);
      compareRoot(powered);
    }
  }
  for (const [i, a] of generators.entries()) for (const b of generators.slice(i + 1)) {
    const pair = comm(a, b);
    powers(pair);
    pairs.push(pair);
  }
  for (const pair of pairs) for (const a of generators) {
    const triple = comm(pair, a);
    if (triple.map.every((to, from) => to === from)) continue;
    powers(triple);
    triples.push(triple);
  }
  for (const triple of triples) for (const a of generators) powers(comm(triple, a));
  if (base.length > 78) {
    const small = [...roots.values()];
    for (let pass = 0; pass < 2; pass++) {
      for (const root of [...roots.values()]) for (const action of [...generators, ...small]) {
        powers(comm(root, action));
      }
    }
  }
  for (const root of roots.values()) {
    const queue = [root], visited = new Set([String.fromCharCode(...root.map)]);
    for (let i = 0; i < queue.length && visited.size < 5000; i++) {
      const entry = queue[i];
      register(entry);
      for (const setup of actions) {
        const map = compose(compose(setup.backward, entry.map), setup.map);
        const key = String.fromCharCode(...map);
        if (visited.has(key)) continue;
        visited.add(key);
        queue.push(actionFor(map, concatenate(backwards(setup.word), entry.word, setup.word)));
      }
    }
  }
  return groups.map(group => [...group.values()].flat());
}

function stabilizers(puzzle, { actions, identity }) {
  const base = baseOrder(puzzle, actions), n = base.length;
  const groups = shortRelations(actions, base);
  const firstMoved = map => base.findIndex(point => map[point] !== point);
  for (const action of actions) groups[firstMoved(action.map)].push(action);
  const levels = [];
  function rebuild(start, end = n - 1) {
    const generators = groups.slice(end + 1).flat();
    for (let i = end; i >= start; i--) {
      generators.push(...groups[i]);
      levels[i] = { generators: generators.slice(), paths: transversal(base[i], generators, identity) };
    }
  }
  rebuild(0);

  // A collision between two ways to move a base point gives a word that
  // fixes it. Sift these relations until every stabilizer level is closed.
  for (let i = n - 1; i >= 0; i--) {
    const { generators, paths } = levels[i];
    let added = false;
    if (paths.size < 2) continue;
    outer: for (const [point, path] of paths) for (const action of generators) {
      const target = paths.get(action.map[point]);
      if ((path.map === identity && target.map === action.map) ||
          (target.map === identity && path.map === action.backward)) continue;
      let residue = compose(compose(path.map, action.map), target.backward);
      const words = [path.word, action.word, backwards(target.word)];
      for (let j = i + 1; j < n; j++) {
        const dest = residue[base[j]];
        if (dest === base[j]) continue;
        const step = levels[j].paths.get(dest);
        if (!step) {
          const word = concatenate(...words), backward = invert(residue);
          groups[j].push({ map: residue, backward, word },
            { map: backward, backward: residue, word: backwards(word) });
          rebuild(0, j);
          i = j + 1;
          added = true;
          break outer;
        }
        residue = compose(residue, step.backward);
        words.push(backwards(step.word));
      }
    }
    if (added) continue;
  }
  return { base, levels };
}

const tables = new Map();

function shortSolution(home, state, actions) {
  const key = colors => String.fromCharCode(...colors);
  function neighborhood(colors) {
    const root = key(colors), seen = new Map([[root, []]]);
    for (const [current, path] of seen) {
      if (path.length === 2) continue;
      for (const { backward, word } of actions) {
        if ((path.at(-1)?.move >> 1) === (word.move >> 1) && path.length) continue;
        const next = Array.from(backward, from => current[from]).join('');
        if (!seen.has(next)) seen.set(next, [...path, word]);
      }
    }
    return seen;
  }
  const target = neighborhood(home), start = neighborhood(state);
  let best;
  for (const [position, path] of start) {
    const tail = target.get(position);
    if (tail && (!best || path.length + tail.length < best.length)) {
      best = [...path, ...tail.slice().reverse().map(backwards)];
    }
  }
  return best;
}

export function solveDaYanSkewb(puzzle, state = puzzle.state, report = () => {}) {
  if (state.length !== puzzle.home.length) throw new Error('Invalid DaYan Skewb sticker count.');
  if (state.every((color, i) => color === puzzle.home[i])) return [];
  let table = tables.get(state.length);
  const geometry = table?.geometry ?? actionsFor(puzzle);
  const nearby = shortSolution(puzzle.home, state, geometry.actions);
  if (nearby) return planWords(nearby, puzzle);
  if (!table) {
    report('Building the Skewb move tables');
    table = { ...stabilizers(puzzle, geometry), geometry };
    tables.set(state.length, table);
  }
  report('Placing stickers');
  const { base, levels } = table, words = [];
  function solveAt(i, colors) {
    while (i < base.length && levels[i].paths.size === 1 && colors[base[i]] === puzzle.home[base[i]]) i++;
    if (i === base.length) return true;
    const point = base[i], expected = puzzle.home[point];
    const paths = [...levels[i].paths].filter(([from]) => colors[from] === expected)
      .sort((a, b) => a[1].word.length - b[1].word.length);
    for (const [, path] of paths) {
      words.push(backwards(path.word));
      if (solveAt(i + 1, path.map.map(from => colors[from]))) return true;
      words.pop();
    }
    return false;
  }
  if (!solveAt(0, state)) throw new Error('No legal DaYan Skewb solution for these stickers.');
  return planWords(words, puzzle);
}
