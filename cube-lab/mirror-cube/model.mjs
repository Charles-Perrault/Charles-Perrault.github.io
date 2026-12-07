import { Cube, faceCoordinates, solvedColors } from '../cube.mjs';

// The external cube is offset from the intersecting face-turn axes, while the
// internal cut planes are symmetric about those axes in every direction.
// Thus a cubie can protrude when scrambled, but never invade a neighboring slot.
// Keep each solved side at 2 units; shift only the outer hull so the
// shallowest cut is under one sixth as deep as the thickest cut.
export const cuts = [
  [-1.36, -1/3, 1/3, .64],
  [-.59, -1/3, 1/3, 1.41],
  [-1.48, -1/3, 1/3, .52],
];
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const axisOf = vector => vector.findIndex(value => value !== 0);
const normals = faceCoordinates.map(face => face.normal);
const faceIndex = normal => normals.findIndex(candidate => dot(candidate, normal) === 1);

export function rotatePoint(point, axis, turns) {
  const result = point.slice(), a = (axis + 1) % 3, b = (axis + 2) % 3;
  for (let t = 0; t < (turns + 4) % 4; t++) [result[a], result[b]] = [-result[b], result[a]];
  return result;
}

export function createPieces() {
  const pieces = [];
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) {
    const cell = [x, y, z];
    if (cell.every(v => v === 1)) continue;
    const faces = faceCoordinates.map(({normal, col, row}, homeFace) => {
      const axis = axisOf(normal), column = axisOf(col), line = axisOf(row);
      const bounds = cell.map((i, a) => [cuts[a][i] + .009, cuts[a][i + 1] - .009]);
      const outer = cell[axis] === (normal[axis] > 0 ? 2 : 0);
      const points = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
        const point = [0, 0, 0];
        point[axis] = bounds[axis][Number(normal[axis] > 0)];
        point[column] = bounds[column][Number(u * col[column] > 0)];
        point[line] = bounds[line][Number(v * row[line] > 0)];
        return point;
      });
      return { points, normal, col, homeFace: outer ? homeFace : null };
    });
    pieces.push({cell, faces});
  }
  return pieces;
}

export function isOuterTurn({axis, layer, endLayer = layer, turns}) {
  return Number.isInteger(axis) && axis >= 0 && axis < 3 &&
    (layer === 0 || layer === 2) && endLayer === layer && [-2, -1, 1, 2].includes(turns);
}

export function turnPieces(pieces, axis, layer, turns) {
  if (!isOuterTurn({axis, layer, turns})) throw new Error('Mirror Cube permits outer face turns only.');
  for (const piece of pieces) if (piece.cell[axis] === layer) {
    piece.cell = rotatePoint(piece.cell.map(x => x - 1), axis, turns).map(x => x + 1);
    for (const face of piece.faces) {
      face.points = face.points.map(point => rotatePoint(point, axis, turns));
      face.normal = rotatePoint(face.normal, axis, turns);
      face.col = rotatePoint(face.col, axis, turns);
    }
  }
}

export function projectPieces(pieces) {
  const orientations = new Uint8Array(6);
  const stickers = [];
  for (const {cell, faces} of pieces) for (const {homeFace, normal, col: poseColumn} of faces) {
    if (homeFace === null) continue;
    const face = faceIndex(normal), info = faceCoordinates[face];
    const displacement = cell.map(x => x - 1);
    const row = 1 + dot(displacement, info.row), col = 1 + dot(displacement, info.col);
    if (row === 1 && col === 1) {
      const x = dot(poseColumn, info.col), y = dot(poseColumn, info.row);
      orientations[face] = x === 1 ? 0 : y === 1 ? 1 : x === -1 ? 2 : 3;
    }
    stickers.push({face, row, col, color: solvedColors[homeFace]});
  }
  const cube = new Cube(3, undefined, orientations);
  for (const {face, row, col, color} of stickers) cube.setSticker(face, row, col, color);
  return cube;
}

export function isSolved(cube) {
  // All centers have square cross-sections and no directional markings.
  // A fixed center’s spin changes its pose, but not the physical shape.
  return cube.faces.every((face, i) => face.every(color => color === solvedColors[i]));
}
