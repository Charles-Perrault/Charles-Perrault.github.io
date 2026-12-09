// Geometry and legal axes for two pCubes sphere mechanisms.
// Each puzzle pins its exact public pCubes XML path & SHA256, uses independently generated
// geometry (zero copied meshes/assets, zero Script/DSL interpretation), and matches every
// archived cut-cell mask, painted face color set, and signed move permutation.

import {
  buildSphericalCutPieces,
  createVerifiedCutSimulator,
  unit,
} from './engine.mjs';

export const PCUBES_ARCHIVE_SHA256 = 'c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3';
function hexToRgb01(hex) {
  const clean = hex.replace(/^#/, '');
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

// Archived six-color sphere palette (Colors[0..5] in Octaball Plus.xml & Polarity Cube (Ball).xml):
// -X: EE0000, +X: FF6600, -Y: 0077EE, +Y: 00BB00, -Z: FFEE00, +Z: FFFFFF
const SPHERE_HEX_PALETTE = ['EE0000', 'FF6600', '0077EE', '00BB00', 'FFEE00', 'FFFFFF'];
const SPHERE_RGB_PALETTE = SPHERE_HEX_PALETTE.map(hexToRgb01);

const DIAGONAL_NORMALS = [
  [ 1,  1,  1],
  [-1, -1,  1],
  [-1,  1, -1],
  [ 1, -1, -1],
].map(unit);

const CARTESIAN_NORMALS = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

// 1. [5261] Octaball Plus — Puzzles/Other forms/Sphere/Octaball Plus.xml
//    (Also covers [5260] Octaball Plus AC.xml, identical cuts with 24-sector AC palette)
export function createOctaballPlus() {
  const D1 = 0.333526099730881; // C15 / K / sqrt(3) in archive
  const D2 = 0.837;
  const axes = [
    ...DIAGONAL_NORMALS.map((n, i) => ({
      label: 'ABCD'[i],
      n,
      planes: [-D1, D1],
      turningAngles: (2 * Math.PI) / 3,
      fixedLayers: [1],
    })),
    ...CARTESIAN_NORMALS.map((n, i) => ({
      label: 'XYZ'[i],
      n,
      planes: [-D2, D2],
      turningAngles: Math.PI / 2,
      fixedLayers: [1],
    })),
  ];

  const pieces = buildSphericalCutPieces(axes, { rows: 16, minCellArea: 2e-4 });

  return createVerifiedCutSimulator({
    id: 'octaball-plus',
    name: 'Octaball Plus',
    sourceIndex: 5261,
    xmlPath: 'Puzzles/Other forms/Sphere/Octaball Plus.xml',
    xmlSha256: '2942c276edb8967400702efbb9e33aea4f8bc07e535db738c57b88424c4b96db',
    acVariant: {
      sourceIndex: 5260,
      xmlPath: 'Puzzles/Other forms/Sphere/Octaball Plus AC.xml',
      xmlSha256: '7d9d3ffc0a2a69e1b2e7bea708a366d0fc663c043e180499545c70655219a435',
    },
    expectedGroupOrder: 24,
    palette: SPHERE_RGB_PALETTE,
    description:
      'Eight two-sided 120° tetrahedral caps (±0.33353R) and six 90° Cartesian caps (±0.837R) with locked middle bands (90 painted cells).',
    axes,
    pieces,
  });
}

// 2. [5270] Polarity Cube (Ball) — Puzzles/Other forms/Sphere/Polarity Cube (Ball).xml (Michael Sun, pkey=6234)
export function createPolarityCubeBall() {
  const D1 = 1.00517373279507 / Math.sqrt(3); // C29 / sqrt(3) in archive
  const D2 = 0.57768415038417;                 // C15 in archive
  const axes = [
    ...DIAGONAL_NORMALS.map((n, i) => ({
      label: 'ABCD'[i],
      n,
      planes: [-D1, D1],
      turningAngles: (2 * Math.PI) / 3,
      fixedLayers: [1],
    })),
    ...CARTESIAN_NORMALS.map((n, i) => ({
      label: 'XYZ'[i],
      n,
      planes: [-D2, D2],
      turningAngles: Math.PI / 2,
      fixedLayers: [1],
    })),
  ];

  const pieces = buildSphericalCutPieces(axes, { rows: 16, minCellArea: 2e-4 });

  return createVerifiedCutSimulator({
    id: 'polarity-cube-ball',
    name: 'Polarity Cube (Ball)',
    sourceIndex: 5270,
    xmlPath: 'Puzzles/Other forms/Sphere/Polarity Cube (Ball).xml',
    xmlSha256: '401931b8968289fa3607ec8ab760a0a1683c6c12e8e0a97273327b4a65a4b701',
    expectedGroupOrder: 24,
    palette: SPHERE_RGB_PALETTE,
    description:
      'Michael Sun’s Polarity Cube sphere (pkey=6234): eight shallow 120° diagonal caps (±0.58034R) intersected by six deep 90° Cartesian caps (±0.57768R), forming 84 painted cells.',
    axes,
    pieces,
  });
}

export const ROUND_PUZZLES = [
  createOctaballPlus(),
  createPolarityCubeBall(),
];

export const ROUND_PUZZLES_BY_ID = new Map(ROUND_PUZZLES.map(p => [p.id, p]));
