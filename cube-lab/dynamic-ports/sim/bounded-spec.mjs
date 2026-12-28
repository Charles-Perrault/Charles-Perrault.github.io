import { TAU, len3, unit3 } from './math3d.mjs';

export const SPEC_BOUNDS = Object.freeze({
  maxAxes: 64,
  maxLayersPerAxis: 64,
  maxParts: 4096,
  maxFacesPerPart: 128,
  maxPolygonVertices: 128,
  maxAvailableAngles: 128,
  maxConnectedGroups: 64,
  maxPaletteColors: 256,
});

function assertFiniteNumber(v, label) {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new TypeError(`${label} must be a finite number.`);
  }
  return v;
}

function assertVec3(v, label) {
  if (!Array.isArray(v) || v.length !== 3) {
    throw new TypeError(`${label} must be a 3-element vector.`);
  }
  return [
    assertFiniteNumber(v[0], `${label}[0]`),
    assertFiniteNumber(v[1], `${label}[1]`),
    assertFiniteNumber(v[2], `${label}[2]`),
  ];
}

function assertIndexArray(arr, maxLen, minVal, maxVal, label) {
  if (!Array.isArray(arr) || arr.length > maxLen) {
    throw new RangeError(`${label} exceeds bounds (${maxLen}).`);
  }
  return arr.map((x, i) => {
    if (!Number.isInteger(x) || x < minVal || x > maxVal) {
      throw new RangeError(`${label}[${i}] = ${x} out of range [${minVal}, ${maxVal}].`);
    }
    return x;
  });
}

function dedupeSortedAngles(angles, tol = 1e-4) {
  const wrapped = angles.map(a => {
    let w = a % TAU;
    if (w <= -Math.PI) w += TAU;
    else if (w > Math.PI) w -= TAU;
    if (w <= -Math.PI) w += TAU;
    return w;
  }).sort((a, b) => a - b);
  const out = [];
  for (const a of wrapped) {
    if (!out.some(prev => Math.abs(((a - prev + 3 * Math.PI) % TAU) - Math.PI) < tol)) {
      out.push(a);
    }
  }
  return out;
}

/**
 * Validate and normalize a bounded declarative puzzle specification.
 * Rejects executable code, arbitrary scripts, or unbounded geometry.
 */
export function parseBoundedPuzzleSpec(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new TypeError('Puzzle spec must be a plain object.');
  }
  if (typeof raw.id !== 'string' || !raw.id.trim() || raw.id.length > 200) {
    throw new TypeError('Puzzle spec requires a bounded string id.');
  }
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 200) : raw.id.trim();

  if (!Array.isArray(raw.axes) || raw.axes.length === 0 || raw.axes.length > SPEC_BOUNDS.maxAxes) {
    throw new RangeError(`axes count must be in 1..${SPEC_BOUNDS.maxAxes}.`);
  }
  if (!Array.isArray(raw.parts) || raw.parts.length === 0 || raw.parts.length > SPEC_BOUNDS.maxParts) {
    throw new RangeError(`parts count must be in 1..${SPEC_BOUNDS.maxParts}.`);
  }

  const palette = Array.isArray(raw.palette)
    ? raw.palette.slice(0, SPEC_BOUNDS.maxPaletteColors).map(c => String(c))
    : ['#e94549', '#f08e39', '#4882d8', '#42ad68', '#e9d24c', '#f5f1e7', '#9058ce', '#ed85b7'];

  const parts = raw.parts.map((part, pIdx) => {
    if (!part || typeof part !== 'object') throw new TypeError(`parts[${pIdx}] invalid.`);
    if (!Array.isArray(part.vertices) || part.vertices.length < 3 || part.vertices.length > 512) {
      throw new RangeError(`parts[${pIdx}].vertices out of bounds.`);
    }
    const vertices = part.vertices.map((v, vi) => assertVec3(v, `parts[${pIdx}].vertices[${vi}]`));
    if (!Array.isArray(part.faces) || part.faces.length < 1 || part.faces.length > SPEC_BOUNDS.maxFacesPerPart) {
      throw new RangeError(`parts[${pIdx}].faces out of bounds.`);
    }
    const faces = part.faces.map((face, fIdx) => {
      if (!face || typeof face !== 'object') throw new TypeError(`parts[${pIdx}].faces[${fIdx}] invalid.`);
      if (!Array.isArray(face.polygon) || face.polygon.length < 3 || face.polygon.length > SPEC_BOUNDS.maxPolygonVertices) {
        throw new RangeError(`parts[${pIdx}].faces[${fIdx}].polygon out of bounds.`);
      }
      const polygon = face.polygon.map((pt, k) => assertVec3(pt, `parts[${pIdx}].faces[${fIdx}].polygon[${k}]`));
      const color = Number.isInteger(face.color) ? face.color : -1;
      const normal = face.normal ? unit3(assertVec3(face.normal, `parts[${pIdx}].faces[${fIdx}].normal`)) : null;
      return { polygon, color, normal };
    });
    return {
      id: Number.isInteger(part.id) ? part.id : pIdx,
      visible: part.visible !== false,
      vertices,
      faces,
    };
  });

  const axes = raw.axes.map((ax, aIdx) => {
    if (!ax || typeof ax !== 'object') throw new TypeError(`axes[${aIdx}] invalid.`);
    const normal = unit3(assertVec3(ax.normal, `axes[${aIdx}].normal`));
    const base = ax.base ? assertVec3(ax.base, `axes[${aIdx}].base`) : [0, 0, 0];
    if (!Array.isArray(ax.planeDistances) || ax.planeDistances.length > SPEC_BOUNDS.maxLayersPerAxis - 1) {
      throw new RangeError(`axes[${aIdx}].planeDistances out of bounds.`);
    }
    const planeDistances = ax.planeDistances.map((d, di) => assertFiniteNumber(d, `axes[${aIdx}].planeDistances[${di}]`));
    for (let i = 1; i < planeDistances.length; i++) {
      if (planeDistances[i] < planeDistances[i - 1] - 1e-9) {
        throw new RangeError(`axes[${aIdx}].planeDistances must be sorted ascending.`);
      }
    }
    const layerCount = planeDistances.length + 1;
    const fixedSet = new Set(assertIndexArray(ax.fixedLayers ?? [], layerCount, 0, layerCount - 1, `axes[${aIdx}].fixedLayers`));

    const rawTurning = Array.isArray(ax.turningAngles)
      ? ax.turningAngles
      : Array(layerCount).fill(ax.turningAngle ?? 0);
    if (rawTurning.length !== layerCount) {
      throw new RangeError(`axes[${aIdx}].turningAngles length mismatch.`);
    }

    const baseAvail = Array.isArray(ax.availableAngles)
      ? ax.availableAngles.slice(0, SPEC_BOUNDS.maxAvailableAngles).map((a, i) => assertFiniteNumber(a, `axes[${aIdx}].availableAngles[${i}]`))
      : [];
    const jumbleAngle = ax.jumbleAngle !== undefined && ax.jumbleAngle !== null
      ? assertFiniteNumber(ax.jumbleAngle, `axes[${aIdx}].jumbleAngle`)
      : 0;

    const layers = Array.from({ length: layerCount }, (_, li) => {
      const distanceFrom = li === 0 ? -1000 : planeDistances[li - 1];
      const distanceTo = li === layerCount - 1 ? 1000 : planeDistances[li];
      const turningAngle = assertFiniteNumber(rawTurning[li], `axes[${aIdx}].turningAngles[${li}]`);
      const fixed = fixedSet.has(li) || Math.abs(turningAngle) < 1e-4;
      let availableAngles = [];
      if (!fixed) {
        const angles = [];
        if (Math.abs(turningAngle) >= 1e-4) {
          const steps = Math.round(TAU / Math.abs(turningAngle));
          if (Math.abs(steps * Math.abs(turningAngle) - TAU) > 1e-4) {
            throw new RangeError(`axes[${aIdx}].turningAngle ${turningAngle} must divide 2*Pi.`);
          }
          for (let s = 0; s < steps; s++) angles.push(s * Math.abs(turningAngle));
        }
        for (const a of baseAvail) angles.push(a);
        if (Math.abs(jumbleAngle) > 1e-6 && Math.abs(turningAngle) >= 1e-4) {
          const steps = Math.round(TAU / Math.abs(turningAngle)) + 1;
          for (let s = 0; s <= steps; s++) {
            angles.push(Math.abs(turningAngle) * s + jumbleAngle);
            angles.push(Math.abs(turningAngle) * s - jumbleAngle);
          }
        }
        availableAngles = dedupeSortedAngles(angles);
      }
      const minAngle = ax.minAngles?.[li] !== undefined ? assertFiniteNumber(ax.minAngles[li], `axes[${aIdx}].minAngles[${li}]`) : -1e6;
      const maxAngle = ax.maxAngles?.[li] !== undefined ? assertFiniteNumber(ax.maxAngles[li], `axes[${aIdx}].maxAngles[${li}]`) : 1e6;
      return {
        distanceFrom,
        distanceTo,
        turningAngle,
        fixed,
        availableAngles,
        minAngle,
        maxAngle,
      };
    });

    const connectedGroups = (ax.connectedLayers ?? []).slice(0, SPEC_BOUNDS.maxConnectedGroups).map((grp, gi) =>
      assertIndexArray(grp, layerCount, 0, layerCount - 1, `axes[${aIdx}].connectedLayers[${gi}]`),
    );

    const turnAxesWithLayer = Number.isInteger(ax.turnAxesWithLayer) ? ax.turnAxesWithLayer : -1;
    if (turnAxesWithLayer < -1 || turnAxesWithLayer >= layerCount) {
      throw new RangeError(`axes[${aIdx}].turnAxesWithLayer=${turnAxesWithLayer} out of range.`);
    }
    const turnAxesWithPartNo = Number.isInteger(ax.turnAxesWithPartNo) ? ax.turnAxesWithPartNo : -1;
    if (turnAxesWithPartNo < -1 || turnAxesWithPartNo >= parts.length) {
      throw new RangeError(`axes[${aIdx}].turnAxesWithPartNo=${turnAxesWithPartNo} out of range.`);
    }

    return {
      base,
      normal,
      planeDistances,
      enabled: ax.enabled !== false,
      turnAxesWithLayer,
      turnAxesWithPartNo,
      connectedGroups,
      layers,
    };
  });

  if (len3(axes[0].normal) < 0.5) throw new RangeError('Invalid axis.');

  return {
    id: raw.id.trim(),
    name,
    family: typeof raw.family === 'string' ? raw.family : 'dynamic',
    palette,
    axes,
    parts,
    sourceDigest: typeof raw.sourceDigest === 'string' ? raw.sourceDigest : null,
  };
}
