// Independently authored, source-verified static puzzle for Cube Lab — Batch 05.
// Selected outside the exhausted k=7 slice after holding #4450 (Octahedron Edge Turning + Skewb,
// sha256:ba4c9e2b80030817ddb4759ec85935bb123c38a8e3c31490330af59ccca9e177) due to unprovable
// post-Skewb JumbleAngle=Arccos(1/3) stop semantics and frozen-importer rejection.
//
// #2509 Octahedron Axis (Pham Viet Hung, Museum #3636) is the unique net-new entry outside k=7
// accepted by the exact frozen literal importer and absent from live public main and all prior batches.
// Zero upstream scripts, zero redistributed assets, and zero solver code.

import { createPuzzleDefinition } from './engine.mjs';
import {
  createStandardOctahedron,
  partHasStickers,
  splitPartByPlane,
  vecUnit,
} from './geometry.mjs';

export const ARCHIVE_SHA256 = 'c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3';
export const OCTAHEDRON_FIGURE_SHA256 = 'bc9811ba5ba2835cd85e578837ebbc4157f60dbe05c7123f348916d5bb46e6d4';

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

// [#2509] Octahedron Axis — Pham Viet Hung (Museum #3636, zero-based archive index 2509, k=4)
// Regular 8-color octahedron (W = 0.75) cut by the tilted pairwise-orthogonal Cayley 3x3x3 frame
// (1, 1, -0.5), (-0.5, 1, 1), (1, -0.5, 1) -> unit vectors (2/3, 2/3, -1/3), (-1/3, 2/3, 2/3), (2/3, -1/3, 2/3)
// at PlaneDistances = [-1/8, +1/8] with 90-degree (Pi/2) turns: 26 pieces, 62 exterior stickers, 9 legal slabs.
export function buildOctahedronAxis() {
  const axes = [
    { label: 'A1', normal: [1, 1, -0.5], planeDistances: [-1 / 8, 1 / 8], layerAngles: [Math.PI / 2] },
    { label: 'A2', normal: [-0.5, 1, 1], planeDistances: [-1 / 8, 1 / 8], layerAngles: [Math.PI / 2] },
    { label: 'A3', normal: [1, -0.5, 1], planeDistances: [-1 / 8, 1 / 8], layerAngles: [Math.PI / 2] },
  ];
  const parts = splitAllPartsByAxes([createStandardOctahedron(0.75)], axes);
  return createPuzzleDefinition({
    id: 'octahedron-axis',
    name: 'Octahedron Axis',
    archiveIndex: 2509,
    archivePath: 'Puzzles/Other forms/3x3x3 variants/Platonic/Octahedron Axis.xml',
    xmlSha256: '55743879ed29180326db93318fe2d128a1ac009880f3d8573bf0ccf89dc4abed',
    inventor: 'Pham Viet Hung',
    museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=3636',
    dedupNote: '26-piece, 62-sticker shape-shifting octahedral 3x3x3 cut by tilted orthonormal Cayley axes (2/3, 2/3, -1/3), (-1/3, 2/3, 2/3), (2/3, -1/3, 2/3) at ±1/8; distinct from cubic Axis Cube (shape-mods/?puzzle=axis) and absent from live main and all saved workspace batches.',
    axes,
    parts,
  });
}

export const STATIC_PUZZLES = Object.freeze([
  {
    id: 'octahedron-axis',
    route: 'octahedron-axis/',
    archiveIndex: 2509,
    shardIndex: 2509,
    name: 'Octahedron Axis',
    archivePath: 'Puzzles/Other forms/3x3x3 variants/Platonic/Octahedron Axis.xml',
    xmlSha256: '55743879ed29180326db93318fe2d128a1ac009880f3d8573bf0ccf89dc4abed',
    build: buildOctahedronAxis,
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
