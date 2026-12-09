// Static fixed-axis polyhedral puzzle engine (shard 4/10, k=3 namespace).
// Independently written. It does not read, interpret or emulate pCubes Script,
// include files or callbacks. Input is a hand-transcribed declarative definition
// (see puzzles.mjs). Supported: one box body, fixed axes through the origin,
// per-layer turning angles, fixed layers. Rejected: anything else.
// No solver.

export const EPS = 1e-7;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const n = norm(a); if (!(n > EPS)) throw new Error('zero vector'); return scale(a, 1 / n); };

export const vec = { dot, sub, add, scale, cross, norm, unit };

// Row-major 3x3.
export function mat3Mul(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  }
  return r;
}
export function mat3Vec(m, v) {
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
}
// Right-hand rotation by `angle` about unit axis `u` (Rodrigues).
export function rotationMatrix(axis, angle) {
  const [x, y, z] = unit(axis);
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [
    c + x * x * t, x * y * t - z * s, x * z * t + y * s,
    y * x * t + z * s, c + y * y * t, y * z * t - x * s,
    z * x * t - y * s, z * y * t + x * s, c + z * z * t,
  ];
}
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const matKey = m => m.map(v => { const r = Math.round(v * 1e6); return Object.is(r, -0) ? 0 : r; }).join(',');

function polygonNormal(pts) {
  let n = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n = add(n, [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]);
  }
  return n; // length = 2 * area
}
export function polygonArea(pts) { return norm(polygonNormal(pts)) / 2; }
export function polygonCentroid(pts) {
  // Area-weighted centroid of a planar convex polygon.
  let area = 0, c = [0, 0, 0];
  for (let i = 1; i + 1 < pts.length; i++) {
    const a = norm(cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0]))) / 2;
    area += a;
    c = add(c, scale(add(add(pts[0], pts[i]), pts[i + 1]), a / 3));
  }
  return area > 0 ? scale(c, 1 / area) : pts[0];
}
export function polyhedronVolume(part) {
  let v = 0;
  for (const f of part.faces) for (let i = 1; i + 1 < f.pts.length; i++) v += dot(f.pts[0], cross(f.pts[i], f.pts[i + 1]));
  return v / 6;
}

function dedupe(points) {
  const out = [];
  for (const p of points) if (!out.some(q => norm(sub(p, q)) < 1e-9)) out.push(p);
  return out;
}

function clipPolygon(pts, n, d, keepAbove) {
  const out = [];
  const side = p => (dot(p, n) - d) * (keepAbove ? 1 : -1);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const sa = side(a), sb = side(b);
    if (sa >= -EPS) out.push(a);
    if ((sa > EPS && sb < -EPS) || (sa < -EPS && sb > EPS)) {
      const t = sa / (sa - sb);
      out.push(add(a, scale(sub(b, a), t)));
    }
  }
  return dedupe(out);
}

function capFace(points, outward) {
  const pts = dedupe(points);
  if (pts.length < 3) return null;
  const c = scale(pts.reduce(add, [0, 0, 0]), 1 / pts.length);
  const u = unit(sub(pts[0], c));
  const v = cross(outward, u);
  pts.sort((p, q) => Math.atan2(dot(sub(p, c), v), dot(sub(p, c), u)) - Math.atan2(dot(sub(q, c), v), dot(sub(q, c), u)));
  return { pts, color: null };
}

// Split a convex part by plane n·p = d. Returns [below, above]; either may be null.
export function splitConvex(part, n, d) {
  let min = Infinity, max = -Infinity;
  for (const f of part.faces) for (const p of f.pts) { const s = dot(p, n) - d; min = Math.min(min, s); max = Math.max(max, s); }
  if (max <= EPS) return [part, null];
  if (min >= -EPS) return [null, part];
  const halves = [false, true].map(keepAbove => {
    const faces = [];
    const onPlane = [];
    for (const f of part.faces) {
      const pts = clipPolygon(f.pts, n, d, keepAbove);
      for (const p of pts) if (Math.abs(dot(p, n) - d) <= 1e-9) onPlane.push(p);
      if (pts.length >= 3 && polygonArea(pts) > 1e-12) faces.push({ pts, color: f.color });
    }
    const cap = capFace(onPlane, keepAbove ? scale(n, -1) : n);
    if (cap) faces.push(cap);
    return { faces };
  });
  return halves.map(h => (polyhedronVolume(h) > 1e-10 ? h : null));
}

// Box body using the vertex numbering and face order transcribed from pCubes
// Figures/Cube.xml / Figures/Cuboid.xml + Figures/Scripts/Cu*_Coordinates.inc:
//   vertex i = (bit2 ? +WX : -WX, bit1 ? +WY : -WY, bit0 ? +WZ : -WZ)
//   faces [0]-X [1]+X [2]-Y [3]+Y [4]-Z [5]+Z with VertexIndexes below.
export const BOX_FACE_VERTEX_INDEXES = [[0, 1, 3, 2], [5, 4, 6, 7], [1, 0, 4, 5], [2, 3, 7, 6], [0, 2, 6, 4], [3, 1, 5, 7]];
export function boxPart(wx, wy, wz, colors) {
  if (![wx, wy, wz].every(w => Number.isFinite(w) && w > 0)) throw new Error('box half-widths must be positive');
  if (!Array.isArray(colors) || colors.length !== 6) throw new Error('box needs 6 colors');
  const v = i => [(i & 4 ? 1 : -1) * wx, (i & 2 ? 1 : -1) * wy, (i & 1 ? 1 : -1) * wz];
  return { faces: BOX_FACE_VERTEX_INDEXES.map((ix, k) => ({ pts: ix.map(v), color: colors[k] })) };
}

const ALLOWED_DEF_KEYS = new Set(['id', 'name', 'source', 'body', 'axes', 'notes']);
const ALLOWED_AXIS_KEYS = new Set(['normal', 'planes', 'turning', 'fixed']);

export function validateDefinition(def) {
  for (const k of Object.keys(def)) if (!ALLOWED_DEF_KEYS.has(k)) throw new Error(`unsupported definition key: ${k}`);
  if (!def.body || def.body.kind !== 'box') throw new Error('only box bodies are supported');
  if (!Array.isArray(def.axes) || !def.axes.length) throw new Error('axes required');
  for (const ax of def.axes) {
    for (const k of Object.keys(ax)) if (!ALLOWED_AXIS_KEYS.has(k)) throw new Error(`unsupported axis key: ${k}`);
    if (!Array.isArray(ax.normal) || ax.normal.length !== 3 || !ax.normal.every(Number.isFinite)) throw new Error('bad axis normal');
    if (!Array.isArray(ax.planes) || !ax.planes.length) throw new Error('planes required');
    for (let i = 1; i < ax.planes.length; i++) if (!(ax.planes[i] > ax.planes[i - 1])) throw new Error('planes must be strictly ascending');
    const layers = ax.planes.length + 1;
    if (!(ax.turning.length === 1 || ax.turning.length === layers)) throw new Error('turning angle count must be 1 or layer count');
    for (const a of ax.turning) {
      if (!Number.isFinite(a) || a < 0) throw new Error('bad turning angle');
      if (a > 0 && Math.abs((2 * Math.PI / a) - Math.round(2 * Math.PI / a)) > 1e-9) throw new Error('turning angle must divide 2*pi');
    }
    for (const l of ax.fixed || []) if (!Number.isInteger(l) || l < 0 || l >= layers) throw new Error('bad fixed layer');
  }
}

export class StaticAxisPuzzle {
  constructor(def) {
    validateDefinition(def);
    this.def = def;
    const { wx, wy, wz, colors } = def.body;
    this.axes = def.axes.map((ax, index) => {
      const layers = ax.planes.length + 1;
      return {
        index,
        normal: unit(ax.normal),
        planes: ax.planes.slice(),
        layers,
        turning: Array.from({ length: layers }, (_, l) => (ax.turning.length === 1 ? ax.turning[0] : ax.turning[l])),
        fixed: new Set(ax.fixed || []),
      };
    });
    // SplitByAxes: split every part by every plane of every axis.
    let parts = [boxPart(wx, wy, wz, colors)];
    for (const ax of this.axes) for (const d of ax.planes) {
      parts = parts.flatMap(p => splitConvex(p, ax.normal, d).filter(Boolean));
    }
    this.parts = parts.map((p, index) => ({
      index,
      faces: p.faces.map(f => ({ pts: f.pts, color: f.color, normal: unit(polygonNormal(f.pts)), centroid: polygonCentroid(f.pts), area: polygonArea(f.pts) })),
      vertices: dedupe(p.faces.flatMap(f => f.pts)),
      volume: polyhedronVolume(p),
    }));
    this.buildGroup();
    this.poses = this.parts.map(() => 0);
    this.homeSignatures = this.orientationSignatures();
  }

  // Finite rotation group generated by all elementary turns; poses are group indexes.
  buildGroup() {
    this.group = [IDENTITY];
    const index = new Map([[matKey(IDENTITY), 0]]);
    const gens = [];
    this.turnRotation = new Map();
    for (const ax of this.axes) for (let l = 0; l < ax.layers; l++) {
      if (ax.fixed.has(l) || !(ax.turning[l] > 0)) continue;
      for (const dir of [1, -1]) {
        const m = rotationMatrix(ax.normal, dir * ax.turning[l]);
        gens.push(m);
        this.turnRotation.set(`${ax.index}:${l}:${dir}`, m);
      }
    }
    for (let i = 0; i < this.group.length; i++) {
      for (const g of gens) {
        const m = mat3Mul(g, this.group[i]);
        const k = matKey(m);
        if (!index.has(k)) {
          if (this.group.length >= 512) throw new Error('rotation group is not small/finite; rejected');
          index.set(k, this.group.length);
          this.group.push(m.map(v => Math.round(v * 1e12) / 1e12));
        }
      }
    }
    this.groupIndex = index;
    this.turnIndex = new Map();
    for (const [key, m] of this.turnRotation) this.turnIndex.set(key, index.get(matKey(m)));
    this.mulTable = this.group.map(a => this.group.map(b => index.get(matKey(mat3Mul(a, b)))));
  }

  rotationOf(part) { return this.group[this.poses[part]]; }
  worldPoint(part, p) { return mat3Vec(this.rotationOf(part), p); }

  // Layer of part on axis, or null if it straddles one of the axis planes.
  layerOf(axisIndex, part) {
    const ax = this.axes[axisIndex];
    let min = Infinity, max = -Infinity;
    for (const v of this.parts[part].vertices) { const s = dot(this.worldPoint(part, v), ax.normal); min = Math.min(min, s); max = Math.max(max, s); }
    for (let l = 0; l < ax.layers; l++) {
      const lo = l === 0 ? -Infinity : ax.planes[l - 1];
      const hi = l === ax.layers - 1 ? Infinity : ax.planes[l];
      if (min >= lo - 1e-6 && max <= hi + 1e-6) return l;
    }
    return null;
  }

  // Returns { legal, reason, moving }
  check(move) {
    const ax = this.axes[move?.axis];
    if (!ax) return { legal: false, reason: 'no such axis', moving: [] };
    if (!Number.isInteger(move.layer) || move.layer < 0 || move.layer >= ax.layers) return { legal: false, reason: 'no such layer', moving: [] };
    if (move.dir !== 1 && move.dir !== -1) return { legal: false, reason: 'dir must be +1 or -1', moving: [] };
    if (ax.fixed.has(move.layer)) return { legal: false, reason: 'fixed layer', moving: [] };
    if (!(ax.turning[move.layer] > 0)) return { legal: false, reason: 'non-turning layer', moving: [] };
    const moving = [];
    for (let i = 0; i < this.parts.length; i++) {
      const l = this.layerOf(ax.index, i);
      if (l === null) {
        // A straddling part blocks only if it crosses this layer's boundary planes.
        const lo = move.layer === 0 ? null : ax.planes[move.layer - 1];
        const hi = move.layer === ax.layers - 1 ? null : ax.planes[move.layer];
        let min = Infinity, max = -Infinity;
        for (const v of this.parts[i].vertices) { const s = dot(this.worldPoint(i, v), ax.normal); min = Math.min(min, s); max = Math.max(max, s); }
        for (const b of [lo, hi]) if (b !== null && min < b - 1e-6 && max > b + 1e-6) return { legal: false, reason: 'blocked', moving: [] };
      } else if (l === move.layer) moving.push(i);
    }
    if (!moving.length) return { legal: false, reason: 'empty layer', moving: [] };
    return { legal: true, reason: null, moving };
  }

  legalMoves() {
    const out = [];
    for (const ax of this.axes) for (let l = 0; l < ax.layers; l++) for (const dir of [1, -1]) {
      const m = { axis: ax.index, layer: l, dir };
      if (this.check(m).legal) out.push(m);
    }
    return out;
  }

  turn(move) {
    const c = this.check(move);
    if (!c.legal) return false;
    const g = this.turnIndex.get(`${move.axis}:${move.layer}:${move.dir}`);
    for (const i of c.moving) this.poses[i] = this.mulTable[g][this.poses[i]];
    return true;
  }

  static inverse(move) { return { axis: move.axis, layer: move.layer, dir: -move.dir }; }
  angleOf(move) { return move.dir * this.axes[move.axis].turning[move.layer]; }

  reset() { this.poses.fill(0); }
  snapshot() { return this.poses.slice(); }
  restore(p) { if (p.length !== this.poses.length) throw new Error('bad snapshot'); this.poses = p.slice(); }
  isHome() { return this.poses.every(p => p === 0); }

  stickers() {
    const out = [];
    for (const part of this.parts) part.faces.forEach((f, fi) => {
      if (f.color == null) return;
      const R = this.rotationOf(part.index);
      out.push({ part: part.index, face: fi, color: f.color, centroid: mat3Vec(R, f.centroid), normal: mat3Vec(R, f.normal), area: f.area });
    });
    return out;
  }

  signature(transform = IDENTITY) {
    const q = v => { const r = Math.round(v * 1000); return Object.is(r, -0) ? 0 : r; };
    return this.stickers().map(s => {
      const c = mat3Vec(transform, s.centroid), n = mat3Vec(transform, s.normal);
      return `${s.color}@${c.map(q)}/${n.map(q)}`;
    }).sort().join('|');
  }

  // Home appearance under the 24 proper rotations of the cube frame, so a
  // whole-body reorientation of a solved puzzle still counts as solved.
  orientationSignatures() {
    const set = new Set();
    for (const m of cubeRotations()) set.add(this.signature(m));
    return set;
  }
  isSolved() { return this.isHome() || this.homeSignatures.has(this.signature()); }
}

export function cubeRotations() {
  const out = [];
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const p of perms) for (let s = 0; s < 8; s++) {
    const m = new Array(9).fill(0);
    for (let r = 0; r < 3; r++) m[r * 3 + p[r]] = (s >> r) & 1 ? -1 : 1;
    const det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    if (det === 1) out.push(m);
  }
  return out;
}
