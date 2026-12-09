// Independently authored, source-verified static puzzles in Cube Lab Shard 8/10 — Batch 03 (k=7, [4091, 4676)).
// Selected as three simple, Script-free, non-overlapping static puzzles in the shard
// (disjoint from live public cube-lab/ main and disjoint from Batch 01 [#4375, #4443, #4541]
// and Batch 02 [#4449, #4467, #4483]).
// Zero upstream scripts, zero redistributed assets, and zero solver code.

import { createPuzzleDefinition } from './engine.mjs';
import {
  createStandardOctahedron,
  createStandardTetrahedron,
  partHasStickers,
  rotatePartSigned,
  splitPartByPlane,
  vecDot,
  vecUnit,
} from './geometry.mjs';

export const ARCHIVE_SHA256 = 'c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3';
export const OCTAHEDRON_FIGURE_SHA256 = 'bc9811ba5ba2835cd85e578837ebbc4157f60dbe05c7123f348916d5bb46e6d4';
export const TETRAHEDRON_FIGURE_SHA256 = '212f54ee0084cf8007580b16479d44d0d1f0f466695f3496d001085c35cff658';

function splitAllPartsByAxes(initialParts, axes) {
  let parts = [...initialParts];
  for (const ax of axes) {
    const n = vecUnit(ax.normal);
    for (const d of ax.planeDistances) {
      const next = [];
      for (const p of parts) {
        const { lower, upper } = splitPartByPlane(p, n, d);
        if (lower && partHasStickers(lower)) next.push(lower);
        if (upper && partHasStickers(upper)) next.push(upper);
      }
      parts = next;
    }
  }
  return parts.filter(partHasStickers);
}

// 1. [#4376] Cutter Diamond — Isaiah Tucker (TwistyTurtle)
// Declarative construction: Load Octahedron -> Split Axis 3 at 0 -> Turn Axis 3 Layer 0 by +Pi/3 -> SplitByAxes -> Undo.
export function buildCutterDiamond() {
  const axes = [
    { label: 'D1', normal: [1, 1, 1], planeDistances: [0], layerAngles: [Math.PI / 3] },
    { label: 'D2', normal: [-1, 1, 1], planeDistances: [0], layerAngles: [Math.PI / 3] },
    { label: 'D3', normal: [-1, -1, 1], planeDistances: [0], layerAngles: [Math.PI / 3] },
    { label: 'D4', normal: [1, -1, 1], planeDistances: [0], layerAngles: [Math.PI / 3] },
  ];

  const n3 = vecUnit(axes[3].normal);
  let parts = [createStandardOctahedron(0.75)].flatMap((p) => {
    const { lower, upper } = splitPartByPlane(p, n3, 0);
    return [lower, upper].filter((q) => q && partHasStickers(q));
  });
  parts = parts.map((p) => (vecDot(p.center, n3) <= 0 ? rotatePartSigned(p, n3, Math.PI / 3) : p));
  parts = splitAllPartsByAxes(parts, axes);
  parts = parts.map((p) => (vecDot(p.center, n3) <= 0 ? rotatePartSigned(p, n3, -Math.PI / 3) : p));

  return createPuzzleDefinition({
    id: 'cutter-diamond',
    name: 'Cutter Diamond',
    shardIndex: 4376,
    archivePath: 'Puzzles/Other forms/Platonic solids/Octahedron/Cutter Diamond.xml',
    xmlSha256: 'e340bfef69384c91a8fd213268c0751528577688934340ddbd15e51891079346',
    inventor: 'Isaiah Tucker (TwistyTurtle)',
    museumUrl: null,
    dedupNote: '14-piece 60-degree bandaged Skewb-axis shape-shifting octahedron; distinct from 120-degree Skewb Diamond (cube-lab/skewb-diamond/) and absent from Batches 01 & 02.',
    axes,
    parts,
  });
}

// 3. [#4524] Pyraquarter — Traiphum Prungtaengkit (Museum #1788)
export function buildPyraquarter() {
  const axes = [
    { label: 'M1', normal: [1, 1, 0], planeDistances: [0], layerAngles: [Math.PI] },
    { label: 'M2', normal: [1, -1, 0], planeDistances: [0], layerAngles: [Math.PI] },
  ];
  const parts = splitAllPartsByAxes([createStandardTetrahedron(0.5)], axes);
  return createPuzzleDefinition({
    id: 'pyraquarter',
    name: 'Pyraquarter',
    shardIndex: 4524,
    archivePath: 'Puzzles/Other forms/Platonic solids/Tetrahedron/Morphix/Pyraquarter.xml',
    xmlSha256: 'cfd53bc7b2dfc0519466f231c9e185cc0e98563f26917fe57f82becdb4c84b73',
    inventor: 'Traiphum Prungtaengkit',
    museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=1788',
    dedupNote: '4-piece shape-shifting tetrahedral morphix cut by two orthogonal central 180-degree axes (1,1,0) and (1,-1,0); absent from public cube-lab/ and Batches 01 & 02.',
    axes,
    parts,
  });
}

export const STATIC_PUZZLES = Object.freeze([
  {
    id: 'cutter-diamond',
    route: 'cutter-diamond/',
    shardIndex: 4376,
    name: 'Cutter Diamond',
    archivePath: 'Puzzles/Other forms/Platonic solids/Octahedron/Cutter Diamond.xml',
    xmlSha256: 'e340bfef69384c91a8fd213268c0751528577688934340ddbd15e51891079346',
    build: buildCutterDiamond,
  },
  {
    id: 'pyraquarter',
    route: 'pyraquarter/',
    shardIndex: 4524,
    name: 'Pyraquarter',
    archivePath: 'Puzzles/Other forms/Platonic solids/Tetrahedron/Morphix/Pyraquarter.xml',
    xmlSha256: 'cfd53bc7b2dfc0519466f231c9e185cc0e98563f26917fe57f82becdb4c84b73',
    build: buildPyraquarter,
  },
]);

const builtCache = new Map();

export function getStaticPuzzle(id) {
  const entry = STATIC_PUZZLES.find((p) => p.id === id) ?? STATIC_PUZZLES[0];
  if (!builtCache.has(entry.id)) {
    builtCache.set(entry.id, entry.build());
  }
  return builtCache.get(entry.id);
}
