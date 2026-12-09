// Original simulator for the 2×2×6 Cubic. No external puzzle files used at runtime.
import { PuzzleSimulator, createBoxPart } from './polyhedron-engine.mjs';
export const PCUBES_FACE_COLORS = Object.freeze({
  negX: 0xc80000, // clRed
  posX: 0xff800a, // clOrange
  negY: 0x0000c8, // clBlue
  posY: 0x009600, // clGreen
  negZ: 0xffff00, // clYellow
  posZ: 0xffffff, // clWhite
  gray: -1,
});

export const puzzleSpec = Object.freeze({
    slug: 'cubic-2x2x6',
    shardIndex: 27,
    sourcePath: 'Puzzles/Cubic/3x3xN cube/2x2x6.xml',
    sourceXmlSha256: 'dbcd99161841ee852a3488af49d846164ad03f2e5bb6a24f22274a3240d3a2c5',
    sourceBytes: 1870,
    name: '2×2×6 Cubic',
    inventor: 'David Marcos, Geert Hellings',
    programmer: 'Boris',
    added: '2017-11-07',
    museumLink: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=6352',
    solvedGoalNote: 'Standard pCubes 24-orientation-invariant painted-surface & shape match.',
    dedupNote: 'Distinct from Cuboid 2×2×6 (rectangular tower with 180°-only X/Y turns that never bandage Z). Proportional [-0.5, 0.5]³ cube with 5 cut planes [-2/6, -1/6, 0, 1/6, 2/6] and ±90° turns on all 3 axes, split only at x = 0 and y = 0 on X/Y: single X/Y slices are bandaged (only wide X[1-3], X[4-6], Y[1-3], Y[4-6] turn), and a 90° X/Y half-cube turn dynamically bandages Z1, Z2, Z5, Z6!',
    expectedTotalParts: 24,
    expectedPaintedParts: 24,
    expectedStickerCounts: {
      [0xc80000]: 12, // -X Red (2x6)
      [0xff800a]: 12, // +X Orange (2x6)
      [0x0000c8]: 12, // -Y Blue (2x6)
      [0x009600]: 12, // +Y Green (2x6)
      [0xffff00]: 4,  // -Z Yellow (2x2)
      [0xffffff]: 4,  // +Z White (2x2)
    },
  });

function buildCubic2x2x6() {
  const W = 0.5;
  const N = 6;
  const WD = (2 * W) / N; // 1/6
  const C = PCUBES_FACE_COLORS;
  const halfRanges = [[-W, 0], [0, W]];

  const parts = [];
  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (let iz = 0; iz < N; iz++) {
        const z1 = -W + iz * WD;
        const z2 = z1 + WD;
        const colors = [
          ix === 0 ? C.negX : C.gray,
          ix === 1 ? C.posX : C.gray,
          iy === 0 ? C.negY : C.gray,
          iy === 1 ? C.posY : C.gray,
          iz === 0 ? C.negZ : C.gray,
          iz === N - 1 ? C.posZ : C.gray,
        ];
        parts.push(createBoxPart(halfRanges[ix], halfRanges[iy], [z1, z2], colors, true));
      }
    }
  }

  const planes = [-2 / 6, -1 / 6, 0, 1 / 6, 2 / 6];
  const sixQuarterAngles = Array(N).fill(Math.PI / 2);
  const axes = [
    { id: 0, label: 'X', normal: [1, 0, 0], planes, layerAngles: sixQuarterAngles },
    { id: 1, label: 'Y', normal: [0, 1, 0], planes, layerAngles: sixQuarterAngles },
    { id: 2, label: 'Z', normal: [0, 0, 1], planes, layerAngles: sixQuarterAngles },
  ];
  return { parts, axes };
}

export function createPuzzleSimulator() {
  return new PuzzleSimulator({meta:puzzleSpec, ...buildCubic2x2x6()});
}
