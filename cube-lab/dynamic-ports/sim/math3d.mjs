export const EPS = 1e-7;
export const LAYER_DELTA = 1e-4;
export const ANGLE_DELTA = 1e-4;
export const TAU = 2 * Math.PI;

export const IDENTITY_MAT4 = Object.freeze([
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1,
]);

export function add3(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function sub3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scale3(v, k) {
  return [v[0] * k, v[1] * k, v[2] * k];
}

export function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function len3(v) {
  return Math.hypot(v[0], v[1], v[2]);
}

export function unit3(v) {
  const l = len3(v);
  if (!(l > 1e-12)) throw new RangeError('Zero-length vector cannot be normalized.');
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function rotate3(point, axis, radians) {
  const u = unit3(axis);
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  const uxP = cross3(u, point);
  const uDotP = dot3(u, point);
  return [
    point[0] * c + uxP[0] * s + u[0] * uDotP * (1 - c),
    point[1] * c + uxP[1] * s + u[1] * uDotP * (1 - c),
    point[2] * c + uxP[2] * s + u[2] * uDotP * (1 - c),
  ];
}

export function rotateAroundLine(point, base, axis, radians) {
  return add3(rotate3(sub3(point, base), axis, radians), base);
}

/**
 * Row-major 4x4 affine matrix multiplication: A * B.
 */
export function mulMat4(a, b) {
  const out = new Array(16);
  for (let r = 0; r < 4; r++) {
    const r4 = r * 4;
    const a0 = a[r4], a1 = a[r4 + 1], a2 = a[r4 + 2], a3 = a[r4 + 3];
    out[r4] = a0 * b[0] + a1 * b[4] + a2 * b[8] + a3 * b[12];
    out[r4 + 1] = a0 * b[1] + a1 * b[5] + a2 * b[9] + a3 * b[13];
    out[r4 + 2] = a0 * b[2] + a1 * b[6] + a2 * b[10] + a3 * b[14];
    out[r4 + 3] = a0 * b[3] + a1 * b[7] + a2 * b[11] + a3 * b[15];
  }
  return out;
}

export function rotationMat4(base, axis, radians) {
  const [ux, uy, uz] = unit3(axis);
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  const t = 1 - c;
  const r00 = c + ux * ux * t;
  const r01 = ux * uy * t - uz * s;
  const r02 = ux * uz * t + uy * s;
  const r10 = uy * ux * t + uz * s;
  const r11 = c + uy * uy * t;
  const r12 = uy * uz * t - ux * s;
  const r20 = uz * ux * t - uy * s;
  const r21 = uz * uy * t + ux * s;
  const r22 = c + uz * uz * t;
  const [bx, by, bz] = base;
  const tx = bx - (r00 * bx + r01 * by + r02 * bz);
  const ty = by - (r10 * bx + r11 * by + r12 * bz);
  const tz = bz - (r20 * bx + r21 * by + r22 * bz);
  return [
    r00, r01, r02, tx,
    r10, r11, r12, ty,
    r20, r21, r22, tz,
    0, 0, 0, 1,
  ];
}

export function transformPointMat4(m, p) {
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
  ];
}

export function transformDirMat4(m, v) {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[4] * v[0] + m[5] * v[1] + m[6] * v[2],
    m[8] * v[0] + m[9] * v[1] + m[10] * v[2],
  ];
}

/**
 * Wrap angle into (-Pi, Pi], matching pCubes PrivPi semantics.
 */
export function wrapPi(angle) {
  let a = angle % TAU;
  if (a <= -Math.PI) a += TAU;
  else if (a > Math.PI) a -= TAU;
  if (a <= -Math.PI) a += TAU;
  return a;
}

export function polygonCentroid(polygon) {
  if (polygon.length < 3) {
    const sum = polygon.reduce(add3, [0, 0, 0]);
    return scale3(sum, 1 / Math.max(1, polygon.length));
  }
  const a = polygon[0];
  let sum = [0, 0, 0];
  let totalArea = 0;
  for (let i = 1; i < polygon.length - 1; i++) {
    const b = polygon[i], c = polygon[i + 1];
    const w = len3(cross3(sub3(b, a), sub3(c, a)));
    sum = add3(sum, scale3(add3(add3(a, b), c), w));
    totalArea += w;
  }
  if (totalArea < 1e-12) {
    return scale3(polygon.reduce(add3, [0, 0, 0]), 1 / polygon.length);
  }
  return scale3(sum, 1 / (3 * totalArea));
}

export function polygonNormal(polygon) {
  if (polygon.length < 3) return [0, 0, 1];
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    nx += (p[1] - q[1]) * (p[2] + q[2]);
    ny += (p[2] - q[2]) * (p[0] + q[0]);
    nz += (p[0] - q[0]) * (p[1] + q[1]);
  }
  const l = Math.hypot(nx, ny, nz);
  return l > 1e-12 ? [nx / l, ny / l, nz / l] : [0, 0, 1];
}

export function isIdentityMat4(m, tol = 1e-9) {
  for (let i = 0; i < 16; i++) {
    if (Math.abs(m[i] - IDENTITY_MAT4[i]) > tol) return false;
  }
  return true;
}
