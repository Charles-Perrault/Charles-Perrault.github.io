// Independently written static model for Shard 8 [4975]: Pyramid Skewb
// Source XML: Puzzles/Other forms/Pyramid/Squared Pyramid/Pyramid Skewb.xml
// Pinned XML SHA-256: 03d869c0ca64d86112a883004882cb54c56ccf127a52f5bee2f2e139b7b67572 (1844 bytes)

import {
  buildFiniteFramePuzzle,
  cutBodiesByAxes,
  describeBody,
  makeOutwardFace,
  unit,
} from '../core.mjs';

export const W = 0.6;

const verts = [
  [W, W, -W / 2],
  [-W, W, -W / 2],
  [-W, -W, -W / 2],
  [W, -W, -W / 2],
  [0, 0, W],
];

// Exact pCubes <Faces> colors and vertex index tuples:
// 0;4;3 -> clGreen (008000), 1;4;0 -> clOrange (FF800A),
// 2;4;1 -> clRed (FF0000),   3;4;2 -> clYellow (FFFF00),
// 0;3;2;1 -> clBlue (0000A0)
const rawFaces = [
  [[0, 4, 3], '008000'],
  [[1, 4, 0], 'FF800A'],
  [[2, 4, 1], 'FF0000'],
  [[3, 4, 2], 'FFFF00'],
  [[0, 3, 2, 1], '0000A0'],
].map(([idxs, col]) => makeOutwardFace(idxs.map((i) => verts[i]), col));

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

const shell = describeBody(rawFaces);
const cutPieces = cutBodiesByAxes([shell], baseAxes);

export const puzzle = buildFiniteFramePuzzle({
  id: 'pyramid-skewb',
  name: 'Pyramid Skewb',
  shardIndex: 4975,
  xmlPath: 'Puzzles/Other forms/Pyramid/Squared Pyramid/Pyramid Skewb.xml',
  xmlSha256: '03d869c0ca64d86112a883004882cb54c56ccf127a52f5bee2f2e139b7b67572',
  xmlBytes: 1844,
  inventor: 'Benjy Oliver',
  museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=3375',
  expectedFrames: 12,
  expectedExteriorPlanes: 5,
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
