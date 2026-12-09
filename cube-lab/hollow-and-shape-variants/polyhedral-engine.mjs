// Reusable Exact Polyhedral CSG & Finite-Rotation Simulator Engine for Shard 10 Batch 2.
// Supports both unbandaged and bandaged shape-shifting convex polyhedral puzzles,
// exact plane-cut & colored-bevel clipping, exact vertex-straddle legality, exact move inverses,
// and source-correct sticker-polygon solved detection up to global puzzle rotation (no solver).

import { add, average, cross, dot, eps, key, rotate, scale, split, sub, unique, unit } from '../hexashift/solid.mjs';
import { product, qangle, transform } from '../hexashift/model.mjs';

export { add, average, cross, dot, eps, key, product, qangle, rotate, scale, split, sub, transform, unique, unit };

const STRADDLE_EPS = 1e-5;

export function makeBodyFromFaces(faces) {
  const normalizedFaces = faces.map(f => {
    const pts = f.points.map(p => [...p]);
    const rawN = f.normal ? [...f.normal] : unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    return { points: pts, normal: rawN, color: f.color };
  });
  return {
    faces: normalizedFaces,
    vertices: unique(normalizedFaces.flatMap(f => f.points)),
  };
}

// Ensure outward normals point away from `interiorPoint` (default [0,0,0]).
export function orientBodyFacesOutward(verts, indexedFaces, interiorPoint = [0, 0, 0]) {
  return makeBodyFromFaces(
    indexedFaces.map(({ color, ids }) => {
      const pts = ids.map(i => [...verts[i]]);
      const rawN = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
      const mid = average(pts);
      const outSign = dot(rawN, sub(mid, interiorPoint));
      const points = outSign < 0 ? pts.toReversed() : pts;
      const normal = outSign < 0 ? scale(rawN, -1) : rawN;
      return { points, normal, color };
    })
  );
}

// Clip convex `body` to half-space dot(p, unitNormal) >= normDistance (pCubes <Cut><Plane .../></Cut>),
// painting any newly exposed cap face with `cutColor` (null = unpainted internal plastic).
export function cutBodyByPlane(body, unitNormal, normDistance = 0, cutColor = null) {
  const hasAbove = body.vertices.some(p => dot(p, unitNormal) > normDistance + eps);
  const hasBelow = body.vertices.some(p => dot(p, unitNormal) < normDistance - eps);
  if (!hasAbove) return null;
  if (!hasBelow) return body;

  const halves = split(body, unitNormal, normDistance);
  const kept = halves.find(b => b.vertices.some(p => dot(p, unitNormal) > normDistance + eps));
  if (!kept) return null;

  if (cutColor !== null) {
    const capNormal = scale(unitNormal, -1);
    for (const f of kept.faces) {
      if (f.color === null && dot(f.normal, capNormal) > 0.9999) {
        f.color = cutColor;
      }
    }
  }
  return kept;
}

export function splitBodiesByAxes(bodies, axes) {
  let result = bodies;
  for (const { n, planes } of axes) {
    for (const d of planes) {
      result = result.flatMap(b => split(b, n, d));
    }
  }
  return result;
}

export function bodyContainsPoint(body, pt, tol = 1e-5) {
  for (const f of body.faces) {
    if (dot(sub(pt, f.points[0]), f.normal) > tol) return false;
  }
  return true;
}

export function bodyHasPaintedFace(body) {
  return body.faces.some(f => f.color !== null);
}

function quantizeCoord(v) {
  const q = Math.round(v * 2e4);
  return q === 0 ? 0 : q;
}

function pointQuantKey(p) {
  return `${quantizeCoord(p[0])},${quantizeCoord(p[1])},${quantizeCoord(p[2])}`;
}

function stickerPolygonSignature(points, normal, color) {
  const vKeys = points.map(pointQuantKey).sort().join(';');
  return `${color}|${pointQuantKey(normal)}|${vKeys}`;
}

export function createPolyhedralSimulator({
  id,
  name,
  shardIndex,
  xmlPath,
  xmlSha256,
  expectedGroupOrder = 12,
  palette,
  description,
  axes,
  bodies,
}) {
  // Canonical deterministic ordering of pieces by centroid coordinates
  const sortedBodies = [...bodies].sort((a, b) => {
    const ca = average(a.vertices), cb = average(b.vertices);
    return (
      Math.round((ca[0] - cb[0]) * 1e6) ||
      Math.round((ca[1] - cb[1]) * 1e6) ||
      Math.round((ca[2] - cb[2]) * 1e6)
    );
  });

  const pieces = sortedBodies.map((b, idx) => ({
    id: idx,
    faces: b.faces,
    vertices: b.vertices,
    center: average(b.vertices),
  }));

  if (!pieces.length) throw new Error(`Puzzle "${id}" produced zero pieces.`);

  // Build signed elementary moves across non-fixed layers
  const moves = [];
  axes.forEach((ax, axis) => {
    const layerCount = ax.planes.length + 1;
    const fixed = new Set(ax.fixedLayers ?? []);
    for (let layer = 0; layer < layerCount; layer++) {
      if (fixed.has(layer)) continue;
      const stepAngle = Array.isArray(ax.turningAngles)
        ? (ax.turningAngles.length === 1 ? ax.turningAngles[0] : ax.turningAngles[layer])
        : ax.turningAngles;
      if (!stepAngle || Math.abs(stepAngle) < 1e-7) continue;

      const activePlaneIndices = [];
      if (layer > 0) activePlaneIndices.push(layer - 1);
      if (layer < ax.planes.length) activePlaneIndices.push(layer);

      const suffix = layerCount === 2
        ? (layer === 0 ? '−' : '+')
        : (layer === 0 ? '−' : layer === layerCount - 1 ? '+' : `L${layer}`);
      const fwdId = moves.length;
      const invId = fwdId + 1;
      const baseLabel = `${ax.label}${suffix}`;

      moves.push({
        id: fwdId,
        axis,
        n: ax.n,
        layer,
        activePlaneIndices,
        steps: 1,
        angle: stepAngle,
        inverse: invId,
        label: baseLabel,
      });
      moves.push({
        id: invId,
        axis,
        n: ax.n,
        layer,
        activePlaneIndices,
        steps: -1,
        angle: -stepAngle,
        inverse: fwdId,
        label: `${baseLabel}′`,
      });
    }
  });

  if (!moves.length) throw new Error(`Puzzle "${id}" generated zero moves.`);

  // Finite rotation group closure over unit quaternions
  const frames = [[1, 0, 0, 0]];
  const frameIds = new Map([[key(frames[0]), 0]]);
  for (const q of frames) {
    for (const { n, angle } of moves) {
      const nextQ = product(qangle(n, angle), q);
      const k = key(nextQ);
      if (!frameIds.has(k)) {
        frameIds.set(k, frames.length);
        frames.push(nextQ);
        if (frames.length > 240) {
          throw new Error(`Rotation group exceeded finite symmetry bound on "${id}".`);
        }
      }
    }
  }
  if (expectedGroupOrder !== null && frames.length !== expectedGroupOrder) {
    throw new Error(`Expected ${expectedGroupOrder} rotation frames on "${id}", got ${frames.length}.`);
  }

  const frameCount = frames.length;
  const multiply = frames.map(a => frames.map(b => frameIds.get(key(product(a, b)))));
  const moveRotations = moves.map(m => frameIds.get(key(qangle(m.n, m.angle))));
  const poseVector = (p, frameIdx) => transform(p, frames[frameIdx]);

  // Precompute per-(piece, frame, axis) projection bounds, plane-straddle flags, and layer index
  // so both unbandaged and bandaged moves evaluate exactly in O(pieces).
  const poseAxisInfo = pieces.map(piece => frames.map((_, o) => {
    const posedVerts = piece.vertices.map(v => poseVector(v, o));
    return axes.map(ax => {
      let lo = Infinity, hi = -Infinity;
      for (const v of posedVerts) {
        const p = dot(ax.n, v);
        if (p < lo) lo = p;
        if (p > hi) hi = p;
      }
      const straddlesPlane = ax.planes.map(d => lo < d - STRADDLE_EPS && hi > d + STRADDLE_EPS);
      const mid = 0.5 * (lo + hi);
      let layer = 0;
      while (layer < ax.planes.length && mid > ax.planes[layer]) layer++;
      return { straddlesPlane, layer };
    });
  }));

  // Certify zero straddling at home (o === 0)
  for (let i = 0; i < pieces.length; i++) {
    for (let a = 0; a < axes.length; a++) {
      if (poseAxisInfo[i][0][a].straddlesPlane.some(Boolean)) {
        throw new Error(`Home piece ${i} straddles axis ${a} on "${id}".`);
      }
    }
  }

  // Precompute posed sticker signatures per (piece, frame) for exact source-correct solved detection
  // (handles indistinguishable monochromatic triangles, symmetric centers, and whole-puzzle rotations,
  // while rejecting any displaced bevel or shape-shifted silhouette).
  const posedPieceStickerSigs = pieces.map(piece => frames.map((_, o) => (
    piece.faces
      .filter(f => f.color !== null)
      .map(f => stickerPolygonSignature(
        f.points.map(pt => poseVector(pt, o)),
        poseVector(f.normal, o),
        f.color
      ))
  )));

  const homeStickerCounts = new Map();
  let totalPaintedStickers = 0;
  for (let i = 0; i < pieces.length; i++) {
    for (const sig of posedPieceStickerSigs[i][0]) {
      homeStickerCounts.set(sig, (homeStickerCounts.get(sig) ?? 0) + 1);
      totalPaintedStickers++;
    }
  }

  let maxRadius = 0.2;
  for (const p of pieces) {
    for (const v of p.vertices) {
      const r = Math.hypot(v[0], v[1], v[2]);
      if (r > maxRadius) maxRadius = r;
    }
  }

  const home = () => pieces.map(() => 0);

  function valid(state) {
    if (
      !Array.isArray(state) ||
      state.length !== pieces.length ||
      !state.every(o => Number.isInteger(o) && o >= 0 && o < frameCount)
    ) {
      return false;
    }
    // Check no two pieces overlap at the same posed centroid
    const centers = new Set();
    for (let i = 0; i < pieces.length; i++) {
      const wc = poseVector(pieces[i].center, state[i]);
      const ck = pointQuantKey(wc);
      if (centers.has(ck)) return false;
      centers.add(ck);
    }
    return true;
  }

  function solved(state) {
    if (!valid(state)) return false;
    if (state.every(o => o === 0)) return true;

    // Check if there exists a global frame alignment g in G such that the posed painted sticker
    // multiset matches the home painted sticker multiset identically.
    for (let g = 0; g < frameCount; g++) {
      const counts = new Map();
      let ok = true;
      let seen = 0;
      for (let i = 0; i < pieces.length; i++) {
        const relFrame = multiply[g][state[i]];
        for (const sig of posedPieceStickerSigs[i][relFrame]) {
          const limit = homeStickerCounts.get(sig);
          if (!limit) { ok = false; break; }
          const nextCnt = (counts.get(sig) ?? 0) + 1;
          if (nextCnt > limit) { ok = false; break; }
          counts.set(sig, nextCnt);
          seen++;
        }
        if (!ok) break;
      }
      if (ok && seen === totalPaintedStickers) return true;
    }
    return false;
  }

  function moving(state, moveId) {
    const mv = moves[moveId];
    if (!mv || !Array.isArray(state) || state.length !== pieces.length) return null;
    const mask = new Array(pieces.length).fill(false);
    let anyMoving = false;
    for (let i = 0; i < pieces.length; i++) {
      const info = poseAxisInfo[i][state[i]]?.[mv.axis];
      if (!info) return null;
      for (const pIdx of mv.activePlaneIndices) {
        if (info.straddlesPlane[pIdx]) return null; // Blocked by bandaging piece!
      }
      if (info.layer === mv.layer) {
        mask[i] = true;
        anyMoving = true;
      }
    }
    return anyMoving ? mask : null;
  }

  const canTurn = (state, moveId) => Boolean(moving(state, moveId));

  const legal = state => moves.flatMap((_, i) => (canTurn(state, i) ? [i] : []));

  function turn(state, moveId) {
    const mask = moving(state, moveId);
    if (!mask) return null;
    const rot = moveRotations[moveId];
    return state.map((o, i) => (mask[i] ? multiply[rot][o] : o));
  }

  // Canonical painted summary for independent archive verifier comparison:
  // maps quantized piece home centroid -> sorted painted face colors + axis layer tuple
  function geometryAuditSummary() {
    return pieces.map(p => ({
      center: p.center.map(x => Number(x.toFixed(7))),
      layers: axes.map((_, a) => poseAxisInfo[p.id][0][a].layer),
      colors: p.faces.filter(f => f.color !== null).map(f => f.color).sort((a, b) => a - b),
      paintedFaces: p.faces.filter(f => f.color !== null).length,
      totalFaces: p.faces.length,
    }));
  }

  function exportState(state) {
    if (!valid(state)) throw new Error('Cannot export invalid puzzle state.');
    return { puzzleId: id, frames: state.slice() };
  }

  function importState(payload) {
    if (!payload || typeof payload !== 'object') throw new Error('Malformed state JSON.');
    if (payload.puzzleId !== id) throw new Error(`State puzzleId "${payload.puzzleId}" !== "${id}".`);
    if (!valid(payload.frames)) throw new Error('Invalid or colliding piece frame array.');
    return payload.frames.slice();
  }

  return {
    id,
    name,
    shardIndex,
    xmlPath,
    xmlSha256,
    palette,
    description,
    axes,
    pieces,
    moves,
    frames,
    frameCount,
    multiply,
    maxRadius,
    poseVector,
    home,
    valid,
    solved,
    moving,
    canTurn,
    legal,
    turn,
    geometryAuditSummary,
    exportState,
    importState,
  };
}
