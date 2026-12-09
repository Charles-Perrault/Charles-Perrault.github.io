// Independently derived, source-matched static model for:
// - [1173] Puzzles/Cubic/Multi-core/Siamese 12 (2x2x3).xml
//     SHA-256: 5a985365b1165068013cef129bc14b11c5fc3985aebcde44f4b5f7fcaeffe818 (1852 bytes)
// Archive: https://pmetro.su/pCubes.zip
//     SHA-256: c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3
// Pure integer D-lattice box geometry (D = 0.5 / 4 = 0.125); no solver, no upstream script execution.

import {
  splitBox3D,
  boxContainsOrigin,
  boxHasColor,
  createOrientedBoxPiece,
  createHomeState,
  movingPiecesForMove,
  isMoveLegal,
  legalMoveIds,
  applyMove,
  maxVertexDeviation,
  isSolvedState,
  finalizePuzzleModel,
  scrambleMoveIds,
  serializeState,
  deserializeState,
} from '../shared/rigid-box-engine.mjs';

export const ARCHIVE_SHA256 = 'c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3';

export const SOURCE_SPEC = Object.freeze({
  shardOrdinal: 1173,
  xmlPath: 'Puzzles/Cubic/Multi-core/Siamese 12 (2x2x3).xml',
  xmlBytes: 1852,
  xmlSha256: '5a985365b1165068013cef129bc14b11c5fc3985aebcde44f4b5f7fcaeffe818',
  name: 'Siamese 12 (2×2×3)',
  inventor: 'unknown',
  programmer: 'Boris',
  museumLink: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=994',
});

export const W = 0.5;
export const D = W / 4; // 0.125

const PALETTE = Object.freeze({
  nx: 'C80000', // Red
  px: 'FF800A', // Orange
  ny: '0000C8', // Blue
  py: '009600', // Green
  nz: 'FFFF00', // Yellow
  pz: 'FFFFFF', // White
});

export function createSiamese12Model() {
  // Chamber A centered at (+D, +D, 0): [-2, 4] x [-2, 4] x [-3, 3] in units of D
  const chamberA = [
    [-2, 4, PALETTE.nx, PALETTE.px],
    [-2, 4, PALETTE.ny, PALETTE.py],
    [-3, 3, PALETTE.nz, PALETTE.pz],
  ];
  // Chamber B centered at (-D, -D, 0): [-4, 2] x [-4, 2] x [-3, 3] in units of D
  const chamberB = [
    [-4, 2, PALETTE.nx, PALETTE.px],
    [-4, 2, PALETTE.ny, PALETTE.py],
    [-3, 3, PALETTE.nz, PALETTE.pz],
  ];

  // 1. SplitByAxes cuts at x = ±2D, y = ±2D; RemoveContaining(0; 0; 0) removes [-2,2] x [-2,2] x [-3,3] from both
  const afterAxes = [
    ...splitBox3D(chamberA, [-2, 2], [-2, 2], []),
    ...splitBox3D(chamberB, [-2, 2], [-2, 2], []),
  ].filter(b => !boxContainsOrigin(b));

  // 2. Split by z = +D and z = -D
  const afterZ = afterAxes.flatMap(b => splitBox3D(b, [], [], [-1, 1]));

  // 3. Load central 2x2x3 bridge [-2,2] x [-2,2] x [-3,3] with Colors[0..3] = -1, Yellow/White Z caps
  const bridge = [
    [-2, 2, null, null],
    [-2, 2, null, null],
    [-3, 3, PALETTE.nz, PALETTE.pz],
  ];

  // 4. Split ALL visible parts (both outer wings and central bridge) by x = 0 and y = 0
  const allBoxes = [...afterZ, bridge].flatMap(b => splitBox3D(b, [0], [0], []));
  const coloredBoxes = allBoxes.filter(boxHasColor);

  const pieces = coloredBoxes.map(([bx, by, bz], id) =>
    createOrientedBoxPiece({
      id,
      bounds: [
        [bx[0] * D, bx[1] * D],
        [by[0] * D, by[1] * D],
        [bz[0] * D, bz[1] * D],
      ],
      colors: {
        nx: bx[2], px: bx[3],
        ny: by[2], py: by[3],
        nz: bz[2], pz: bz[3],
      },
    }),
  );

  const baseA = [D, D, 0];
  const baseB = [-D, -D, 0];
  const moves = [];
  const addQuarterPair = (axisIndex, layerIndex, axisNorm, base, minCoord, maxCoord, labelPrefix) => {
    const posId = moves.length;
    const negId = posId + 1;
    moves.push({
      id: posId,
      inverse: negId,
      axisIndex,
      layerIndex,
      axisNorm,
      base,
      minCoord,
      maxCoord,
      radians: Math.PI / 2,
      sign: 1,
      label: `${labelPrefix} +90°`,
    });
    moves.push({
      id: negId,
      inverse: posId,
      axisIndex,
      layerIndex,
      axisNorm,
      base,
      minCoord,
      maxCoord,
      radians: -Math.PI / 2,
      sign: -1,
      label: `${labelPrefix} −90°`,
    });
  };

  // Axis 0: Norm=(1,0,0), Base=(D,D,0), Plane=D (world x = 2D), TurningAngles=(0, A)
  addQuarterPair(0, 1, [1, 0, 0], baseA, D, Infinity, 'A:X+');
  // Axis 1: Norm=(0,1,0), Base=(D,D,0), Plane=D (world y = 2D), TurningAngles=(0, A)
  addQuarterPair(1, 1, [0, 1, 0], baseA, D, Infinity, 'A:Y+');
  // Axis 2: Norm=(1,0,0), Base=(-D,-D,0), Plane=-D (world x = -2D), TurningAngles=(A, 0)
  addQuarterPair(2, 0, [1, 0, 0], baseB, -Infinity, -D, 'B:X−');
  // Axis 3: Norm=(0,1,0), Base=(-D,-D,0), Plane=-D (world y = -2D), TurningAngles=(A, 0)
  addQuarterPair(3, 0, [0, 1, 0], baseB, -Infinity, -D, 'B:Y−');

  return finalizePuzzleModel({
    ...SOURCE_SPEC,
    solvedMode: 'coplanar-uniform',
    pieces,
    moves,
    defaultCamera: { yaw: -0.62, pitch: 0.55, zoom: 1.0 },
  });
}

export const defaultPuzzle = createSiamese12Model();

export {
  createHomeState,
  movingPiecesForMove,
  isMoveLegal,
  legalMoveIds,
  applyMove,
  maxVertexDeviation,
  isSolvedState,
  scrambleMoveIds,
  serializeState,
  deserializeState,
};
