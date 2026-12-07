import { Cuboid, ShapeCuboid, faces } from './model.mjs?v=5';
import { solveHalfTurnCuboid } from './half-turn-solver.mjs';
import { completeCuboid } from './complete-solver.mjs';
import { solvePaddedShape } from './padded-shape-solver.mjs?v=2';
import { action, stabilizer, solvePermutation, SolverLimitError, SolverUnreachableError } from '../gear-cube/stabilizer.mjs';

const axes = [0, 1, 2];
const invert = move => ({ ...move, direction: -move.direction });
const rewind = moves => moves.slice().reverse().map(invert);
const identity = count => (count <= 65536 ? Uint16Array : Uint32Array).from({ length: count }, (_, i) => i);
const clone = state => Object.assign(Object.create(Object.getPrototypeOf(state)), state);
const isIdentity = map => map.every((slot, id) => slot === id);
const cell = position => position.join(',');
const pose = state => state.pieces.map(piece => cell(piece.position)).sort().join(';');
const coordinateSlots = state => new Map(state.pieces.map((piece, i) => [cell(piece.position), i]));

let rectangularCache;

function rectangularPermutation(state, materialize = true) {
  const ends = [];
  let count = 0;
  for (const side of state.identities) { count += side.length; ends.push(count); }
  const map = materialize ? identity(count) : null, seen = new Uint8Array(count);
  let slot = 0;
  for (const [face, side] of state.identities.entries()) {
    for (const [index, id] of side.entries()) {
      const color = state.sides[face][index];
      if (!Number.isInteger(id) || id < 0 || id >= count || seen[id] ||
          id >= ends[color] || (color > 0 && id < ends[color - 1])) {
        throw new InvalidSnapshot('Invalid cuboid sticker identities.');
      }
      seen[id] = 1;
      if (map) map[id] = slot++;
    }
  }
  return map;
}

function fixedGenerators(root, moves, check) {
  const original = moves.flatMap((move, id) => {
    check();
    const tagged = new Cuboid(root.dimensions, true);
    tagged.turn(move);
    const map = rectangularPermutation(tagged);
    return isIdentity(map) ? [] : action(map, id);
  });
  const seeds = [], seen = new Set();
  const halfTurns = original.filter(turn => root.factor(moves[turn.word.move >> 1].axis) === 2);
  for (const [index, a] of halfTurns.entries()) for (const b of halfTurns.slice(index + 1)) {
    check();
    if (moves[a.word.move >> 1].axis === moves[b.word.move >> 1].axis) continue;
    const pair = a.map.map(i => b.map[i]);
    let map = pair;
    for (const power of [2, 3]) {
      map = map.map(i => pair[i]);
      if (isIdentity(map)) continue;
      const key = map.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      const backward = map.slice();
      map.forEach((slot, id) => { backward[slot] = id; });
      seeds.push({ map, backward, word: { parts: Array.from({ length: power }, () => [a.word, b.word]).flat(), length: power * 2 } });
    }
  }
  // Cross-axis quarter-turn commutators shorten the stabilizer’s words.
  for (const [i, a] of original.entries()) for (const b of original.slice(i+1)) {
    check();
    const ma = moves[a.word.move >> 1], mb = moves[b.word.move >> 1];
    if (ma.axis === mb.axis || (root.factor(ma.axis) === 2 && root.factor(mb.axis) === 2)) continue;
    const word = [a.word, b.word, {...a.word, move:a.word.move^1}, {...b.word, move:b.word.move^1}];
    const map = a.map.map(p => b.backward[a.backward[b.map[p]]]);
    if (isIdentity(map)) continue;
    const key = map.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    const backward = map.slice();
    map.forEach((slot,id)=>{backward[slot]=id;});
    seeds.push({map, backward, word:{parts:word, length:4}});
  }
  return [...original, ...seeds];
}

function compactFixed(moves, root) {
  const runs = [];
  for (const { axis, layer, direction } of moves) {
    if (runs.at(-1)?.axis !== axis) runs.push({ axis, layers: new Map() });
    const layers = runs.at(-1).layers, factor = root.factor(axis);
    const turns = ((layers.get(layer) ?? 0) + direction * factor + 4) % 4;
    if (turns) layers.set(layer, turns);
    else layers.delete(layer);
    if (!layers.size) runs.pop();
  }
  return runs.flatMap(({ axis, layers }) => [...layers].flatMap(([layer, turns]) => {
    const move = { axis, layer, direction: turns === 3 ? -1 : 1 };
    return turns === 2 && root.factor(axis) === 1 ? [move, move] : [move];
  }));
}

function solveFixed(start, options) {
  if (!start.identities) throw new InvalidSnapshot('Missing cuboid sticker identities.');
  if (start.dimensions.every(n => n >= 2) && new Set(start.dimensions).size === 3) {
    rectangularPermutation(start, false);
    return solveHalfTurnCuboid(start, options.report);
  }
  const permutation = rectangularPermutation(start);
  const key = start.dimensions.join('x');
  if (rectangularCache?.key !== key) {
    const moves = start.dimensions.flatMap((size, axis) => Array.from({ length: size }, (_, layer) => ({ axis, layer, direction: 1 })));
    const generators = fixedGenerators(start, moves, options.check);
    if (!generators.length) throw new Unreachable('Cuboid has no legal sticker placement moves.');
    const dims = start.dimensions, padded = Math.max(...dims);
    const ranking = [], q=dims.findIndex((n,k)=>n!==dims[(k+1)%3]&&dims[(k+1)%3]===dims[(k+2)%3]);
    // Stabilize corners, edges and shallow bands before the remaining
    // face interiors; a quarter turn identifies equivalent AB magnitudes.
    for (const {axis,u,v} of faces) for (let j=0;j<dims[v];j++)for(let i=0;i<dims[u];i++){
      const point=[]; point[axis]=dims[axis]-1; point[u]=Math.abs(2*i-dims[u]+1);point[v]=Math.abs(2*j-dims[v]+1);
      const requiredInner=point.filter((p,d)=>p && p!==dims[d]-1).length;
      const faceletsScore=point.map((p,d)=>p===dims[d]-1?0:p===0?1:2+p);
      if(q>=0){
        const a1=(q+1)%3, b1=(q+2)%3;
        if(faceletsScore[a1]>faceletsScore[b1]) [faceletsScore[a1],faceletsScore[b1]]=[faceletsScore[b1],faceletsScore[a1]];
      }
      ranking.push(((requiredInner*(padded+3)+faceletsScore[0])*(padded+3)+faceletsScore[1])*(padded+3)+faceletsScore[2]);
    }
    const base = [...permutation.keys()].filter(id => generators.some(generator => generator.map[id] !== id)).sort((a,b)=>ranking[a]-ranking[b]);
    const table = stabilizer(generators, base, options);
    rectangularCache = { key, moves, table };
  }
  const { table, moves } = rectangularCache;
  const word = sift(permutation, table, options, true);
  return compactFixed(word.map(id => id % 2 ? invert(moves[id >> 1]) : moves[id >> 1]), start);
}

// Each BFS node carries its transport from the root alongside the occupancy.
function frontier(state) {
  const key = pose(state);
  const root = { state, word: [], slots: coordinateSlots(state) };
  return { seen: new Map([[key, root]]), queue: [root], index: 0 };
}

function expand(graph, visit, check) {
  const node = graph.queue[graph.index++];
  const { state, word } = node;
  for (const axis of axes) {
    const levels = state.levels(axis);
    const directions = state.factor(axis, levels) === 1 ? [1, -1] : [1];
    for (let layer = 0; layer < levels.length; layer++) for (const direction of directions) {
      check();
      const move = { axis, layer, direction };
      const next = clone(state);
      if (!next.turn(move)) continue;
      const key = pose(next);
      const prefix = [...word, move];
      let target = graph.seen.get(key);
      const known = !!target;
      if (!target) {
        target = { state: next, word: prefix, slots: coordinateSlots(next) };
        graph.seen.set(key, target);
        graph.queue.push(target);
      }
      visit(key, next, prefix, target, known);
    }
  }
}

function shapeMarkers(state, root, slots) {
  const map = identity(root.pieces.length * 7), base = [];
  for (const [id, home] of root.pieces.entries()) {
    const piece = state.pieces[id];
    const slot = slots.get(cell(piece.position));
    for (const [normal, color] of home.stickers.entries()) {
      if (color < 0) continue;
      const newNormal = piece.stickers.indexOf(color);
      if (newNormal < 0 || piece.stickers.lastIndexOf(color) !== newNormal) {
        throw new InvalidSnapshot('Invalid shape-shifting sticker identities.');
      }
      base.push(id * 7 + normal);
      map[id * 7 + normal] = slot * 7 + newNormal;
    }
    // A real sticker already determines its piece center. Add a marker for blank pieces.
    if (home.stickers.every(color => color < 0)) {
      base.push(id * 7 + 6);
      map[id * 7 + 6] = slot * 7 + 6;
    }
  }
  return { map, base };
}

function solveShape(start, root, options) {
  const { check, maxMoves, maxLoops } = options;
  const maxPoses = Math.min(options.maxPoses, Math.floor(600000 / root.pieces.length));
  const tagged = clone(root);
  tagged.pieces = root.pieces.map(({ position }, id) => ({
    position, stickers: Array.from({ length: 6 }, (_, normal) => id * 7 + normal),
  }));
  const home = frontier(tagged), origin = frontier(start);
  const homeKey = pose(root), startKey = pose(start);
  const generators = [], plans = [], effects = new Set();
  let loopsLimited = false;
  const collect = (_key, next, prefix, target, known) => {
    if (!known) return;
    const map = identity(root.pieces.length * 7);
    for (const [from, piece] of next.pieces.entries()) {
      const to = target.slots.get(cell(piece.position));
      const destination = target.state.pieces[to];
      map[from * 7 + 6] = to * 7 + 6;
      piece.stickers.forEach((tag, normal) => { map[tag] = destination.stickers[normal]; });
    }
    if (isIdentity(map)) return;
    const effect = map.join(',');
    if (effects.has(effect)) return;
    if (plans.length >= maxLoops) { loopsLimited = true; return; }
    effects.add(effect);
    const word = [...prefix, ...rewind(target.word)];
    for (const edge of action(map, plans.length)) {
      edge.word.length = word.length;
      generators.push(edge);
    }
    plans.push(word);
  };
  let join = homeKey === startKey ? homeKey : null;
  const canExpand = graph => graph.index < graph.queue.length;
  const budget = () => {
    check();
    if (home.queue.length + origin.queue.length > maxPoses) {
      throw new BudgetExceeded('The shape search reached its pose budget.');
    }
  };
  while (!join && canExpand(home) && canExpand(origin)) {
    budget();
    if (home.queue.length - home.index <= origin.queue.length - origin.index) {
      expand(home, (...edge) => {
        collect(...edge);
        if (origin.seen.has(edge[0])) join ??= edge[0];
      }, check);
    } else {
      expand(origin, key => { if (home.seen.has(key)) join ??= key; }, check);
    }
  }
  if (!join) throw new Unreachable('The current shape cannot return to the solved shape.');
  const restore = [...origin.seen.get(join).word, ...rewind(home.seen.get(join).word)];
  const restored = replay(start, restore);
  if (restored.solved) return restore;
  if (pose(restored) !== homeKey) throw Error('Cuboid shape restoration verification failed.');
  const target = shapeMarkers(restored, root, coordinateSlots(root));

  // A small sample of return loops often generates the whole needed subgroup.
  // Larger samples may establish more placements or exhaust the home component.
  for (const sample of [40, 180, 800, Infinity]) {
    while (canExpand(home) && home.index < sample && home.queue.length + origin.queue.length <= maxPoses && !loopsLimited) {
      check();
      expand(home, collect, check);
    }
    const complete = !canExpand(home) && !loopsLimited;
    if (generators.length) {
      const movable = new Set(target.base.filter(tag => generators.some(edge => edge.map[tag] !== tag)));
      if (target.base.every(tag => target.map[tag] === tag || movable.has(tag))) {
        const table = stabilizer(generators, [...movable], options);
        const indexes = sift(target.map, table, { ...options, partial: true }, complete);
        if (indexes) {
          const moves = restore.slice();
          for (const index of indexes) {
            const plan = plans[index >> 1];
            const word = index % 2 ? rewind(plan) : plan;
            if (moves.length + word.length > maxMoves) throw new BudgetExceeded('Cuboid solution exceeds the move budget.');
            moves.push(...word);
          }
          return moves;
        }
      }
    }
    if (complete) throw new Unreachable('The cuboid piece placement cannot be reached.');
    if (loopsLimited || home.queue.length + origin.queue.length > maxPoses) break;
  }
  throw new BudgetExceeded('The shape solver reached its return-loop budget.');
}

function sift(map, table, options, complete) {
  try {
    return solvePermutation(map, table, options);
  } catch (error) {
    if (!(error instanceof SolverUnreachableError)) throw error;
    if (complete) throw new Unreachable('The cuboid piece placement cannot be reached.');
    return null;
  }
}

function replay(start, moves, check = () => {}) {
  const model = clone(start);
  if (model instanceof Cuboid) {
    model.sides = start.sides.map(side => side.slice());
    model.identities = start.identities?.map(side => side.slice());
  }
  for (const [index, move] of moves.entries()) {
    if (!(index % 512)) check();
    if (!model.turn(move)) throw Error('Cuboid solution replay rejected a move.');
  }
  return model;
}

class InvalidSnapshot extends Error {}
class Unreachable extends Error {}
class BudgetExceeded extends Error {}

export async function solveCuboid(snapshot, { milliseconds = Infinity, maxPoses = 8500, maxLoops = 1300, maxMoves = 250000, report = () => {}, exactFallback = true } = {}) {
  const startTime = performance.now();
  const check = () => {
    if (performance.now() - startTime >= milliseconds) throw new BudgetExceeded('The cuboid solver reached its time budget.');
  };
  try {
    const shape = Array.isArray(snapshot.pieces);
    let root;
    try {
      root = shape ? new ShapeCuboid(snapshot.dimensions) : new Cuboid(snapshot.dimensions);
    } catch {
      throw new InvalidSnapshot('Invalid cuboid dimensions.');
    }
    const start = clone(root);
    if (shape) {
      if (snapshot.pieces.length !== root.pieces.length || snapshot.pieces.some(piece =>
        piece?.position?.length !== 3 || piece.position.some(value => !Number.isSafeInteger(value)) ||
        piece?.stickers?.length !== 6 || piece.stickers.some(value => !Number.isInteger(value) || value < -1 || value >= 6)
      ) || coordinateSlots(snapshot).size !== root.pieces.length) {
        throw new InvalidSnapshot('Invalid shape-shifting cuboid snapshot.');
      }
      // A turn only permutes signed coordinate components and transports
      // a piece's own stickers. Reject impossible snapshots before search.
      const signature = ({position,stickers}) =>
        position.map(Math.abs).sort((a,b)=>a-b).join(',')+';'+stickers.slice().sort((a,b)=>a-b).join(',');
      const lattice = snapshot.pieces[0].position.map(v=>Math.abs(v%2));
      if(snapshot.pieces.some((piece,id)=>signature(piece)!==signature(root.pieces[id])||
        piece.position.some((v,axis)=>Math.abs(v%2)!==lattice[axis]))){
        throw new InvalidSnapshot('Shape-shifting cuboid pieces left their coordinate or sticker orbit.');
      }
      start.pieces = snapshot.pieces;
    } else {
      if (!snapshot.sides?.every || snapshot.sides.length !== 6 ||
        snapshot.sides.some((side, face) => side.length !== root.sides[face].length || side.some(color => !Number.isInteger(color) || color < 0 || color > 5)) ||
        snapshot.identities && (snapshot.identities.length !== 6 ||
          snapshot.identities.some((side, face) => side.length !== root.sides[face].length))) {
        throw new InvalidSnapshot('Invalid rectangular cuboid snapshot.');
      }
      const colors = new Array(6).fill(0);
      for(const side of snapshot.sides)for(const color of side) colors[color]++;
      if(colors.some((count,face)=>count!==root.sides[face].length)){
        throw new InvalidSnapshot('The rectangular cuboid sticker colors are unbalanced.');
      }
      start.sides = snapshot.sides;
      start.identities = snapshot.identities;
    }
    if (start.solved) return { status: 'solved', moves: [] };
    check();
    const options = { check, maxPoses, maxLoops, maxMoves, maxEntries: 8000000, report };
    let moves;
    try {
      if (!shape && start.dimensions.every(n => n === start.dimensions[0])) {
        report('Solving with the N×N cube solver…');
        const { solveCubicCuboid } = await import('./cube-solver.mjs');
        moves = await solveCubicCuboid(start, report);
      } else {
        report(shape ? 'Finding a path back to the cuboid shape…' : 'Placing rectangular slices…');
        if (shape) {
          try {
            moves = solveShape(start, root, options);
          } catch (error) {
            if (!(error instanceof BudgetExceeded || error instanceof SolverLimitError)) throw error;
            try {
              moves = solvePaddedShape(start, root, options);
            } catch (fallbackError) {
              if (!(fallbackError instanceof SolverLimitError || fallbackError instanceof SolverUnreachableError)) throw fallbackError;
            }
            if (!moves) throw error;
          }
        } else moves = solveFixed(start, options);
      }
    } catch (error) {
      if (!(error instanceof BudgetExceeded || error instanceof SolverLimitError) || !exactFallback || Number.isFinite(milliseconds)) throw error;
      moves = completeCuboid(start, report);
    }
    report('Verifying the cuboid solution...');
    if (!replay(start, moves, check).solved) throw Error('Cuboid solution verification failed.');
    return { status: 'solved', moves };
  } catch (error) {
    if (error instanceof InvalidSnapshot) return { status: 'invalid', message: error.message };
    if (error instanceof Unreachable) return { status: 'unreachable', message: error.message };
    if (error instanceof BudgetExceeded || error instanceof SolverLimitError) {
      return { status: 'limit', message: error.message };
    }
    throw error;
  }
}
