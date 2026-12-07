import { faceCoordinates, parseMoves } from '../cube.mjs';
import { BarrelState, rotateNormal } from './model.mjs';

const notation = 'URFDLB';
// Barrel cuboid model's signed normal ordering: +X,-X,+Y,-Y,+Z,-Z.
const cubeNormals = [2, 0, 4, 3, 1, 5];
const settledNormal = (model, color) => model.pieces[model.centerIds[color]].stickers.indexOf(color);
const whole = axis => [0, 1, 2].map(layer => ({axis, layer, direction: 1}));
const invert = move => ({...move, direction: -move.direction});
const rewind = moves => moves.slice().reverse().map(invert);
const axesRotations = [{ normals: [0,1,2,3,4,5], moves: [] }];
const seenRotations = new Set(['012345']);
for (const { normals, moves } of axesRotations) for (const axis of [0, 1, 2]) {
  const next = normals.map(normal => rotateNormal(normal, axis, 1));
  const key = next.join('');
  if (seenRotations.has(key)) continue;
  seenRotations.add(key);
  axesRotations.push({normals: next, moves: [...moves, ...whole(axis)]});
}

function restoreSnapshot(snapshot) {
  const model = new BarrelState();
  const isInteger = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  if (!Array.isArray(snapshot?.pieces) || snapshot.pieces.length !== model.pieces.length ||
      !Array.isArray(snapshot.centerDirections) || snapshot.centerDirections.length !== 6 ||
      !snapshot.centerDirections.every(dir => isInteger(dir, 0, 5))) throw Error('Invalid Barrel Cube state.');
  const occupied = new Set();
  for (const [id, home] of model.pieces.entries()) {
    const p = snapshot.pieces[id];
    if (!Array.isArray(p?.position) || p.position.length !== 3 || !p.position.every(value => [-2,0,2].includes(value)) ||
        !Array.isArray(p.stickers) || p.stickers.length !== 6 || !p.stickers.every(value => isInteger(value, -1, 5))) {
      throw Error('Invalid Barrel Cube piece.');
    }
    const slot = p.position.join(',');
    if (occupied.has(slot)) throw Error('Multiple Barrel Cube pieces occupy the same slot.');
    occupied.add(slot);
    const matches = axesRotations.some(({ normals }) => {
      const point = [0,0,0];
      for (let axis = 0; axis < 3; axis++) {
        const destination = normals[2 * axis];
        point[destination >> 1] = home.position[axis] * (destination & 1 ? -1 : 1);
      }
      return p.position.every((value, i) => value === point[i]) &&
        home.stickers.every((color, normal) => p.stickers[normals[normal]] === color);
    });
    if (!matches) throw Error('Invalid Barrel Cube piece orientation.');
  }
  model.pieces = snapshot.pieces.map(p => ({position: p.position.slice(), stickers: p.stickers.slice()}));
  model.centerDirections = snapshot.centerDirections.slice();
  if (model.centerDirections.some((dir, i) => (dir >> 1) === (settledNormal(model, i) >> 1))) {
    throw Error('Invalid Barrel Cube center direction.');
  }
  return model;
}

function facelets(model) {
  const slots = new Map(model.pieces.map(p => [String(p.position), p.stickers]));
  return faceCoordinates.map(({normal, row, col}, face) => {
    let word = '';
    for (let r = -2; r <= 2; r += 2) for (let c = -2; c <= 2; c += 2) {
      const point = normal.map((n, i) => 2 * n + r * row[i] + c * col[i]);
      const color = cubeNormals.indexOf(slots.get(String(point))[cubeNormals[face]]);
      if (color < 0) throw Error('Invalid Barrel Cube facelet.');
      word += notation[color];
    }
    return word;
  }).join('');
}

function barrelMoves(word) {
  return parseMoves(word, 3).flatMap(({axis, layer, turns}) => {
    const move = {axis, layer, direction: turns === -1 ? -1 : 1};
    return turns === 2 ? [move, move] : [move];
  });
}

function twistKey(model) {
  let key = 0;
  for (let normal = 0; normal < 6; normal++) {
    const axis = normal >> 1;
    let dir = 2 * ((axis + 1) % 3), twist = 0;
    while (dir !== model.centerDirections[normal] && twist < 4) {
      dir = rotateNormal(dir, axis, 1);
      twist++;
    }
    if (twist === 4) throw Error('Cannot read Barrel Cube center twist.');
    key |= twist << (2 * normal);
  }
  return key;
}

function addTwists(a, b) {
  let key = 0;
  for (let shift = 0; shift < 12; shift += 2) key |= (((a >> shift) + (b >> shift)) & 3) << shift;
  return key;
}

let centerTable;
function centerOrientations() {
  if (centerTable) return centerTable;
  // These supercube words affect only centers (also used in picture-solver.mjs).
  // Generate all directions and read each actual effect from the Barrel model.
  const generators = new Map();
  const templates = [["B' R' D R", 7], ["R U R' U", 5], ["B2 D' B2 D2 L2 U' L2", 3]];
  for (const {normals} of axesRotations) for (const [template, count] of templates) {
    const word = template.replace(/[URFDLB]/g, face => notation[cubeNormals.indexOf(normals[cubeNormals[notation.indexOf(face)]])]);
    const moves = Array.from({length: count}, () => barrelMoves(word)).flat();
    for (const plan of [moves, rewind(moves)]) {
      const effect = new BarrelState();
      for (const move of plan) if (!effect.turn(move)) throw Error('Invalid Barrel Cube center algorithm.');
      if (JSON.stringify(effect.pieces) !== effect.initial) throw Error('Barrel center algorithm changed a piece.');
      const key = twistKey(effect);
      if (!key) throw Error('Empty Barrel Cube center algorithm.');
      if (!generators.has(key) || generators.get(key).length > plan.length) generators.set(key, plan);
    }
  }
  // Dijkstra with integer move counts keeps the playback sequence short.
  const movesAt = new Map([[0, null]]), queue = [[0]];
  const cost = new Float64Array(4096).fill(Infinity);
  cost[0] = 0;
  for (let depth = 0; depth < queue.length; depth++) for (const key of queue[depth] ?? []) {
    if (cost[key] !== depth) continue;
    for (const [delta, moves] of generators) {
      const next = addTwists(key, delta), distance = depth + moves.length;
      if (cost[next] <= distance) continue;
      cost[next] = distance;
      movesAt.set(next, {key, moves});
      (queue[distance] ??= []).push(next);
    }
  }
  if (movesAt.size !== 2048) throw Error('Incomplete Barrel Cube center algorithms.');
  return centerTable = movesAt;
}

function parity(p) {
  return p.reduce((sum, v, i) => sum + p.slice(i + 1).filter(x => x < v).length, 0) % 2;
}

let CubeJS;
export async function solveBarrel(snapshot, report = () => {}) {
  const model = restoreSnapshot(snapshot);
  if (model.solved) return [];
  const moves = [];
  const apply = plan => {
    for (const move of plan) {
      if (!model.turn(move)) throw Error('Barrel Cube solution contains an illegal move.');
      moves.push(move);
    }
  };
  report(undefined, 'Planning Barrel Cube solution');
  const alignment = axesRotations.find(({normals}) => normals.every((normal, color) => settledNormal(model, color) === normal));
  if (!alignment) throw Error('Barrel Cube center positions cannot be aligned.');
  apply(rewind(alignment.moves));
  if (JSON.stringify(model.pieces) !== model.initial) {
    if (!CubeJS) {
      ({ default: CubeJS } = await import('../vendor/cubejs/solve.mjs'));
      CubeJS.initSolver();
    }
    const stickers = facelets(model);
    const cube = CubeJS.fromString(stickers);
    if (cube.asString() !== stickers || new Set(cube.cp).size !== 8 || new Set(cube.ep).size !== 12 ||
        parity(cube.cp) !== parity(cube.ep) || cube.co.reduce((a, b) => a + b, 0) % 3 ||
        cube.eo.reduce((a, b) => a + b, 0) % 2) throw Error('Barrel Cube piece placement is unreachable.');
    apply(barrelMoves(cube.solve()));
    if (JSON.stringify(model.pieces) !== model.initial) throw Error('Barrel Cube solver failed to restore piece placement.');
  }
  let key = twistKey(model);
  if (key) {
    report(undefined, 'Restoring Barrel Cube center shape');
    // Search is over the complete, fixed 2,048-entry center orientation table,
    // not the full puzzle; its predecessor path reverses preverified algorithms.
    const table = centerOrientations();
    if (!table.has(key)) throw Error('Barrel Cube center orientation is unreachable.');
    while (key) {
      const entry = table.get(key);
      apply(rewind(entry.moves));
      key = entry.key;
    }
  }
  if (!model.solved) throw Error('Barrel Cube solution failed verification.');
  report(1, 'Barrel Cube solution verified');
  return moves;
}
