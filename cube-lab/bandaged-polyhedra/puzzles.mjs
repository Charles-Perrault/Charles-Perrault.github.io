// Independently authored, source-verified static puzzles in Cube Lab Shard 8/10 — Batch 04 (k=7, [4091, 4676)).
// Selected as the remaining Script-free, non-overlapping static puzzles in the shard with
// genuinely distinct declarative native mechanics (disjoint from live public cube-lab/ main and
// disjoint from Batches 01 [#4375, #4443, #4541], 02 [#4449, #4467, #4483], and 03 [#4376, #4484, #4524]).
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

// 1. [#4470] Octahedron 3x3x5 — Adam G. Cowan (Museum #2412)
// Asymmetric 3x3x5 vertex-turning cuboid-octahedron: selective visibility splits leave the outer
// |x|>0.15 & |y|>0.15 columns and |z|>0.30 caps fused across x=±0.30 and y=±0.30, yielding
// 3 slabs on X, 3 slabs on Y, and 5 slabs on Z (42 pieces, 80 stickers) with dynamic 90° bandaging
// and whole-puzzle axis-stack transfer.
export function buildOctahedron3x3x5() {
  const planes = [-3 / 10, -3 / 20, 3 / 20, 3 / 10];
  const axes = [
    { label: 'X', normal: [1, 0, 0], planeDistances: planes, layerAngles: [Math.PI / 2] },
    { label: 'Y', normal: [0, 1, 0], planeDistances: planes, layerAngles: [Math.PI / 2] },
    { label: 'Z', normal: [0, 0, 1], planeDistances: planes, layerAngles: [Math.PI / 2] },
  ];
  const normals = axes.map((a) => vecUnit(a.normal));

  let items = [{ part: createStandardOctahedron(0.75), visible: true }];

  function splitVisible(axisIdx, fromOneBased) {
    const n = normals[axisIdx];
    const d = planes[fromOneBased - 1];
    const next = [];
    for (const item of items) {
      if (!item.visible) {
        next.push(item);
        continue;
      }
      const { lower, upper } = splitPartByPlane(item.part, n, d);
      if (lower && partHasStickers(lower)) next.push({ part: lower, visible: true });
      if (upper && partHasStickers(upper)) next.push({ part: upper, visible: true });
    }
    items = next;
  }

  function inElementaryLayer(part, axisIdx, layerIdx) {
    const n = normals[axisIdx];
    const low = layerIdx === 0 ? -Infinity : planes[layerIdx - 1];
    const high = layerIdx === planes.length ? Infinity : planes[layerIdx];
    const proj = vecDot(part.center, n);
    return proj >= low && proj <= high;
  }

  // Initial 3x3x5 grid splits
  splitVisible(0, 2);
  splitVisible(0, 3);
  splitVisible(1, 2);
  splitVisible(1, 3);
  splitVisible(2, 1);
  splitVisible(2, 2);
  splitVisible(2, 3);
  splitVisible(2, 4);

  // Hide X:Layer 2 and Y:Layer 2, invert visibility, then hide Z:Layer 0 and Z:Layer 4
  for (const item of items) {
    if (inElementaryLayer(item.part, 0, 2)) item.visible = false;
    if (inElementaryLayer(item.part, 1, 2)) item.visible = false;
  }
  for (const item of items) item.visible = !item.visible;
  for (const item of items) {
    if (inElementaryLayer(item.part, 2, 0)) item.visible = false;
    if (inElementaryLayer(item.part, 2, 4)) item.visible = false;
  }

  // SplitByAxes on visible cross-belt parts, then ShowAll
  for (let a = 0; a < 3; a++) {
    for (let f = 1; f <= 4; f++) splitVisible(a, f);
  }

  const parts = items.map((it) => it.part).filter(partHasStickers);

  return createPuzzleDefinition({
    id: 'octahedron-3x3x5',
    name: 'Octahedron 3x3x5',
    shardIndex: 4470,
    archivePath: 'Puzzles/Other forms/Platonic solids/Octahedron/Vertex Turning/Octahedron 3x3x5.xml',
    xmlSha256: '0c2f435d5e6b875e78304a2df5eadb0d71d9145afeec3dc0c66d72d15b4fe334',
    inventor: 'Adam G. Cowan',
    museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=2412',
    dedupNote: '42-piece asymmetric 3x3x5 vertex-turning cuboid-octahedron with fused outer X/Y slabs that dynamically bandage/unbandage the 5-layer Z stack on 90°/180° turns; absent from public cube-lab/ and Batches 01–03.',
    axes,
    parts,
  });
}

// 2. [#4542] Bermuda Tetrahedral 2 — Fenz (Museum #4794)
// 19-piece, 37-sticker tetrahedral 60° shape-shifter: starts with all 4 axes (8 half-turns) open,
// and B1 acts as a selective 3-way rotary gate (+60° opens B4 only, +180° opens B3 only,
// -60°/+300° opens B2 only, and ±120° opens all 4 axes).
export function buildBermudaTetrahedral2() {
  const axes = [
    { label: 'B1', normal: [1, 1, -1], planeDistances: [0], layerAngles: [Math.PI / 3] },
    { label: 'B2', normal: [-1, -1, -1], planeDistances: [0], layerAngles: [Math.PI / 3] },
    { label: 'B3', normal: [-1, 1, 1], planeDistances: [0], layerAngles: [Math.PI / 3] },
    { label: 'B4', normal: [1, -1, 1], planeDistances: [0], layerAngles: [Math.PI / 3] },
  ];
  const normals = axes.map((a) => vecUnit(a.normal));

  let parts = [createStandardTetrahedron(0.5)];

  function splitAxis0Plane(axIdx) {
    const n = normals[axIdx];
    parts = parts.flatMap((p) => {
      const { lower, upper } = splitPartByPlane(p, n, 0);
      return [lower, upper].filter((q) => q && partHasStickers(q));
    });
  }

  function turnLayer0(axIdx, signedAngle) {
    const n = normals[axIdx];
    parts = parts.map((p) => (vecDot(p.center, n) <= 0 ? rotatePartSigned(p, n, signedAngle) : p));
  }

  const TWO_PI_3 = (2 * Math.PI) / 3;

  // Exact pinned declarative <Figure> construction from Bermuda Tetrahedral 2.xml:
  splitAxis0Plane(0);
  splitAxis0Plane(2);
  turnLayer0(0, Math.PI);
  splitAxis0Plane(2);
  turnLayer0(0, -Math.PI); // Undo

  turnLayer0(0, TWO_PI_3);
  splitAxis0Plane(3);
  turnLayer0(0, TWO_PI_3);
  splitAxis0Plane(1);
  turnLayer0(0, TWO_PI_3);

  turnLayer0(2, TWO_PI_3);
  splitAxis0Plane(0);
  turnLayer0(2, TWO_PI_3);
  splitAxis0Plane(0);
  turnLayer0(2, TWO_PI_3);

  turnLayer0(0, Math.PI);

  turnLayer0(2, TWO_PI_3);
  splitAxis0Plane(0);
  turnLayer0(2, TWO_PI_3);
  splitAxis0Plane(0);
  turnLayer0(2, TWO_PI_3);

  turnLayer0(0, Math.PI);

  return createPuzzleDefinition({
    id: 'bermuda-tetrahedral-2',
    name: 'Bermuda Tetrahedral 2',
    shardIndex: 4542,
    archivePath: 'Puzzles/Other forms/Platonic solids/Tetrahedron/Vertex Turning/Bermuda/Bermuda Tetrahedral 2.xml',
    xmlSha256: '7515f34d0b554d9eda77c6e99911247dcb32df9ca42aa7d254f169cbdc6b15ca',
    inventor: 'Fenz',
    museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=4794',
    dedupNote: '19-piece, 37-sticker tetrahedral 60° selective 3-way rotary-gate shape-shifter (all 8 half-turns open at home; B1 gates B4 at +60°, B3 at 180°, and B2 at -60°); distinct from 14-piece Bermuda Pyraminx Mercury (#4541) and absent from public cube-lab/; pre-turned twin #4543 excluded.',
    axes,
    parts,
  });
}

export const STATIC_PUZZLES = Object.freeze([
  {
    id: 'octahedron-3x3x5',
    route: 'octahedron-3x3x5/',
    shardIndex: 4470,
    name: 'Octahedron 3x3x5',
    archivePath: 'Puzzles/Other forms/Platonic solids/Octahedron/Vertex Turning/Octahedron 3x3x5.xml',
    xmlSha256: '0c2f435d5e6b875e78304a2df5eadb0d71d9145afeec3dc0c66d72d15b4fe334',
    build: buildOctahedron3x3x5,
  },
  {
    id: 'bermuda-tetrahedral-2',
    route: 'bermuda-tetrahedral-2/',
    shardIndex: 4542,
    name: 'Bermuda Tetrahedral 2',
    archivePath: 'Puzzles/Other forms/Platonic solids/Tetrahedron/Vertex Turning/Bermuda/Bermuda Tetrahedral 2.xml',
    xmlSha256: '7515f34d0b554d9eda77c6e99911247dcb32df9ca42aa7d254f169cbdc6b15ca',
    build: buildBermudaTetrahedral2,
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
