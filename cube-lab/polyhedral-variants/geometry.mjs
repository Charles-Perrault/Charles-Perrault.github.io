// Clean-room 3D vector, orthonormal rotation, convex polyhedron clipping,
// and regular octahedron geometry for Cube Lab Gemini Simulator Shard 8/10 (k=7).

export const EPS = 1e-7;
export const PLANE_EPS = 2e-6;
export const INTERIOR_COLOR = '#242a34';

export const vecAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vecSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vecScale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const vecDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vecCross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const vecLen = (a) => Math.hypot(a[0], a[1], a[2]);
export const vecDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function vecUnit(a) {
  const len = vecLen(a);
  if (len < 1e-14) throw new Error('Zero-length vector cannot be normalized.');
  return [a[0] / len, a[1] / len, a[2] / len];
}

// Right-hand Rodrigues rotation around unitAxis by angleRad.
export function rotatePointRH(p, unitAxis, angleRad) {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const k = vecDot(unitAxis, p) * (1 - c);
  const cr = vecCross(unitAxis, p);
  return [
    p[0] * c + cr[0] * s + unitAxis[0] * k,
    p[1] * c + cr[1] * s + unitAxis[1] * k,
    p[2] * c + cr[2] * s + unitAxis[2] * k,
  ];
}

// Signed turn convention matching pCubes: positive angle (+1 CW looking from +unitAxis
// toward the origin) corresponds to right-hand rotation by -angleRad around +unitAxis.
export function rotatePointSignedTurn(p, unitAxis, signedTurnAngle) {
  return rotatePointRH(p, unitAxis, -signedTurnAngle);
}

export const IDENTITY_MAT3 = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);

export function axisAngleMat3RH(unitAxis, angleRad) {
  const [x, y, z] = unitAxis;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const t = 1 - c;
  return [
    t * x * x + c,     t * x * y - s * z, t * x * z + s * y,
    t * x * y + s * z, t * y * y + c,     t * y * z - s * x,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c,
  ];
}

export function signedTurnMat3(unitAxis, signedTurnAngle) {
  return axisAngleMat3RH(unitAxis, -signedTurnAngle);
}

export function mulMat3(a, b) {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

export function orthonormalizeMat3(m) {
  const r0 = vecUnit([m[0], m[1], m[2]]);
  let r1 = [m[3], m[4], m[5]];
  const d01 = vecDot(r0, r1);
  r1 = vecUnit([r1[0] - d01 * r0[0], r1[1] - d01 * r0[1], r1[2] - d01 * r0[2]]);
  const r2 = vecCross(r0, r1);
  return [r0[0], r0[1], r0[2], r1[0], r1[1], r1[2], r2[0], r2[1], r2[2]];
}

export function applyMat3(m, p) {
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2],
    m[3] * p[0] + m[4] * p[1] + m[5] * p[2],
    m[6] * p[0] + m[7] * p[1] + m[8] * p[2],
  ];
}

export function mat3MaxDiff(a, b) {
  let max = 0;
  for (let i = 0; i < 9; i++) {
    const d = Math.abs(a[i] - b[i]);
    if (d > max) max = d;
  }
  return max;
}

export function normalizeHexColor(raw) {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s || s === '-1') return null;
  const cleaned = s.startsWith('#') ? s.slice(1) : s;
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return '#' + cleaned.toUpperCase();
  return null;
}

export function hexToRgb01(hex) {
  const h = normalizeHexColor(hex) ?? INTERIOR_COLOR;
  return [
    parseInt(h.slice(1, 3), 16) / 255,
    parseInt(h.slice(3, 5), 16) / 255,
    parseInt(h.slice(5, 7), 16) / 255,
  ];
}

export function polygonAreaAndCentroid(points) {
  if (points.length < 3) return { area: 0, centroid: points[0] ?? [0, 0, 0], normal: [0, 0, 1] };
  const p0 = points[0];
  let cx = 0, cy = 0, cz = 0;
  let nx = 0, ny = 0, nz = 0;
  let areaSum = 0;
  for (let i = 1; i + 1 < points.length; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    const crx = uy * vz - uz * vy;
    const cry = uz * vx - ux * vz;
    const crz = ux * vy - uy * vx;
    const tri2 = Math.hypot(crx, cry, crz);
    nx += crx;
    ny += cry;
    nz += crz;
    areaSum += 0.5 * tri2;
    cx += (p0[0] + p1[0] + p2[0]) * (tri2 / 6);
    cy += (p0[1] + p1[1] + p2[1]) * (tri2 / 6);
    cz += (p0[2] + p1[2] + p2[2]) * (tri2 / 6);
  }
  const nLen = Math.hypot(nx, ny, nz);
  if (areaSum < 1e-12 || nLen < 1e-12) {
    const avg = points.reduce(vecAdd, [0, 0, 0]).map((v) => v / points.length);
    return { area: 0, centroid: avg, normal: [0, 0, 1] };
  }
  return {
    area: areaSum,
    centroid: [cx / areaSum, cy / areaSum, cz / areaSum],
    normal: [nx / nLen, ny / nLen, nz / nLen],
  };
}

export function makeFace(points, color, isSticker = null, forceOutwardFrom = null) {
  const dedup = [];
  for (const p of points) {
    if (!dedup.length || vecDist(dedup[dedup.length - 1], p) > 1e-7) dedup.push(p);
  }
  if (dedup.length >= 2 && vecDist(dedup[0], dedup[dedup.length - 1]) <= 1e-7) dedup.pop();
  if (dedup.length < 3) return null;

  let ordered = dedup;
  let { area, centroid, normal } = polygonAreaAndCentroid(ordered);
  if (area < 1e-10) return null;
  if (forceOutwardFrom && vecDot(vecSub(centroid, forceOutwardFrom), normal) < -1e-9) {
    ordered = [...ordered].reverse();
    normal = vecScale(normal, -1);
  }
  const normColor = normalizeHexColor(color);
  const stickerFlag = isSticker !== null ? Boolean(isSticker && normColor) : Boolean(normColor);
  return {
    points: ordered,
    normal,
    centroid,
    area,
    color: stickerFlag ? normColor : null,
    isSticker: stickerFlag,
  };
}

export function collectPartVertices(faces) {
  const verts = [];
  for (const f of faces) {
    for (const p of f.points) {
      let exists = false;
      for (let i = 0; i < verts.length; i++) {
        if (vecDist(verts[i], p) < 1e-6) { exists = true; break; }
      }
      if (!exists) verts.push(p);
    }
  }
  return verts;
}

export function createPartFromFaces(rawFaces) {
  const valid = rawFaces.filter(Boolean);
  if (!valid.length) return null;
  const vertices = collectPartVertices(valid);
  if (vertices.length < 4) return null;
  let cx = 0, cy = 0, cz = 0;
  for (const v of vertices) { cx += v[0]; cy += v[1]; cz += v[2]; }
  const center = [cx / vertices.length, cy / vertices.length, cz / vertices.length];
  const oriented = valid.map((f) => {
    if (vecDot(vecSub(f.centroid, center), f.normal) < -1e-7) {
      return { ...f, points: [...f.points].reverse(), normal: vecScale(f.normal, -1) };
    }
    return f;
  });
  return { faces: oriented, vertices, center };
}

function planeBasis(unitNormal) {
  const ref = Math.abs(unitNormal[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const u = vecUnit(vecCross(unitNormal, ref));
  const w = vecCross(unitNormal, u);
  return vecDot(vecCross(u, w), unitNormal) < 0 ? [w, u] : [u, w];
}

function clipFaceHalfSpace(face, unitNormal, distance, keepPositive) {
  const pts = face.points;
  const n = pts.length;
  const dists = pts.map((p) => {
    const raw = vecDot(p, unitNormal) - distance;
    return keepPositive ? raw : -raw;
  });
  const out = [];
  const planePts = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = pts[i], b = pts[j];
    const da = dists[i], db = dists[j];
    if (da >= -EPS) {
      out.push(a);
      if (Math.abs(da) <= PLANE_EPS) planePts.push(a);
    }
    if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) {
      const t = da / (da - db);
      const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      out.push(q);
      planePts.push(q);
    }
  }
  return { points: out, planePts };
}

function buildCapPolygon(rawPlanePts, outwardNormal) {
  const unique = [];
  for (const p of rawPlanePts) {
    if (!unique.some((q) => vecDist(q, p) < PLANE_EPS)) unique.push(p);
  }
  if (unique.length < 3) return null;
  const center = unique.reduce(vecAdd, [0, 0, 0]).map((v) => v / unique.length);
  const [u, w] = planeBasis(outwardNormal);
  unique.sort((a, b) => {
    const ra = vecSub(a, center), rb = vecSub(b, center);
    return Math.atan2(vecDot(ra, w), vecDot(ra, u)) - Math.atan2(vecDot(rb, w), vecDot(rb, u));
  });
  const f = makeFace(unique, null, false);
  if (!f) return null;
  if (vecDot(f.normal, outwardNormal) < 0) {
    return { ...f, points: [...f.points].reverse(), normal: vecScale(f.normal, -1) };
  }
  return f;
}

export function splitPartByPlane(part, unitNormal, distance) {
  let minD = Infinity, maxD = -Infinity;
  for (const v of part.vertices) {
    const d = vecDot(v, unitNormal) - distance;
    if (d < minD) minD = d;
    if (d > maxD) maxD = d;
  }
  if (minD >= -PLANE_EPS) return { lower: null, upper: part };
  if (maxD <= PLANE_EPS) return { lower: part, upper: null };

  const lowerFaces = [];
  const upperFaces = [];
  const capCandidates = [];

  for (const f of part.faces) {
    const neg = clipFaceHalfSpace(f, unitNormal, distance, false);
    if (neg.points.length >= 3) {
      const nf = makeFace(neg.points, f.color, f.isSticker);
      if (nf) {
        if (vecDot(nf.normal, f.normal) < 0) { nf.points.reverse(); nf.normal = vecScale(nf.normal, -1); }
        lowerFaces.push(nf);
      }
    }
    capCandidates.push(...neg.planePts);

    const pos = clipFaceHalfSpace(f, unitNormal, distance, true);
    if (pos.points.length >= 3) {
      const pf = makeFace(pos.points, f.color, f.isSticker);
      if (pf) {
        if (vecDot(pf.normal, f.normal) < 0) { pf.points.reverse(); pf.normal = vecScale(pf.normal, -1); }
        upperFaces.push(pf);
      }
    }
    capCandidates.push(...pos.planePts);
  }

  const lowerCap = buildCapPolygon(capCandidates, unitNormal);
  if (lowerCap) lowerFaces.push(lowerCap);
  const upperCap = buildCapPolygon(capCandidates, vecScale(unitNormal, -1));
  if (upperCap) upperFaces.push(upperCap);

  return {
    lower: lowerFaces.length >= 4 ? createPartFromFaces(lowerFaces) : null,
    upper: upperFaces.length >= 4 ? createPartFromFaces(upperFaces) : null,
  };
}

export function rotatePartSigned(part, unitAxis, signedTurnAngle) {
  const m = signedTurnMat3(unitAxis, signedTurnAngle);
  return {
    faces: part.faces.map((f) => ({
      ...f,
      points: f.points.map((p) => applyMat3(m, p)),
      normal: applyMat3(m, f.normal),
      centroid: applyMat3(m, f.centroid),
    })),
    vertices: part.vertices.map((v) => applyMat3(m, v)),
    center: applyMat3(m, part.center),
  };
}

export function partHasStickers(part) {
  return part.faces.some((f) => f.isSticker && f.color != null);
}

// Standard regular octahedron matching Figures/Octahedron.xml (W = 0.75, 8 face colors)
export const OCTAHEDRON_FACE_COLORS = Object.freeze([
  '#FFFFFF', // 0: (-X, -Y, +Z) White
  '#640064', // 1: (+X, -Y, +Z) Violet
  '#C80000', // 2: (+X, +Y, +Z) Red
  '#009600', // 3: (-X, +Y, +Z) Green
  '#0000C8', // 4: (-X, -Y, -Z) Blue
  '#FF800A', // 5: (+X, -Y, -Z) Orange
  '#FFFF00', // 6: (+X, +Y, -Z) Yellow
  '#5F5F5F', // 7: (-X, +Y, -Z) Slate Gray
]);

export function createStandardOctahedron(W = 0.75) {
  const V = [
    [-W, 0, 0], // 0
    [W, 0, 0],  // 1
    [0, -W, 0], // 2
    [0, W, 0],  // 3
    [0, 0, -W], // 4
    [0, 0, W],  // 5
  ];
  const loops = [
    [0, 2, 5],
    [5, 2, 1],
    [5, 1, 3],
    [5, 3, 0],
    [4, 2, 0],
    [4, 1, 2],
    [4, 3, 1],
    [4, 0, 3],
  ];
  const faces = loops.map((idxs, f) =>
    makeFace(idxs.map((i) => V[i]), OCTAHEDRON_FACE_COLORS[f], true, [0, 0, 0]),
  );
  return createPartFromFaces(faces);
}

export const TETRAHEDRON_FACE_COLORS = Object.freeze([
  '#0000C8', // Blue
  '#009600', // Green
  '#C80000', // Red
  '#FFFF00', // Yellow
]);

export function createStandardTetrahedron(W = 0.5) {
  const V = [[W, -W, W], [-W, W, W], [W, W, -W], [-W, -W, -W]];
  const loops = [[1, 2, 3], [0, 3, 2], [0, 1, 3], [0, 2, 1]];
  const faces = loops.map((idxs, f) =>
    makeFace(idxs.map((i) => V[i]), TETRAHEDRON_FACE_COLORS[f], true, [0, 0, 0]),
  );
  return createPartFromFaces(faces);
}
