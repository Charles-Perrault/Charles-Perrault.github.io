import {
  action, colorsAtSlots, cross, cubePoses, cubeSlots, dot, edges, identity, isSolved,
  jumbleAngle, move, parts, solved, tiles,
} from './model.mjs';
import { frames, restoreShape } from './shape.mjs';

const half = edge => ({edge, angle: Math.PI});
const halves = edges.map((_, edge) => half(edge));
const undo = word => word.slice().reverse().map(({edge, angle}) => ({edge, angle: -angle}));
const commutator = (a, b) => [...a, ...b, ...undo(a), ...undo(b)];
const named = items => items.map(([name, angle]) => ({edge: edges.findIndex(edge => edge.name === name), angle}));
const span = Math.PI - jumbleAngle;
const pairSwap = named([['UF',span],['DR',span],['FR',Math.PI],['DR',-span],['UF',-span]]);
const centerSeed = commutator(named([['UF',Math.PI]]),
  named([['DF',-span],['UR',-span],['FR',-Math.PI],['UR',span],['DF',span]]));
const symmetry = word => frames.map(({det, forward}) =>
  word.map(({edge, angle}) => ({edge: forward[edge], angle: angle * det})));

const corners = tiles.flatMap((tile, id) => tile.kind === 'corner' ? [id] : []);
const centers = tiles.flatMap((tile, id) => tile.kind === 'center' ? [id] : []);
const cornerGroups = new Map();
for (const id of corners) {
  const key = tiles[id].part;
  if (!cornerGroups.has(key)) cornerGroups.set(key, []);
  cornerGroups.get(key).push(id);
}
const cornerPositions = [...cornerGroups.values()];
const cornerSlot = [];
cornerPositions.forEach((group, i) => group.forEach(id => { cornerSlot[id] = i; }));
const homeCorners = cornerPositions.map(([id]) => id);
const cornerKey = positions => String.fromCharCode(...positions.map(i => cornerSlot[i]));
const permKey = positions => String.fromCharCode(...positions);
const homeCornerKey = cornerKey(homeCorners);

function applyEffect(word) {
  if (word.every(({angle}) => Math.abs(Math.cos(angle / 2)) < 1e-7)) {
    return {word, perm: word.reduce((p, {edge}) => p.map(i => action[edge][i]), identity)};
  }
  const perm = cubeSlots(word.reduce(move, cubePoses()));
  if (!perm) throw new Error('A Helicopter Cube algorithm failed to restore the cube shape.');
  return {word, perm};
}

function odd(positions) {
  let parity = 0;
  for (const [i, value] of positions.entries()) for (let j = 0; j < i; j++) parity ^= Number(positions[j] > value);
  return parity;
}

function shortest(start, methods, key, goal) {
  const first = {state: start, parent: null};
  const found = new Set([key(start)]);
  const queue = [first];
  for (const node of queue) {
    if (goal(node.state)) {
      const words = [];
      for (let at = node; at.parent; at = at.parent) words.push(at.method.word);
      return words.reverse().flat();
    }
    for (const method of methods) {
      const state = node.state.map(id => method.perm[id]), code = key(state);
      if (found.has(code)) continue;
      found.add(code);
      queue.push({state, parent: node, method});
    }
  }
  throw new Error('This Helicopter Cube corner position is unreachable.');
}

let cornerMethods;
function cornerTables() {
  if (cornerMethods) return cornerMethods;
  const basics = [], setup = new Map();
  const keep = word => {
    const method = applyEffect(word);
    const key = permKey(homeCorners.map(id => method.perm[id]));
    if (!setup.has(key)) setup.set(key, method);
  };
  for (const a of halves) for (const b of halves) {
    if (a === b) continue;
    const word = [a,b,a,b], method = applyEffect(word);
    if (corners.every(id => method.perm[id] === id)) continue;
    basics.push(method);
    keep(word);
    for (const c of halves) {
      keep([c,...word,c]);
      for (const d of halves) if (c !== d) keep([c,d,...word,d,c]);
    }
  }
  const samePermutation = new Map();
  for (const method of setup.values()) {
    const key = cornerKey(homeCorners.map(id => method.perm[id]));
    if (!samePermutation.has(key)) samePermutation.set(key, []);
    samePermutation.get(key).push(method);
  }
  const twists = new Map();
  for (const group of samePermutation.values()) for (const a of group) for (const b of group) {
    if (a === b) continue;
    const method = applyEffect([...a.word, ...undo(b.word)]);
    const targets = homeCorners.map(id => method.perm[id]);
    const key = permKey(targets);
    if (targets.some((id, i) => id !== homeCorners[i])) {
      if ((twists.get(key)?.word.length ?? Infinity) > method.word.length) twists.set(key, method);
    }
  }
  return cornerMethods = {basics, twists: [...twists.values()]};
}

function cornerAnchors(state) {
  return cornerPositions.map(group => {
    const colors = group.map(id => solved[id]).sort().join(',');
    const position = cornerPositions.find(other => other.map(id => state[id]).sort().join(',') === colors);
    return position?.find(id => state[id] === solved[group[0]]);
  });
}

function centerOrbits(actions) {
  const remaining = new Set(centers), result = [];
  while (remaining.size) {
    const orbit = [remaining.values().next().value];
    remaining.delete(orbit[0]);
    for (const id of orbit) for (const {perm} of actions) if (remaining.delete(perm[id])) orbit.push(perm[id]);
    result.push(orbit.sort((a, b) => a - b));
  }
  return result;
}

function cycleTable(slots, actions, seeds) {
  const size = slots.length;
  const index = new Map(slots.map((id, i) => [id, i]));
  const idOf = (a, b, c) => (a * size + b) * size + c;
  const table = new Map(), queue = [];
  const insert = (a, b, c, rest) => {
    const key = idOf(a, b, c);
    if (!table.has(key)) table.set(key, queue[queue.push({a,b,c,...rest}) - 1]);
  };
  for (const seed of seeds) {
    const changed = slots.filter(id => seed.perm[id] !== id);
    if (changed.length !== 3) continue;
    for (const a of changed) {
      const b = seed.perm[a], c = seed.perm[b];
      if (seed.perm[c] !== a) throw new Error('Invalid Helicopter Cube center cycle.');
      insert(index.get(a), index.get(b), index.get(c), {seed: seed.word});
    }
  }
  for (const node of queue) for (const {word, perm} of actions) {
    insert(index.get(perm[slots[node.a]]), index.get(perm[slots[node.b]]),
      index.get(perm[slots[node.c]]), {parent: node, word});
  }
  if (table.size !== size * (size - 1) * (size - 2)) throw new Error('Incomplete Helicopter Cube three-cycle table.');
  return (a, b, c) => {
    const conjugates = [];
    let node = table.get(idOf(index.get(a), index.get(b), index.get(c)));
    for (; node.parent; node = node.parent) conjugates.push(node.word);
    const suffix = conjugates.reverse().flat();
    return [...undo(suffix), ...node.seed, ...suffix];
  };
}

let alignedTables, mixedTables;
function centerTables(mixed) {
  if (mixed && mixedTables) return mixedTables;
  if (!mixed && alignedTables) return alignedTables;
  const normalActions = halves.map(turn => applyEffect([turn]));
  if (mixed) {
    const extra = [...symmetry(pairSwap)].map(applyEffect);
    const seeds = [...symmetry(centerSeed), ...symmetry(undo(centerSeed))].map(applyEffect);
    for (const item of seeds) {
      if (corners.some(id => item.perm[id] !== id) || centers.filter(id => item.perm[id] !== id).length !== 3) {
        throw new Error('The jumbling center seed did not isolate three centers.');
      }
    }
    return mixedTables = [{slots: centers, cycle: cycleTable(centers, [...normalActions, ...extra], seeds)}];
  }
  const seeds = [];
  for (const a of halves) for (const b of halves) for (const c of halves) {
    if (a === b || b === c || a === c) continue;
    const item = applyEffect([a,b,c,b,a,b,c,b]);
    if (corners.every(id => item.perm[id] === id) && centers.filter(id => item.perm[id] !== id).length === 3) seeds.push(item);
  }
  return alignedTables = centerOrbits(normalActions).map(slots => {
    const pure = seeds.filter(({perm}) => centers.every(id => slots.includes(id) || perm[id] === id));
    return {slots, cycle: cycleTable(slots, normalActions, pure)};
  });
}

function centerAssignment(colors, slots) {
  const destination = new Map(slots.map(id => [id, id]));
  const free = new Set(slots.filter(id => colors[id] !== solved[id]));
  for (const id of [...free]) {
    const to = [...free].find(target => solved[target] === colors[id]);
    if (to === undefined) return null;
    free.delete(to);
    destination.set(id, to);
  }
  if (odd(slots.map(id => destination.get(id)))) {
    const a = slots.find((id, i) => slots.slice(i + 1).some(j => colors[j] === colors[id]));
    if (a === undefined) return null;
    const b = slots.find(id => id !== a && colors[id] === colors[a]);
    const other = destination.get(a);
    destination.set(a, destination.get(b));
    destination.set(b, other);
  }
  return destination;
}

function placeCenters(slots, cycle, destination, apply) {
  while (true) {
    const a = slots.find(id => destination.get(id) !== id);
    if (a === undefined) return;
    const b = destination.get(a);
    const c = destination.get(b) !== a ? destination.get(b) :
      slots.find(id => id !== a && id !== b && destination.get(id) !== id);
    if (c === undefined) throw new Error('Helicopter Cube centers have unmatched permutation parity.');
    apply(cycle(a,b,c));
    const atA = destination.get(a), atB = destination.get(b), atC = destination.get(c);
    destination.set(a, atC); destination.set(b, atA); destination.set(c, atB);
  }
}

/**
 * Snapshot-only solve. Reports shape search as indeterminate; the subsequent
 * stages report completed phases. Every emitted turn is checked against the
 * straight-cut geometry and the final visible coloring is verified.
 */
export function solveHelicopter(snapshot, report = () => {}) {
  const validVector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  const validPose = pose => Array.isArray(pose) && pose.length === 3 && pose.every(validVector) &&
    Math.abs(dot(cross(pose[0], pose[1]), pose[2]) - 1) < 1e-6 &&
    pose.every((v, i) => pose.every((w, j) => Math.abs(dot(v,w) - Number(i === j)) < 1e-6));
  if (!Array.isArray(snapshot?.poses) || snapshot.poses.length !== parts.length ||
      !snapshot.poses.every(validPose) ||
      snapshot.rotors?.length !== edges.length ||
      !Array.from(snapshot.rotors).every(stop => Number.isInteger(stop) && stop >= 0 && stop <= 5)) {
    throw new Error('Invalid Helicopter Cube snapshot.');
  }
  let state = {poses: snapshot.poses, rotors: Uint8Array.from(snapshot.rotors)};
  const solution = [];
  const apply = word => {
    for (const command of word) {
      state = move(state, command);
      solution.push(command);
    }
  };
  if (!cubeSlots(state)) {
    report('Restoring cube shape', undefined);
    apply(restoreShape(state, count => report('Restoring cube shape · ' + count + ' shapes checked', undefined)));
  }
  if (isSolved(colorsAtSlots(state))) { report('Solution verified', 1); return solution; }
  report('Restoring aligned axes', .25);
  const tilted = [];
  for (const edge of edges.keys()) if (state.rotors[edge] === 3) tilted.push(half(edge));
  apply(tilted);
  let current = cornerAnchors(colorsAtSlots(state));
  if (current.includes(undefined) || new Set(current.map(id => cornerSlot[id])).size !== cornerPositions.length) {
    throw new Error('Invalid Helicopter Cube corner identities.');
  }
  if (odd(current.map(id => cornerSlot[id]))) {
    apply([half(0)]);
    current = cornerAnchors(colorsAtSlots(state));
  }
  report('Placing corners', .4);
  const {basics, twists} = cornerTables();
  apply(shortest(current, basics, cornerKey, positions => cornerKey(positions) === homeCornerKey));
  report('Orienting corners', .58);
  apply(shortest(cornerAnchors(colorsAtSlots(state)), twists, permKey, positions => positions.every((id,i) => id === homeCorners[i])));
  report('Placing center triangles', .75);
  const aligned = colorsAtSlots(state);
  let tables = centerTables(false), assignments = tables.map(({slots}) => centerAssignment(aligned, slots));
  if (assignments.some(x => !x)) {
    tables = centerTables(true);
    assignments = tables.map(({slots}) => centerAssignment(aligned, slots));
  }
  for (const [i, {slots, cycle}] of tables.entries()) {
    if (!assignments[i]) throw new Error('Invalid Helicopter Cube center identities.');
    placeCenters(slots, cycle, assignments[i], apply);
  }
  if (!cubeSlots(state) || !isSolved(colorsAtSlots(state))) throw new Error('Helicopter Cube solution replay failed.');
  report('Solution verified', 1);
  return solution;
}
