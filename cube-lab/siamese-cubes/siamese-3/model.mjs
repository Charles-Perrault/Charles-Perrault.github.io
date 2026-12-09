// Independently derived, source-matched static model for:
// - [1180] Puzzles/Cubic/Multi-core/Siamese 3 (1x1x3).xml
//     SHA-256: 93aa5b7c9d1a18fdf1e57c8beb3794d3d14991d04d72b66ac912674fee502fb2 (1899 bytes)
// Archive: https://pmetro.su/pCubes.zip
//     SHA-256: c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3
// Pure integer D-lattice box geometry (D = 0.5 / 5 = 0.1); no solver, no upstream script execution.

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
  shardOrdinal: 1180,
  xmlPath: 'Puzzles/Cubic/Multi-core/Siamese 3 (1x1x3).xml',
  xmlBytes: 1899,
  xmlSha256: '93aa5b7c9d1a18fdf1e57c8beb3794d3d14991d04d72b66ac912674fee502fb2',
  name: 'Siamese 3 (1×1×3)',
  aliases: Object.freeze(['Siamese Cube', "Rubik's Mate"]),
  inventor: 'Tony Fisher',
  programmer: 'Boris',
  museumLink: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=467',
});

export const W = 0.5;
export const D = W / 5; // 0.1

const PALETTE = Object.freeze({
  nx: 'C80000', // Red
  px: 'FF800A', // Orange
  ny: '0000C8', // Blue
  py: '009600', // Green
  nz: 'FFFF00', // Yellow
  pz: 'FFFFFF', // White
});

export function createSiamese3Model() {
  // Chamber A centered at (+2D, +2D, 0): [-1, 5] x [-1, 5] x [-3, 3] in units of D
  const chamberA = [
    [-1, 5, PALETTE.nx, PALETTE.px],
    [-1, 5, PALETTE.ny, PALETTE.py],
    [-3, 3, PALETTE.nz, PALETTE.pz],
  ];
  // Chamber B centered at (-2D, -2D, 0): [-5, 1] x [-5, 1] x [-3, 3] in units of D
  const chamberB = [
    [-5, 1, PALETTE.nx, PALETTE.px],
    [-5, 1, PALETTE.ny, PALETTE.py],
    [-3, 3, PALETTE.nz, PALETTE.pz],
  ];

  const xyCuts = [-3, -1, 1, 3];

  // 1. SplitByAxes cuts at x, y in {-3D, -D, D, 3D}; RemoveContaining(0; 0; 0) removes shared [-1,1] x [-1,1] x [-3,3]
  const afterAxes = [
    ...splitBox3D(chamberA, xyCuts, xyCuts, []),
    ...splitBox3D(chamberB, xyCuts, xyCuts, []),
  ].filter(b => !boxContainsOrigin(b));

  // 2. Split by z = +D and z = -D
  const afterZ = afterAxes.flatMap(b => splitBox3D(b, [], [], [-1, 1]));

  // 3. Load central 1x1x3 bridge [-1,1] x [-1,1] x [-3,3] with Colors[0..3] = -1, Yellow/White Z caps
  const bridge = [
    [-1, 1, null, null],
    [-1, 1, null, null],
    [-3, 3, PALETTE.nz, PALETTE.pz],
  ];

  // 4. RemoveGrayParts drops the 2 internal uncolored core cubies ([1,3]x[1,3]x[-1,1] and [-3,-1]x[-3,-1]x[-1,1])
  const coloredBoxes = [...afterZ, bridge].filter(boxHasColor);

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

  const baseA = [2 * D, 2 * D, 0];
  const baseB = [-2 * D, -2 * D, 0];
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

  // <Axes TurningAngles="0; A; A" PlaneDistances="-D; D">
  // Axis 0: Norm=(1,0,0), Base=(2D,2D,0) -> middle [D,3D] and outer [3D,5D]
  addQuarterPair(0, 1, [1, 0, 0], baseA, -D, D, 'A:Xm');
  addQuarterPair(0, 2, [1, 0, 0], baseA, D, Infinity, 'A:Xo');

  // Axis 1: Norm=(0,1,0), Base=(2D,2D,0) -> middle [D,3D] and outer [3D,5D]
  addQuarterPair(1, 1, [0, 1, 0], baseA, -D, D, 'A:Ym');
  addQuarterPair(1, 2, [0, 1, 0], baseA, D, Infinity, 'A:Yo');

  // Axis 2: Norm=(-1,0,0), Base=(-2D,-2D,0) -> middle [-3D,-D] and outer [-5D,-3D]
  addQuarterPair(2, 1, [-1, 0, 0], baseB, -D, D, 'B:Xm');
  addQuarterPair(2, 2, [-1, 0, 0], baseB, D, Infinity, 'B:Xo');

  // Axis 3: Norm=(0,-1,0), Base=(-2D,-2D,0) -> middle [-3D,-D] and outer [-5D,-3D]
  addQuarterPair(3, 1, [0, -1, 0], baseB, -D, D, 'B:Ym');
  addQuarterPair(3, 2, [0, -1, 0], baseB, D, Infinity, 'B:Yo');

  return finalizePuzzleModel({
    ...SOURCE_SPEC,
    solvedMode: 'coplanar-uniform',
    pieces,
    moves,
    defaultCamera: { yaw: -0.60, pitch: 0.56, zoom: 1.0 },
  });
}

export const defaultPuzzle = createSiamese3Model();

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
