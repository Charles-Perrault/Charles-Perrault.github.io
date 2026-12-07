import { Cube, faceCoordinates, solvedColors } from '../cube.mjs';

const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const axisOf = vector => vector.findIndex(value => value !== 0);
const normals = faceCoordinates.map(face => face.normal);
const faceIndex = normal => normals.findIndex(candidate => dot(candidate, normal) === 1);
const corners = Array.from({length: 8}, (_, n) => [4, 2, 1].map(bit => n & bit ? 1 : -1));
const axes = { U: 1, R: 0, F: 2 };
const names = ['R', 'U', 'F'];

// The real puzzle rigidly joins two corner cubies: both anchored core frames
// have their DLB corner in the *same* physical unit voxel. Referencing the
// puzzle to this fused part leaves U/R/F faces in each core (the other three
// would carry the other core and differ by rotating the whole puzzle).
export function createPieces() {
  return [0, 1].flatMap(core => corners.slice(1).map(cell => ({
    core, cell: [...cell],
    stickers: normals.flatMap((normal, face) =>
      dot(cell, normal) === 1 ? [{normal: [...normal], face}] : []),
  })));
}

export function toWorld(point, core, direction = false) {
  const [x,y,z] = point;
  if (core === 0) return direction ? [x,y,z] : [x+.5,y+.5,z+.5];
  return direction ? [-z,-y,-x] : [-z-.5,-y-.5,-x-.5];
}

export function rotatePoint(point, axis, turns) {
  const result = point.slice(), a = (axis + 1) % 3, b = (axis + 2) % 3;
  for (let t = 0; t < (turns + 4) % 4; t++) [result[a], result[b]] = [-result[b], result[a]];
  return result;
}

export function fromNotation(core, move) {
  const match = /^([URF])(2|')?$/.exec(move);
  if (!match || (core !== 0 && core !== 1)) throw new Error('Expected an outer U, R or F move on core A or B.');
  return { core, axis: axes[match[1]], turns: match[2] === '2' ? -2 : match[2] ? 1 : -1 };
}

export function formatMove({core, axis, turns}) {
  return `${core ? 'B' : 'A'}:${names[axis]}${Math.abs(turns) === 2 ? '2' : turns === 1 ? "'" : ''}`;
}

export function turnPieces(pieces, move) {
  const {core, axis, turns} = move;
  if (![0, 1].includes(core) || ![0, 1, 2].includes(axis) || ![-2, -1, 1, 2].includes(turns)) {
    throw new Error('Only a cut outside the fused corner can turn in the fixed-core frame.');
  }
  for (const piece of pieces) if (piece.core === core && piece.cell[axis] === 1) {
    piece.cell = rotatePoint(piece.cell, axis, turns);
    for (const sticker of piece.stickers) sticker.normal = rotatePoint(sticker.normal, axis, turns);
  }
}

export function projectPieces(pieces) {
  if (!Array.isArray(pieces) || pieces.length !== 14) throw new Error('Expected 14 free corners and one shared anchor.');
  const cubes = [new Cube(2), new Cube(2)];
  const used = new Set();
  for (const {core, cell, stickers} of pieces) {
    if (![0,1].includes(core) || !Array.isArray(cell) || cell.length !== 3 ||
        !cell.every(x => x === -1 || x === 1) || cell.every(x => x === -1) ||
        !Array.isArray(stickers) || stickers.length !== 3) throw new Error('Invalid free corner.');
    const key = `${core}:${cell}`;
    if (used.has(key)) throw new Error('Multiple pieces in one corner.');
    used.add(key);
    const seen = new Set();
    for (const {normal, face: home} of stickers) {
      if (!Array.isArray(normal) || normal.length !== 3 || !normals.some(n => n.every((x, i) => x === normal[i]))) {
        throw new Error('Invalid sticker direction.');
      }
      const face = faceIndex(normal);
      if (dot(cell, normal) !== 1 || seen.has(face) || !Number.isInteger(home) || home < 0 || home > 5) {
        throw new Error('Invalid corner sticker.');
      }
      seen.add(face);
      const {row, col} = faceCoordinates[face];
      cubes[core].setSticker(face, (1+dot(cell,row))/2, (1+dot(cell,col))/2, solvedColors[home]);
    }
  }
  // The common piece has no visible stickers. Synthetic DLB stickers left at
  // their solved colors anchor the two independent exact pocket states.
  return cubes;
}

export function isSolved(pieces) {
  return projectPieces(pieces).every(cube =>
    cube.faces.every((face, i) => face.every(color => color === solvedColors[i])));
}

export function facesOf(piece) {
  const {cell, stickers} = piece;
  const bounds = cell.map(sign => sign === -1 ? [-.984,-.016] : [.016,.984]);
  return faceCoordinates.map(({normal,col,row}) => {
    const axis = axisOf(normal), column = axisOf(col), line = axisOf(row);
    const points = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) => {
      const point = [0,0,0];
      point[axis] = bounds[axis][Number(normal[axis] > 0)];
      point[column] = bounds[column][Number(u * col[column] > 0)];
      point[line] = bounds[line][Number(v * row[line] > 0)];
      return point;
    });
    return {points, normal, homeFace: stickers.find(s => dot(s.normal, normal) === 1)?.face ?? null};
  });
}

export const fuse = {core:0,cell:[-1,-1,-1],stickers:[]};
