// Independently written static model for Shard 8 [5016]: Pillow Skewb
// Source XML: Puzzles/Other forms/Skewb variants/Pillow Skewb.xml
// Pinned XML SHA-256: 1e0b9acb3dc686b8087041f8dc48c095fcb0fda70d3ea67c0376ba4a3a318994 (1048 bytes)

import {
  buildFiniteFramePuzzle,
  cutBodiesByAxes,
  describeBody,
  makeOutwardFace,
  truncateConvexBody,
  unit,
} from '../core.mjs';

export const W = 0.75;
export const CUT_Z = 3 / 8;

// Exact Figures/Octahedron.xml + Octahedron_Coordinates.inc vertices & colors
const octVerts = [
  [-W, 0, 0],
  [W, 0, 0],
  [0, -W, 0],
  [0, W, 0],
  [0, 0, -W],
  [0, 0, W],
];

const octFaces = [
  [[0, 2, 5], 'FFFFFF'],
  [[5, 2, 1], '640064'],
  [[5, 1, 3], 'C80000'],
  [[5, 3, 0], '009600'],
  [[4, 2, 0], '0000C8'],
  [[4, 1, 2], 'FF800A'],
  [[4, 3, 1], 'FFFF00'],
  [[4, 0, 3], '5F5F5F'],
].map(([idxs, col]) => makeOutwardFace(idxs.map((i) => octVerts[i]), col));

const baseAxes = [
  [1, 1, 1],
  [-1, 1, 1],
  [-1, -1, 1],
  [1, -1, 1],
].map((v, i) => ({
  label: 'ABCD'[i],
  n: unit(v),
  planes: [0],
  angles: (2 * Math.PI) / 3,
}));

// Truncate bottom (z >= -3/8, color FF0080) and top (-z >= -3/8 => z <= +3/8, color 800000)
let bifrustum = describeBody(octFaces);
bifrustum = truncateConvexBody(bifrustum, [0, 0, 1], -CUT_Z, 'FF0080');
bifrustum = truncateConvexBody(bifrustum, [0, 0, -1], -CUT_Z, '800000');

const cutPieces = cutBodiesByAxes([bifrustum], baseAxes);

export const puzzle = buildFiniteFramePuzzle({
  id: 'pillow-skewb',
  name: 'Pillow Skewb',
  shardIndex: 5016,
  xmlPath: 'Puzzles/Other forms/Skewb variants/Pillow Skewb.xml',
  xmlSha256: '1e0b9acb3dc686b8087041f8dc48c095fcb0fda70d3ea67c0376ba4a3a318994',
  xmlBytes: 1048,
  inventor: 'Vadim Grishin',
  museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=4839',
  expectedFrames: 12,
  expectedExteriorPlanes: 10,
  axes: baseAxes,
  pieces: cutPieces,
});

export const {
  axes,
  pieces,
  moves,
  frames,
  signatures,
  poseVector,
  home,
  posesHome,
  solved,
  validState,
  moving,
  canTurn,
  legal,
  turn,
} = puzzle;
