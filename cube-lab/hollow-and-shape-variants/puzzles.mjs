// Batch 2 — Three genuinely source-matched exact polyhedral Shard 10 [5260, 5845) puzzles.
// Zero sphere approximations, zero Script/DSL execution, zero copied assets, zero overlap
// with public Cube Lab or Batch 1 (cube-lab/gemini-shard-10/).

import {
  bodyContainsPoint,
  bodyHasPaintedFace,
  createPolyhedralSimulator,
  cutBodyByPlane,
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

// 1. [5750] Void Octahedron (Holey Octahedron) — Tom van der Zanden
//    Pinned XML: Puzzles/Other forms/Void/Octahedron/Octahedron (Holey Octahedron).xml
export function createVoidOctahedron() {
  const W = 0.75; // Figures/Octahedron.xml: W := 1.5 * 0.5
  const verts = [
    [-W,  0,  0], // 0
    [ W,  0,  0], // 1
    [ 0, -W,  0], // 2
    [ 0,  W,  0], // 3
    [ 0,  0, -W], // 4
    [ 0,  0,  W], // 5
  ];
  const indexedFaces = [
    { color: 0, ids: [0, 2, 5] }, // FFFFFF White
    { color: 1, ids: [5, 2, 1] }, // 640064 Violet
    { color: 2, ids: [5, 1, 3] }, // C80000 Red
    { color: 3, ids: [5, 3, 0] }, // 009600 Green
    { color: 4, ids: [4, 2, 0] }, // 0000C8 Blue
    { color: 5, ids: [4, 1, 2] }, // FF800A Orange
    { color: 6, ids: [4, 3, 1] }, // FFFF00 Yellow
    { color: 7, ids: [4, 0, 3] }, // 5F5F5F Gray
  ];
  const palette = [
    'FFFFFF', '640064', 'C80000', '009600',
    '0000C8', 'FF800A', 'FFFF00', '5F5F5F',
  ].map(hexToRgb01);

  const D = 0.25;
  const axes = [
    [ 1,  1,  1],
    [ 1, -1,  1],
    [ 1, -1, -1],
    [ 1,  1, -1],
  ].map((raw, i) => ({
    label: 'ABCD'[i],
    n: unit(raw),
    planes: [-D, D],
    turningAngles: (2 * Math.PI) / 3,
    fixedLayers: [1],
  }));

  const faceCenters = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        faceCenters.push([(sx * W) / 3, (sy * W) / 3, (sz * W) / 3]);
      }
    }
  }

  const baseBody = orientBodyFacesOutward(verts, indexedFaces);
  const bodies = splitBodiesByAxes([baseBody], axes).filter(
    b => bodyHasPaintedFace(b) && !faceCenters.some(c => bodyContainsPoint(b, c))
  );

  return createPolyhedralSimulator({
    id: 'void-octahedron',
    name: 'Void Octahedron (Holey Octahedron)',
    shardIndex: 5750,
    xmlPath: 'Puzzles/Other forms/Void/Octahedron/Octahedron (Holey Octahedron).xml',
    xmlSha256: '0b673ccd2d469f6a739029e1a80b3aa7706a9ff47b36eaa26faf2204e8868d68',
    expectedGroupOrder: 12,
    palette,
    description:
      'Tom van der Zanden’s Holey Face-Turning Octahedron: 8 outer ±120° face caps at ±0.25 (W=0.75) with fixed middle slices and all 8 face centers + core removed (42 pieces).',
    axes,
    bodies,
  });
}

// 2. [5582] Dinoid — Bandaged 3-axis Dino cube with 2 beveled 8th-color corners
//    Pinned XML: Puzzles/Other forms/Unclassified/Dinoid.xml
export function createDinoid() {
  const W = 0.5;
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
    '800080', // Cut 1 bevel (-1; 1; 1) Purple
    '00C0C0', // Cut 2 bevel ( 1;-1;-1) Teal
  ].map(hexToRgb01);

  const d = Math.sqrt(3) / 6;
  const axes = [
    [-1, -1, -1],
    [ 1,  1, -1],
    [ 1, -1,  1],
  ].map((raw, i) => ({
    label: 'ABC'[i],
    n: unit(raw),
    planes: [-d, d],
    turningAngles: (2 * Math.PI) / 3,
    fixedLayers: [1],
  }));

  const baseBody = orientBodyFacesOutward(verts, indexedFaces);
  const splitBodies = splitBodiesByAxes([baseBody], axes);
  const cutN1 = unit([-1, 1, 1]);
  const cutN2 = unit([1, -1, -1]);
  const bodies = splitBodies
    .map(b => cutBodyByPlane(b, cutN1, -0.4, 6))
    .filter(Boolean)
    .map(b => cutBodyByPlane(b, cutN2, -0.4, 7))
    .filter(b => b && bodyHasPaintedFace(b));

  return createPolyhedralSimulator({
    id: 'dinoid',
    name: 'Dinoid',
    shardIndex: 5582,
    xmlPath: 'Puzzles/Other forms/Unclassified/Dinoid.xml',
    xmlSha256: 'd3319b94cb8d608a9a25e36227a920ae97292aee562a8dae1feb5d2c49109180',
    expectedGroupOrder: 12,
    palette,
    description:
      'Three-axis Dino cube (±√3/6, FixedLayers=1) with two opposite corners beveled at −0.4 in purple and teal; unsplit pieces along the omitted fourth diagonal dynamically bandage adjacent caps (13 pieces).',
    axes,
    bodies,
  });
}

// 3. [5508] Rhombohedral Skewb — Andreas Nortmann (pkey=1625), inline <Part> trapezohedron
//    Pinned XML: Puzzles/Other forms/Trapezohedron/Vertex Turning/Rhombohedral Skewb.xml
export function createRhombohedralSkewb() {
  const R = 0.7;
  const C0 = R / 2;
  const C1 = R;
  const C2 = (R * Math.sqrt(3)) / 2;
  const H = R / Math.SQRT2 / 6;
  const az = Math.SQRT2 / 4;
  const RCut = R * 0.95;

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
    [0, 0, 1],
    [0, -1, az],
    [Math.sqrt(3) / 2, 0.5, az],
    [-Math.sqrt(3) / 2, 0.5, az],
  ].map((raw, i) => ({
    label: 'ABCD'[i],
    n: unit(raw),
    planes: [0],
    turningAngles: (2 * Math.PI) / 3,
    fixedLayers: [],
  }));

  const baseBody = orientBodyFacesOutward(verts, indexedFaces);
  let bodies = splitBodiesByAxes([baseBody], axes);
  // Six archive equatorial corner bevels (<Cut><Plane NormVector="v_i" NormDistance="-RCut"/></Cut>)
  for (let i = 0; i < 6; i++) {
    const nCut = unit(verts[i]);
    bodies = bodies.map(b => cutBodyByPlane(b, nCut, -RCut, null)).filter(Boolean);
  }
  bodies = bodies.filter(bodyHasPaintedFace);

  return createPolyhedralSimulator({
    id: 'rhombohedral-skewb',
    name: 'Rhombohedral Skewb',
    shardIndex: 5508,
    xmlPath: 'Puzzles/Other forms/Trapezohedron/Vertex Turning/Rhombohedral Skewb.xml',
    xmlSha256: 'a2b21ef7091a0c21c0659799e5c82a8dbfe3e8daae24908c9d19b495a5106ef0',
    expectedGroupOrder: 12,
    palette,
    description:
      'Andreas Nortmann’s Rhombohedral Skewb (pkey=1625): inline 6-face trigonal trapezohedron cut through the origin along four tetrahedral axes (±120° on both halves, 14 pieces) with beveled equatorial tips.',
    axes,
    bodies,
  });
}

export const BATCH_2_PUZZLES = [
  createVoidOctahedron(),
  createDinoid(),
  createRhombohedralSkewb(),
];

export const BATCH_2_BY_ID = new Map(BATCH_2_PUZZLES.map(p => [p.id, p]));
