import { action, stabilizer, solvePermutation } from './stabilizer.mjs';
// The four gears in the middle slice turn through 60 degrees for each
// outer half-turn. Positions and sticker normals are signed axis vectors.
// References: https://www.jaapsch.net/puzzles/gearcube.htm
// https://www.cs.brandeis.edu/~storer/JimPuzzles/RUBIK/GearCube/GearCube.pdf
const rotate = (v, axis, quarters) => {
  let out = v.slice();
  for (let i = 0; i < ((quarters % 4) + 4) % 4; i++) {
    const a = (axis + 1) % 3, b = (axis + 2) % 3;
    [out[a], out[b]] = [-out[b], out[a]];
  }
  return out;
};
export function gearTurnMotion(piece, size, { axis, direction, side }) {
  const middle = size === 3 && piece.position[axis] === 0;
  const outer = piece.position[axis] === side * (size - 1) / 2;
  return {
    quarters: middle ? direction * side : outer ? 2 * direction * side : 0,
    gearSteps: middle ? direction * side * (piece.spindle?.[axis] ?? 0) : 0,
  };
}
export class GearCube {
  constructor(size = 3) { this.reset(size); }
  reset(size = this.size ?? 3) {
    if (!Number.isInteger(size) || size < 2 || !Number.isSafeInteger(size)) throw new RangeError('Size must be a whole number of at least 2.');
    this.size = size;
    this.pieces = [];
    const edge = (size - 1) / 2;
    for (let x = -edge; x <= edge; x++) for (let y = -edge; y <= edge; y++) for (let z = -edge; z <= edge; z++) {
      const position = [x, y, z], count = position.filter(value => Math.abs(value) === edge).length;
      if (!count) continue;
      const stickers = position.flatMap((value, axis) => Math.abs(value) === edge ? [{ normal: [0, 1, 2].map(i => i === axis ? Math.sign(value) : 0), color: axis * 2 + Number(value > 0) }] : []);
      const spindle = size === 3 && count === 2 ? [0, 1, 2].map(i => position[i] === 0 ? 1 : 0) : null;
      this.pieces.push({ position, stickers, spindle, gear: 0 });
    }
  }
  get solved() {
    const faces = new Map();
    return this.pieces.every(piece => piece.gear === 0 && piece.stickers.every(({ normal, color }) => {
      const face = normal.join(',');
      if (!faces.has(face)) faces.set(face, color);
      return faces.get(face) === color;
    }));
  }
  turn(axis, direction = 1, side = 1) {
    if (![0, 1, 2].includes(axis) || ![-1, 1].includes(direction) || ![-1, 1].includes(side)) throw new RangeError('Invalid Gear Cube turn.');
    for (const piece of this.pieces) {
      const { quarters, gearSteps } = gearTurnMotion(piece, this.size, { axis, direction, side });
      if (gearSteps) piece.gear = (piece.gear + gearSteps + 6) % 6;
      piece.position = rotate(piece.position, axis, quarters);
      for (const sticker of piece.stickers) sticker.normal = rotate(sticker.normal, axis, quarters);
      if (piece.spindle) piece.spindle = rotate(piece.spindle, axis, quarters);
    }
  }
}

const moves = [0, 1, 2].flatMap(axis => [-1, 1].flatMap(side => [-1, 1].map(direction => ({ axis, direction, side }))));
const location = (position, normal) => position.join(',') + '/' + normal.join(',');
let gearTables;

function gearState(cube, indices, edges) {
  const stickers = new Uint8Array(54), phases = new Uint8Array(12);
  let source = 0;
  for (const piece of cube.pieces) {
    for (const { normal } of piece.stickers) {
      stickers[indices.get(location(piece.position, normal))] = source++;
    }
    if (piece.spindle) {
      const edge = edges.get(piece.position.join(','));
      phases[edge] = (piece.gear * piece.spindle[piece.position.indexOf(0)] + 6) % 6;
    }
  }
  return String.fromCharCode(...stickers, ...phases);
}

function prepareGear() {
  const solved = new GearCube(), indices = new Map(), edges = new Map();
  for (const piece of solved.pieces) for (const sticker of piece.stickers) {
    indices.set(location(piece.position, sticker.normal), indices.size);
  }
  const edgePieces = solved.pieces.filter(piece => piece.spindle);
  for (const piece of edgePieces) edges.set(piece.position.join(','), edges.size);
  const transforms = moves.map(({ axis, direction, side }) => {
    const neighbor = new GearCube();
    neighbor.turn(axis, direction, side);
    const stickers = Array.from(gearState(neighbor, indices, edges).slice(0, 54), letter => letter.charCodeAt(0));
    const phases = [];
    neighbor.pieces.filter(piece => piece.spindle).forEach((piece, source) => {
      const destination = edges.get(piece.position.join(','));
      const sign = piece.spindle[piece.position.indexOf(0)];
      phases[destination] = { source, sign, delta: piece.gear * sign };
    });
    return { stickers, phases };
  });
  const orientations = [solved], targets = new Set();
  for (let i = 0; i < orientations.length; i++) {
    const current = orientations[i], key = gearState(current, indices, edges);
    if (targets.has(key)) continue;
    targets.add(key);
    for (let axis = 0; axis < 3; axis++) {
      const next = new GearCube();
      next.pieces = structuredClone(current.pieces);
      for (const piece of next.pieces) {
        piece.position = rotate(piece.position, axis, 1);
        for (const sticker of piece.stickers) sticker.normal = rotate(sticker.normal, axis, 1);
        if (piece.spindle) piece.spindle = rotate(piece.spindle, axis, 1);
      }
      if (!targets.has(gearState(next, indices, edges))) orientations.push(next);
    }
  }
  return { indices, edges, transforms, targets };
}

function solveTwo(cube) {
  const key = c => JSON.stringify(c.pieces.map(p => [p.position, p.stickers.map(s => s.normal)]));
  const start = key(cube), target = key(new GearCube(2));
  const nodes = new Map([[start, null]]), queue = [{ pieces: structuredClone(cube.pieces), key: start }];
  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    if (item.key === target) {
      const result = [];
      for (let k = item.key, link; (link = nodes.get(k)); k = link.parent) result.push(link.move);
      return result.reverse();
    }
    for (const move of moves.filter(m => m.direction === 1)) {
      const next = new GearCube(2); next.pieces = structuredClone(item.pieces);
      next.turn(move.axis, move.direction, move.side);
      const k = key(next);
      if (!nodes.has(k)) { nodes.set(k, { parent: item.key, move }); queue.push({ pieces: next.pieces, key: k }); }
    }
  }
  throw new Error('No legal solution found.');
}
function permutation(cube, indices, edges) {
  const backward = gearState(cube, indices, edges), map = new Uint8Array(126);
  for (let destination=0;destination<54;destination++) map[backward.charCodeAt(destination)] = destination;
  let source=0;
  for(const piece of cube.pieces) if(piece.spindle){
    const dest=edges.get(piece.position.join(',')),sign=piece.spindle[piece.position.indexOf(0)];
    for(let phase=0;phase<6;phase++)map[54+6*source+phase]=54+6*dest+(sign*(phase+piece.gear)+12)%6;
    source++;
  }
  return map;
}
let reduction;
export function solveGear(cube) {
  if(cube.size===2)return solveTwo(cube);
  if(cube.size!==3)throw new RangeError('State reduction is for the 3 × 3 Gear Cube.');
  if(cube.solved)return [];
  const {indices,edges}=gearTables ??= prepareGear();
  if(!reduction){
    const generators=[];
    for(let i=0;i<moves.length;i+=2){const next=new GearCube();const m=moves[i+1];next.turn(m.axis,m.direction,m.side);generators.push(...action(permutation(next,indices,edges),i/2));}
    reduction=stabilizer(generators,Array.from({length:126},(_,i)=>i));
  }
  return solvePermutation(permutation(cube,indices,edges),reduction).map(index=>moves[(index>>1)*2+(index%2?0:1)]);
}
