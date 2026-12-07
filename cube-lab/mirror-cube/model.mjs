import { Cube, faceCoordinates, solvedColors } from '../cube.mjs';

// The external cube is offset from the intersecting face-turn axes, while the
// internal cut planes are symmetric about those axes in every direction.
// Thus a cubie can protrude when scrambled, but never invade a neighboring slot.
// Keep each solved side at 2 units; shift only the outer hull so the
// shallowest cut is under one sixth as deep as the thickest cut.
const offsets = [
  [-1.36, .64],
  [-.59, 1.41],
  [-1.48, .52],
];
export const minSize = 2, maxSize = 12;
export function validSize(size) {
  return Number.isInteger(size) && size >= minSize && size <= maxSize;
}

export function cutsFor(size) {
  if (!validSize(size)) throw new RangeError(`Choose a Mirror Cube size from ${minSize} to ${maxSize}.`);
  const interiorRadius = (size - 2) / size;
  return offsets.map(([lo, hi]) => [
    -interiorRadius + (lo + 1/3) * (3/size),
    ...Array.from({length:size-1}, (_, i) => (2*(i+1)-size)/size),
    interiorRadius + (hi - 1/3) * (3/size),
  ]);
}
export const cuts = cutsFor(3);
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const axisOf = vector => vector.findIndex(value => value !== 0);
const normals = faceCoordinates.map(face => face.normal);
const faceIndex = normal => normals.findIndex(candidate => dot(candidate, normal) === 1);

export function rotatePoint(point, axis, turns) {
  const result = point.slice(), a = (axis + 1) % 3, b = (axis + 2) % 3;
  for (let t = 0; t < (turns + 4) % 4; t++) [result[a], result[b]] = [-result[b], result[a]];
  return result;
}

export function createPieces(size = 3) {
  const pieces = [], cuts = cutsFor(size), last = size - 1, gap = .027 / size;
  for (let x = 0; x < size; x++) for (let y = 0; y < size; y++) for (let z = 0; z < size; z++) {
    const cell = [x, y, z];
    if (cell.every(v => v > 0 && v < last)) continue;
    const bounds = cell.map((i, a) => [cuts[a][i] + gap, cuts[a][i+1] - gap]);
    const faces = faceCoordinates.map(({normal, col, row}, homeFace) => {
      const axis = axisOf(normal), column = axisOf(col), line = axisOf(row);
      const outer = cell[axis] === (normal[axis] > 0 ? last : 0);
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

export function isLegalTurn({axis, layer, endLayer = layer, turns}, size = 3) {
  return validSize(size) && Number.isInteger(axis) && axis >= 0 && axis < 3 &&
    Number.isInteger(layer) && Number.isInteger(endLayer) && layer >= 0 && endLayer < size &&
    layer <= endLayer && [-2, -1, 1, 2].includes(turns);
}

export function isOuterTurn(turn, size = 3) {
  return isLegalTurn(turn, size) && (turn.layer === 0 || turn.layer === size - 1) &&
    (turn.endLayer === undefined || turn.endLayer === turn.layer);
}

export function turnPieces(pieces, axis, layer, turns, size = 3, endLayer = layer) {
  if (!isLegalTurn({axis, layer, endLayer, turns}, size)) throw new Error('Invalid Mirror Cube turn.');
  const mid = (size - 1) / 2;
  for (const piece of pieces) if (piece.cell[axis] >= layer && piece.cell[axis] <= endLayer) {
    piece.cell = rotatePoint(piece.cell.map(x => x - mid), axis, turns).map(x => x + mid);
    for (const face of piece.faces) {
      face.points = face.points.map(point => rotatePoint(point, axis, turns));
      face.normal = rotatePoint(face.normal, axis, turns);
      face.col = rotatePoint(face.col, axis, turns);
    }
  }
}

export function projectPieces(pieces, size = 3) {
  const cube = new Cube(size), mid = (size-1)/2, stickers = [];
  for (const {cell, faces} of pieces) for (const {homeFace, normal, col: poseColumn} of faces) {
    if (homeFace === null) continue;
    const face = faceIndex(normal), info = faceCoordinates[face];
    const displacement = cell.map(x => x - mid);
    const row = mid + dot(displacement, info.row), col = mid + dot(displacement, info.col);
    if (row === mid && col === mid) {
      const x = dot(poseColumn, info.col), y = dot(poseColumn, info.row);
      cube.orientations[face] = x === 1 ? 0 : y === 1 ? 1 : x === -1 ? 2 : 3;
    }
    stickers.push({face, row, col, color:solvedColors[homeFace]});
  }
  for (const {face,row,col,color} of stickers) cube.setSticker(face,row,col,color);
  return cube;
}

export function isSolved(cube) {
  // All centers have square cross-sections and no directional markings.
  // A fixed center’s spin changes its pose, but not the physical shape.
  return cube.faces.every((face, i) => face.every(color => color === solvedColors[i]));
}
