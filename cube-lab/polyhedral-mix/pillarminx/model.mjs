// Exact static model for [4845] Pillarminx
// Pinned public source in https://pmetro.su/pCubes.zip:
//   Path:    Puzzles/Other forms/Prism/Tetragonal Prism/Pillarminx.xml
//   Bytes:   1891
//   SHA-256: c620241906591345ebb7162b0ab7ec6130e7047e129223345d0c9af3b20c66d7
//   Author:  Justin Eplett (inventor), Skallos (pCubes XML, 2018-10-12)
//
// Zero upstream script/DSL/include execution; independent 3D convex clipping & T frames.

import { buildFiniteFramePuzzle, cutBodiesByAxes, describeBody, makeOutwardFace, unit } from '../core.mjs';

const W = 0.25;
const H = (W * 3) / Math.SQRT2;
const D = W / Math.sqrt(6);
const A = Math.SQRT2 / 2;
const TURN_120 = (2 * Math.PI) / 3;

const V = [
  [-W, -W, -H],
  [-W, -W, H],
  [-W, W, -H],
  [-W, W, H],
  [W, -W, -H],
  [W, -W, H],
  [W, W, -H],
  [W, W, H],
];

const FACE_SPECS = [
  { ids: [1, 0, 4, 5], color: '0000C8' }, // Blue (-Y)
  { ids: [2, 3, 7, 6], color: '009600' }, // Green (+Y)
  { ids: [0, 1, 3, 2], color: 'C80000' }, // Red (-X)
  { ids: [5, 4, 6, 7], color: 'FF800A' }, // Orange (+X)
  { ids: [0, 2, 6, 4], color: 'FFFF00' }, // Yellow (-Z)
  { ids: [3, 1, 5, 7], color: 'FFFFFF' }, // White (+Z)
];

const basePillar = describeBody(
  FACE_SPECS.map(({ ids, color }) => makeOutwardFace(ids.map((i) => V[i]), color)),
);

const axes = [
  { label: 'A1', n: unit([1, 0, A]), planes: [D], angles: TURN_120 },
  { label: 'A2', n: unit([-1, 0, A]), planes: [D], angles: TURN_120 },
  { label: 'A3', n: unit([0, 1, -A]), planes: [D], angles: TURN_120 },
  { label: 'A4', n: unit([0, -1, -A]), planes: [D], angles: TURN_120 },
];

// The central tetrahedron has no outer stickers but occupies the small internal cell.
const pieces = cutBodiesByAxes([basePillar], axes, { keepUnpainted: true });

export const puzzle = buildFiniteFramePuzzle({
  id: 'pillarminx',
  name: 'Pillarminx',
  shardIndex: 4845,
  xmlPath: 'Puzzles/Other forms/Prism/Tetragonal Prism/Pillarminx.xml',
  xmlSha256: 'c620241906591345ebb7162b0ab7ec6130e7047e129223345d0c9af3b20c66d7',
  xmlBytes: 1891,
  inventor: 'Justin Eplett',
  museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=7025',
  expectedFrames: 12,
  expectedExteriorPlanes: 6,
  axes,
  pieces,
});
