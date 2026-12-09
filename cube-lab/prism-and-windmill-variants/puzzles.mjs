// Batch 3 — Three simple, disjoint, source-matched polyhedral Shard 10 [5260, 5845) puzzles.
// Zero sphere approximations, zero Script/DSL/macro/include execution, zero copied assets,
// zero solver code, and zero overlap with public Cube Lab, Batch 1, or Batch 2.

import {
  bodyContainsPoint,
  bodyHasPaintedFace,
  createPolyhedralSimulator,
  orientBodyFacesOutward,
  splitBodiesByAxes,
  unit,
} from './polyhedral-engine.mjs';

export const PCUBES_ARCHIVE_SHA256 = 'c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3';
export const EXPECTED_TOTAL_XML = 5845;
export const SHARD_K = 9;
export const SHARD_START = 5260;
export const SHARD_END = 5845;
export const SHARD_FIRST_ENTRY = 'Puzzles/Other forms/Sphere/Octaball Plus AC.xml';
export const SHARD_LAST_ENTRY = 'Puzzles/Other forms/X-Cube/X-Factor.xml';

function hexToRgb01(hex) {
  const clean = hex.replace(/^#/, '');
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

// 1. [5510] Stretched Cube (pkey=1333)
//    Pinned XML: Puzzles/Other forms/Trapezohedron/Vertex Turning/Stretched Cube.xml
export function createStretchedCube() {
  const R = 0.4;
  const C0 = R / 2;
  const C1 = R;
  const C2 = (R * Math.sqrt(3)) / 2;
  const H = R / Math.SQRT2;

  const verts = [
    [ C2, -C0,  H],     // 0
    [-C2, -C0,  H],     // 1
    [  0,  C1,  H],     // 2
    [ C2,  C0, -H],     // 3
    [-C2,  C0, -H],     // 4
    [  0, -C1, -H],     // 5
    [  0,   0,  H * 3], // 6
    [  0,   0, -H * 3], // 7
  ];
  const indexedFaces = [
    { color: 0, ids: [0, 6, 1, 5] }, // clRed    FF0000
    { color: 1, ids: [1, 6, 2, 4] }, // clBlue   0000FF
    { color: 2, ids: [2, 6, 0, 3] }, // clGreen  008000
    { color: 3, ids: [3, 7, 4, 2] }, // clOrange FF6000
    { color: 4, ids: [4, 7, 5, 1] }, // clCyan   00FFFF
    { color: 5, ids: [5, 7, 3, 0] }, // clPink   FF69B4
  ];
  const palette = [
    'FF0000', '0000FF', '008000',
    'FF6000', '00FFFF', 'FF69B4',
  ].map(hexToRgb01);

  const axes = [
    [ C2, -C0, H],
    [  0,  C1, H],
    [-C2, -C0, H],
  ].map((raw, i) => ({
    label: 'ABC'[i],
    n: unit(raw),
    planes: [0],
    turningAngles: Math.PI / 2,
    fixedLayers: [],
  }));

  const baseBody = orientBodyFacesOutward(verts, indexedFaces);
  const bodies = splitBodiesByAxes([baseBody], axes).filter(bodyHasPaintedFace);

  return createPolyhedralSimulator({
    id: 'stretched-cube',
    name: 'Stretched Cube',
    shardIndex: 5510,
    xmlPath: 'Puzzles/Other forms/Trapezohedron/Vertex Turning/Stretched Cube.xml',
    xmlSha256: 'a00cbc00b6aa7219a70d2ec24ec6a6b2b6801ebc548e34dc24c9600e58f3aa91',
    expectedGroupOrder: 24,
    palette,
    description:
      'Stretched 2×2×2 trigonal trapezohedron (pkey=1333): inline 6-face rhombohedron cut through the origin on three mutually orthogonal ±90° axes (8 pieces, 12 signed moves, 24-frame octahedral group).',
    axes,
    bodies,
  });
}

// 2. [5754] Void Triangular Prism — Knightcrawler
//    Pinned XML: Puzzles/Other forms/Void/Prism/Triangular Prism.xml
export function createVoidTriangularPrism() {
  const Scale = 1.2;
  const Y = Math.sqrt(3) / 4;
  const K = (2 / Math.sqrt(3)) * Scale;
  const L = Math.sqrt(3) / 2;
  const S = 0.2 * Scale;
  const H = 0.8 * Scale;
  const D1 = 0.25 * Scale;
  const D2 = 0.15 * Scale;

  const verts = [
    [-0.25 * K,  Y * K,  H / 2], // 0
    [-0.25 * K, -Y * K,  H / 2], // 1
    [ 0.50 * K,      0,  H / 2], // 2
    [-0.25 * K,  Y * K, -H / 2], // 3
    [-0.25 * K, -Y * K, -H / 2], // 4
    [ 0.50 * K,      0, -H / 2], // 5
  ];
  const indexedFaces = [
    { color: 0, ids: [0, 1, 2] },    // clViolett 7700CD
    { color: 1, ids: [4, 3, 5] },    // clYellow  EDFF11
    { color: 2, ids: [0, 3, 4, 1] }, // clOrange  FF5C00
    { color: 3, ids: [1, 4, 5, 2] }, // clWhite   FFFFFF
    { color: 4, ids: [2, 5, 3, 0] }, // clBlue    5050FF
  ];
  const palette = [
    '7700CD', 'EDFF11', 'FF5C00', 'FFFFFF', '5050FF',
  ].map(hexToRgb01);

  const axes = [
    {
      label: 'Z',
      n: [0, 0, 1],
      planes: [-D1, D1],
      turningAngles: (2 * Math.PI) / 3,
      fixedLayers: [],
    },
    ...([
      [ -1,  0, 0],
      [0.5,  L, 0],
      [0.5, -L, 0],
    ].map((raw, i) => ({
      label: ['S1', 'S2', 'S3'][i],
      n: unit(raw),
      planes: [D2],
      turningAngles: Math.PI,
      fixedLayers: [0],
    }))),
  ];

  const removedCenters = [
    [0, 0, 0],
    [0, 0,  H / 2],
    [0, 0, -H / 2],
    [0.5 * S,  L * S, 0],
    [0.5 * S, -L * S, 0],
    [-0.2 * Scale, 0, 0],
  ];

  const baseBody = orientBodyFacesOutward(verts, indexedFaces);
  const bodies = splitBodiesByAxes([baseBody], axes).filter(
    b => bodyHasPaintedFace(b) && !removedCenters.some(pt => bodyContainsPoint(b, pt))
  );

  return createPolyhedralSimulator({
    id: 'void-triangular-prism',
    name: 'Void Triangular Prism',
    shardIndex: 5754,
    xmlPath: 'Puzzles/Other forms/Void/Prism/Triangular Prism.xml',
    xmlSha256: '412439693c65fd9f445d24ddf8f82ee4ec0acb7eed9daa0cfe4f90d6f9dc26f1',
    expectedGroupOrder: 6,
    palette,
    description:
      'Hollow 5-color triangular prism: three ±120° axial layers (−0.30, +0.30) plus three ±180° radial side cuts (+0.18, FixedLayers=0) with core and all five face centers removed (15 pieces, 6-frame D₃ group).',
    axes,
    bodies,
  });
}

// 3. [5758] Void Windmill Cube — Jay Hensley Okamoto (pkey=7923)
//    Pinned XML: Puzzles/Other forms/Void/Void Windmill Cube.xml
export function createVoidWindmillCube() {
  const W = 0.5;
  const D = W / 3;
  const s17 = Math.sqrt(17);

  const verts = [
    [-W, -W, -W], [-W, -W,  W], [-W,  W, -W], [-W,  W,  W],
    [ W, -W, -W], [ W, -W,  W], [ W,  W, -W], [ W,  W,  W],
  ];
  const indexedFaces = [
    { color: 0, ids: [0, 1, 3, 2] }, // -X C80000 Red
    { color: 1, ids: [5, 4, 6, 7] }, // +X FF800A Orange
    { color: 2, ids: [1, 0, 4, 5] }, // -Y 0000C8 Blue
    { color: 3, ids: [2, 3, 7, 6] }, // +Y 009600 Green
    { color: 4, ids: [0, 2, 6, 4] }, // -Z FFFF00 Yellow
    { color: 5, ids: [3, 1, 5, 7] }, // +Z FFFFFF White
  ];
  const palette = [
    'C80000', 'FF800A', '0000C8', '009600', 'FFFF00', 'FFFFFF',
  ].map(hexToRgb01);

  const axes = [
    [1 + s17, 1 - s17, 0],
    [s17 - 1, 1 + s17, 0],
    [0, 0, 1],
  ].map((raw, i) => ({
    label: ['W1', 'W2', 'Z'][i],
    n: unit(raw),
    planes: [-D, D],
    turningAngles: Math.PI / 2,
    fixedLayers: [],
  }));

  const removedCenters = [
    [0, 0, 0],
    [ W / 2,      0,  0],
    [-W / 2,      0,  0],
    [     0,  W / 2,  0],
    [     0, -W / 2,  0],
    [     0,      0,  W],
    [     0,      0, -W],
  ];

  const baseBody = orientBodyFacesOutward(verts, indexedFaces);
  const bodies = splitBodiesByAxes([baseBody], axes).filter(
    b => bodyHasPaintedFace(b) && !removedCenters.some(pt => bodyContainsPoint(b, pt))
  );

  return createPolyhedralSimulator({
    id: 'void-windmill-cube',
    name: 'Void Windmill Cube',
    shardIndex: 5758,
    xmlPath: 'Puzzles/Other forms/Void/Void Windmill Cube.xml',
    xmlSha256: 'd6feb03d4cb6c2aef31e21dcb5609865e8d14ae2f4d4ac6255a4d5887645bc53',
    expectedGroupOrder: 24,
    palette,
    description:
      'Jay Hensley Okamoto’s Void Windmill Cube (pkey=7923): cube cut along skewed orthogonal (1±√17) windmill planes and Z at ±1/6 (±90°, all 3 layers movable) with core and 6 centers removed (20 pieces, 18 signed moves).',
    axes,
    bodies,
  });
}

export const BATCH_3_PUZZLES = [
  createStretchedCube(),
  createVoidTriangularPrism(),
  createVoidWindmillCube(),
];

export const BATCH_3_BY_ID = new Map(BATCH_3_PUZZLES.map(p => [p.id, p]));
