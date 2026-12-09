// Reusable Exact Polyhedral CSG & Finite-Rotation Simulator Engine for Shard 10 Batch 3.
// Supports arbitrary signed rotation angles (±90°, ±120°, ±180°) via antipodal-canonical
// SO(3) quaternion closure, exact half-space CSG & void center removal, vertex-straddle legality,
// and exact planar + silhouette solved semantics up to global puzzle rotation (no solver).

import { add, average, cross, dot, eps, key, rotate, scale, split, sub, unique, unit } from '../hexashift/solid.mjs';
import { product, qangle, transform } from '../hexashift/model.mjs';

export { add, average, cross, dot, eps, key, product, qangle, rotate, scale, split, sub, transform, unique, unit };

const STRADDLE_EPS = 1e-5;
const IDENTITY_Q = Object.freeze([1, 0, 0, 0]);

export function canonicalizeQuaternion(q) {
  return product(q, IDENTITY_Q);
}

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

function orientedPlaneKey(normal, samplePoint) {
  const d = dot(normal, samplePoint);
  return `${pointQuantKey(normal)}:${quantizeCoord(d)}`;
}

function uncoloredPolygonSignature(points, normal) {
  const vKeys = points.map(pointQuantKey).sort().join(';');
  return `${pointQuantKey(normal)}|${vKeys}`;
}

export function createPolyhedralSimulator({
  id,
  name,
  shardIndex,
  xmlPath,
  xmlSha256,
  expectedGroupOrder = null,
  palette,
  description,
  axes,
  bodies,
}) {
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
        : (layer === 0 ? '−' : layer === layerCount - 1 ? '+' : `M${layer === 1 && layerCount === 3 ? '' : layer}`);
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

  // Finite SO(3) rotation group closure over antipodal-canonical unit quaternions
  const frames = [[...IDENTITY_Q]];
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
  const moveRotations = moves.map(m => {
    const idx = frameIds.get(key(canonicalizeQuaternion(qangle(m.n, m.angle))));
    if (idx === undefined) throw new Error(`Unmapped rotation quaternion on move "${m.label}".`);
    return idx;
  });
  const poseVector = (p, frameIdx) => transform(p, frames[frameIdx]);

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

  for (let i = 0; i < pieces.length; i++) {
    for (let a = 0; a < axes.length; a++) {
      if (poseAxisInfo[i][0][a].straddlesPlane.some(Boolean)) {
        throw new Error(`Home piece ${i} straddles axis ${a} on "${id}".`);
      }
    }
  }

  // Precompute posed uncolored outer polygon signatures and oriented color planes per (piece, frame)
  const posedPieceShapeSigs = pieces.map(piece => frames.map((_, o) => (
    piece.faces
      .filter(f => f.color !== null)
      .map(f => uncoloredPolygonSignature(
        f.points.map(pt => poseVector(pt, o)),
        poseVector(f.normal, o)
      ))
  )));

  const posedPieceColorPlanes = pieces.map(piece => frames.map((_, o) => (
    piece.faces
      .filter(f => f.color !== null)
      .map(f => ({
        color: f.color,
        plane: orientedPlaneKey(poseVector(f.normal, o), poseVector(f.points[0], o)),
      }))
  )));

  const homeShapeCounts = new Map();
  let totalPaintedStickers = 0;
  for (let i = 0; i < pieces.length; i++) {
    for (const sig of posedPieceShapeSigs[i][0]) {
      homeShapeCounts.set(sig, (homeShapeCounts.get(sig) ?? 0) + 1);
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
    const centers = new Set();
    for (let i = 0; i < pieces.length; i++) {
      const wc = poseVector(pieces[i].center, state[i]);
      const ck = pointQuantKey(wc);
      if (centers.has(ck)) return false;
      centers.add(ck);
    }
    return true;
  }

  // Exact pCubes default planar solved predicate: each painted color occupies a single unique 3D plane
  function coplanarColors(state) {
    if (!valid(state)) return false;
    const planeByColor = new Map();
    const colorByPlane = new Map();
    for (let i = 0; i < pieces.length; i++) {
      for (const { color, plane } of posedPieceColorPlanes[i][state[i]]) {
        const prevPlane = planeByColor.get(color);
        if (prevPlane !== undefined && prevPlane !== plane) return false;
        const prevColor = colorByPlane.get(plane);
        if (prevColor !== undefined && prevColor !== color) return false;
        planeByColor.set(color, plane);
        colorByPlane.set(plane, color);
      }
    }
    return planeByColor.size === palette.length;
  }

  function solved(state) {
    if (!coplanarColors(state)) return false;
    if (state.every(o => o === 0)) return true;

    // Verify outer 3D sticker silhouette matches home up to a global puzzle rotation g in G
    for (let g = 0; g < frameCount; g++) {
      const counts = new Map();
      let ok = true;
      let seen = 0;
      for (let i = 0; i < pieces.length; i++) {
        const relFrame = multiply[g][state[i]];
        for (const sig of posedPieceShapeSigs[i][relFrame]) {
          const limit = homeShapeCounts.get(sig);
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
        if (info.straddlesPlane[pIdx]) return null;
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

  function geometryAuditSummary() {
    return pieces.map(p => ({
      center: p.center.map(x => {
        const v = Number(x.toFixed(7));
        return v === 0 ? 0 : v;
      }),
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
    coplanarColors,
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
