// Independently derived, source-matched static model for:
// - [1190] Puzzles/Cubic/Multi-core/Siamese Domino.xml
//     SHA-256: d698d908a8e2ff6ffd0f88dc78db6b07f9c52dbd418c7cefeed97fde28db9c42 (1719 bytes)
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
  shardOrdinal: 1190,
  xmlPath: 'Puzzles/Cubic/Multi-core/Siamese Domino.xml',
  xmlBytes: 1719,
  xmlSha256: 'd698d908a8e2ff6ffd0f88dc78db6b07f9c52dbd418c7cefeed97fde28db9c42',
  name: 'Siamese Domino',
  inventor: 'Claus Wenicker',
  programmer: 'Boris',
  museumLink: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=2867',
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

export function createSiameseDominoModel() {
  // Chamber A (3x3x2 Domino centered at (+D, +2D, 0)): [-2, 4] x [-1, 5] x [-2, 2] in units of D
  const chamberA = [
    [-2, 4, PALETTE.nx, PALETTE.px],
    [-1, 5, PALETTE.ny, PALETTE.py],
    [-2, 2, PALETTE.nz, PALETTE.pz],
  ];
  // Chamber B (3x3x2 Domino centered at (-D, -2D, 0)): [-4, 2] x [-5, 1] x [-2, 2] in units of D
  const chamberB = [
    [-4, 2, PALETTE.nx, PALETTE.px],
    [-5, 1, PALETTE.ny, PALETTE.py],
    [-2, 2, PALETTE.nz, PALETTE.pz],
  ];

  // 1. SplitByAxes cuts at x = ±2D and y in {-3D, -D, D, 3D}; RemoveContaining(0; 0; 0) removes [-2,2] x [-1,1] x [-2,2]
  const afterAxes = [
    ...splitBox3D(chamberA, [-2, 2], [-3, -1, 1, 3], []),
    ...splitBox3D(chamberB, [-2, 2], [-3, -1, 1, 3], []),
  ].filter(b => !boxContainsOrigin(b));

  // 2. Split by z = 0 (<Split><Plane NormVector="0; 0; 1"/></Split>)
  const afterZ = afterAxes.flatMap(b => splitBox3D(b, [], [], [0]));

  // 3. Load central 2x1x2 bridge [-2,2] x [-1,1] x [-2,2] with Colors[0..3] = -1, Yellow/White Z caps
  const bridge = [
    [-2, 2, null, null],
    [-1, 1, null, null],
    [-2, 2, PALETTE.nz, PALETTE.pz],
  ];

  // 4. Split ALL visible parts (both outer Domino chambers and central bridge) by x = 0
  const allBoxes = [...afterZ, bridge].flatMap(b => splitBox3D(b, [0], [], []));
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

  const baseA = [D, 2 * D, 0];
  const baseB = [-D, -2 * D, 0];
  const moves = [];
  const addHalfTurnPair = (axisIndex, layerIndex, axisNorm, base, minCoord, maxCoord, labelPrefix) => {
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
      radians: Math.PI,
      sign: 1,
      label: `${labelPrefix} +180°`,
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
      radians: -Math.PI,
      sign: -1,
      label: `${labelPrefix} −180°`,
    });
  };

  // Axis 0: Norm=(1,0,0), Base=(D,2D,0), Plane=D (world x = 2D), TurningAngles=(0, Pi)
  addHalfTurnPair(0, 1, [1, 0, 0], baseA, D, Infinity, 'A:X+');

  // Axis 1: Norm=(0,1,0), Base=(D,2D,0), Planes=(-D, D) (world y = D, 3D), TurningAngles=(0, Pi, Pi)
  addHalfTurnPair(1, 1, [0, 1, 0], baseA, -D, D, 'A:Ym');
  addHalfTurnPair(1, 2, [0, 1, 0], baseA, D, Infinity, 'A:Yo');

  // Axis 2: Norm=(1,0,0), Base=(-D,-2D,0), Plane=-D (world x = -2D), TurningAngles=(Pi, 0)
  addHalfTurnPair(2, 0, [1, 0, 0], baseB, -Infinity, -D, 'B:X−');

  // Axis 3: Norm=(0,1,0), Base=(-D,-2D,0), Planes=(-D, D) (world y = -3D, -D), TurningAngles=(Pi, Pi, 0)
  addHalfTurnPair(3, 0, [0, 1, 0], baseB, -Infinity, -D, 'B:Yo');
  addHalfTurnPair(3, 1, [0, 1, 0], baseB, -D, D, 'B:Ym');

  return finalizePuzzleModel({
    ...SOURCE_SPEC,
    solvedMode: 'coplanar-uniform',
    pieces,
    moves,
    defaultCamera: { yaw: -0.60, pitch: 0.58, zoom: 1.0 },
  });
}

export const defaultPuzzle = createSiameseDominoModel();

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
