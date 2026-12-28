export const SOLVED_NEAR_TOL = 1e-4;

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function len3(v) {
  return Math.hypot(v[0], v[1], v[2]);
}

function unit3(v) {
  const l = len3(v);
  if (l < 1e-12) throw new RangeError('Zero-length vector in saved-state basis.');
  return [v[0] / l, v[1] / l, v[2] / l];
}

function polyNormal(poly) {
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    nx += (p[1] - q[1]) * (p[2] + q[2]);
    ny += (p[2] - q[2]) * (p[0] + q[0]);
    nz += (p[0] - q[0]) * (p[1] + q[1]);
  }
  const l = Math.hypot(nx, ny, nz);
  return l > 1e-12 ? [nx / l, ny / l, nz / l] : [0, 0, 1];
}

function polyVertexAverage(poly) {
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const pt of poly) {
    sx += pt[0];
    sy += pt[1];
    sz += pt[2];
  }
  const inv = poly.length ? 1 / poly.length : 0;
  return [sx * inv, sy * inv, sz * inv];
}

function isColoredFace(face) {
  if (!face || face.color === undefined || face.color === null) return false;
  if (typeof face.color === 'number') return face.color >= 0;
  return face.color !== '-1' && face.color !== '';
}

export function isNearVec3(a, b, tol = SOLVED_NEAR_TOL) {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < tol;
}

export function isNearOppositeVec3(a, b, tol = SOLVED_NEAR_TOL) {
  return Math.abs(a[0] + b[0]) + Math.abs(a[1] + b[1]) + Math.abs(a[2] + b[2]) < tol;
}

function sameOrientedPlane(n1, d1, n2, d2, tol = SOLVED_NEAR_TOL) {
  return isNearVec3(n1, n2, tol) && Math.abs(d1 - d2) < tol;
}

/**
 * Independent JS implementation of TSolvedState.CalcFromPuzzle(Puzzle).
 * Projects colored face vertex-averages (vc) and unit normals (vn) onto
 * the orthonormal basis derived from worldAxes[0] and worldAxes[1].
 */
export function calcSolvedStateFromWorld(worldParts, worldAxes) {
  if (!Array.isArray(worldAxes) || worldAxes.length < 2) {
    return {
      valid: false,
      error: 'TSolvedState.CalcFromPuzzle: Axes.Count < 2',
      uniqueColors: [],
      facesProperties: [],
    };
  }
  const e1 = unit3(worldAxes[0].normal);
  const a2 = unit3(worldAxes[1].normal);
  const c12 = cross3(e1, a2);
  if (len3(c12) <= SOLVED_NEAR_TOL) {
    return {
      valid: false,
      error: "TSolvedState.CalcFromPuzzle: first and second axes can't be parallel",
      uniqueColors: [],
      facesProperties: [],
    };
  }
  const e2 = unit3(c12);
  const e3 = unit3(cross3(e1, e2));

  const uniqueColors = [];
  let lastColor = -1;
  for (const part of worldParts) {
    if (part.visible === false) continue;
    for (const face of part.faces) {
      if (!isColoredFace(face)) continue;
      if (face.color !== lastColor) {
        if (!uniqueColors.includes(face.color)) uniqueColors.push(face.color);
        lastColor = face.color;
      }
    }
  }

  const colorMap = new Map(uniqueColors.map((c, idx) => [c, idx]));
  const facesProperties = [];
  for (const part of worldParts) {
    for (const face of part.faces) {
      if (!isColoredFace(face)) continue;
      const vAvg = polyVertexAverage(face.polygon);
      const nUnit = face.normal ? unit3(face.normal) : polyNormal(face.polygon);
      facesProperties.push({
        vc: [dot3(vAvg, e1), dot3(vAvg, e2), dot3(vAvg, e3)],
        vn: [dot3(nUnit, e1), dot3(nUnit, e2), dot3(nUnit, e3)],
        colorIndex: colorMap.has(face.color) ? colorMap.get(face.color) : -1,
      });
    }
  }

  return {
    valid: true,
    error: null,
    basis: { e1, e2, e3 },
    uniqueColors,
    faceCount: facesProperties.length,
    facesProperties,
  };
}

export function extractWorldPartsFromSimulator(sim) {
  const hasColoredFaces = sim.parts.some(p => p.visible !== false && p.faces.some(f => f.color >= 0));
  let stickerCursor = 0;
  return sim.parts.map((part, pIdx) => {
    const xformPt = sim.transformFor({ part: pIdx });
    const xformDir = sim.transformDirFor({ part: pIdx });
    const faces = [];
    for (const face of part.faces) {
      let color = face.color;
      if (part.visible !== false && (!hasColoredFaces || face.color >= 0) && stickerCursor < sim.stickers.length) {
        color = sim.state[stickerCursor++];
      }
      if (color < 0) continue;
      const polygon = face.polygon.map(pt => xformPt(pt));
      const normal = face.normal ? xformDir(face.normal) : polyNormal(polygon);
      faces.push({
        color,
        polygon,
        normal,
        allEdgesVisible: face.allEdgesVisible !== false,
      });
    }
    return {
      visible: part.visible !== false,
      faces,
    };
  });
}

/**
 * Extract current world-space parts & axes directly from a DynamicSimulator instance.
 */
export function calcSolvedStateFromSimulator(sim) {
  return calcSolvedStateFromWorld(extractWorldPartsFromSimulator(sim), sim.worldAxes());
}

/**
 * Independent JS implementation of TSolvedState.CompareTo(State2).
 */
export function compareSolvedStates(currentState, savedState, tol = SOLVED_NEAR_TOL) {
  const src1 = currentState?.facesProperties ?? [];
  const src2 = savedState?.facesProperties ?? [];
  const n = src1.length;
  if (n !== src2.length) return false;
  if (n === 0) return true;

  const used1 = new Uint8Array(n);
  const used2 = new Uint8Array(n);
  const cell = Math.max(tol * 20, 2e-3);
  const invCell = 1 / cell;

  const grid2 = new Map();
  for (let j = 0; j < n; j++) {
    const vc = src2[j].vc;
    const key = `${Math.floor(vc[0] * invCell)},${Math.floor(vc[1] * invCell)},${Math.floor(vc[2] * invCell)}`;
    let bucket = grid2.get(key);
    if (!bucket) {
      bucket = [];
      grid2.set(key, bucket);
    }
    bucket.push(j);
  }

  const byColor1 = new Map();
  for (let i = 0; i < n; i++) {
    const c = src1[i].colorIndex;
    let list = byColor1.get(c);
    if (!list) {
      list = [];
      byColor1.set(c, list);
    }
    list.push(i);
  }

  function findFirstMatchInL2(fp1, requiredColor2) {
    const vc = fp1.vc;
    const x0 = Math.floor((vc[0] - tol) * invCell), x1 = Math.floor((vc[0] + tol) * invCell);
    const y0 = Math.floor((vc[1] - tol) * invCell), y1 = Math.floor((vc[1] + tol) * invCell);
    const z0 = Math.floor((vc[2] - tol) * invCell), z1 = Math.floor((vc[2] + tol) * invCell);
    let bestJ = -1;
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        for (let gz = z0; gz <= z1; gz++) {
          const bucket = grid2.get(`${gx},${gy},${gz}`);
          if (!bucket) continue;
          for (let bi = 0; bi < bucket.length; bi++) {
            const j = bucket[bi];
            if (used2[j]) continue;
            if (bestJ !== -1 && j >= bestJ) break;
            const fp2 = src2[j];
            if (requiredColor2 !== null && fp2.colorIndex !== requiredColor2) continue;
            if (isNearVec3(vc, fp2.vc, tol) && isNearVec3(fp1.vn, fp2.vn, tol)) {
              bestJ = j;
              break;
            }
          }
        }
      }
    }
    return bestJ;
  }

  for (let i = 0; i < n; i++) {
    if (used1[i]) continue;
    const fp1 = src1[i];
    const c1 = fp1.colorIndex;
    const j0 = findFirstMatchInL2(fp1, null);
    if (j0 === -1) return false;
    const c2 = src2[j0].colorIndex;
    used1[i] = 1;
    used2[j0] = 1;

    const sameColorIndices = byColor1.get(c1) || [];
    for (let idx = 0; idx < sameColorIndices.length; idx++) {
      const k = sameColorIndices[idx];
      if (used1[k]) continue;
      const jk = findFirstMatchInL2(src1[k], c2);
      if (jk === -1) return false;
      used1[k] = 1;
      used2[jk] = 1;
    }
  }
  return true;
}

export function countUniquePlanesOnWorld(worldParts, tol = SOLVED_NEAR_TOL) {
  const planes = [];
  for (const part of worldParts) {
    if (part.visible === false) continue;
    for (const face of part.faces) {
      if (!isColoredFace(face) || face.allEdgesVisible === false) continue;
      const n = face.normal ? unit3(face.normal) : polyNormal(face.polygon);
      const d = dot3(face.polygon[0], n);
      if (!planes.some(([pn, pd]) => sameOrientedPlane(n, d, pn, pd, tol))) {
        planes.push([n, d]);
      }
    }
  }
  return planes.length;
}

export function checkEachColorSingleDirectionOnWorld(worldParts, withOpposite = false, tol = SOLVED_NEAR_TOL) {
  const firstByColor = new Map();
  for (const part of worldParts) {
    if (part.visible === false) continue;
    for (const face of part.faces) {
      if (!isColoredFace(face) || face.allEdgesVisible === false) continue;
      const n = face.normal ? unit3(face.normal) : polyNormal(face.polygon);
      if (!firstByColor.has(face.color)) {
        firstByColor.set(face.color, n);
      } else {
        const v1 = firstByColor.get(face.color);
        const ok = withOpposite
          ? isNearVec3(n, v1, tol) || isNearOppositeVec3(n, v1, tol)
          : isNearVec3(n, v1, tol);
        if (!ok) return false;
      }
    }
  }
  return true;
}

export function checkEachPlaneHasOneColorOnWorld(worldParts, tol = SOLVED_NEAR_TOL) {
  const planes = [];
  for (const part of worldParts) {
    if (part.visible === false) continue;
    for (const face of part.faces) {
      if (!isColoredFace(face) || face.allEdgesVisible === false) continue;
      const n = face.normal ? unit3(face.normal) : polyNormal(face.polygon);
      const d = dot3(face.polygon[0], n);
      let found = false;
      for (const [pn, pd, pcol] of planes) {
        if (sameOrientedPlane(n, d, pn, pd, tol)) {
          if (face.color !== pcol) return false;
          found = true;
          break;
        }
      }
      if (!found) planes.push([n, d, face.color]);
    }
  }
  return true;
}

export function checkEachFaceDifferentColorsOnWorld(worldParts, tol = SOLVED_NEAR_TOL) {
  const colored = [];
  for (const part of worldParts) {
    if (part.visible === false) continue;
    for (const face of part.faces) {
      if (!isColoredFace(face)) continue;
      const n = face.normal ? unit3(face.normal) : polyNormal(face.polygon);
      const d = dot3(face.polygon[0], n);
      for (const [ocol, on, od] of colored) {
        if (face.color === ocol && sameOrientedPlane(n, d, on, od, tol)) return false;
      }
      colored.push([face.color, n, d]);
    }
  }
  return true;
}

export function checkAdjoiningFacesSameColorsOnWorld(worldParts, tol = SOLVED_NEAR_TOL) {
  const visParts = worldParts.filter(p => p.visible !== false);
  const cell = Math.max(tol * 20, 2e-3);
  const invCell = 1 / cell;
  const edgeGrid = new Map();

  for (let idx2 = 0; idx2 < visParts.length; idx2++) {
    const p2 = visParts[idx2];
    for (const f2 of p2.faces) {
      if (!isColoredFace(f2)) continue;
      const poly2 = f2.polygon;
      const m2 = poly2.length;
      for (let j = 0; j < m2; j++) {
        const vj = poly2[j];
        const vPrev = poly2[(j - 1 + m2) % m2];
        const key = `${Math.floor(vj[0] * invCell)},${Math.floor(vj[1] * invCell)},${Math.floor(vj[2] * invCell)}`;
        let bucket = edgeGrid.get(key);
        if (!bucket) {
          bucket = [];
          edgeGrid.set(key, bucket);
        }
        bucket.push({ partIdx: idx2, color: f2.color, vj, vPrev });
      }
    }
  }

  for (let idx1 = 0; idx1 < visParts.length; idx1++) {
    const p1 = visParts[idx1];
    for (const f1 of p1.faces) {
      if (!isColoredFace(f1)) continue;
      const poly1 = f1.polygon;
      const m1 = poly1.length;
      for (let i = 0; i < m1; i++) {
        const vi = poly1[i];
        const vNext = poly1[(i + 1) % m1];
        const x0 = Math.floor((vi[0] - tol) * invCell), x1 = Math.floor((vi[0] + tol) * invCell);
        const y0 = Math.floor((vi[1] - tol) * invCell), y1 = Math.floor((vi[1] + tol) * invCell);
        const z0 = Math.floor((vi[2] - tol) * invCell), z1 = Math.floor((vi[2] + tol) * invCell);
        for (let gx = x0; gx <= x1; gx++) {
          for (let gy = y0; gy <= y1; gy++) {
            for (let gz = z0; gz <= z1; gz++) {
              const bucket = edgeGrid.get(`${gx},${gy},${gz}`);
              if (!bucket) continue;
              for (let bi = 0; bi < bucket.length; bi++) {
                const cand = bucket[bi];
                if (cand.partIdx === idx1 || cand.color === f1.color) continue;
                if (isNearVec3(vi, cand.vj, tol) && isNearVec3(vNext, cand.vPrev, tol)) {
                  return false;
                }
              }
            }
          }
        }
      }
    }
  }
  return true;
}

export function evaluateSavedDeclarationOnWorld(worldParts, worldAxes, declaration, tol = SOLVED_NEAR_TOL) {
  const proc = declaration?.checkSolvedProc ?? 'cspEachColorHasSameDirection';
  const uniqueTarget = Number.isInteger(declaration?.uniquePlanes) ? declaration.uniquePlanes : -1;
  if (proc === 'cspCheckSavedStates') {
    const cur = calcSolvedStateFromWorld(worldParts, worldAxes);
    if (!cur.valid) {
      return { solved: false, matchedSavedStateIndex: null, checkSolvedProc: proc, error: cur.error };
    }
    for (const saved of declaration.savedStates ?? []) {
      if (saved.valid !== false && compareSolvedStates(cur, saved, tol)) {
        return { solved: true, matchedSavedStateIndex: saved.index ?? 0, checkSolvedProc: proc, error: null };
      }
    }
    return { solved: false, matchedSavedStateIndex: null, checkSolvedProc: proc, error: null };
  }
  if (proc === 'cspEachColorHasSameDirection') {
    return { solved: checkEachColorSingleDirectionOnWorld(worldParts, false, tol), matchedSavedStateIndex: null, checkSolvedProc: proc, error: null };
  }
  if (proc === 'cspEachColorHasSameOrOppositeDirection') {
    return { solved: checkEachColorSingleDirectionOnWorld(worldParts, true, tol), matchedSavedStateIndex: null, checkSolvedProc: proc, error: null };
  }
  if (proc === 'cspCountUniquePlanes') {
    return { solved: countUniquePlanesOnWorld(worldParts, tol) === uniqueTarget, matchedSavedStateIndex: null, checkSolvedProc: proc, error: null };
  }
  if (proc === 'cspEachColorHasSameDirectionOrCountUniquePlanes') {
    const ok = checkEachColorSingleDirectionOnWorld(worldParts, false, tol) || countUniquePlanesOnWorld(worldParts, tol) === uniqueTarget;
    return { solved: ok, matchedSavedStateIndex: null, checkSolvedProc: proc, error: null };
  }
  if (proc === 'cspEachPlaneHasOneColor') {
    return { solved: checkEachPlaneHasOneColorOnWorld(worldParts, tol), matchedSavedStateIndex: null, checkSolvedProc: proc, error: null };
  }
  if (proc === 'cspEachFaceConsistsOfDifferentColors') {
    return { solved: checkEachFaceDifferentColorsOnWorld(worldParts, tol), matchedSavedStateIndex: null, checkSolvedProc: proc, error: null };
  }
  if (proc === 'cspAdjoiningFacesHaveSameColors') {
    return { solved: checkAdjoiningFacesSameColorsOnWorld(worldParts, tol), matchedSavedStateIndex: null, checkSolvedProc: proc, error: null };
  }
  throw new Error(`Unsupported CheckSolved mode in JS saved-state evaluator: ${proc}`);
}

export function evaluateSavedDeclarationOnSimulator(sim, declaration, tol = SOLVED_NEAR_TOL) {
  return evaluateSavedDeclarationOnWorld(extractWorldPartsFromSimulator(sim), sim.worldAxes(), declaration, tol);
}
