// Reusable Finite-Frame Cut-Cell Simulator Engine for Round Cuts (no solver, no Script/DSL).
// Independently constructs spherical shell patches,
// builds the exact finite rotation group closure, certifies bijective slot permutations,
// and checks state validity, solved status, legal moves, and exact move inverses.

import { add, average, cross, dot, eps, key, rotate, scale, split, sub, unique, unit } from '../hexashift/solid.mjs';
import { product, qangle, transform } from '../hexashift/model.mjs';

export { add, average, cross, dot, eps, key, product, qangle, rotate, scale, sub, transform, unique, unit };

const CLIP_EPS = 2e-8;

function clipPolygon(points, normal, distance, side) {
  const result = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const x = side * (dot(a, normal) - distance);
    const y = side * (dot(b, normal) - distance);
    if (x >= -CLIP_EPS) result.push(a);
    if ((x > CLIP_EPS && y < -CLIP_EPS) || (y > CLIP_EPS && x < -CLIP_EPS)) {
      result.push(add(a, scale(sub(b, a), x / (x - y))));
    }
  }
  return result;
}

function polygonDoubleArea(points) {
  let sx = 0, sy = 0, sz = 0;
  for (let i = 0; i < points.length; i++) {
    const c = cross(points[i], points[(i + 1) % points.length]);
    sx += c[0]; sy += c[1]; sz += c[2];
  }
  return Math.hypot(sx, sy, sz);
}

// Build independent cube-projected spherical shell clipped by `axes` (each { n, planes: [-d, d] or [d] }).
// Filters microscopic unit-sphere tangent slivers (< minCellArea) where archived geodesic facets
// pass directly through multi-plane intersections.
export function buildSphericalCutPieces(axes, { rows = 16, minCellArea = 2e-4, faceColors = null } = {}) {
  const shell = new Map();
  const cellAreas = new Map();

  for (let axis = 0; axis < 3; axis++) {
    for (const side of [-1, 1]) {
      const defaultColor = axis * 2 + Number(side === 1);
      const point = (i, j) => {
        const p = [0, 0, 0];
        p[axis] = side;
        p[(axis + 1) % 3] = (2 * i) / rows - 1;
        p[(axis + 2) % 3] = (2 * j) / rows - 1;
        return unit(p);
      };
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < rows; j++) {
          const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1);
          for (const triangle of [[a, b, c], [a, c, d]]) {
            const center = average(triangle);
            const color = faceColors ? faceColors(axis, side, center) : defaultColor;
            if (color === null || color < 0) continue;

            const fragments = axes.reduce((list, { n, planes }) => list.flatMap(({ points, code }) => {
              const regions = planes.length === 1
                ? [clipPolygon(points, n, planes[0], -1), clipPolygon(points, n, planes[0], 1)]
                : [
                    clipPolygon(points, n, planes[0], -1),
                    clipPolygon(clipPolygon(points, n, planes[0], 1), n, planes[1], -1),
                    clipPolygon(points, n, planes[1], 1),
                  ];
              return regions.flatMap((poly, layerIdx) => {
                if (poly.length < 3) return [];
                const da = polygonDoubleArea(poly);
                return da > 1e-12 ? [{ points: poly, code: code + layerIdx, area: 0.5 * da }] : [];
              });
            }), [{ points: triangle, code: '', area: 0 }]);

            for (const { points, code, area } of fragments) {
              const list = shell.get(code) ?? [];
              list.push({ points, color, normal: unit(average(points)) });
              shell.set(code, list);
              cellAreas.set(code, (cellAreas.get(code) ?? 0) + area);
            }
          }
        }
      }
    }
  }

  const entries = [...shell.entries()]
    .filter(([code]) => (cellAreas.get(code) ?? 0) >= minCellArea)
    .sort(([a], [b]) => a.localeCompare(b));

  const pieces = entries.map(([cell, faces], id) => {
    const vertices = unique(faces.flatMap(f => f.points));
    const center = average(vertices);
    return { id, cell, faces, vertices, center };
  });

  // Keep wholly enclosed cells in the model as unpainted bodies. A cell that
  // has an interior witness inside the sphere but no exterior sticker patch.
  // Find the closest point on its faces/edges as well as testing the vertices.
  const limit = 2;
  const faces = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [-1, 1]) {
      const normal = [0, 0, 0];
      normal[axis] = sign;
      const points = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) => {
        const p = [0, 0, 0];
        p[axis] = sign * limit;
        p[(axis+1)%3] = u * limit;
        p[(axis+2)%3] = v * limit;
        return p;
      });
      faces.push({ normal, points: sign < 0 ? points.reverse() : points, color: null });
    }
  }
  let bodies = [{ faces, vertices: unique(faces.flatMap(f => f.points)) }];
  for (const { n, planes } of axes) {
    for (const h of planes) bodies = bodies.flatMap(b => split(b, n, h));
  }
  const painted = new Set(pieces.map(p => p.cell));
  function reachesSphere(body) {
    const threshold = 1 - CLIP_EPS;
    if (body.vertices.some(p => Math.hypot(...p) < threshold)) return true;
    if (body.faces.every(({points, normal}) => dot(points[0], normal) >= 0)) return true;
    for (const { points, normal } of body.faces) {
      const foot = scale(normal, dot(points[0], normal));
      const dirs = points.map((p, i) => {
        const edge = sub(points[(i+1)%points.length], p);
        return dot(cross(edge, sub(foot, p)), normal);
      });
      if (Math.hypot(...foot) < threshold && (dirs.every(a => a >= -CLIP_EPS) || dirs.every(a => a <= CLIP_EPS))) return true;
      for (let i=0; i<points.length; i++) {
        const p = points[i], edge = sub(points[(i+1)%points.length], p);
        const t = Math.max(0, Math.min(1, -dot(p, edge) / dot(edge, edge)));
        if (Math.hypot(...add(p, scale(edge,t))) < threshold) return true;
      }
    }
    return false;
  }
  for (const body of bodies) {
    if (!reachesSphere(body)) continue;
    const { vertices } = body;
    const cell = cellCodeForVertices(vertices, axes);
    if (cell === null || painted.has(cell)) continue;
    pieces.push({ id: pieces.length, cell, faces: [], vertices, center: average(vertices) });
  }
  return pieces;
}

// Compute exact cell code of a point or vertex set wrt `axes`.
export function cellCodeForVertices(vertices, axes, tol = 1e-6) {
  let code = '';
  for (const { n, planes } of axes) {
    let lo = Infinity, hi = -Infinity;
    for (const v of vertices) {
      const p = dot(n, v);
      if (p < lo) lo = p;
      if (p > hi) hi = p;
    }
    for (const d of planes) {
      if (lo < d - tol && hi > d + tol) {
        return null; // Straddles cutting plane!
      }
    }
    const mid = 0.5 * (lo + hi);
    let layer = 0;
    while (layer < planes.length && mid > planes[layer]) layer++;
    code += String(layer);
  }
  return code;
}

export function createVerifiedCutSimulator({
  id,
  name,
  sourceIndex,
  xmlPath,
  xmlSha256,
  acVariant = null,
  expectedGroupOrder = null,
  palette,
  description,
  axes,
  pieces,
}) {
  if (!pieces.length) throw new Error(`Puzzle "${id}" has zero pieces.`);

  // Build signed elementary moves for every non-fixed layer on every axis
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
        steps: -1,
        angle: -stepAngle,
        inverse: fwdId,
        label: `${baseLabel}′`,
      });
    }
  });

  if (!moves.length) throw new Error(`Puzzle "${id}" generated zero moves.`);

  // Generate exact finite rotation group closure over unit quaternions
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
  const invFrameId = multiply.map(row => row.indexOf(0));

  const poseVector = (p, frameIdx) => transform(p, frames[frameIdx]);

  // Compute cell-code signature for every (piece, frame) and verify zero straddling
  const signatures = pieces.map(p => frames.map((_, o) => {
    const posedVerts = p.vertices.map(v => poseVector(v, o));
    const code = cellCodeForVertices(posedVerts, axes, 1e-5);
    if (code === null) {
      throw new Error(`Piece ${p.id} (${p.cell}) straddles a cut plane under frame ${o} on "${id}".`);
    }
    return code;
  }));

  for (let i = 0; i < pieces.length; i++) {
    if (signatures[i][0] !== pieces[i].cell) {
      throw new Error(`Home cell signature mismatch on piece ${i}: ${signatures[i][0]} !== ${pieces[i].cell}`);
    }
  }
  if (new Set(pieces.map(p => p.cell)).size !== pieces.length) {
    throw new Error(`Duplicate home cell codes on "${id}".`);
  }

  // Certify that every signed move acts as an exact bijection on oriented orbits and matches its inverse
  const kinds = [];
  for (const signs of signatures) {
    let k = kinds.findIndex(x => x.includes(signs[0]));
    if (k < 0) {
      k = kinds.length;
      kinds.push(signs);
    }
  }
  const affected = (cellSig, mv) => Number(cellSig[mv.axis]) === mv.layer;
  const maps = moves.map((mv, mIdx) => Uint16Array.from({ length: kinds.length * frameCount }, (_, slot) => {
    const k = Math.floor(slot / frameCount), o = slot % frameCount;
    return affected(kinds[k][o], mv) ? k * frameCount + multiply[moveRotations[mIdx]][o] : slot;
  }));
  for (let i = 0; i < maps.length; i++) {
    const map = maps[i];
    if (new Set(map).size !== map.length) {
      throw new Error(`Move ${moves[i].label} is not bijective on "${id}".`);
    }
    const invMap = maps[moves[i].inverse];
    for (let s = 0; s < map.length; s++) {
      if (invMap[map[s]] !== s) {
        throw new Error(`Move ${moves[i].label} and inverse ${moves[moves[i].inverse].label} do not compose to identity.`);
      }
    }
  }

  // Logical sticker patches are defined by the underlying six palette sectors.
  // Ignore tessellation normals: an equivalent pose may rotate across triangle diagonals.
  const normalForColor = color => Array.from({length: 3}, (_, i) =>
    i === Math.floor(color / 2) ? (color % 2 ? 1 : -1) : 0);
  const homeStickerColors = new Map();
  const pieceColors = pieces.map(p => Array.from(new Set(p.faces.map(f => f.color))));
  const homeStickerCount = new Map(pieces.map((p,i) => [p.cell, pieceColors[i].length]));
  pieces.forEach((p,i) => {
    for (const c of pieceColors[i]) homeStickerColors.set(`${p.cell}:${key(normalForColor(c))}`, c);
  });

  // Compute visible bounding radius for camera framing
  let maxRadius = 0.2;
  for (const p of pieces) {
    if (!p.faces.length) continue;
    for (const v of p.vertices) {
      const r = Math.hypot(v[0], v[1], v[2]);
      if (r > maxRadius) maxRadius = r;
    }
  }

  const home = () => pieces.map(() => 0);

  function valid(state) {
    return (
      Array.isArray(state) &&
      state.length === pieces.length &&
      state.every(o => Number.isInteger(o) && o >= 0 && o < frameCount) &&
      new Set(state.map((o, i) => signatures[i][o])).size === pieces.length
    );
  }

  function solved(state) {
    if (!valid(state)) return false;
    if (state.every(o => o === 0)) return true;
    // A solved object has the original paint layout up to one rigid rotation.
    // Test every frame because piece 0 can have a locally indistinguishable orientation.
    return invFrameId.some(inv => pieces.every((p, i) => {
      const rel = multiply[inv][state[i]];
      const cell = signatures[i][rel];
      return homeStickerCount.get(cell) === pieceColors[i].length && pieceColors[i].every(c =>
        homeStickerColors.get(`${cell}:${key(poseVector(normalForColor(c), rel))}`) === c);
    }));

  }

  const moving = (state, moveId) => (
    moves[moveId] && valid(state)
      ? state.map((o, j) => affected(signatures[j][o], moves[moveId]))
      : null
  );

  const canTurn = (state, moveId) => Boolean(moving(state, moveId)?.some(Boolean));

  const legal = state => moves.flatMap((_, i) => (canTurn(state, i) ? [i] : []));

  function turn(state, moveId) {
    const mask = moving(state, moveId);
    if (!mask?.some(Boolean)) return null;
    const rot = moveRotations[moveId];
    return state.map((o, j) => (mask[j] ? multiply[rot][o] : o));
  }

  // Permuted cell-to-piece+frame snapshot for independent verification
  function cellColorSummary() {
    return Object.fromEntries(
      pieces.map(p => [
        p.cell,
        Array.from(new Set(p.faces.filter(f => f.color !== null).map(f => f.color))).sort((a, b) => a - b),
      ])
    );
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
    sourceIndex,
    xmlPath,
    xmlSha256,
    acVariant,
    palette,
    description,
    axes,
    pieces,
    moves,
    frames,
    frameCount,
    multiply,
    signatures,
    maps,
    maxRadius,
    poseVector,
    home,
    valid,
    solved,
    moving,
    canTurn,
    legal,
    turn,
    cellColorSummary,
    exportState,
    importState,
  };
}
