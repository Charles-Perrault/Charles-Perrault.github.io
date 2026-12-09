// Shared 3D rigid-body polyhedral simulator engine and strict literal-XML guard
// for Cube Lab Gemini simulator shard 3/10 (k=2), Batch 2.
// Pure original code: NO solver, NO Script/Pascal/DSL execution or interpretation.

export const EPS = 1e-6;
export const STRADDLE_TOL = 1e-4;

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const hypot3 = a => Math.hypot(a[0], a[1], a[2]);
export function unit(a) {
  const len = hypot3(a);
  return len > 1e-12 ? [a[0] / len, a[1] / len, a[2] / len] : [0, 0, 1];
}

export const IDENTITY_MAT3 = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);

export function axisAngleMat3(axis, angle) {
  const [ux, uy, uz] = unit(axis);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return [
    ux * ux * t + c,      ux * uy * t - uz * s, ux * uz * t + uy * s,
    uy * ux * t + uz * s, uy * uy * t + c,      uy * uz * t - ux * s,
    uz * ux * t - uy * s, uz * uy * t + ux * s, uz * uz * t + c,
  ];
}

export function mat3Mul(A, B) {
  return [
    A[0] * B[0] + A[1] * B[3] + A[2] * B[6],
    A[0] * B[1] + A[1] * B[4] + A[2] * B[7],
    A[0] * B[2] + A[1] * B[5] + A[2] * B[8],
    A[3] * B[0] + A[4] * B[3] + A[5] * B[6],
    A[3] * B[1] + A[4] * B[4] + A[5] * B[7],
    A[3] * B[2] + A[4] * B[5] + A[5] * B[8],
    A[6] * B[0] + A[7] * B[3] + A[8] * B[6],
    A[6] * B[1] + A[7] * B[4] + A[8] * B[7],
    A[6] * B[2] + A[7] * B[5] + A[8] * B[8],
  ];
}

export function mat3Vec(M, v) {
  return [
    M[0] * v[0] + M[1] * v[1] + M[2] * v[2],
    M[3] * v[0] + M[4] * v[1] + M[5] * v[2],
    M[6] * v[0] + M[7] * v[1] + M[8] * v[2],
  ];
}

export function orthonormalizeMat3(M) {
  const r0 = unit([M[0], M[1], M[2]]);
  const raw1 = [M[3], M[4], M[5]];
  const r1 = unit(sub(raw1, scale(r0, dot(raw1, r0))));
  const r2 = cross(r0, r1);
  return [r0[0], r0[1], r0[2], r1[0], r1[1], r1[2], r2[0], r2[1], r2[2]];
}

export function applyPose(pose, pt) {
  return add(mat3Vec(pose.R, pt), pose.t);
}

export function applyPoseNormal(pose, n) {
  return mat3Vec(pose.R, n);
}

export function rotatePoseAroundAxis(pose, base, axisNorm, angle) {
  const Rturn = axisAngleMat3(axisNorm, angle);
  const R = orthonormalizeMat3(mat3Mul(Rturn, pose.R));
  const t = add(base, mat3Vec(Rturn, sub(pose.t, base)));
  return { R, t };
}

export function hexToRgbUnit(hex) {
  if (!hex) return null;
  const clean = String(hex).trim().replace(/^#/, '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) throw new RangeError(`Invalid 6-digit hex color: ${hex}`);
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

export function rgbUnitToHex(rgb) {
  if (!rgb) return null;
  return rgb.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function splitInterval1D(lo, hi, cLo, cHi, cuts) {
  const pts = [lo, ...cuts.filter(c => c > lo && c < hi), hi];
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    out.push([a, b, a === lo ? cLo : null, b === hi ? cHi : null]);
  }
  return out;
}

export function splitBox3D(box, xCuts, yCuts, zCuts) {
  const [bx, by, bz] = box;
  const out = [];
  for (const sx of splitInterval1D(bx[0], bx[1], bx[2], bx[3], xCuts)) {
    for (const sy of splitInterval1D(by[0], by[1], by[2], by[3], yCuts)) {
      for (const sz of splitInterval1D(bz[0], bz[1], bz[2], bz[3], zCuts)) {
        out.push([sx, sy, sz]);
      }
    }
  }
  return out;
}

export function boxContainsOrigin([bx, by, bz]) {
  return bx[0] <= 0 && bx[1] >= 0 && by[0] <= 0 && by[1] >= 0 && bz[0] <= 0 && bz[1] >= 0;
}

export function boxHasColor([bx, by, bz]) {
  return Boolean(bx[2] || bx[3] || by[2] || by[3] || bz[2] || bz[3]);
}

// Build an oriented 6-face rectangular box piece in local frame { origin, ex, ey, ez }
// spanning [x0, x1] along ex, [y0, y1] along ey, [z0, z1] along ez,
// with face colors { nx, px, ny, py, nz, pz } (6-digit hex strings or null for dark plastic).
export function createOrientedBoxPiece({
  id,
  origin = [0, 0, 0],
  ex = [1, 0, 0],
  ey = [0, 1, 0],
  ez = [0, 0, 1],
  bounds: [[x0, x1], [y0, y1], [z0, z1]],
  colors = {},
  station = 0,
}) {
  const pt = (x, y, z) => add(origin, add(scale(ex, x), add(scale(ey, y), scale(ez, z))));
  const v = [
    pt(x0, y0, z0), // 0: ---
    pt(x0, y0, z1), // 1: --+
    pt(x0, y1, z0), // 2: -+-
    pt(x0, y1, z1), // 3: -++
    pt(x1, y0, z0), // 4: +--
    pt(x1, y0, z1), // 5: +-+
    pt(x1, y1, z0), // 6: ++-
    pt(x1, y1, z1), // 7: +++
  ];
  const center = pt((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

  // CCW outward-pointing quads matching Figures/Cuboid.xml face convention:
  //   Colors[0] = -X (0;1;3;2), Colors[1] = +X (5;4;6;7),
  //   Colors[2] = -Y (1;0;4;5), Colors[3] = +Y (2;3;7;6),
  //   Colors[4] = -Z (0;2;6;4), Colors[5] = +Z (3;1;5;7)
  const rawFaces = [
    { indices: [0, 1, 3, 2], normal: scale(ex, -1), hex: colors.nx ?? null },
    { indices: [5, 4, 6, 7], normal: ex,            hex: colors.px ?? null },
    { indices: [1, 0, 4, 5], normal: scale(ey, -1), hex: colors.ny ?? null },
    { indices: [2, 3, 7, 6], normal: ey,            hex: colors.py ?? null },
    { indices: [0, 2, 6, 4], normal: scale(ez, -1), hex: colors.nz ?? null },
    { indices: [3, 1, 5, 7], normal: ez,            hex: colors.pz ?? null },
  ];

  const faces = rawFaces.map(f => {
    const points = f.indices.map(i => v[i]);
    const fc = [0, 1, 2].map(c => points.reduce((s, p) => s + p[c], 0) / 4);
    const inset = f.hex ? 0.93 : 0.985;
    const stickerPoints = points.map(p => [0, 1, 2].map(c => fc[c] + (p[c] - fc[c]) * inset));
    return {
      points,
      stickerPoints,
      center: fc,
      normal: unit(f.normal),
      hex: f.hex ? f.hex.toUpperCase() : null,
      color: hexToRgbUnit(f.hex),
    };
  });

  return {
    id,
    station,
    vertices: v,
    center,
    faces,
    hasColor: faces.some(f => f.color !== null),
  };
}

export function createHomeState(puzzle) {
  return {
    poses: puzzle.pieces.map(() => ({
      R: [...IDENTITY_MAT3],
      t: [0, 0, 0],
    })),
  };
}

export function cloneState(state) {
  return {
    poses: state.poses.map(p => ({ R: [...p.R], t: [...p.t] })),
  };
}

// Determine which pieces move for `move` (defined by `{ axisNorm, base, minCoord, maxCoord, radians }`).
// Returns `Boolean[]` mask if legal (zero straddling pieces across `minCoord` or `maxCoord`),
// or `null` if ANY rigid piece straddles `minCoord` or `maxCoord`.
export function movingPiecesForMove(puzzle, state, moveId) {
  const move = puzzle.moves[moveId];
  if (!move) return null;
  const { axisNorm, base, minCoord, maxCoord } = move;
  const mask = new Array(puzzle.pieces.length).fill(false);
  let movingColored = 0;

  for (let i = 0; i < puzzle.pieces.length; i++) {
    const piece = puzzle.pieces[i];
    const pose = state.poses[i];
    let lo = Infinity, hi = -Infinity;
    for (const v of piece.vertices) {
      const w = applyPose(pose, v);
      const d = dot(sub(w, base), axisNorm);
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
    const cd = dot(sub(applyPose(pose, piece.center), base), axisNorm);

    if (Number.isFinite(minCoord) && lo < minCoord - STRADDLE_TOL && hi > minCoord + STRADDLE_TOL) {
      return null;
    }
    if (Number.isFinite(maxCoord) && lo < maxCoord - STRADDLE_TOL && hi > maxCoord + STRADDLE_TOL) {
      return null;
    }

    if (cd >= minCoord && cd <= maxCoord && lo >= minCoord - STRADDLE_TOL && hi <= maxCoord + STRADDLE_TOL) {
      mask[i] = true;
      if (piece.hasColor) movingColored++;
    }
  }

  return movingColored > 0 ? mask : null;
}

export function isMoveLegal(puzzle, state, moveId) {
  return movingPiecesForMove(puzzle, state, moveId) !== null;
}

export function legalMoveIds(puzzle, state) {
  const ids = [];
  for (let id = 0; id < puzzle.moves.length; id++) {
    if (isMoveLegal(puzzle, state, id)) ids.push(id);
  }
  return ids;
}

export function applyMove(puzzle, state, moveId) {
  const mask = movingPiecesForMove(puzzle, state, moveId);
  if (!mask) return null;
  const move = puzzle.moves[moveId];
  return {
    poses: state.poses.map((pose, i) =>
      mask[i] ? rotatePoseAroundAxis(pose, move.base, move.axisNorm, move.radians) : { R: [...pose.R], t: [...pose.t] },
    ),
  };
}

export function maxVertexDeviation(puzzle, stateA, stateB) {
  let maxErr = 0;
  for (let i = 0; i < puzzle.pieces.length; i++) {
    for (const v of puzzle.pieces[i].vertices) {
      const d = hypot3(sub(applyPose(stateA.poses[i], v), applyPose(stateB.poses[i], v)));
      if (d > maxErr) maxErr = d;
    }
  }
  return maxErr;
}

// Solved checks matching pCubes <Procedures CheckSolved=...>:
// - 'coplanar-uniform': adjoining coplanar sticker slots on each chamber face plane share one uniform color (AdjoiningFacesHaveSameColors).
// - 'exact-stickers': every world sticker slot (center, normal) carries its exact solved hex color.
export function isSolvedState(puzzle, state, overrideMode = null) {
  const mode = overrideMode ?? puzzle.solvedMode ?? 'coplanar-uniform';
  const qScale = 400 / Math.max(0.05, puzzle.radius);
  const qVec = (p, s) => `${Math.round(p[0] * s)},${Math.round(p[1] * s)},${Math.round(p[2] * s)}`;

  if (mode === 'coplanar-uniform') {
    const planeColors = new Map();
    const expectedSlots = new Set(puzzle.homeStickerSlots);
    const seenSlots = new Set();

    for (let i = 0; i < puzzle.pieces.length; i++) {
      const pose = state.poses[i];
      for (const f of puzzle.pieces[i].faces) {
        if (!f.hex) continue;
        const wc = applyPose(pose, f.center);
        const wn = applyPoseNormal(pose, f.normal);
        const slotKey = `${qVec(wc, qScale)}|${qVec(wn, 200)}`;
        if (!expectedSlots.has(slotKey)) return false;
        seenSlots.add(slotKey);

        let stationId = 0;
        if (puzzle.stations) {
          let bestDist = Infinity;
          for (let k = 0; k < puzzle.stations.length; k++) {
            const d = hypot3(sub(wc, puzzle.stations[k].center));
            if (d < bestDist) { bestDist = d; stationId = k; }
          }
        }
        const planeDist = Math.round(dot(wc, wn) * qScale);
        const pKey = `${stationId}|${qVec(wn, 200)}|${planeDist}`;
        if (!planeColors.has(pKey)) planeColors.set(pKey, new Set());
        planeColors.get(pKey).add(f.hex);
        if (planeColors.get(pKey).size > 1) return false;
      }
    }
    return seenSlots.size === expectedSlots.size;
  }

  for (let i = 0; i < puzzle.pieces.length; i++) {
    const pose = state.poses[i];
    for (const f of puzzle.pieces[i].faces) {
      if (!f.hex) continue;
      const wc = applyPose(pose, f.center);
      const wn = applyPoseNormal(pose, f.normal);
      const slotKey = `${qVec(wc, qScale)}|${qVec(wn, 200)}`;
      if (puzzle.homeStickerMap.get(slotKey) !== f.hex) return false;
    }
  }
  return true;
}

export function finalizePuzzleModel(model) {
  let radius = 0.05;
  for (const p of model.pieces) {
    for (const v of p.vertices) {
      radius = Math.max(radius, hypot3(v));
    }
  }
  const qScale = 400 / radius;
  const qVec = (p, s) => `${Math.round(p[0] * s)},${Math.round(p[1] * s)},${Math.round(p[2] * s)}`;
  const homeStickerMap = new Map();
  const homeStickerSlots = [];
  let stickerCount = 0;

  for (const p of model.pieces) {
    for (const f of p.faces) {
      if (!f.hex) continue;
      stickerCount++;
      const slotKey = `${qVec(f.center, qScale)}|${qVec(f.normal, 200)}`;
      homeStickerMap.set(slotKey, f.hex);
      homeStickerSlots.push(slotKey);
    }
  }

  return Object.freeze({
    ...model,
    radius,
    stickerCount,
    homeStickerMap,
    homeStickerSlots,
  });
}

export function scrambleMoveIds(puzzle, state, count = 20, rng = Math.random) {
  const out = [];
  let cur = cloneState(state);
  let lastAxisLayer = '';
  for (let step = 0; step < count; step++) {
    const legal = legalMoveIds(puzzle, cur);
    if (!legal.length) break;
    // Avoid immediate cancellation or redundant same-slice half-turn repeat when other slices exist
    const nonRedundant = legal.filter(id => {
      const m = puzzle.moves[id];
      return `${m.axisIndex}:${m.layerIndex}` !== lastAxisLayer;
    });
    const pool = nonRedundant.length > 0 ? nonRedundant : legal;
    const id = pool[Math.floor(rng() * pool.length)];
    const nxt = applyMove(puzzle, cur, id);
    if (!nxt) break;
    out.push(id);
    const chosen = puzzle.moves[id];
    lastAxisLayer = `${chosen.axisIndex}:${chosen.layerIndex}`;
    cur = nxt;
  }
  return out;
}

export function serializeState(state) {
  return JSON.stringify({
    v: 1,
    poses: state.poses.map(p => ({
      R: p.R.map(x => Number(x.toFixed(9))),
      t: p.t.map(x => Number(x.toFixed(9))),
    })),
  });
}

export function deserializeState(puzzle, rawJson) {
  const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  if (!parsed || !Array.isArray(parsed.poses) || parsed.poses.length !== puzzle.pieces.length) {
    throw new RangeError(`Expected ${puzzle.pieces.length} piece poses in state JSON.`);
  }
  return {
    poses: parsed.poses.map(p => {
      if (!Array.isArray(p.R) || p.R.length !== 9 || !Array.isArray(p.t) || p.t.length !== 3) {
        throw new RangeError('Invalid pose entry in state JSON.');
      }
      const R = orthonormalizeMat3(p.R.map(Number));
      const t = p.t.map(Number);
      if (R.some(Number.isNaN) || t.some(Number.isNaN)) throw new RangeError('NaN in state JSON.');
      return { R, t };
    }),
  };
}
