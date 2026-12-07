import { Cube, faceCoordinates, solvedColors } from '../cube.mjs';
import { solveCubeFast } from '../full-solver.mjs';

const signIndex = vector => vector.findIndex(Boolean);
const normalOf = ({ normal }) => {
  const axis = signIndex(normal);
  return 2 * axis + Number(normal[axis] < 0);
};
const colors = new Array(6);
faceCoordinates.forEach((face, id) => { colors[normalOf(face)] = solvedColors[id]; });

export function asCube(state) {
  const size = state.dimensions[0], last = size - 1;
  if (state.dimensions.some(n => n !== size)) throw new Error('The cube solver needs three equal dimensions.');
  const cube = new Cube(size);
  for (const [destination, basis] of faceCoordinates.entries()) {
    const normal = signIndex(basis.normal), face = normalOf(basis);
    const a = (normal + 1) % 3, b = (normal + 2) % 3;
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      const coord = j => basis.col[j] ? (basis.col[j] > 0 ? col : last - col) : (basis.row[j] > 0 ? row : last - row);
      const color = state.sides[face][coord(a) + coord(b) * size];
      if (colors[color] === undefined) throw new Error('Invalid Cuboid sticker color.');
      cube.setSticker(destination, row, col, colors[color]);
    }
  }
  return cube;
}

export async function solveCubicCuboid(start, report = () => {}) {
  if (start.solved) return [];
  const cube = asCube(start);
  const plan = cube.size === 2
    ? await (await import('../small-cube-solver.mjs')).solveSmallCube(cube, report)
    : solveCubeFast(cube, report);
  const moves = [];
  for (const { axis, layer, endLayer = layer, turns } of plan) {
    for (let slice = layer; slice <= endLayer; slice++) {
      const move = { axis, layer: slice, direction: turns < 0 ? -1 : 1 };
      moves.push(move);
      if (turns === 2) moves.push(move);
    }
  }
  return moves;
}
