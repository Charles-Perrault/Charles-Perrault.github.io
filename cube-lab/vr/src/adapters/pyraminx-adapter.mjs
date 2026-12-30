import { Pyraminx, faces as pyraFaces, vertices as pyraVertices, step as pyraStep, scrambleMoves, layerAt } from '/cube-lab/pyraminx/puzzle.mjs';
import { vAdd, vCross, vDot, vNorm, vScale, vSub, hexToRgb } from '../math3d.mjs';

const BODY_COLOR = [0.09, 0.1, 0.12];
const PALETTE = pyraFaces.map((f) => hexToRgb(f.color));

function baryPoint(v0, v1, v2, a, b, c) {
  return [
    v0[0] * a + v1[0] * b + v2[0] * c,
    v0[1] * a + v1[1] * b + v2[1] * c,
    v0[2] * a + v1[2] * b + v2[2] * c,
  ];
}

function insetTri(tri, factor) {
  const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
  const cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
  const cz = (tri[0][2] + tri[1][2] + tri[2][2]) / 3;
  return tri.map((p) => [
    cx + (p[0] - cx) * factor,
    cy + (p[1] - cy) * factor,
    cz + (p[2] - cz) * factor,
  ]);
}

function orientTri(tri, normal) {
  const e1 = vSub(tri[1], tri[0]);
  const e2 = vSub(tri[2], tri[0]);
  return vDot(vCross(e1, e2), normal) < 0 ? [tri[0], tri[2], tri[1]] : tri;
}

function buildPyraminxStickers(size) {
  const stickers = [];
  const lift = 0.012;
  for (let face = 0; face < 4; face++) {
    const { corners, normal } = pyraFaces[face];
    const v0 = pyraVertices[corners[0]];
    const v1 = pyraVertices[corners[1]];
    const v2 = pyraVertices[corners[2]];
    for (let row = 0; row < size; row++) {
      for (let parity = 0; parity < 2; parity++) {
        const maxCol = size - row - parity - 1;
        for (let col = 0; col <= maxCol; col++) {
          const id = face * (size * size) + row * (2 * size - row) + 2 * col + parity;
          let tri;
          if (parity === 0) {
            const a0 = col / size, b0 = row / size;
            const a1 = (col + 1) / size, b1 = row / size;
            const a2 = col / size, b2 = (row + 1) / size;
            tri = [
              baryPoint(v0, v1, v2, a0, b0, 1 - a0 - b0),
              baryPoint(v0, v1, v2, a1, b1, 1 - a1 - b1),
              baryPoint(v0, v1, v2, a2, b2, 1 - a2 - b2),
            ];
          } else {
            const a0 = (col + 1) / size, b0 = row / size;
            const a1 = (col + 1) / size, b1 = (row + 1) / size;
            const a2 = col / size, b2 = (row + 1) / size;
            tri = [
              baryPoint(v0, v1, v2, a0, b0, 1 - a0 - b0),
              baryPoint(v0, v1, v2, a1, b1, 1 - a1 - b1),
              baryPoint(v0, v1, v2, a2, b2, 1 - a2 - b2),
            ];
          }
          tri = orientTri(tri, normal);
          const center = [
            (tri[0][0] + tri[1][0] + tri[2][0]) / 3,
            (tri[0][1] + tri[1][1] + tri[2][1]) / 3,
            (tri[0][2] + tri[1][2] + tri[2][2]) / 3,
          ];
          const bodyPoly = insetTri(tri, 0.96);
          const stickerPoly = insetTri(tri, 0.84).map((p) => vAdd(p, vScale(normal, lift)));
          const layersByAxis = [0, 1, 2, 3].map((ax) => layerAt(size, ax, center));
          stickers[id] = { id, face, normal, center, bodyPoly, stickerPoly, layersByAxis };
        }
      }
    }
  }
  return stickers;
}

export function createPyraminxAdapter(size = 3) {
  const puzzle = new Pyraminx(size);
  const stickers = buildPyraminxStickers(size);
  let moveCount = 0;
  const maxRadius = Math.hypot(...pyraVertices[0]);

  return {
    id: `pyraminx-${size}`,
    title: size === 3 ? 'Pyraminx' : `Pyraminx (${size}×${size})`,
    family: 'Tetrahedral',
    engineName: 'pyraminx/puzzle.mjs',
    solverSupported: true,
    solverContract: 'Genuine Cube Lab state-only Pyraminx solver (pyraminx/solver.mjs)',
    scopeMode: 'core-tetrahedral',
    radius: maxRadius,
    isSolved: () => puzzle.solved,
    getMoveCount: () => moveCount,
    getAvailableMoves() {
      const list = [];
      for (let ax = 0; ax < 4; ax++) {
        for (let layer = 1; layer < size; layer++) {
          for (const direction of [1, -1]) {
            const label = `${pyraFaces[ax].name}·L${layer}${direction < 0 ? "'" : ''}`;
            list.push({ label, move: { axis: ax, layer, direction } });
          }
        }
      }
      return list;
    },
    reset() {
      puzzle.reset();
      moveCount = 0;
    },
    applyMove(move) {
      puzzle.turn(move.axis, move.layer, move.direction);
      moveCount++;
    },
    invertMove(move) {
      return { ...move, direction: -move.direction };
    },
    formatMove(move) {
      const label = pyraFaces[move.axis]?.name ?? `A${move.axis}`;
      return `${label}·L${move.layer}${move.direction < 0 ? "'" : ''}`;
    },
    getDefaultDemoMove() {
      return { axis: 0, layer: 2, direction: 1 };
    },
    scramble(count = 16) {
      return [...scrambleMoves(size, Math.random, count)];
    },
    matchDrag(stickerId, _hitPos, hitNormal, dragDir) {
      const st = stickers[stickerId];
      if (!st) return null;
      const n = vNorm(hitNormal || st.normal);
      const tangent = vNorm(vSub(dragDir, vScale(n, vDot(dragDir, n))));
      if (Math.hypot(...tangent) < 1e-4) return null;
      const rotDir = vCross(n, tangent);
      let bestAxis = -1;
      let bestAbs = 0;
      let bestSign = 1;
      for (let ax = 0; ax < 4; ax++) {
        if (ax === st.face) continue;
        const d = vDot(rotDir, pyraFaces[ax].axis);
        if (Math.abs(d) > bestAbs) {
          bestAbs = Math.abs(d);
          bestAxis = ax;
          bestSign = d >= 0 ? -1 : 1;
        }
      }
      if (bestAxis < 0 || bestAbs < 0.3) return null;
      const layer = Math.min(size - 1, Math.max(1, st.layersByAxis[bestAxis]));
      return { axis: bestAxis, layer, direction: bestSign };
    },
    getRenderData(activeTurn) {
      const faces = [];
      const hasActive = Boolean(activeTurn);
      const activeAxis = hasActive ? activeTurn.move.axis : -1;
      const activeLayer = hasActive ? activeTurn.move.layer : -1;

      for (const st of stickers) {
        const inActive = hasActive && st.layersByAxis[activeAxis] === activeLayer;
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
          color: PALETTE[puzzle.state[st.id]] || PALETTE[0],
          isSticker: true,
          stickerId: st.id,
          inActiveTurn: inActive,
        });
      }

      let activeTurnRotation = null;
      if (hasActive) {
        activeTurnRotation = {
          axis: pyraFaces[activeAxis].axis,
          base: [0, 0, 0],
          angle: -activeTurn.move.direction * pyraStep * activeTurn.progress,
        };
      }
      return { faces, activeTurnRotation, scaleToUnit: 1 / maxRadius };
    },
    async solve() {
      if (puzzle.solved) return { moves: [], backend: 'already-solved' };
      const { solve: solvePyraminx } = await import('/cube-lab/pyraminx/solver.mjs');
      const collected = [];
      solvePyraminx(size, puzzle.state.slice(), (batch) => {
        if (Array.isArray(batch)) collected.push(...batch);
      });
      const check = new Pyraminx(size);
      check.state.set(puzzle.state);
      for (const m of collected) check.turn(m.axis, m.layer, m.direction);
      if (!check.solved) throw new Error('Pyraminx solver output failed clean-state verification.');
      return { moves: collected, backend: 'pyraminx/solver.mjs' };
    },
  };
}
