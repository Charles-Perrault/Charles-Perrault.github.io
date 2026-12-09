// Reusable 3D Rigid-Piece Polyhedral Cut-Plane Simulator Engine (Batch 04)
// Namespace: cube-lab/gemini-sim-shard-08-batch-04 (Shard 8/10, zero-based k=7).
// Supports exact contiguous-unblocked-slab mechanics across parallel cut planes (needed for
// asymmetric fused/bandaged models like #4470 Octahedron 3x3x5 as well as rotary-gate #4542
// Bermuda Tetrahedral 2) and closed-form SO(3) whole-puzzle rotation-invariant solved semantics.
// Strictly simulator-only (no solver).

import {
  IDENTITY_MAT3,
  applyMat3,
  mat3MaxDiff,
  mulMat3,
  normalizeHexColor,
  orthonormalizeMat3,
  signedTurnMat3,
  vecAdd,
  vecCross,
  vecDist,
  vecDot,
  vecLen,
  vecScale,
  vecSub,
  vecUnit,
} from './geometry.mjs';

export const BLOCK_TOL = 2.5e-4;
const SOLVED_POS_TOL = 1e-4;
const SOLVED_NORM_COS = 0.9995;

export function buildRigidPiece(id, part) {
  const stickers = [];
  const faces = [];
  for (const f of part.faces) {
    const color = f.isSticker ? normalizeHexColor(f.color) : null;
    const entry = {
      points: f.points,
      normal: f.normal,
      centroid: f.centroid,
      area: f.area,
      color,
      isSticker: Boolean(color),
    };
    faces.push(entry);
    if (entry.isSticker) stickers.push(entry);
  }
  let center = [0, 0, 0];
  for (const v of part.vertices) center = vecAdd(center, v);
  center = vecScale(center, 1 / part.vertices.length);
  return { id, faces, stickers, vertices: part.vertices, center };
}

export function normalizeAxisSpec(rawAxis, index) {
  const normal = vecUnit(rawAxis.normal);
  const sortedPlanes = [...(rawAxis.planeDistances ?? [])].map(Number).sort((a, b) => a - b);
  const planeDistances = [];
  for (const d of sortedPlanes) {
    if (!Number.isFinite(d)) throw new Error(`Non-finite plane distance on axis ${index}.`);
    if (!planeDistances.length || Math.abs(d - planeDistances[planeDistances.length - 1]) > 1e-7) {
      planeDistances.push(d);
    }
  }

  const layerCount = planeDistances.length + 1;
  const fixedLayers = new Set((rawAxis.fixedLayers ?? []).map(Number));
  const rawAngles = rawAxis.layerAngles ?? [];
  const layerAngles = Array.from({ length: layerCount }, (_, l) => {
    if (fixedLayers.has(l)) return 0;
    if (rawAngles.length === 1) return Math.abs(Number(rawAngles[0]));
    return Math.abs(Number(rawAngles[l] ?? 0));
  });

  return {
    id: index,
    label: rawAxis.label ?? `A${index + 1}`,
    normal,
    planeDistances,
    layerCount,
    layerAngles,
    fixedLayers,
  };
}

export function createPuzzleDefinition({
  id,
  name,
  shardIndex = null,
  archivePath = null,
  xmlSha256 = null,
  inventor = null,
  museumUrl = null,
  dedupNote = '',
  oppositeColorNormals = false,
  axes: rawAxes,
  parts,
}) {
  if (!Array.isArray(rawAxes) || rawAxes.length === 0) {
    throw new Error(`Puzzle "${name}" requires at least one axis.`);
  }
  const axes = rawAxes.map(normalizeAxisSpec);

  const sortedParts = [...parts].sort((a, b) =>
    (Math.abs(a.center[2] - b.center[2]) > 1e-6 ? a.center[2] - b.center[2] : 0) ||
    (Math.abs(a.center[1] - b.center[1]) > 1e-6 ? a.center[1] - b.center[1] : 0) ||
    (a.center[0] - b.center[0]),
  );
  const pieces = sortedParts
    .map((p, idx) => buildRigidPiece(idx, p))
    .filter((p) => p.vertices.length >= 4 && p.stickers.length >= 1);

  pieces.forEach((p, idx) => { p.id = idx; });
  if (pieces.length < 2) {
    throw new Error(`Puzzle "${name}" produced fewer than 2 painted pieces.`);
  }

  let boundingRadius = 0;
  let totalStickers = 0;
  let totalPaintedArea = 0;
  for (const p of pieces) {
    totalStickers += p.stickers.length;
    for (const s of p.stickers) totalPaintedArea += s.area;
    for (const v of p.vertices) {
      const r = Math.hypot(v[0], v[1], v[2]);
      if (r > boundingRadius) boundingRadius = r;
    }
  }

  return {
    id,
    name,
    shardIndex,
    archivePath,
    xmlSha256,
    inventor,
    museumUrl,
    dedupNote,
    oppositeColorNormals,
    axes,
    pieces,
    totalStickers,
    totalPaintedArea,
    boundingRadius: boundingRadius || 1,
  };
}

function buildOrthonormalTriad(vecA, vecB) {
  const lenA = vecLen(vecA);
  if (lenA < 1e-7) return null;
  const u0 = vecScale(vecA, 1 / lenA);
  const proj = vecDot(vecB, u0);
  const perp = vecSub(vecB, vecScale(u0, proj));
  const lenPerp = vecLen(perp);
  if (lenPerp < 1e-7) return null;
  const u1 = vecScale(perp, 1 / lenPerp);
  const u2 = vecCross(u0, u1);
  return [u0, u1, u2];
}

function frameMappingMat3(U, V) {
  const [u0, u1, u2] = U;
  const [v0, v1, v2] = V;
  const m = new Array(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      m[r * 3 + c] = v0[r] * u0[c] + v1[r] * u1[c] + v2[r] * u2[c];
    }
  }
  return m;
}

export function createSimulator(definition) {
  const { axes, pieces } = definition;
  let poses = pieces.map(() => [...IDENTITY_MAT3]);
  const history = [];

  const homeStickers = pieces.flatMap((p) =>
    p.stickers.map((s) => ({
      centroid: s.centroid,
      normal: s.normal,
      color: s.color,
      area: s.area,
    })),
  );

  const homeColorNormals = new Map();
  for (const hs of homeStickers) {
    const prev = homeColorNormals.get(hs.color) ?? [0, 0, 0];
    homeColorNormals.set(hs.color, vecAdd(prev, vecScale(hs.normal, hs.area)));
  }
  const nonZeroColors = [...homeColorNormals.entries()].filter(([, v]) => vecLen(v) > 1e-6);
  let refColorA = null, refColorB = null, homeTriad = null;
  outer: for (let i = 0; i < nonZeroColors.length; i++) {
    for (let j = i + 1; j < nonZeroColors.length; j++) {
      const triad = buildOrthonormalTriad(nonZeroColors[i][1], nonZeroColors[j][1]);
      if (triad) {
        refColorA = nonZeroColors[i][0];
        refColorB = nonZeroColors[j][0];
        homeTriad = triad;
        break outer;
      }
    }
  }

  // Compute all contiguous unblocked slabs along an axis partitioned by open (unbandaged) cut planes.
  function computeAxisSlabs(axisIndex) {
    const axis = axes[axisIndex];
    if (!axis) return [];
    const d = axis.planeDistances;
    const n = axis.normal;

    const pieceBounds = new Array(pieces.length);
    for (let pid = 0; pid < pieces.length; pid++) {
      const pose = poses[pid];
      const verts = pieces[pid].vertices;
      let minP = Infinity, maxP = -Infinity;
      for (let vi = 0; vi < verts.length; vi++) {
        const wv = applyMat3(pose, verts[vi]);
        const proj = vecDot(wv, n);
        if (proj < minP) minP = proj;
        if (proj > maxP) maxP = proj;
      }
      pieceBounds[pid] = [minP, maxP];
    }

    const openPlaneIndices = [];
    for (let pi = 0; pi < d.length; pi++) {
      const cut = d[pi];
      let blocked = false;
      for (let pid = 0; pid < pieces.length; pid++) {
        const [minP, maxP] = pieceBounds[pid];
        if (minP < cut - BLOCK_TOL && maxP > cut + BLOCK_TOL) {
          blocked = true;
          break;
        }
      }
      if (!blocked) openPlaneIndices.push(pi);
    }

    const slabs = [];
    const slabCount = openPlaneIndices.length + 1;
    for (let si = 0; si < slabCount; si++) {
      const startLayer = si === 0 ? 0 : openPlaneIndices[si - 1] + 1;
      const endLayer = si === openPlaneIndices.length ? d.length : openPlaneIndices[si];
      const low = si === 0 ? -Infinity : d[openPlaneIndices[si - 1]];
      const high = si === openPlaneIndices.length ? Infinity : d[openPlaneIndices[si]];

      let hasFixed = false;
      const angle = axis.layerAngles[startLayer] ?? 0;
      for (let el = startLayer; el <= endLayer; el++) {
        if (axis.fixedLayers.has(el) || axis.layerAngles[el] <= 1e-7) {
          hasFixed = true;
          break;
        }
      }

      const movingPieces = [];
      for (let pid = 0; pid < pieces.length; pid++) {
        const [minP, maxP] = pieceBounds[pid];
        if (minP >= low - BLOCK_TOL && maxP <= high + BLOCK_TOL) {
          movingPieces.push(pid);
        }
      }

      const labelBase =
        startLayer === endLayer
          ? `${axis.label}:L${startLayer + 1}`
          : `${axis.label}:L${startLayer + 1}..${endLayer + 1}`;

      if (hasFixed) {
        slabs.push({
          legal: false,
          reason: 'fixed_layer',
          axis: axisIndex,
          layer: startLayer,
          startLayer,
          endLayer,
          labelBase,
          angle: 0,
          normal: n,
          low,
          high,
          movingPieces: [],
        });
      } else if (movingPieces.length === 0 || movingPieces.length === pieces.length) {
        slabs.push({
          legal: false,
          reason: openPlaneIndices.length === 0 ? 'blocked_plane' : 'trivial_layer',
          axis: axisIndex,
          layer: startLayer,
          startLayer,
          endLayer,
          labelBase,
          angle,
          normal: n,
          low,
          high,
          movingPieces: [],
        });
      } else {
        slabs.push({
          legal: true,
          reason: 'ok',
          axis: axisIndex,
          layer: startLayer,
          startLayer,
          endLayer,
          labelBase,
          angle,
          normal: n,
          low,
          high,
          movingPieces,
        });
      }
    }
    return slabs;
  }

  // Evaluate a specific elementary layer index (resolving to its contiguous unblocked slab).
  // Calling evaluateLayer(axisIndex, slab.startLayer) canonically addresses that slab;
  // calling evaluateLayer(axisIndex, innerLayer) when innerLayer > slab.startLayer reports
  // 'fused_with_adjacent_layer' so elementary-layer callers see each distinct slab once.
  function evaluateLayer(axisIndex, layerIndex, { allowFusedMember = false } = {}) {
    const axis = axes[axisIndex];
    if (!axis || layerIndex < 0 || layerIndex >= axis.layerCount) {
      return { legal: false, reason: 'out_of_range', movingPieces: [], angle: 0 };
    }
    const slabs = computeAxisSlabs(axisIndex);
    const slab = slabs.find((s) => layerIndex >= s.startLayer && layerIndex <= s.endLayer);
    if (!slab) {
      return { legal: false, reason: 'out_of_range', movingPieces: [], angle: 0 };
    }
    if (!allowFusedMember && layerIndex !== slab.startLayer) {
      return {
        legal: false,
        reason: 'fused_with_adjacent_layer',
        canonicalLayer: slab.startLayer,
        movingPieces: [],
        angle: 0,
      };
    }
    return slab;
  }

  function listLegalMoves({ includeInverse = false } = {}) {
    const out = [];
    for (let a = 0; a < axes.length; a++) {
      for (const slab of computeAxisSlabs(a)) {
        if (!slab.legal) continue;
        out.push({
          axis: a,
          layer: slab.startLayer,
          startLayer: slab.startLayer,
          endLayer: slab.endLayer,
          dir: 1,
          angle: slab.angle,
          movingCount: slab.movingPieces.length,
          label: slab.labelBase,
        });
        if (includeInverse) {
          out.push({
            axis: a,
            layer: slab.startLayer,
            startLayer: slab.startLayer,
            endLayer: slab.endLayer,
            dir: -1,
            angle: slab.angle,
            movingCount: slab.movingPieces.length,
            label: `${slab.labelBase}'`,
          });
        }
      }
    }
    return out;
  }

  function invertMove(move) {
    return { axis: move.axis, layer: move.layer, dir: -move.dir };
  }

  function applyMove(move, { recordHistory = true } = {}) {
    const dir = move.dir >= 0 ? 1 : -1;
    const info = evaluateLayer(move.axis, move.layer, { allowFusedMember: true });
    if (!info.legal) {
      throw new Error(`Illegal move (${move.axis}, ${move.layer}): ${info.reason}`);
    }
    const rot = signedTurnMat3(info.normal, dir * info.angle);
    for (const pid of info.movingPieces) {
      poses[pid] = orthonormalizeMat3(mulMat3(rot, poses[pid]));
    }
    const applied = {
      axis: move.axis,
      layer: info.startLayer,
      startLayer: info.startLayer,
      endLayer: info.endLayer,
      dir,
      angle: info.angle,
      movingCount: info.movingPieces.length,
      label: `${info.labelBase}${dir > 0 ? '' : "'"}`,
    };
    if (recordHistory) history.push(applied);
    return applied;
  }

  function undo() {
    if (history.length === 0) return null;
    const last = history.pop();
    applyMove(invertMove(last), { recordHistory: false });
    return last;
  }

  function reset() {
    poses = pieces.map(() => [...IDENTITY_MAT3]);
    history.length = 0;
  }

  function currentWorldStickers() {
    const out = [];
    for (let pid = 0; pid < pieces.length; pid++) {
      const pose = poses[pid];
      for (const s of pieces[pid].stickers) {
        out.push({
          pieceId: pid,
          centroid: applyMat3(pose, s.centroid),
          normal: applyMat3(pose, s.normal),
          area: s.area,
          color: s.color,
        });
      }
    }
    return out;
  }

  function isSolved() {
    const worldStickers = currentWorldStickers();
    if (definition.oppositeColorNormals) {
      const directions = new Map();
      for (const {color, normal} of worldStickers) {
        if (!directions.has(color)) directions.set(color, normal);
        else if (Math.abs(vecDot(normal, directions.get(color))) < SOLVED_NORM_COS) return false;
      }
      return true;
    }
    let Q = IDENTITY_MAT3;

    if (homeTriad) {
      let vecA = [0, 0, 0];
      let vecB = [0, 0, 0];
      for (const ws of worldStickers) {
        if (ws.color === refColorA) vecA = vecAdd(vecA, vecScale(ws.normal, ws.area));
        else if (ws.color === refColorB) vecB = vecAdd(vecB, vecScale(ws.normal, ws.area));
      }
      const homeLenA = vecLen(homeColorNormals.get(refColorA));
      const homeLenB = vecLen(homeColorNormals.get(refColorB));
      if (Math.abs(vecLen(vecA) - homeLenA) > 1e-4 || Math.abs(vecLen(vecB) - homeLenB) > 1e-4) {
        return false;
      }
      const worldTriad = buildOrthonormalTriad(vecA, vecB);
      if (!worldTriad) return false;
      Q = frameMappingMat3(homeTriad, worldTriad);
    }

    const rotatedHome = homeStickers.map((hs) => ({
      centroid: applyMat3(Q, hs.centroid),
      normal: applyMat3(Q, hs.normal),
      color: hs.color,
      area: hs.area,
    }));

    const used = new Uint8Array(rotatedHome.length);
    for (const ws of worldStickers) {
      let match = -1;
      let best = SOLVED_POS_TOL;
      for (let hi = 0; hi < rotatedHome.length; hi++) {
        if (used[hi]) continue;
        const rhs = rotatedHome[hi];
        if (rhs.color !== ws.color) continue;
        if (Math.abs(rhs.area - ws.area) > 1e-4) continue;
        if (vecDot(ws.normal, rhs.normal) < SOLVED_NORM_COS) continue;
        const d = vecDist(ws.centroid, rhs.centroid);
        if (d < best) { best = d; match = hi; }
      }
      if (match < 0) return false;
      used[match] = 1;
    }
    return true;
  }

  function scramble(steps = 16, rng = Math.random) {
    const applied = [];
    for (let i = 0; i < steps; i++) {
      const legal = listLegalMoves({ includeInverse: true });
      if (!legal.length) break;
      const prev = applied[applied.length - 1];
      let pool = legal;
      if (prev && legal.length > 1) {
        const filtered = legal.filter(
          (m) => !(m.axis === prev.axis && m.layer === prev.layer && m.dir === -prev.dir),
        );
        if (filtered.length) pool = filtered;
      }
      applied.push(applyMove(pool[Math.floor(rng() * pool.length)], { recordHistory: true }));
    }
    return applied;
  }

  function snapshotPoses() {
    return poses.map((m) => [...m]);
  }

  function maxPoseDifference(other) {
    let max = 0;
    for (let i = 0; i < poses.length; i++) {
      const d = mat3MaxDiff(poses[i], other[i]);
      if (d > max) max = d;
    }
    return max;
  }

  function findLegalMovesForPiece(pieceId) {
    const out = [];
    for (let a = 0; a < axes.length; a++) {
      for (const slab of computeAxisSlabs(a)) {
        if (slab.legal && slab.movingPieces.includes(pieceId)) out.push(slab);
      }
    }
    return out;
  }

  return {
    definition,
    get poses() { return poses; },
    get moveCount() { return history.length; },
    get history() { return [...history]; },
    computeAxisSlabs,
    evaluateLayer,
    listLegalMoves,
    findLegalMovesForPiece,
    invertMove,
    applyMove,
    undo,
    reset,
    isSolved,
    scramble,
    currentWorldStickers,
    snapshotPoses,
    maxPoseDifference,
  };
}
