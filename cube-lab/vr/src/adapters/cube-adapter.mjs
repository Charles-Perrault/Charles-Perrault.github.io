import { Cube, faceCoordinates } from '/cube-lab/cube.mjs';
import { vAdd, vCross, vDot, vNorm, vScale, hexToRgb } from '../math3d.mjs';

// Standard Cube Lab palette: 0=White, 1=Red, 2=Green, 3=Yellow, 4=Orange, 5=Blue
const CUBE_PALETTE = [
  hexToRgb('#f5f3ea'), // 0 White
  hexToRgb('#d83b42'), // 1 Red
  hexToRgb('#2e9d5b'), // 2 Green
  hexToRgb('#e8cb3d'), // 3 Yellow
  hexToRgb('#ef7d2d'), // 4 Orange
  hexToRgb('#3172d4'), // 5 Blue
];
const BODY_COLOR = [0.09, 0.1, 0.12];
const AXIS_VECS = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
const FACE_NAMES = ['U', 'R', 'F', 'D', 'L', 'B'];

function buildStickerGeometry(size) {
  const stickers = [];
  const step = 2 / size;
  const inset = step * 0.08;
  const bodyInset = step * 0.025;
  const half = 1.0;
  const lift = 0.008;
  const bodyDepth = 0.001;

  let id = 0;
  for (let face = 0; face < 6; face++) {
    const { normal, row: rowDir, col: colDir } = faceCoordinates[face];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const u0 = -1 + c * step;
        const u1 = u0 + step;
        const v0 = -1 + r * step;
        const v1 = v0 + step;
        const uc = (u0 + u1) * 0.5;
        const vc = (v0 + v1) * 0.5;

        const makeQuad = (a0, a1, b0, b1, nOff) => {
          const pts = [
            [a0, b0],
            [a1, b0],
            [a1, b1],
            [a0, b1],
          ].map(([u, v]) => [
            normal[0] * (half + nOff) + colDir[0] * u + rowDir[0] * v,
            normal[1] * (half + nOff) + colDir[1] * u + rowDir[1] * v,
            normal[2] * (half + nOff) + colDir[2] * u + rowDir[2] * v,
          ]);
          // Ensure CCW winding facing +normal
          const e1 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]];
          const e2 = [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]];
          if (vDot(vCross(e1, e2), normal) < 0) pts.reverse();
          return pts;
        };

        const center = [
          normal[0] * half + colDir[0] * uc + rowDir[0] * vc,
          normal[1] * half + colDir[1] * uc + rowDir[1] * vc,
          normal[2] * half + colDir[2] * uc + rowDir[2] * vc,
        ];
        // Cubie layer indices along x, y, z in [0..size-1]
        const layers = [0, 1, 2].map((ax) => {
          const coord = center[ax];
          return Math.max(0, Math.min(size - 1, Math.floor(((coord + 1) * 0.5) * size)));
        });

        stickers.push({
          id: id++,
          face,
          row: r,
          col: c,
          normal,
          center,
          layers,
          stickerPoly: makeQuad(u0 + inset, u1 - inset, v0 + inset, v1 - inset, lift),
          bodyPoly: makeQuad(u0 + bodyInset, u1 - bodyInset, v0 + bodyInset, v1 - bodyInset, bodyDepth),
        });
      }
    }
  }
  return stickers;
}

export function createCubeAdapter(size = 3) {
  const cube = new Cube(size);
  const stickers = buildStickerGeometry(size);
  let moveCount = 0;

  const solverContract =
    size <= 3
      ? `Genuine Cube Lab state-only solver (${size === 2 ? 'optimal 2x2' : '3x3 Kociemba/search'} via small-cube-solver.mjs)`
      : 'Genuine Cube Lab state-only 4x4 solver (four-solver.mjs)';

  return {
    id: `cube-${size}x${size}`,
    title: `${size}×${size}×${size} Cube`,
    family: 'Cubic (NxNxN)',
    engineName: 'cube.mjs',
    solverSupported: true,
    solverContract,
    scopeMode: 'core-cubic',
    radius: Math.sqrt(3),
    isSolved: () => cube.isSolved(),
    getMoveCount: () => moveCount,
    getAvailableMoves() {
      const list = [];
      const names = [['L', 'R'], ['D', 'U'], ['B', 'F']];
      for (let ax = 0; ax < 3; ax++) {
        for (const layer of [0, size - 1]) {
          const base = names[ax][layer === 0 ? 0 : 1];
          for (const turns of [1, -1, 2]) {
            const suffix = turns === 2 ? '2' : (layer === 0 ? (turns > 0 ? "'" : '') : (turns < 0 ? "'" : ''));
            list.push({ label: `${base}${suffix}`, move: { axis: ax, layer, endLayer: layer, turns } });
          }
        }
      }
      return list;
    },
    reset() {
      cube.reset();
      moveCount = 0;
    },
    applyMove(move) {
      cube.apply(move);
      moveCount++;
    },
    invertMove(move) {
      return { ...move, turns: move.turns === 2 ? 2 : -move.turns };
    },
    formatMove(move) {
      const ax = move.axis;
      const layer = move.layer;
      const endLayer = move.endLayer ?? layer;
      const suffix = move.turns === 2 ? '2' : move.turns < 0 ? "'" : '';
      if (layer === 0 && endLayer === 0) {
        const map = ['L', 'D', 'B'];
        return `${map[ax]}${move.turns === 2 ? '2' : move.turns > 0 ? "'" : ''}`;
      }
      if (layer === size - 1 && endLayer === size - 1) {
        const map = ['R', 'U', 'F'];
        return `${map[ax]}${suffix}`;
      }
      return `${['X', 'Y', 'Z'][ax]}[${layer}..${endLayer}]${suffix}`;
    },
    getDefaultDemoMove() {
      return { axis: 0, layer: size - 1, endLayer: size - 1, turns: 1 };
    },
    scramble(count = size <= 2 ? 11 : size === 3 ? 18 : 24) {
      const moves = [];
      let lastAxis = -1;
      for (let i = 0; i < count; i++) {
        let axis = Math.floor(Math.random() * 3);
        if (axis === lastAxis) axis = (axis + 1 + Math.floor(Math.random() * 2)) % 3;
        lastAxis = axis;
        const layer = Math.floor(Math.random() * size);
        const turns = [1, -1, 2][Math.floor(Math.random() * 3)];
        moves.push({ axis, layer, endLayer: layer, turns });
      }
      return moves;
    },
    matchDrag(stickerId, _hitPos, hitNormal, dragDir) {
      const st = stickers[stickerId];
      if (!st) return null;
      const n = vNorm(hitNormal || st.normal);
      const tangent = vNorm([
        dragDir[0] - n[0] * vDot(dragDir, n),
        dragDir[1] - n[1] * vDot(dragDir, n),
        dragDir[2] - n[2] * vDot(dragDir, n),
      ]);
      if (Math.hypot(...tangent) < 1e-4) return null;
      // Rotation axis is perpendicular to both hitNormal and tangent: axis ~ normal x tangent
      const rotDir = vCross(n, tangent);
      let bestAxis = -1;
      let bestAbs = 0;
      let bestSign = 1;
      for (let ax = 0; ax < 3; ax++) {
        const d = vDot(rotDir, AXIS_VECS[ax]);
        if (Math.abs(d) > bestAbs) {
          bestAbs = Math.abs(d);
          bestAxis = ax;
          bestSign = d >= 0 ? 1 : -1;
        }
      }
      if (bestAxis < 0 || bestAbs < 0.35) return null;
      const layer = st.layers[bestAxis];
      return { axis: bestAxis, layer, endLayer: layer, turns: bestSign };
    },
    getRenderData(activeTurn) {
      const faces = [];
      const hasActive = Boolean(activeTurn);
      const activeAxis = hasActive ? activeTurn.move.axis : -1;
      const activeLow = hasActive ? activeTurn.move.layer : -1;
      const activeHigh = hasActive ? (activeTurn.move.endLayer ?? activeTurn.move.layer) : -1;

      for (const st of stickers) {
        const colorIdx = cube.stickerAt(st.face, st.row, st.col);
        const inActive = hasActive && st.layers[activeAxis] >= activeLow && st.layers[activeAxis] <= activeHigh;
        faces.push({
          polygon: st.bodyPoly,
          normal: st.normal,
          color: BODY_COLOR,
          isSticker: false,
          stickerId: st.id,
          inActiveTurn: inActive,
        });
        faces.push({
          polygon: st.stickerPoly,
          normal: st.normal,
          color: CUBE_PALETTE[colorIdx] || CUBE_PALETTE[0],
          isSticker: true,
          stickerId: st.id,
          inActiveTurn: inActive,
        });
      }

      let activeTurnRotation = null;
      if (hasActive) {
        const turns = activeTurn.move.turns;
        const totalAngle = turns * (Math.PI * 0.5);
        activeTurnRotation = {
          axis: AXIS_VECS[activeAxis],
          base: [0, 0, 0],
          angle: totalAngle * activeTurn.progress,
        };
      }
      return { faces, activeTurnRotation, scaleToUnit: 1 / Math.sqrt(3) };
    },
    async solve() {
      if (cube.isSolved()) return { moves: [], backend: 'already-solved' };
      const snapshot = cube.clone();
      let moves;
      let backend;
      if (size <= 3) {
        const { solveSmallCube } = await import('/cube-lab/small-cube-solver.mjs');
        moves = await solveSmallCube(snapshot, () => {});
        backend = size === 2 ? 'small-cube-solver (2x2 optimal)' : 'small-cube-solver (3x3)';
      } else {
        const { solveFour } = await import('/cube-lab/four-solver.mjs');
        moves = await solveFour(snapshot, () => {}, { thorough: false });
        backend = 'four-solver (4x4)';
      }
      // Verify solution on a clean clone before returning
      const check = cube.clone();
      for (const m of moves) check.apply(m);
      if (!check.isSolved()) {
        throw new Error('Cube solver returned moves that did not verify on clean clone.');
      }
      return { moves, backend };
    },
  };
}
