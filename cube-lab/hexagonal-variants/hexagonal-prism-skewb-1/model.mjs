// Independently written static model for Shard 8 [4678]: Hexagonal Prism Skewb 1
// Source XML: Puzzles/Other forms/Prism/Hexagonal Prism/Hexagonal Prism Skewb 1.xml
// Pinned XML SHA-256: 6b51aca0109b5d3cb0c50fb53477bf0c5b82db71fe5f7d53190a6addf3e5355c (2065 bytes)

import {
  buildFiniteFramePuzzle,
  createHexagonalPrismShell,
  cutShellByAxes,
  unit,
} from '../core.mjs';

export const R = 0.56;
export const H = (R * Math.sqrt(3)) / 2;
const az = 1 / Math.sqrt(8);

const baseAxes = [
  [0, 0, -1],
  [1, 0, az],
  [Math.cos((2 * Math.PI) / 3), Math.sin((2 * Math.PI) / 3), az],
  [Math.cos((4 * Math.PI) / 3), Math.sin((4 * Math.PI) / 3), az],
].map((v, i) => ({
  label: 'ABCD'[i],
  n: unit(v),
  planes: [0],
  angles: (2 * Math.PI) / 3,
}));

const shell = createHexagonalPrismShell({
  radius: R,
  halfHeight: H,
  phase: Math.PI / 6,
});
const cutPieces = cutShellByAxes(shell, baseAxes);

export const puzzle = buildFiniteFramePuzzle({
  id: 'hexagonal-prism-skewb-1',
  name: 'Hexagonal Prism Skewb 1',
  shardIndex: 4678,
  xmlPath: 'Puzzles/Other forms/Prism/Hexagonal Prism/Hexagonal Prism Skewb 1.xml',
  xmlSha256: '6b51aca0109b5d3cb0c50fb53477bf0c5b82db71fe5f7d53190a6addf3e5355c',
  xmlBytes: 2065,
  inventor: 'Tony Fisher',
  museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=765',
  expectedFrames: 12,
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
  solved,
  validState,
  moving,
  canTurn,
  legal,
  turn,
} = puzzle;
