import { Octahedron, faces as ftoFaces, step as ftoStep, scrambleMoves, layerAt } from '/cube-lab/fto/puzzle.mjs';
import { vAdd, vCross, vDot, vNorm, vScale, vSub, hexToRgb } from '../math3d.mjs';

const BODY_COLOR = [0.09, 0.1, 0.12];
const PALETTE = ftoFaces.map((f) => hexToRgb(f.color));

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

function buildFtoStickers(size) {
  const stickers = [];
  const lift = 0.01;
  for (let face = 0; face < 8; face++) {
    const { signs, normal } = ftoFaces[face];
    const v0 = [signs[0], 0, 0];
    const v1 = [0, signs[1], 0];
    const v2 = [0, 0, signs[2]];
    const bary = (a, b, c) => [
      v0[0] * a + v1[0] * b + v2[0] * c,
      v0[1] * a + v1[1] * b + v2[1] * c,
      v0[2] * a + v1[2] * b + v2[2] * c,
    ];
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
            tri = [bary(a0, b0, 1 - a0 - b0), bary(a1, b1, 1 - a1 - b1), bary(a2, b2, 1 - a2 - b2)];
          } else {
            const a0 = (col + 1) / size, b0 = row / size;
            const a1 = (col + 1) / size, b1 = (row + 1) / size;
            const a2 = col / size, b2 = (row + 1) / size;
            tri = [bary(a0, b0, 1 - a0 - b0), bary(a1, b1, 1 - a1 - b1), bary(a2, b2, 1 - a2 - b2)];
          }
          tri = orientTri(tri, normal);
          const center = [
            (tri[0][0] + tri[1][0] + tri[2][0]) / 3,
            (tri[0][1] + tri[1][1] + tri[2][1]) / 3,
            (tri[0][2] + tri[1][2] + tri[2][2]) / 3,
          ];
          const bodyPoly = insetTri(tri, 0.96);
          const stickerPoly = insetTri(tri, 0.84).map((p) => vAdd(p, vScale(normal, lift)));
          const layersByAxis = Array.from({ length: 8 }, (_, ax) => layerAt(size, ax, center));
          stickers[id] = { id, face, normal, center, bodyPoly, stickerPoly, layersByAxis };
        }
      }
    }
  }
  return stickers;
}

export function createFtoAdapter(size = 3) {
  const puzzle = new Octahedron(size);
  const stickers = buildFtoStickers(size);
  let moveCount = 0;

  return {
    id: `fto-${size}`,
    title: 'Face-Turning Octahedron (FTO)',
    family: 'Octahedral',
    engineName: 'fto/puzzle.mjs',
    solverSupported: true,
    solverContract: 'Genuine Cube Lab state-only FTO solver (fto/short-solve.mjs)',
    scopeMode: 'core-octahedral',
    radius: 1.0,
    isSolved: () => puzzle.solved,
    getMoveCount: () => moveCount,
    getAvailableMoves() {
      const list = [];
      for (let ax = 0; ax < 8; ax++) {
        for (const direction of [1, -1]) {
          list.push({ label: `${ftoFaces[ax].name}${direction < 0 ? "'" : ''}`, move: { axis: ax, layer: 1, direction } });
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
      const label = ftoFaces[move.axis]?.name ?? `F${move.axis}`;
      return `${label}${move.direction < 0 ? "'" : ''}`;
    },
    getDefaultDemoMove() {
      return { axis: 0, layer: 1, direction: 1 };
    },
    scramble(count = 18) {
      return [...scrambleMoves(size, Math.random, true, count)];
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
      for (let ax = 0; ax < 8; ax++) {
        if (st.layersByAxis[ax] > puzzle.depth) continue;
        const d = vDot(rotDir, ftoFaces[ax].normal);
        if (Math.abs(d) > bestAbs) {
          bestAbs = Math.abs(d);
          bestAxis = ax;
          bestSign = d >= 0 ? -1 : 1;
        }
      }
      if (bestAxis < 0 || bestAbs < 0.25) return null;
      return { axis: bestAxis, layer: st.layersByAxis[bestAxis], direction: bestSign };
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
          axis: ftoFaces[activeAxis].normal,
          base: [0, 0, 0],
          angle: -activeTurn.move.direction * ftoStep * activeTurn.progress,
        };
      }
      return { faces, activeTurnRotation, scaleToUnit: 1.0 };
    },
    async solve() {
      if (puzzle.solved) return { moves: [], backend: 'already-solved' };
      const snap = puzzle.state.slice();
      const verifyPlan = (plan) => {
        if (!Array.isArray(plan)) return null;
        const check = new Octahedron(size);
        check.state.set(snap);
        try {
          for (const m of plan) check.turn(m.axis, m.layer, m.direction);
        } catch { return null; }
        return check.solved ? plan : null;
      };
      const [{ shortSolution }, { plannedSolution, simplifyMoves }, { constructiveSolution }] = await Promise.all([
        import('/cube-lab/fto/short-solve.mjs'),
        import('/cube-lab/fto/commutator-planner.mjs'),
        import('/cube-lab/fto/constructive-solver.mjs'),
      ]);
      let moves = verifyPlan(shortSolution(size, snap));
      let backend = 'fto/short-solve.mjs';
      if (!moves) {
        try {
          moves = verifyPlan(plannedSolution(size, snap));
          backend = 'fto/commutator-planner.mjs';
        } catch {}
      }
      if (!moves) {
        const raw = constructiveSolution(size, snap);
        moves = verifyPlan(raw && simplifyMoves(raw)) || verifyPlan(raw);
        backend = 'fto/constructive-solver.mjs';
      }
      if (!moves) throw new Error('FTO state-only solver failed clean-state verification.');
      return { moves, backend };
    },
  };
}
