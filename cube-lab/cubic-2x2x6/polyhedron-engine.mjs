// Reusable 3D rigid-polyhedron, planar-cut, dynamic-bandage, wide-band, and
// 24-orientation source-correct solved-goal simulator mechanism.
// Simulator only — no solver.

const LAYER_TOL = 1e-4;

export const vAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vScale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const vDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vCross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const vLen = a => Math.hypot(a[0], a[1], a[2]);
export function vNorm(a) {
  const len = vLen(a);
  return len > 1e-12 ? [a[0] / len, a[1] / len, a[2] / len] : [0, 0, 1];
}

export const IDENTITY_MAT3 = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);

export function mat3MulVec(m, v) {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

export function snapOrthonormal(m) {
  const snapped = m.map(v => {
    if (Math.abs(v) < 1e-7) return 0;
    if (Math.abs(v - 1) < 1e-7) return 1;
    if (Math.abs(v + 1) < 1e-7) return -1;
    return v;
  });
  if (snapped.every(v => v === 0 || v === 1 || v === -1)) return snapped;
  const r0 = vNorm([m[0], m[1], m[2]]);
  let r1 = [m[3], m[4], m[5]];
  r1 = vNorm(vSub(r1, vScale(r0, vDot(r1, r0))));
  const r2 = vCross(r0, r1);
  return [...r0, ...r1, ...r2];
}

export function mat3Mul(a, b) {
  const out = new Array(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] =
        a[r * 3 + 0] * b[0 * 3 + c] +
        a[r * 3 + 1] * b[1 * 3 + c] +
        a[r * 3 + 2] * b[2 * 3 + c];
    }
  }
  return snapOrthonormal(out);
}

export function axisAngleMat3(axis, angle) {
  const [x, y, z] = vNorm(axis);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return snapOrthonormal([
    t * x * x + c,     t * x * y - s * z, t * x * z + s * y,
    t * x * y + s * z, t * y * y + c,     t * y * z - s * x,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c,
  ]);
}

// All 24 chiral octahedral rotation matrices in SO(3) for pCubes orientation-invariant solved checking.
export const GLOBAL_ROTATIONS_24 = (() => {
  const perms = [
    [0, 1, 2, 1], [1, 2, 0, 1], [2, 0, 1, 1],
    [1, 0, 2, -1], [2, 1, 0, -1], [0, 2, 1, -1],
  ];
  const out = [];
  for (const [p0, p1, p2, par] of perms) {
    for (const s0 of [-1, 1]) {
      for (const s1 of [-1, 1]) {
        for (const s2 of [-1, 1]) {
          if (s0 * s1 * s2 !== par) continue;
          const m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
          m[0 * 3 + p0] = s0;
          m[1 * 3 + p1] = s1;
          m[2 * 3 + p2] = s2;
          out.push(Object.freeze(m));
        }
      }
    }
  }
  return Object.freeze(out);
})();

export function polygonNormal(points) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return vNorm([nx, ny, nz]);
}

export function polygonArea(points) {
  if (points.length < 3) return 0;
  const p0 = points[0];
  let sx = 0, sy = 0, sz = 0;
  for (let i = 1; i + 1 < points.length; i++) {
    const c = vCross(vSub(points[i], p0), vSub(points[i + 1], p0));
    sx += c[0]; sy += c[1]; sz += c[2];
  }
  return 0.5 * Math.hypot(sx, sy, sz);
}

export function polygonCentroid(points) {
  let x = 0, y = 0, z = 0;
  for (const p of points) {
    x += p[0]; y += p[1]; z += p[2];
  }
  const n = points.length || 1;
  return [x / n, y / n, z / n];
}

export function createPartFromFaces(faces, visible = true) {
  const validFaces = [];
  for (const f of faces) {
    if (!f.points || f.points.length < 3) continue;
    if (polygonArea(f.points) <= 1e-9) continue;
    validFaces.push({
      points: f.points.map(p => [p[0], p[1], p[2]]),
      normal: f.normal ? [...f.normal] : polygonNormal(f.points),
      color: f.color ?? -1,
    });
  }
  if (!validFaces.length) return null;
  const vertices = [];
  for (const f of validFaces) {
    for (const p of f.points) {
      if (!vertices.some(q => vLen(vSub(p, q)) < 1e-5)) vertices.push(p);
    }
  }
  return {
    faces: validFaces,
    vertices,
    center: polygonCentroid(vertices),
    visible,
  };
}

// Create an axis-aligned box [x1, x2] x [y1, y2] x [z1, z2] with pCubes face color order:
// [ -X (Red), +X (Orange), -Y (Blue), +Y (Green), -Z (Yellow), +Z (White) ]
export function createBoxPart([x1, x2], [y1, y2], [z1, z2], colors, visible = true) {
  const v = [
    [x1, y1, z1], [x1, y1, z2], [x1, y2, z1], [x1, y2, z2],
    [x2, y1, z1], [x2, y1, z2], [x2, y2, z1], [x2, y2, z2],
  ];
  const defs = [
    [[0, 1, 3, 2], [-1, 0, 0], colors[0]],
    [[5, 4, 6, 7], [1, 0, 0], colors[1]],
    [[1, 0, 4, 5], [0, -1, 0], colors[2]],
    [[2, 3, 7, 6], [0, 1, 0], colors[3]],
    [[0, 2, 6, 4], [0, 0, -1], colors[4]],
    [[3, 1, 5, 7], [0, 0, 1], colors[5]],
  ];
  return createPartFromFaces(
    defs.map(([idx, normal, color]) => ({
      points: idx.map(i => v[i]),
      normal,
      color: color ?? -1,
    })),
    visible
  );
}

export function isGrayPart(part) {
  return part.faces.every(f => f.color === null || f.color === undefined || f.color < 0);
}

function quantize(x, scale = 400) {
  const v = Math.round(x * scale);
  return v === 0 ? 0 : v;
}

// Compute canonical geometric + painted-surface signature under global rotation globalRot.
// Captures both visible part bounding envelopes (for unpainted/shape-shifting pieces)
// and visible painted sticker centroids/normals/colors.
function computeWorldSignature(parts, partMats, globalRot = IDENTITY_MAT3) {
  const stickerItems = [];
  const boxItems = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part.visible) continue;
    const mat = globalRot === IDENTITY_MAT3 ? partMats[i] : mat3Mul(globalRot, partMats[i]);

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const v of part.vertices) {
      const w = mat3MulVec(mat, v);
      if (w[0] < minX) minX = w[0];
      if (w[0] > maxX) maxX = w[0];
      if (w[1] < minY) minY = w[1];
      if (w[1] > maxY) maxY = w[1];
      if (w[2] < minZ) minZ = w[2];
      if (w[2] > maxZ) maxZ = w[2];
    }
    boxItems.push(
      `${quantize(minX)},${quantize(minY)},${quantize(minZ)}..${quantize(maxX)},${quantize(maxY)},${quantize(maxZ)}`
    );

    for (const face of part.faces) {
      if (face.color === undefined || face.color === null || face.color < 0) continue;
      const wc = mat3MulVec(mat, polygonCentroid(face.points));
      const wn = mat3MulVec(mat, face.normal);
      stickerItems.push(
        `${quantize(wc[0])},${quantize(wc[1])},${quantize(wc[2])}|` +
        `${quantize(wn[0], 50)},${quantize(wn[1], 50)},${quantize(wn[2], 50)}:${face.color}`
      );
    }
  }
  boxItems.sort();
  stickerItems.sort();
  return `${boxItems.join(';')}#${stickerItems.join(';')}`;
}

export class PuzzleSimulator {
  constructor(definition) {
    this.meta = definition.meta ?? { name: 'Shard 0 Batch 2 Puzzle' };
    this.baseParts = definition.parts;
    this.baseAxes = definition.axes.map((ax, id) => {
      const planes = [...ax.planes].sort((a, b) => a - b);
      const layerCount = planes.length + 1;
      const fixedLayers = new Set(ax.fixedLayers ?? []);
      const coupledMap = new Map();
      for (let l = 0; l < layerCount; l++) coupledMap.set(l, [l]);
      for (const group of ax.coupledLayers ?? []) {
        const uniq = [...new Set(group)].filter(l => l >= 0 && l < layerCount).sort((a, b) => a - b);
        if (uniq.length > 1) {
          for (const l of uniq) coupledMap.set(l, uniq);
        }
      }
      return {
        id,
        label: ax.label ?? `A${id + 1}`,
        baseNormal: vNorm(ax.normal),
        planes,
        layerCount,
        layerAngles: ax.layerAngles.slice(0, layerCount),
        fixedLayers,
        turnAxesWithLayer: ax.turnAxesWithLayer ?? null,
        coupledMap,
      };
    });

    this.partMats = this.baseParts.map(() => [...IDENTITY_MAT3]);
    this.axisMats = this.baseAxes.map(() => [...IDENTITY_MAT3]);

    // Precompute all 24 globally rotated solved signatures (pCubes orientation-invariant solved goal).
    this.solvedSignatures = new Set();
    for (const gRot of GLOBAL_ROTATIONS_24) {
      this.solvedSignatures.add(computeWorldSignature(this.baseParts, this.partMats, gRot));
    }

    this.allCandidateMoves = this.#buildCandidateMoves();
  }

  #buildCandidateMoves() {
    const candidates = [];
    for (const ax of this.baseAxes) {
      const seenSets = new Set();
      for (let layer = 0; layer < ax.layerCount; layer++) {
        const coupled = ax.coupledMap.get(layer);
        const setKey = coupled.join(',');
        if (seenSets.has(setKey)) continue;
        seenSets.add(setKey);
        if (coupled.some(l => ax.fixedLayers.has(l))) continue;
        const baseAngle = ax.layerAngles[layer];
        if (!baseAngle || Math.abs(baseAngle) < 1e-6) continue;
        const order = Math.round((2 * Math.PI) / Math.abs(baseAngle));
        if (order < 2 || order > 24) continue;
        const stepsList = order === 2 ? [1] : order === 4 ? [1, -1, 2] : [1, -1];
        for (const steps of stepsList) {
          const angle = steps === 2 && order === 4 ? Math.PI : steps * Math.abs(baseAngle);
          const repLayer = coupled[0];
          const layerTag = coupled.length > 1 ? `[${coupled.map(l => l + 1).join('+')}]` : `${repLayer + 1}`;
          const suffix = order === 2 ? '2' : steps === 2 ? '2' : steps < 0 ? "'" : '';
          candidates.push({
            axis: ax.id,
            layer: repLayer,
            layers: coupled,
            steps,
            order,
            baseAngle: Math.abs(baseAngle),
            angle,
            label: `${ax.label}${layerTag}${suffix}`,
          });
        }
      }
    }
    return candidates;
  }

  reset() {
    for (let i = 0; i < this.partMats.length; i++) this.partMats[i] = [...IDENTITY_MAT3];
    for (let i = 0; i < this.axisMats.length; i++) this.axisMats[i] = [...IDENTITY_MAT3];
  }

  cloneState() {
    return {
      partMats: this.partMats.map(m => [...m]),
      axisMats: this.axisMats.map(m => [...m]),
    };
  }

  restoreState(snapshot) {
    this.partMats = snapshot.partMats.map(m => [...m]);
    this.axisMats = snapshot.axisMats.map(m => [...m]);
  }

  isHomePose() {
    for (const m of this.partMats) {
      for (let k = 0; k < 9; k++) {
        if (Math.abs(m[k] - IDENTITY_MAT3[k]) > 1e-5) return false;
      }
    }
    return true;
  }

  isSolved() {
    return this.solvedSignatures.has(computeWorldSignature(this.baseParts, this.partMats));
  }

  currentAxisNormal(axisId) {
    const ax = this.baseAxes[axisId];
    return vNorm(mat3MulVec(this.axisMats[axisId], ax.baseNormal));
  }

  // Parse string labels including dynamic wide-band labels like "X[1-3]", "X[1-3]'", "X[1-3]2", or "Z32".
  #parseMoveLabel(label) {
    const exact = this.allCandidateMoves.find(m => m.label === label);
    if (exact) return exact;
    for (const ax of this.baseAxes) {
      if (!label.startsWith(ax.label)) continue;
      const rest = label.slice(ax.label.length);
      const m = rest.match(/^(?:\[(\d+)-(\d+)\]|(\d+))('|2)?$/);
      if (!m) continue;
      let layers;
      if (m[1] !== undefined) {
        const a = Number(m[1]) - 1, b = Number(m[2]) - 1;
        layers = [];
        for (let l = a; l <= b; l++) layers.push(l);
      } else {
        layers = [Number(m[3]) - 1];
      }
      const suf = m[4] ?? '';
      const steps = suf === "'" ? -1 : suf === '2' ? 2 : 1;
      return this.normalizeMove({ axis: ax.id, layers, steps });
    }
    return null;
  }

  normalizeMove(move) {
    if (!move) return null;
    if (typeof move === 'string') return this.#parseMoveLabel(move);
    const ax = this.baseAxes[move.axis];
    if (!ax) return null;
    let layers;
    if (Array.isArray(move.layers) && move.layers.length > 0) {
      const expanded = new Set();
      for (const l of move.layers) {
        if (!Number.isInteger(l) || l < 0 || l >= ax.layerCount) return null;
        for (const c of ax.coupledMap.get(l)) expanded.add(c);
      }
      layers = [...expanded].sort((a, b) => a - b);
    } else {
      const baseLayer = move.layer;
      if (!Number.isInteger(baseLayer) || baseLayer < 0 || baseLayer >= ax.layerCount) return null;
      layers = ax.coupledMap.get(baseLayer);
    }
    if (layers.length === 0 || layers.length >= ax.layerCount) return null;
    if (layers.some(l => ax.fixedLayers.has(l))) return null;
    const baseAngle = Math.max(...layers.map(l => Math.abs(ax.layerAngles[l] ?? 0)));
    if (baseAngle < 1e-6 || layers.some(l => Math.abs(ax.layerAngles[l] ?? 0) < 1e-6)) return null;
    const order = Math.round((2 * Math.PI) / baseAngle);
    let steps = move.steps ?? 1;
    if (order === 2 && (Math.abs(steps) === 1 || Math.abs(steps) === 2)) steps = 1;
    const angle = move.angle ?? (steps === 2 && order === 4 ? Math.PI : steps * baseAngle);
    const isContiguous = layers.length > 1 && layers.every((l, i) => i === 0 || l === layers[i - 1] + 1);
    const layerTag = layers.length === 1
      ? `${layers[0] + 1}`
      : isContiguous
        ? `[${layers[0] + 1}-${layers.at(-1) + 1}]`
        : `[${layers.map(l => l + 1).join('+')}]`;
    const suffix = order === 2 ? '2' : steps === 2 ? '2' : steps < 0 ? "'" : '';
    return {
      axis: ax.id,
      layer: layers[0],
      layers,
      steps,
      order,
      baseAngle,
      angle,
      label: `${ax.label}${layerTag}${suffix}`,
    };
  }

  inverseMove(move) {
    const norm = this.normalizeMove(move);
    if (!norm) return null;
    if (norm.order === 2 || (norm.order === 4 && Math.abs(norm.steps) === 2)) {
      return { ...norm, angle: -norm.angle };
    }
    return this.normalizeMove({
      axis: norm.axis,
      layers: norm.layers,
      steps: -norm.steps,
    });
  }

  classifyMovingParts(move) {
    const norm = this.normalizeMove(move);
    if (!norm) return null;
    const ax = this.baseAxes[norm.axis];
    const n = this.currentAxisNormal(norm.axis);
    const planes = ax.planes;
    const m = planes.length;
    const inSet = new Set(norm.layers);

    const activePlanes = [];
    for (let p = 0; p < m; p++) {
      if (inSet.has(p) !== inSet.has(p + 1)) {
        activePlanes.push(planes[p]);
      }
    }

    const moving = new Uint8Array(this.baseParts.length);
    for (let i = 0; i < this.baseParts.length; i++) {
      const part = this.baseParts[i];
      const mat = this.partMats[i];
      let minProj = Infinity, maxProj = -Infinity;
      for (const v of part.vertices) {
        const proj = vDot(mat3MulVec(mat, v), n);
        if (proj < minProj) minProj = proj;
        if (proj > maxProj) maxProj = proj;
      }
      for (const dp of activePlanes) {
        if (minProj < dp - LAYER_TOL && maxProj > dp + LAYER_TOL) {
          return null; // Blocked by straddling part
        }
      }
      const midProj = 0.5 * (minProj + maxProj);
      let slab = 0;
      while (slab < m && midProj > planes[slab]) slab++;
      moving[i] = inSet.has(slab) ? 1 : 0;
    }
    return moving;
  }

  canTurn(move) {
    return this.classifyMovingParts(move) !== null;
  }

  turn(move) {
    const norm = this.normalizeMove(move);
    if (!norm) return false;
    const moving = this.classifyMovingParts(norm);
    if (!moving) return false;

    const ax = this.baseAxes[norm.axis];
    const n = this.currentAxisNormal(norm.axis);
    const rot = axisAngleMat3(n, norm.angle);

    for (let i = 0; i < this.partMats.length; i++) {
      if (moving[i]) this.partMats[i] = mat3Mul(rot, this.partMats[i]);
    }
    if (ax.turnAxesWithLayer !== null && norm.layers.includes(ax.turnAxesWithLayer)) {
      for (let a = 0; a < this.baseAxes.length; a++) {
        this.axisMats[a] = mat3Mul(rot, this.axisMats[a]);
      }
    }
    return true;
  }

  // Apply an unconditional whole-puzzle rotation around axisId (all layers 0..layerCount-1) for testing orientation invariance.
  rotateWholePuzzle(axisId, quarterSteps = 1) {
    const ax = this.baseAxes[axisId];
    if (!ax) return false;
    const n = this.currentAxisNormal(axisId);
    const rot = axisAngleMat3(n, quarterSteps * (Math.PI / 2));
    for (let i = 0; i < this.partMats.length; i++) {
      this.partMats[i] = mat3Mul(rot, this.partMats[i]);
    }
    return true;
  }

  openPlaneIndices(axisId) {
    const ax = this.baseAxes[axisId];
    const n = this.currentAxisNormal(axisId);
    const planes = ax.planes;
    const straddled = new Uint8Array(planes.length);
    for (let i = 0; i < this.baseParts.length; i++) {
      const part = this.baseParts[i];
      const mat = this.partMats[i];
      let minProj = Infinity, maxProj = -Infinity;
      for (const v of part.vertices) {
        const proj = vDot(mat3MulVec(mat, v), n);
        if (proj < minProj) minProj = proj;
        if (proj > maxProj) maxProj = proj;
      }
      for (let p = 0; p < planes.length; p++) {
        if (!straddled[p] && minProj < planes[p] - LAYER_TOL && maxProj > planes[p] + LAYER_TOL) {
          straddled[p] = 1;
        }
      }
    }
    const open = [];
    for (let p = 0; p < planes.length; p++) {
      if (!straddled[p]) open.push(p);
    }
    return open;
  }

  legalMoves() {
    const legal = [];
    const seen = new Set();
    const pushIfLegal = mv => {
      if (!mv || seen.has(mv.label)) return;
      if (this.canTurn(mv)) {
        seen.add(mv.label);
        legal.push(mv);
      }
    };

    for (const m of this.allCandidateMoves) pushIfLegal(m);

    for (const ax of this.baseAxes) {
      if (ax.planes.length < 2) continue;
      const open = this.openPlaneIndices(ax.id);
      if (open.length === 0) continue;
      const boundaries = [-1, ...open, ax.planes.length];
      for (let b = 0; b + 1 < boundaries.length; b++) {
        const lo = boundaries[b] + 1;
        const hi = boundaries[b + 1];
        if (hi <= lo) continue;
        const band = [];
        for (let l = lo; l <= hi; l++) band.push(l);
        if (band.length >= ax.layerCount) continue;
        const probe = this.normalizeMove({ axis: ax.id, layers: band, steps: 1 });
        if (!probe) continue;
        const stepsList = probe.order === 2 ? [1] : probe.order === 4 ? [1, -1, 2] : [1, -1];
        for (const steps of stepsList) {
          pushIfLegal(this.normalizeMove({ axis: ax.id, layers: band, steps }));
        }
      }
    }
    return legal;
  }

  scramble(length = 20, random = Math.random) {
    const snapshot = this.cloneState();
    const sequence = [];
    for (let step = 0; step < length; step++) {
      const legal = this.legalMoves();
      if (!legal.length) break;
      const last = sequence.at(-1);
      const filtered = last
        ? legal.filter(m => !(m.axis === last.axis && m.layers.join(',') === last.layers.join(',')))
        : legal;
      const pool = filtered.length ? filtered : legal;
      const chosen = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
      this.turn(chosen);
      sequence.push(chosen);
    }
    this.restoreState(snapshot);
    return sequence;
  }

  movesForPart(partIndex) {
    if (partIndex < 0 || partIndex >= this.baseParts.length) return [];
    const part = this.baseParts[partIndex];
    const mat = this.partMats[partIndex];
    const worldCenter = mat3MulVec(mat, part.center);
    const matches = [];

    for (const ax of this.baseAxes) {
      const n = this.currentAxisNormal(ax.id);
      const proj = vDot(worldCenter, n);
      let slab = 0;
      while (slab < ax.planes.length && proj > ax.planes[slab]) slab++;
      const coupled = ax.coupledMap.get(slab);
      if (coupled.some(l => ax.fixedLayers.has(l))) continue;
      const baseAngle = Math.abs(ax.layerAngles[slab] ?? 0);
      if (baseAngle < 1e-6) continue;

      let forwardMove = this.normalizeMove({ axis: ax.id, layer: slab, steps: 1 });
      let legal = forwardMove ? this.canTurn(forwardMove) : false;
      if (!legal && ax.planes.length >= 2) {
        const open = this.openPlaneIndices(ax.id);
        if (open.length > 0) {
          const boundaries = [-1, ...open, ax.planes.length];
          for (let b = 0; b + 1 < boundaries.length; b++) {
            const lo = boundaries[b] + 1;
            const hi = boundaries[b + 1];
            if (slab >= lo && slab <= hi && (hi - lo + 1) < ax.layerCount) {
              const band = [];
              for (let l = lo; l <= hi; l++) band.push(l);
              const wideMove = this.normalizeMove({ axis: ax.id, layers: band, steps: 1 });
              if (wideMove && this.canTurn(wideMove)) {
                forwardMove = wideMove;
                legal = true;
              }
              break;
            }
          }
        }
      }
      if (forwardMove) {
        matches.push({
          axisId: ax.id,
          axisNormal: n,
          layer: forwardMove.layer,
          layers: forwardMove.layers,
          forwardMove,
          legal,
        });
      }
    }
    return matches;
  }
}
