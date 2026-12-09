// Shared convex polyhedron clipping, finite quaternion rotation algebra, and
// source-accurate uniform-plane solved goal for Cube Lab Gemini Shard 8 Batch 2.
// Pure original JavaScript math; zero upstream script/DSL execution or assets.

export const EPS = 1e-7;

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a) => Math.hypot(a[0], a[1], a[2]);
export function unit(a) {
  const len = norm(a);
  if (len < 1e-12) throw new Error('Zero-length vector');
  return [a[0] / len, a[1] / len, a[2] / len];
}
export function average(points) {
  let x = 0, y = 0, z = 0;
  for (const p of points) {
    x += p[0]; y += p[1]; z += p[2];
  }
  const k = 1 / points.length;
  return [x * k, y * k, z * k];
}

// Right-hand Rodrigues rotation matching pCubes <Turn>/<Axis> sign convention.
export function rotate(p, axisUnit, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const d = dot(axisUnit, p);
  const cr = cross(axisUnit, p);
  return [
    p[0] * c + cr[0] * s + axisUnit[0] * d * (1 - c),
    p[1] * c + cr[1] * s + axisUnit[1] * d * (1 - c),
    p[2] * c + cr[2] * s + axisUnit[2] * d * (1 - c),
  ];
}

export function canonicalQuat(q) {
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  let out = q.map((v) => v / len);
  for (const v of out) {
    if (Math.abs(v) > 1e-9) {
      if (v < 0) out = out.map((x) => -x);
      break;
    }
  }
  return out.map((x) => (Math.abs(x) < 1e-12 ? 0 : x));
}

export function quatFromAxisAngle(axisUnit, angle) {
  const half = angle / 2, s = Math.sin(half);
  return canonicalQuat([Math.cos(half), axisUnit[0] * s, axisUnit[1] * s, axisUnit[2] * s]);
}

export function quatMultiply(a, b) {
  return canonicalQuat([
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
  ]);
}

export function quatRotate(q, p) {
  const [w, x, y, z] = q;
  const tx = 2 * (y * p[2] - z * p[1]);
  const ty = 2 * (z * p[0] - x * p[2]);
  const tz = 2 * (x * p[1] - y * p[0]);
  return [
    p[0] + w * tx + (y * tz - z * ty),
    p[1] + w * ty + (z * tx - x * tz),
    p[2] + w * tz + (x * ty - y * tx),
  ];
}

export const quatKey = (q) => canonicalQuat(q).map((v) => Math.round(v * 1e6)).join('/');
export const pointKey = (p) => p.map((v) => Math.round(v * 1e6)).join('/');

export function uniquePoints(points) {
  const m = new Map();
  for (const p of points) {
    const k = pointKey(p);
    if (!m.has(k)) m.set(k, p);
  }
  return [...m.values()];
}

function polygonAreaVec(pts) {
  let ax = 0, ay = 0, az = 0;
  for (let i = 1; i + 1 < pts.length; i++) {
    const cr = cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0]));
    ax += cr[0]; ay += cr[1]; az += cr[2];
  }
  return [ax, ay, az];
}

export function makeOutwardFace(points, color) {
  const area = polygonAreaVec(points);
  if (norm(area) <= 1e-9) return null;
  return { points, normal: unit(area), color: color ?? null };
}

export function describeBody(faces) {
  const valid = faces.filter((f) => f && f.points.length >= 3 && norm(polygonAreaVec(f.points)) > 1e-9);
  if (!valid.length) return null;
  const vertices = uniquePoints(valid.flatMap((f) => f.points));
  const center = average(vertices);
  // Ensure every face normal points strictly outward from the convex body centroid
  const oriented = valid.map((f) => {
    if (dot(sub(f.points[0], center), f.normal) < 0) {
      return { points: [...f.points].reverse(), normal: scale(f.normal, -1), color: f.color };
    }
    return f;
  });
  return { faces: oriented, vertices, center };
}

export function splitConvexBody(body, rawNormal, distance) {
  const normal = unit(rawNormal);
  const belowAny = body.vertices.some((p) => dot(p, normal) < distance - EPS);
  const aboveAny = body.vertices.some((p) => dot(p, normal) > distance + EPS);
  if (!belowAny || !aboveAny) return [body];

  const halves = [[], []];
  const rim = [];
  for (const face of body.faces) {
    const poly = [[], []];
    const pts = face.points;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const a = dot(p, normal) - distance;
      const b = dot(q, normal) - distance;
      if (a <= EPS) poly[0].push(p);
      if (a >= -EPS) poly[1].push(p);
      if (Math.abs(a) <= EPS) rim.push(p);
      if (a * b < 0 && Math.min(Math.abs(a), Math.abs(b)) > EPS) {
        const edge = add(p, scale(sub(q, p), a / (a - b)));
        rim.push(edge);
        poly[0].push(edge);
        poly[1].push(edge);
      }
    }
    for (let s = 0; s < 2; s++) {
      if (poly[s].length >= 3 && norm(polygonAreaVec(poly[s])) > 1e-9) {
        halves[s].push({ points: poly[s], normal: face.normal, color: face.color });
      }
    }
  }

  const cap = uniquePoints(rim);
  if (cap.length >= 3) {
    const mid = average(cap);
    const u = unit(sub(cap[0], mid));
    const v = cross(normal, u);
    cap.sort((a, b) => Math.atan2(dot(sub(a, mid), v), dot(sub(a, mid), u)) - Math.atan2(dot(sub(b, mid), v), dot(sub(b, mid), u)));
    halves[0].push({ points: cap, normal, color: null });
    halves[1].push({ points: [...cap].reverse(), normal: scale(normal, -1), color: null });
  }
  return halves.map(describeBody).filter(Boolean);
}

// Truncate (<Cut>): keeps dot(p, normal) >= distance, discards dot(p, normal) < distance,
// and paints the newly exposed plane dot(p, normal) = distance with `cutColor`.
export function truncateConvexBody(body, rawNormal, distance, cutColor) {
  const normal = unit(rawNormal);
  const hasKept = body.vertices.some((p) => dot(p, normal) > distance + EPS);
  const hasCut = body.vertices.some((p) => dot(p, normal) < distance - EPS);
  if (!hasKept) return null;
  if (!hasCut) return body;

  const kept = [];
  const rim = [];
  for (const face of body.faces) {
    const poly = [];
    const pts = face.points;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const a = dot(p, normal) - distance;
      const b = dot(q, normal) - distance;
      if (a >= -EPS) poly.push(p);
      if (Math.abs(a) <= EPS) rim.push(p);
      if (a * b < 0 && Math.min(Math.abs(a), Math.abs(b)) > EPS) {
        const edge = add(p, scale(sub(q, p), a / (a - b)));
        rim.push(edge);
        poly.push(edge);
      }
    }
    if (poly.length >= 3 && norm(polygonAreaVec(poly)) > 1e-9) {
      kept.push({ points: poly, normal: face.normal, color: face.color });
    }
  }

  const cap = uniquePoints(rim);
  if (cap.length >= 3) {
    const mid = average(cap);
    const u = unit(sub(cap[0], mid));
    const v = cross(normal, u);
    cap.sort((a, b) => Math.atan2(dot(sub(a, mid), v), dot(sub(a, mid), u)) - Math.atan2(dot(sub(b, mid), v), dot(sub(b, mid), u)));
    kept.push({ points: [...cap].reverse(), normal: scale(normal, -1), color: cutColor ?? null });
  }
  return describeBody(kept);
}

export function cutBodiesByAxes(bodies, axes, { keepUnpainted = false } = {}) {
  let parts = [...bodies];
  for (const ax of axes) {
    for (const d of ax.planes) {
      parts = parts.flatMap((b) => splitConvexBody(b, ax.n, d));
    }
  }
  const filtered = keepUnpainted
    ? parts
    : parts.filter((b) => b.faces.some((f) => f.color !== null));

  return filtered.map((b, id) => {
    const cell = axes.map((ax) => ax.planes.filter((d) => dot(b.center, ax.n) > d).length).join('');
    return { ...b, id, cell };
  });
}

function orientedPlaneKey(normal, point) {
  const d = dot(normal, point);
  const q = (v) => {
    const r = Math.round(v * 1e4);
    return r === 0 ? 0 : r;
  };
  return `${q(normal[0])}/${q(normal[1])}/${q(normal[2])}:${q(d)}`;
}

function countUniformPlanes(pieces, poseVector, state) {
  const planes = new Map();
  for (let i = 0; i < pieces.length; i++) {
    const frame = state[i];
    for (const f of pieces[i].faces) {
      if (f.color === null) continue;
      const n = poseVector(f.normal, frame);
      const p0 = poseVector(f.points[0], frame);
      const pk = orientedPlaneKey(n, p0);
      let set = planes.get(pk);
      if (!set) {
        set = new Set();
        planes.set(pk, set);
      }
      set.add(f.color);
      if (set.size > 1) return { uniform: false, planeCount: planes.size };
    }
  }
  return { uniform: true, planeCount: planes.size };
}

export function buildFiniteFramePuzzle({
  id,
  name,
  shardIndex,
  xmlPath,
  xmlSha256,
  xmlBytes,
  inventor,
  museumUrl,
  expectedFrames,
  expectedExteriorPlanes,
  axes,
  pieces,
}) {
  const moves = [];
  axes.forEach((ax, axisIndex) => {
    const numLayers = ax.planes.length + 1;
    for (let layer = 0; layer < numLayers; layer++) {
      const baseAngle = Array.isArray(ax.angles) ? ax.angles[layer] : ax.angles;
      if (!baseAngle) continue;
      const order = Math.round((2 * Math.PI) / Math.abs(baseAngle));
      const tag = numLayers === 2
        ? (layer === 0 ? '-' : '+')
        : numLayers === 3
          ? ['-', '0', '+'][layer]
          : `L${layer}`;
      const start = moves.length;
      for (const steps of [1, -1]) {
        moves.push({
          id: moves.length,
          axis: axisIndex,
          layer,
          n: ax.n,
          steps,
          order,
          angle: steps * Math.abs(baseAngle),
          inverse: start + (steps === 1 ? 1 : 0),
          label: `${ax.label}${tag}${steps === 1 ? '' : '′'}`,
          lowPlane: layer > 0 ? ax.planes[layer - 1] : -Infinity,
          highPlane: layer < ax.planes.length ? ax.planes[layer] : Infinity,
        });
      }
    }
  });

  const frames = [canonicalQuat([1, 0, 0, 0])];
  const frameIds = new Map([[quatKey(frames[0]), 0]]);
  for (let i = 0; i < frames.length; i++) {
    for (const m of moves) {
      const nextQ = quatMultiply(quatFromAxisAngle(m.n, m.angle), frames[i]);
      const k = quatKey(nextQ);
      if (!frameIds.has(k)) {
        frameIds.set(k, frames.length);
        frames.push(nextQ);
      }
    }
  }
  if (expectedFrames && frames.length !== expectedFrames) {
    throw new Error(`${name}: expected ${expectedFrames} rotation frames, got ${frames.length}`);
  }

  const multiply = frames.map((a) => frames.map((b) => frameIds.get(quatKey(quatMultiply(a, b)))));
  const moveFrame = moves.map((m) => frameIds.get(quatKey(quatFromAxisAngle(m.n, m.angle))));
  const poseVector = (p, frameId) => quatRotate(frames[frameId], p);

  const signatures = pieces.map((piece) =>
    frames.map((_, o) => {
      const verts = piece.vertices.map((v) => poseVector(v, o));
      const digits = [];
      for (const ax of axes) {
        let lo = Infinity, hi = -Infinity;
        for (const v of verts) {
          const x = dot(ax.n, v);
          if (x < lo) lo = x;
          if (x > hi) hi = x;
        }
        for (const plane of ax.planes) {
          if (lo < plane - EPS && hi > plane + EPS) return null;
        }
        digits.push(ax.planes.filter((plane) => 0.5 * (lo + hi) > plane).length);
      }
      return digits.join('');
    }),
  );

  for (let i = 0; i < pieces.length; i++) {
    if (signatures[i][0] !== pieces[i].cell) {
      throw new Error(`${name}: home cell signature mismatch on piece ${i}`);
    }
  }
  if (new Set(pieces.map((p) => p.cell)).size !== pieces.length) {
    throw new Error(`${name}: duplicate home cut cell`);
  }

  const home = () => pieces.map(() => 0);
  const posesHome = (state) => state.every((o) => o === 0);

  const homeCheck = countUniformPlanes(pieces, poseVector, home());
  if (!homeCheck.uniform || (expectedExteriorPlanes && homeCheck.planeCount !== expectedExteriorPlanes)) {
    throw new Error(`${name}: home plane count ${homeCheck.planeCount} != expected ${expectedExteriorPlanes}`);
  }
  const targetPlaneCount = homeCheck.planeCount;

  function validState(state) {
    if (!Array.isArray(state) || state.length !== pieces.length) return false;
    if (!state.every((o) => Number.isInteger(o) && o >= 0 && o < frames.length)) return false;
    const cells = state.map((o, i) => signatures[i][o]);
    if (cells.some((c) => c === null)) return false;
    return new Set(cells).size === pieces.length;
  }

  // Source-accurate pCubes default CheckSolved goal (when <Procedures> is absent):
  // valid non-overlapping configuration where every exterior painted plane has a
  // single uniform color across all coplanar stickers and restores the solid's
  // exact exterior plane count (invariant under whole-puzzle rotations and
  // visually identical monochrome piece flips/spins).
  function solved(state) {
    if (!validState(state)) return false;
    const res = countUniformPlanes(pieces, poseVector, state);
    return res.uniform && res.planeCount === targetPlaneCount;
  }

  function moving(state, moveId) {
    const m = moves[moveId];
    if (!m) return null;
    const mask = new Array(pieces.length).fill(false);
    let count = 0;
    for (let i = 0; i < pieces.length; i++) {
      const sig = signatures[i][state[i]];
      if (sig === null) return null;
      if (Number(sig[m.axis]) === m.layer) {
        mask[i] = true;
        count++;
      }
    }
    return count > 0 ? mask : null;
  }

  const canTurn = (state, moveId) => Boolean(moving(state, moveId));
  const legal = (state) => moves.flatMap((_, i) => (canTurn(state, i) ? [i] : []));

  function turn(state, moveId) {
    const mask = moving(state, moveId);
    if (!mask) return null;
    const rot = moveFrame[moveId];
    return state.map((o, i) => (mask[i] ? multiply[rot][o] : o));
  }

  return {
    id,
    name,
    shardIndex,
    xmlPath,
    xmlSha256,
    xmlBytes,
    inventor,
    museumUrl,
    exteriorPlanes: targetPlaneCount,
    frames,
    axes,
    pieces,
    moves,
    signatures,
    poseVector,
    home,
    posesHome,
    solved,
    validState,
    moving,
    canTurn,
    legal,
    turn,
  };
}
