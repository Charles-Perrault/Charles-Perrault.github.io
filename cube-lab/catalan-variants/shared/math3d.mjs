// Pure 3D linear algebra, Rodrigues rotations, and closed-form half-space
// polyhedral construction for Cube Lab Gemini Shard 6 Batch 2 (k=5).

export const EPS_PLANE = 1e-7;
export const TAU = Math.PI * 2;

export const vAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vScale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const vDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vCross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const vLen = (a) => Math.hypot(a[0], a[1], a[2]);

export function vNorm(a) {
  const len = vLen(a);
  if (len < 1e-12) throw new Error(`Degenerate zero vector: [${a.join(', ')}]`);
  return [a[0] / len, a[1] / len, a[2] / len];
}

export function vMean(points) {
  if (!points.length) return [0, 0, 0];
  let x = 0, y = 0, z = 0;
  for (const p of points) {
    x += p[0];
    y += p[1];
    z += p[2];
  }
  const inv = 1 / points.length;
  return [x * inv, y * inv, z * inv];
}

export function rotMatrix(unitAxis, angle) {
  const [x, y, z] = unitAxis;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return [
    t * x * x + c,     t * x * y - s * z, t * x * z + s * y,
    t * x * y + s * z, t * y * y + c,     t * y * z - s * x,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c,
  ];
}

export const IDENT_MAT3 = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);

export function matMul3(A, B) {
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

export function matVec3(M, v) {
  return [
    M[0] * v[0] + M[1] * v[1] + M[2] * v[2],
    M[3] * v[0] + M[4] * v[1] + M[5] * v[2],
    M[6] * v[0] + M[7] * v[1] + M[8] * v[2],
  ];
}

export function orthonormalize3(M) {
  const r0 = vNorm([M[0], M[1], M[2]]);
  const raw1 = [M[3], M[4], M[5]];
  const r1 = vNorm(vSub(raw1, vScale(r0, vDot(raw1, r0))));
  const r2 = vCross(r0, r1);
  const out = [r0[0], r0[1], r0[2], r1[0], r1[1], r1[2], r2[0], r2[1], r2[2]];
  let nearIdent = true;
  for (let i = 0; i < 9; i++) {
    if (Math.abs(out[i] - IDENT_MAT3[i]) > 1e-11) {
      nearIdent = false;
      break;
    }
  }
  return nearIdent ? [...IDENT_MAT3] : out;
}

export function applyRigidOriginTurn(pose, unitAxis, angle) {
  const dR = rotMatrix(unitAxis, angle);
  const nextR = orthonormalize3(matMul3(dR, pose.R));
  const rawT = matVec3(dR, pose.t);
  const nextT = rawT.map((v) => (Math.abs(v) < 1e-11 ? 0 : v));
  return { R: nextR, t: nextT };
}

export function rotatePointAroundOriginAxis(point, unitAxis, angle) {
  return matVec3(rotMatrix(unitAxis, angle), point);
}

export function transformPoint(pose, p) {
  return [
    pose.R[0] * p[0] + pose.R[1] * p[1] + pose.R[2] * p[2] + pose.t[0],
    pose.R[3] * p[0] + pose.R[4] * p[1] + pose.R[5] * p[2] + pose.t[1],
    pose.R[6] * p[0] + pose.R[7] * p[1] + pose.R[8] * p[2] + pose.t[2],
  ];
}

export function transformDirection(pose, d) {
  return [
    pose.R[0] * d[0] + pose.R[1] * d[1] + pose.R[2] * d[2],
    pose.R[3] * d[0] + pose.R[4] * d[1] + pose.R[5] * d[2],
    pose.R[6] * d[0] + pose.R[7] * d[1] + pose.R[8] * d[2],
  ];
}

export function polygonNormalAndArea(pts) {
  if (pts.length < 3) return { normal: [0, 0, 1], area: 0 };
  const p0 = pts[0];
  let nx = 0, ny = 0, nz = 0;
  for (let i = 1; i + 1 < pts.length; i++) {
    const u = vSub(pts[i], p0);
    const v = vSub(pts[i + 1], p0);
    nx += u[1] * v[2] - u[2] * v[1];
    ny += u[2] * v[0] - u[0] * v[2];
    nz += u[0] * v[1] - u[1] * v[0];
  }
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-13) return { normal: [0, 0, 1], area: 0 };
  return { normal: [nx / len, ny / len, nz / len], area: 0.5 * len };
}

function dedupPolygonVertices(pts, eps = 1e-8) {
  const out = [];
  for (const p of pts) {
    if (!out.length || vLen(vSub(p, out[out.length - 1])) > eps) out.push(p);
  }
  if (out.length > 1 && vLen(vSub(out[0], out[out.length - 1])) <= eps) out.pop();
  return out;
}

export function clipPolygonHalfspace(points, unitNorm, dist, sign, eps = EPS_PLANE) {
  const out = [];
  const onPlane = [];
  const n = points.length;
  if (n < 3) return { poly: [], onPlane: [] };

  const ds = points.map((p) => sign * (vDot(p, unitNorm) - dist));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = points[i];
    const b = points[j];
    const da = ds[i];
    const db = ds[j];

    if (da >= -eps) {
      out.push(a);
      if (Math.abs(da) <= eps) onPlane.push(a);
    }
    if ((da > eps && db < -eps) || (da < -eps && db > eps)) {
      const t = da / (da - db);
      const hit = [
        a[0] + t * (b[0] - a[0]),
        a[1] + t * (b[1] - a[1]),
        a[2] + t * (b[2] - a[2]),
      ];
      out.push(hit);
      onPlane.push(hit);
    }
  }
  const clean = dedupPolygonVertices(out);
  const { area } = polygonNormalAndArea(clean);
  return { poly: area > 1e-11 ? clean : [], onPlane };
}

function buildCapFace(capPoints, outwardNormal, capColor = null) {
  const unique = [];
  for (const p of capPoints) {
    if (!unique.some((q) => vLen(vSub(p, q)) < 1e-7)) unique.push(p);
  }
  if (unique.length < 3) return null;

  const center = vMean(unique);
  let ref = vSub(unique[0], center);
  let idx = 1;
  while (vLen(ref) < 1e-8 && idx < unique.length) ref = vSub(unique[idx++], center);
  if (vLen(ref) < 1e-8) return null;

  const xAxis = vNorm(ref);
  const yAxis = vCross(outwardNormal, xAxis);

  const pts2d = unique
    .map((p) => {
      const rel = vSub(p, center);
      return { p, x: vDot(rel, xAxis), y: vDot(rel, yAxis) };
    })
    .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));

  const cross2 = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [];
  for (const pt of pts2d) {
    while (lower.length >= 2 && cross2(lower[lower.length - 2], lower[lower.length - 1], pt) <= 1e-11) {
      lower.pop();
    }
    lower.push(pt);
  }
  const upper = [];
  for (let i = pts2d.length - 1; i >= 0; i--) {
    const pt = pts2d[i];
    while (upper.length >= 2 && cross2(upper[upper.length - 2], upper[upper.length - 1], pt) <= 1e-11) {
      upper.pop();
    }
    upper.push(pt);
  }
  lower.pop();
  upper.pop();
  const hull = lower.concat(upper).map((e) => e.p);
  const { normal, area } = polygonNormalAndArea(hull);
  if (area <= 1e-10) return null;
  if (vDot(normal, outwardNormal) < 0) hull.reverse();
  return { points: hull, color: capColor };
}

function finalizePart(faces) {
  const validFaces = [];
  const allPts = [];
  for (const f of faces) {
    const pts = dedupPolygonVertices(f.points);
    const { normal, area } = polygonNormalAndArea(pts);
    if (area > 1e-10) {
      validFaces.push({ points: pts, normal, area, color: f.color ?? null });
      for (const p of pts) allPts.push(p);
    }
  }
  if (!validFaces.length) return null;

  const vertices = [];
  for (const p of allPts) {
    if (!vertices.some((q) => vLen(vSub(p, q)) < 1e-7)) vertices.push(p);
  }
  return { vertices, faces: validFaces, center: vMean(vertices) };
}

export function clipPartHalfspace(part, unitNorm, dist, sign, capColor = null) {
  let minD = Infinity;
  let maxD = -Infinity;
  for (const v of part.vertices) {
    const sd = sign * (vDot(v, unitNorm) - dist);
    if (sd < minD) minD = sd;
    if (sd > maxD) maxD = sd;
  }
  if (minD >= -EPS_PLANE) return part;
  if (maxD <= EPS_PLANE) return null;

  const keptFaces = [];
  const capPts = [];
  for (const f of part.faces) {
    const { poly, onPlane } = clipPolygonHalfspace(f.points, unitNorm, dist, sign, EPS_PLANE);
    if (poly.length >= 3) keptFaces.push({ points: poly, color: f.color });
    for (const p of onPlane) capPts.push(p);
  }
  if (!keptFaces.length) return null;

  if (capPts.length >= 3) {
    const cap = buildCapFace(capPts, vScale(unitNorm, -sign), capColor);
    if (cap) keptFaces.push(cap);
  }
  return finalizePart(keptFaces);
}

export function splitPartByPlane(part, unitNorm, dist) {
  let minD = Infinity;
  let maxD = -Infinity;
  for (const v of part.vertices) {
    const d = vDot(v, unitNorm) - dist;
    if (d < minD) minD = d;
    if (d > maxD) maxD = d;
  }
  if (maxD <= EPS_PLANE) return [part, null];
  if (minD >= -EPS_PLANE) return [null, part];
  return [
    clipPartHalfspace(part, unitNorm, dist, -1, null),
    clipPartHalfspace(part, unitNorm, dist, +1, null),
  ];
}

export function buildConvexHalfspacePolyhedron(halfspaces, bound = 2.0) {
  const b = bound;
  const v = [
    [-b, -b, -b], [b, -b, -b], [b, b, -b], [-b, b, -b],
    [-b, -b,  b], [b, -b,  b], [b, b,  b], [-b, b,  b],
  ];
  let part = finalizePart([
    { points: [v[0], v[3], v[2], v[1]], color: null },
    { points: [v[4], v[5], v[6], v[7]], color: null },
    { points: [v[0], v[1], v[5], v[4]], color: null },
    { points: [v[2], v[3], v[7], v[6]], color: null },
    { points: [v[0], v[4], v[7], v[3]], color: null },
    { points: [v[1], v[2], v[6], v[5]], color: null },
  ]);

  const homeFacePlanes = new Map();
  for (const hs of halfspaces) {
    const len = vLen(hs.rawNorm);
    const unitNorm = vScale(hs.rawNorm, 1 / len);
    const dist = hs.rawRhs / len;
    if (hs.color) {
      homeFacePlanes.set(hs.color.toUpperCase(), { unitNorm, dist });
    }
    part = clipPartHalfspace(part, unitNorm, dist, -1, hs.color);
    if (!part) throw new Error('Empty half-space intersection.');
  }
  return { shell: part, homeFacePlanes };
}

export function splitPartsAcrossPlanes(parts, planes) {
  let current = [...parts];
  for (const { unitNorm, dist } of planes) {
    const next = [];
    for (const p of current) {
      const [neg, pos] = splitPartByPlane(p, unitNorm, dist);
      if (neg) next.push(neg);
      if (pos) next.push(pos);
    }
    current = next;
  }
  return current;
}
