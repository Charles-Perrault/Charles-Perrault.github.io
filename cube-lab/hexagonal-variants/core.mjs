// Shared rigid-body planar clipping and finite quaternion frame algebra for
// Cube Lab Gemini Simulator Shard 9/10 (k=8, range [4676, 5260)).
// Pure original JavaScript math; zero upstream script execution or assets.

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

// Standard right-hand Rodrigues rotation matching pCubes <Turn>/<Axis> sign.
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

// Unit quaternion [w, x, y, z] canonicalized with first nonzero component > 0
// so SO(3) antipodal pairs q and -q map to the identical canonical key.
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

export function describeBody(faces) {
  const valid = faces.filter((f) => f.points.length >= 3 && norm(polygonAreaVec(f.points)) > 1e-9);
  const vertices = uniquePoints(valid.flatMap((f) => f.points));
  return { faces: valid, vertices, center: average(vertices) };
}

export function createHexagonalPrismShell({
  radius,
  halfHeight,
  phase = 0,
  offset = [0, 0, 0],
  sideColors = ['FFFF00', 'FF64FF', 'FF6000', '00FF00', '0064FF', 'FF0000'],
  bottomColor = '646464',
  topColor = 'C8C8C8',
}) {
  const top = [], bot = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + phase;
    const x = radius * Math.cos(a) + offset[0];
    const y = radius * Math.sin(a) + offset[1];
    top.push([x, y, halfHeight + offset[2]]);
    bot.push([x, y, -halfHeight + offset[2]]);
  }
  // Exact pCubes face order & outward CCW winding:
  // Side i (0..5): [top[(i+1)%6], top[i], bot[i], bot[(i+1)%6]]
  const faces = [];
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const mid = (Math.PI / 3) * (i + 0.5) + phase;
    faces.push({
      points: [top[j], top[i], bot[i], bot[j]],
      normal: [Math.cos(mid), Math.sin(mid), 0],
      color: sideColors[i],
    });
  }
  faces.push({
    points: [bot[5], bot[4], bot[3], bot[2], bot[1], bot[0]],
    normal: [0, 0, -1],
    color: bottomColor,
  });
  faces.push({
    points: [top[0], top[1], top[2], top[3], top[4], top[5]],
    normal: [0, 0, 1],
    color: topColor,
  });
  return describeBody(faces);
}

// Split a closed convex body across plane dot(p, normal) = distance into [below, above].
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
  return halves.map(describeBody);
}

export function cutShellByAxes(baseBody, axes, { keepUnpainted = false } = {}) {
  let bodies = [baseBody];
  for (const ax of axes) {
    for (const d of ax.planes) {
      bodies = bodies.flatMap((b) => splitConvexBody(b, ax.n, d));
    }
  }
  const filtered = keepUnpainted
    ? bodies
    : bodies.filter((b) => b.faces.some((f) => f.color !== null));

  return filtered.map((b, id) => {
    const cell = axes.map((ax) => ax.planes.filter((d) => dot(b.center, ax.n) > d).length).join('');
    return { ...b, id, cell };
  });
}

// Build an exact finite-frame puzzle model with verified slot permutations,
// legal/blocked half-space checks, and exact inverse links.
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

  // Close the finite rotation group generated by all elementary moves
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

  // Precompute cut-cell classification for every (piece, frame):
  // null if the rotated piece straddles any cut plane; otherwise cell string e.g. '021'.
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
          if (lo < plane - EPS && hi > plane + EPS) return null; // Straddles cut!
        }
        digits.push(ax.planes.filter((plane) => 0.5 * (lo + hi) > plane).length);
      }
      return digits.join('');
    }),
  );

  for (let i = 0; i < pieces.length; i++) {
    if (signatures[i][0] !== pieces[i].cell) {
      throw new Error(`${name}: home signature mismatch on piece ${i}`);
    }
  }
  if (new Set(pieces.map((p) => p.cell)).size !== pieces.length) {
    throw new Error(`${name}: duplicate home cut cell`);
  }

  function moving(state, moveId) {
    const m = moves[moveId];
    if (!m) return null;
    const mask = new Array(pieces.length).fill(false);
    let count = 0;
    for (let i = 0; i < pieces.length; i++) {
      const sig = signatures[i][state[i]];
      if (sig === null) {
        // Check directly against this move's bounding planes
        const verts = pieces[i].vertices.map((v) => poseVector(v, state[i]));
        let lo = Infinity, hi = -Infinity;
        for (const v of verts) {
          const x = dot(m.n, v);
          if (x < lo) lo = x;
          if (x > hi) hi = x;
        }
        if (
          (Number.isFinite(m.lowPlane) && lo < m.lowPlane - EPS && hi > m.lowPlane + EPS) ||
          (Number.isFinite(m.highPlane) && lo < m.highPlane - EPS && hi > m.highPlane + EPS)
        ) {
          return null;
        }
        const mid = 0.5 * (lo + hi);
        if (mid >= m.lowPlane - EPS && mid <= m.highPlane + EPS) {
          mask[i] = true;
          count++;
        }
      } else if (Number(sig[m.axis]) === m.layer) {
        mask[i] = true;
        count++;
      }
    }
    return count > 0 ? mask : null;
  }

  const home = () => pieces.map(() => 0);
  const solved = (state) => state.every((o) => o === 0);
  const canTurn = (state, moveId) => Boolean(moving(state, moveId));
  const legal = (state) => moves.flatMap((_, i) => (canTurn(state, i) ? [i] : []));

  function turn(state, moveId) {
    const mask = moving(state, moveId);
    if (!mask) return null;
    const rot = moveFrame[moveId];
    return state.map((o, i) => (mask[i] ? multiply[rot][o] : o));
  }

  function validState(state) {
    if (!Array.isArray(state) || state.length !== pieces.length) return false;
    if (!state.every((o) => Number.isInteger(o) && o >= 0 && o < frames.length)) return false;
    const cells = state.map((o, i) => signatures[i][o]);
    if (cells.some((c) => c === null)) return false;
    return new Set(cells).size === pieces.length;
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
    frames,
    axes,
    pieces,
    moves,
    signatures,
    poseVector,
    home,
    solved,
    validState,
    moving,
    canTurn,
    legal,
    turn,
  };
}
