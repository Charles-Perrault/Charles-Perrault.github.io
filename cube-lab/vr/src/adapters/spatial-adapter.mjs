import { spatialPuzzle, inTurn } from '/cube-lab/more-puzzles/model.mjs';
import { solveSkewb } from '/cube-lab/more-puzzles/skewb-solver.mjs';
import { solveRedi } from '/cube-lab/more-puzzles/redi-solver.mjs';
import { vAdd, vCross, vDot, vNorm, vScale, vSub, hexToRgb } from '../math3d.mjs';

const DEFAULT_PALETTE = [
  hexToRgb('#e8cb3d'), // U Yellow
  hexToRgb('#f5f3ea'), // D White
  hexToRgb('#d83b42'), // R Red
  hexToRgb('#ef7d2d'), // L Orange
  hexToRgb('#2e9d5b'), // F Green
  hexToRgb('#3172d4'), // B Blue
];
const BODY_COLOR = [0.09, 0.1, 0.12];

function insetPoly(poly, center, factor) {
  return poly.map((p) => [
    center[0] + (p[0] - center[0]) * factor,
    center[1] + (p[1] - center[1]) * factor,
    center[2] + (p[2] - center[2]) * factor,
  ]);
}

function orientPoly(poly, normal) {
  if (poly.length < 3) return poly;
  const e1 = vSub(poly[1], poly[0]);
  const e2 = vSub(poly[2], poly[0]);
  return vDot(vCross(e1, e2), normal) < 0 ? [...poly].reverse() : poly;
}

function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c * 0.5;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [r + m, g + m, b + m];
}

export function createSpatialAdapter(kind = 'skewb', n = kind === 'skewb' ? 2 : 3, opts = {}) {
  const puzzle = spatialPuzzle(kind, n);
  const basePalette = puzzle.palette
    ? puzzle.palette.map((c) => hexToRgb(c))
    : DEFAULT_PALETTE;
  const colorAt = (idx) => basePalette[idx] || hslToRgb((idx * 137.508) % 360, 0.62, 0.54);
  const lift = 0.008;
  let moveCount = 0;

  const stickers = puzzle.stickers.map((tile, id) => {
    const poly = orientPoly(tile.polygon, tile.normal);
    const bodyPoly = insetPoly(poly, tile.center, 0.96);
    const stickerPoly = insetPoly(poly, tile.center, 0.85).map((p) => vAdd(p, vScale(tile.normal, lift)));
    return { id, face: tile.face, normal: tile.normal, center: tile.center, bodyPoly, stickerPoly };
  });

  const isSkewb2 = kind === 'skewb' && n === 2;
  const isRedi3 = kind === 'redi' && n === 3;
  const solverSupported = isSkewb2 || isRedi3;
  const id = opts.id || (kind === 'skewb' ? (n === 2 ? 'skewb' : `skewb-order-${n}`) : kind === 'redi' ? 'redi-cube' : kind);
  const title = opts.title || (isSkewb2 ? 'Skewb' : isRedi3 ? 'Redi Cube' : `${kind} (${n})`);
  const family = opts.family || 'Core · Corner-Turning';

  return {
    id,
    title,
    family,
    engineName: 'more-puzzles/model.mjs',
    solverSupported,
    solverContract: isSkewb2
      ? 'Genuine Cube Lab state-only Skewb solver (more-puzzles/skewb-solver.mjs)'
      : isRedi3
        ? 'Genuine Cube Lab state-only Redi solver (more-puzzles/redi-solver.mjs)'
        : 'Simulator only — no verified solver (honest status, zero fake solvers)',
    scopeMode: solverSupported ? 'core-spatial' : 'legacy-spatial-sim',
    radius: 1.0,
    isSolved: () => puzzle.state.every((color, i) => color === puzzle.home[i]),
    getMoveCount: () => moveCount,
    getAvailableMoves() {
      const list = [];
      for (const turn of puzzle.moves) {
        for (const direction of [1, -1]) {
          list.push({ label: `${turn.name}${direction < 0 ? "'" : ''}`, move: { turn, direction } });
        }
      }
      return list;
    },
    reset() {
      puzzle.state.set(puzzle.home);
      moveCount = 0;
    },
    applyMove(move) {
      puzzle.turn(move.turn, move.direction);
      moveCount++;
    },
    invertMove(move) {
      return { turn: move.turn, direction: -move.direction };
    },
    formatMove(move) {
      const name = move.turn?.name ?? 'Turn';
      return `${name}${move.direction < 0 ? "'" : ''}`;
    },
    getDefaultDemoMove() {
      return { turn: puzzle.moves[0], direction: 1 };
    },
    scramble(count = isSkewb2 ? 14 : 18) {
      const moves = [];
      let lastIdx = -1;
      for (let i = 0; i < count; i++) {
        let idx = Math.floor(Math.random() * puzzle.moves.length);
        if (idx === lastIdx && puzzle.moves.length > 1) idx = (idx + 1) % puzzle.moves.length;
        lastIdx = idx;
        moves.push({ turn: puzzle.moves[idx], direction: Math.random() < 0.5 ? 1 : -1 });
      }
      return moves;
    },
    matchDrag(stickerId, _hitPos, hitNormal, dragDir) {
      const st = stickers[stickerId];
      if (!st) return null;
      const n = vNorm(hitNormal || st.normal);
      const tangent = vNorm(vSub(dragDir, vScale(n, vDot(dragDir, n))));
      if (Math.hypot(...tangent) < 1e-4) return null;
      const rotDir = vCross(n, tangent);
      let bestMove = null;
      let bestAbs = 0;
      let bestDir = 1;
      for (const mv of puzzle.moves) {
        if (!inTurn(st.center, mv)) continue;
        const d = vDot(rotDir, mv.normal);
        if (Math.abs(d) > bestAbs) {
          bestAbs = Math.abs(d);
          bestMove = mv;
          bestDir = d >= 0 ? 1 : -1;
        }
      }
      if (!bestMove || bestAbs < 0.25) return null;
      return { turn: bestMove, direction: bestDir };
    },
    getRenderData(activeTurn) {
      const faces = [];
      const hasActive = Boolean(activeTurn);
      const mv = hasActive ? activeTurn.move.turn : null;

      for (const st of stickers) {
        const inActive = hasActive && inTurn(st.center, mv);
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
          color: colorAt(puzzle.state[st.id]),
          isSticker: true,
          stickerId: st.id,
          inActiveTurn: inActive,
        });
      }

      let activeTurnRotation = null;
      if (hasActive && mv) {
        const stepAngle = (2 * Math.PI) / mv.order;
        activeTurnRotation = {
          axis: mv.normal,
          base: [0, 0, 0],
          angle: activeTurn.move.direction * stepAngle * activeTurn.progress,
        };
      }
      return { faces, activeTurnRotation, scaleToUnit: 1.0 };
    },
    async solve() {
      if (!solverSupported) {
        throw new Error(`Solver unsupported for simulator-only route '${id}'.`);
      }
      if (puzzle.state.every((c, i) => c === puzzle.home[i])) {
        return { moves: [], backend: 'already-solved' };
      }
      const moves = isSkewb2
        ? solveSkewb(puzzle, puzzle.state.slice())
        : solveRedi(puzzle, puzzle.state.slice());
      const saved = puzzle.state.slice();
      for (const m of moves) puzzle.turn(m.turn, m.direction);
      const ok = puzzle.state.every((c, i) => c === puzzle.home[i]);
      puzzle.state.set(saved);
      if (!ok) throw new Error(`${kind} solver output failed verification.`);
      return { moves, backend: isSkewb2 ? 'more-puzzles/skewb-solver.mjs' : 'more-puzzles/redi-solver.mjs' };
    },
  };
}
