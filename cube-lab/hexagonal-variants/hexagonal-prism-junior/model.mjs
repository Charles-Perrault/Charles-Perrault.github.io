// Independently written static model for Shard 8 [4676]: Hexagonal Prism Junior
// Source XML: Puzzles/Other forms/Prism/Hexagonal Prism/Hexagonal Prism Junior.xml
// Pinned XML SHA-256: 9a24ee4753d5d74104a4240e0f1b895becfcbd0564943cf4f18f5c6ea698a388 (2571 bytes)

import {
  buildFiniteFramePuzzle,
  createHexagonalPrismShell,
  cutShellByAxes,
  unit,
} from '../core.mjs';

export const R = 0.5;
export const H = (1.5 * R) / Math.SQRT2;
const az = 1 / Math.SQRT2;

const baseAxes = [0, 1, 2].map((i) => ({
  label: 'ABC'[i],
  n: unit([Math.cos((2 * Math.PI * i) / 3), Math.sin((2 * Math.PI * i) / 3), az]),
  planes: [0],
  angles: Math.PI / 2,
}));

const shell = createHexagonalPrismShell({ radius: R, halfHeight: H, phase: 0 });
const cutPieces = cutShellByAxes(shell, baseAxes);

export const puzzle = buildFiniteFramePuzzle({
  id: 'hexagonal-prism-junior',
  name: 'Hexagonal Prism Junior',
  shardIndex: 4676,
  xmlPath: 'Puzzles/Other forms/Prism/Hexagonal Prism/Hexagonal Prism Junior.xml',
  xmlSha256: '9a24ee4753d5d74104a4240e0f1b895becfcbd0564943cf4f18f5c6ea698a388',
  xmlBytes: 2571,
  inventor: 'Kyler van der Gaag',
  museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=2207',
  expectedFrames: 24,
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
