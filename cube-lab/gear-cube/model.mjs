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
    return this.pieces.every(piece => piece.gear === 0 && piece.stickers.every(({ normal, color }) => {
      const axis = normal.findIndex(Boolean);
      return axis * 2 + Number(normal[axis] > 0) === color;
    }));
  }
  turn(axis, direction = 1, side = 1) {
    if (![0, 1, 2].includes(axis) || ![-1, 1].includes(direction) || ![-1, 1].includes(side)) throw new RangeError('Invalid Gear Cube turn.');
    for (const piece of this.pieces) {
      const middle = this.size === 3 && piece.position[axis] === 0;
      const outer = this.size === 3 || piece.position[axis] === side * (this.size - 1) / 2;
      const quarters = middle ? direction * side : outer ? 2 : 0;
      if (middle && piece.spindle) piece.gear = ((piece.gear + direction * side * piece.spindle[axis]) % 6 + 6) % 6;
      piece.position = rotate(piece.position, axis, quarters);
      for (const sticker of piece.stickers) sticker.normal = rotate(sticker.normal, axis, quarters);
      if (piece.spindle) piece.spindle = rotate(piece.spindle, axis, quarters);
    }
  }
}

const moves = [0, 1, 2].flatMap(axis => [-1, 1].map(direction => ({ axis, direction, side: 1 })));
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
  const transforms = moves.map(({ axis, direction }) => {
    const neighbor = new GearCube();
    neighbor.turn(axis, direction);
    const stickers = Array.from(gearState(neighbor, indices, edges).slice(0, 54), letter => letter.charCodeAt(0));
    const phases = [];
    neighbor.pieces.filter(piece => piece.spindle).forEach((piece, source) => {
      const destination = edges.get(piece.position.join(','));
      phases[destination] = { source, middle: piece.position[axis] === 0 };
    });
    return { stickers, phases };
  });
  return { indices, edges, transforms, target: gearState(solved, indices, edges) };
}

export function solveGear(cube) {
  if (cube.size !== 3) throw new RangeError('State search is for the 3 × 3 Gear Cube.');
  const { indices, edges, transforms, target } = gearTables ??= prepareGear();
  const start = gearState(cube, indices, edges);
  if (start === target) return [];
  const root = left => new Map([[left, null]]);
  const sides = [{ nodes: root(start), layer: [start] }, { nodes: root(target), layer: [target] }];
  const trace = (nodes, key) => {
    const result = [];
    for (let link; (link = nodes.get(key)); key = link.parent) result.push(link.move);
    return result;
  };
  while (sides.every(({ layer }) => layer.length)) {
    const forward = Number(sides[0].layer.length > sides[1].layer.length);
    const { nodes, layer } = sides[forward], other = sides[1 - forward].nodes;
    const next = [];
    for (const key of layer) for (const [move, { direction }] of moves.entries()) {
      const { stickers, phases } = transforms[move];
      const stickerKey = stickers.map(index => key[index]).join('');
      const phaseKey = phases.map(({ source, middle }) => {
        const phase = key.charCodeAt(54 + source);
        return middle ? (phase + direction + 6) % 6 : (6 - phase) % 6;
      });
      const end = stickerKey + String.fromCharCode(...phaseKey);
      if (nodes.has(end)) continue;
      nodes.set(end, { parent: key, move });
      if (other.has(end)) {
        const a = trace(sides[0].nodes, end).reverse(), b = trace(sides[1].nodes, end);
        return [...a, ...b.map(value => value ^ 1)].map(value => moves[value]);
      }
      next.push(end);
    }
    sides[forward].layer = next;
  }
  throw new Error('No legal Gear Cube solution found.');
}
