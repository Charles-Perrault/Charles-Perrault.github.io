// Independently authored, source-verified static puzzles in Cube Lab Shard 8/10 (k=7, [4091, 4676)).
// Selected as three genuinely non-overlapping, Script-free declarative puzzles in the shard.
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

// 1. [#4375] Cheesectrahedron — Claus Wenicker (Museum #3669)
export function buildCheesectrahedron() {
  const axes = [
    {
      label: 'C',
      normal: [-1, -1, 1],
      planeDistances: [-0.1, 0.1],
      layerAngles: [Math.PI / 3],
    },
    {
      label: 'F1',
      normal: [1, -2, -1],
      planeDistances: [0],
      layerAngles: [Math.PI],
    },
    {
      label: 'F2',
      normal: [1, 1, 2],
      planeDistances: [0],
      layerAngles: [Math.PI],
    },
    {
      label: 'F3',
      normal: [-2, 1, -1],
      planeDistances: [0],
      layerAngles: [Math.PI],
    },
  ];
  const parts = splitAllPartsByAxes([createStandardOctahedron(0.75)], axes);
  return createPuzzleDefinition({
    id: 'cheesectrahedron',
    name: 'Cheesectrahedron',
    shardIndex: 4375,
    archivePath: 'Puzzles/Other forms/Platonic solids/Octahedron/Cheesectrahedron.xml',
    xmlSha256: 'f34e8958299e7f697db905cb4170f1c8bc217e8963dddcbb3cc95e5e70ebc5b5',
    inventor: 'Claus Wenicker',
    museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=3669',
    dedupNote: 'No Cheese-type octahedron exists in public cube-lab/ (fto, skewb-diamond, master-skewb-diamond, corner-turning-octahedron, curvy-copter-octahedron).',
    axes,
    parts,
  });
}

// 2. [#4443] Door's Octahedron — Mark Segedin (Museum #2641)
export function buildDoorsOctahedron() {
  const axes = [
    { label: 'X', normal: [1, 0, 0], planeDistances: [0], layerAngles: [Math.PI] },
    { label: 'Y', normal: [0, 1, 0], planeDistances: [0], layerAngles: [Math.PI] },
    { label: 'XY+', normal: [1, 1, 0], planeDistances: [0], layerAngles: [Math.PI] },
    { label: 'XY-', normal: [1, -1, 0], planeDistances: [0], layerAngles: [Math.PI] },
    { label: 'Z', normal: [0, 0, 1], planeDistances: [-0.3, 0, 0.3], layerAngles: [Math.PI / 4] },
  ];
  const parts = splitAllPartsByAxes([createStandardOctahedron(0.75)], axes);
  return createPuzzleDefinition({
    id: 'doors-octahedron',
    name: "Door's Octahedron",
    shardIndex: 4443,
    archivePath: "Puzzles/Other forms/Platonic solids/Octahedron/Mixed/Door's Octahedron.xml",
    xmlSha256: '9e0cdd28ea87e5b1810a0c062cdcc79f617a1203a6fe64d76c378636d6552d3e',
    inventor: 'Mark Segedin',
    museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=2641',
    dedupNote: "No mixed 45-degree 4-layer Z + 4-equatorial-flip octahedron exists in public cube-lab/.",
    axes,
    parts,
  });
}

// 3. [#4541] Bermuda Pyraminx Mercury — Evgeniy Grigoriev (Museum #7156)
export function buildBermudaPyraminxMercury() {
  const axes = [
    { label: 'B1', normal: [1, 1, -1], planeDistances: [0], layerAngles: [Math.PI / 3] },
    { label: 'B2', normal: [-1, -1, -1], planeDistances: [0], layerAngles: [Math.PI / 3] },
    { label: 'B3', normal: [-1, 1, 1], planeDistances: [0], layerAngles: [Math.PI / 3] },
    { label: 'B4', normal: [1, -1, 1], planeDistances: [0], layerAngles: [Math.PI / 3] },
  ];

  // Independent constructive geometry matching Bermuda Pyraminx Mercury.xml:
  // Split Axis 0 at 0 -> Turn Axis 0 Layer 0 by +Pi/3 -> SplitByAxes -> Undo (-Pi/3)
  const n0 = vecUnit(axes[0].normal);
  const { lower, upper } = splitPartByPlane(createStandardTetrahedron(0.5), n0, 0);
  let parts = [lower, upper].filter(Boolean);
  parts = parts.map((p) => (vecDot(p.center, n0) < 0 ? rotatePartSigned(p, n0, Math.PI / 3) : p));
  parts = splitAllPartsByAxes(parts, axes);
  parts = parts.map((p) => (vecDot(p.center, n0) < 0 ? rotatePartSigned(p, n0, -Math.PI / 3) : p));

  return createPuzzleDefinition({
    id: 'bermuda-pyraminx-mercury',
    name: 'Bermuda Pyraminx Mercury',
    shardIndex: 4541,
    archivePath: 'Puzzles/Other forms/Platonic solids/Tetrahedron/Vertex Turning/Bermuda/Bermuda Pyraminx Mercury.xml',
    xmlSha256: '741974ab73602c88cd42d7d9129560eec1987a7b986af603165eeacf8529bdd7',
    inventor: 'Evgeniy Grigoriev',
    museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=7156',
    dedupNote: 'No Bermuda tetrahedron/pyraminx exists in public cube-lab/ (pyraminx, pyraminx-duo*, jing-pyraminx, clover-pyraminx, circle-pyramorphix-plus, *master-pyraminx).',
    axes,
    parts,
  });
}

export const STATIC_PUZZLES = Object.freeze([
  {
    id: 'cheesectrahedron',
    route: 'cheesectrahedron/',
    shardIndex: 4375,
    name: 'Cheesectrahedron',
    archivePath: 'Puzzles/Other forms/Platonic solids/Octahedron/Cheesectrahedron.xml',
    xmlSha256: 'f34e8958299e7f697db905cb4170f1c8bc217e8963dddcbb3cc95e5e70ebc5b5',
    build: buildCheesectrahedron,
  },
  {
    id: 'doors-octahedron',
    route: 'doors-octahedron/',
    shardIndex: 4443,
    name: "Door's Octahedron",
    archivePath: "Puzzles/Other forms/Platonic solids/Octahedron/Mixed/Door's Octahedron.xml",
    xmlSha256: '9e0cdd28ea87e5b1810a0c062cdcc79f617a1203a6fe64d76c378636d6552d3e',
    build: buildDoorsOctahedron,
  },
  {
    id: 'bermuda-pyraminx-mercury',
    route: 'bermuda-pyraminx-mercury/',
    shardIndex: 4541,
    name: 'Bermuda Pyraminx Mercury',
    archivePath: 'Puzzles/Other forms/Platonic solids/Tetrahedron/Vertex Turning/Bermuda/Bermuda Pyraminx Mercury.xml',
    xmlSha256: '741974ab73602c88cd42d7d9129560eec1987a7b986af603165eeacf8529bdd7',
    build: buildBermudaPyraminxMercury,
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
