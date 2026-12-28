// Unified V4 State-Only Web Worker Dispatcher (RC72 Candidate Stage)
// Supports { framePose, partPoses } XOR anonymous { worldStickers } across 81 routes:
// 60 legacy-bandaged3 + 4 v3-finite-pose + 17 v4-home-blocked-coset.

import { bandagePorts } from './bandage-ports.mjs';
import { canSolveBandage } from './bandaged-solver-scope.mjs';
import { createUnifiedV4StateSolver } from './unified-v4-solver.mjs';
import {
  ALLOWED_WORKER_ENVELOPE_KEYS,
  assertNoHistoryPayload,
  assertRawUnnormalizedSpec,
  getV4SolverScopeMode,
} from './v4-solver-scope.mjs';

const ALLOWED_SNAPSHOT_KEYS_WITH_STICKERS = Object.freeze(
  new Set(['framePose', 'partPoses', 'worldStickers']),
);
const ALLOWED_STICKER_KEYS = Object.freeze(new Set(['color', 'polygon']));
const MAX_CACHED_SOLVERS = 6;

const legacyMap = new Map(
  bandagePorts()
    .filter(canSolveBandage)
    .map(entry => [entry.id, entry.spec]),
);
const solverCache = new Map();

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val) && !ArrayBuffer.isView(val);
}

function parseWorkerEnvelopeWithStickers(data) {
  if (!isPlainObject(data)) {
    throw new TypeError('Worker message data must be a plain object.');
  }
  assertNoHistoryPayload(data, 'v4.worker.envelope');
  for (const key of Object.keys(data)) {
    if (!ALLOWED_WORKER_ENVELOPE_KEYS.has(key)) {
      throw new Error(`Forbidden worker envelope key: ${key}`);
    }
  }
  const { id, snapshot, rawSpec } = data;
  if (typeof id !== 'string' || !id) {
    throw new TypeError('Worker requires non-empty string id.');
  }
  if (!isPlainObject(snapshot)) {
    throw new TypeError('Worker requires plain snapshot object.');
  }
  assertNoHistoryPayload(snapshot, 'v4.worker.snapshot');
  for (const key of Object.keys(snapshot)) {
    if (!ALLOWED_SNAPSHOT_KEYS_WITH_STICKERS.has(key)) {
      throw new Error(`Forbidden snapshot key: ${key}`);
    }
  }

  const hasWorldStickers = Object.prototype.hasOwnProperty.call(snapshot, 'worldStickers');
  const hasFramePose = Object.prototype.hasOwnProperty.call(snapshot, 'framePose');
  const hasPartPoses = Object.prototype.hasOwnProperty.call(snapshot, 'partPoses');

  if (hasWorldStickers) {
    if (hasFramePose || hasPartPoses) {
      throw new Error('Ambiguous snapshot: provide { framePose, partPoses } XOR { worldStickers }.');
    }
    if (!Array.isArray(snapshot.worldStickers) || snapshot.worldStickers.length === 0) {
      throw new TypeError('Invalid or empty worldStickers array.');
    }
    const cleanStickers = snapshot.worldStickers.map((st, idx) => {
      if (!isPlainObject(st)) {
        throw new TypeError(`worldStickers[${idx}] must be a plain object.`);
      }
      for (const k of Object.keys(st)) {
        if (!ALLOWED_STICKER_KEYS.has(k)) {
          throw new Error(`Forbidden worldStickers[${idx}] key: ${k}`);
        }
      }
      if (!Number.isInteger(st.color) || !Array.isArray(st.polygon) || st.polygon.length < 3) {
        throw new TypeError(`Invalid worldStickers[${idx}] color or polygon.`);
      }
      const poly = st.polygon.map(pt => {
        if (!Array.isArray(pt) || pt.length !== 3 || !pt.every(Number.isFinite)) {
          throw new TypeError(`Invalid worldStickers[${idx}] vertex.`);
        }
        return [pt[0], pt[1], pt[2]];
      });
      return { color: st.color, polygon: poly };
    });
    return { id, rawSpec, cleanSnapshot: { worldStickers: cleanStickers } };
  }

  if (!hasFramePose || !hasPartPoses) {
    throw new TypeError('Snapshot must provide { framePose, partPoses } or { worldStickers }.');
  }
  if (
    !Array.isArray(snapshot.framePose) ||
    snapshot.framePose.length !== 16 ||
    !snapshot.framePose.every(Number.isFinite) ||
    !Array.isArray(snapshot.partPoses) ||
    snapshot.partPoses.length === 0
  ) {
    throw new TypeError('Invalid framePose/partPoses shape.');
  }
  const cleanPartPoses = snapshot.partPoses.map(pose => {
    if (!Array.isArray(pose) || pose.length !== 16 || !pose.every(Number.isFinite)) {
      throw new TypeError('Invalid partPose matrix shape in worker snapshot.');
    }
    return Array.from(pose);
  });
  return {
    id,
    rawSpec,
    cleanSnapshot: {
      framePose: Array.from(snapshot.framePose),
      partPoses: cleanPartPoses,
    },
  };
}

function getOrBuildSolver(id, rawSpec, mode) {
  if (solverCache.has(id)) {
    const existing = solverCache.get(id);
    solverCache.delete(id);
    solverCache.set(id, existing);
    return existing;
  }
  if (solverCache.size >= MAX_CACHED_SOLVERS) {
    const oldestKey = solverCache.keys().next().value;
    solverCache.delete(oldestKey);
  }
  const built = createUnifiedV4StateSolver({
    id,
    spec: mode === 'legacy-bandaged3' ? (rawSpec ?? legacyMap.get(id)) : rawSpec,
  });
  solverCache.set(id, built);
  return built;
}

export function handleUnifiedV4WorkerRequest(data) {
  try {
    const { id, rawSpec, cleanSnapshot } = parseWorkerEnvelopeWithStickers(data);
    const mode = getV4SolverScopeMode(id, legacyMap);
    if (!mode) {
      throw new Error(`Route '${id}' is outside unified V4 state-only solver scope.`);
    }
    if (mode === 'legacy-bandaged3') {
      if (rawSpec !== undefined && rawSpec !== null) assertRawUnnormalizedSpec(rawSpec);
    } else {
      assertRawUnnormalizedSpec(rawSpec);
    }
    const solver = getOrBuildSolver(id, rawSpec, mode);
    const res = solver.solve(cleanSnapshot);
    return {
      ok: true,
      moves: res.solved && Array.isArray(res.moves) ? res.moves : null,
      mode,
      strategy: res.strategy ?? null,
      method: res.method ?? null,
      oracleMaxVertexDiff: res.oracleMaxVertexDiff ?? null,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      moves: null,
      mode: null,
      error: String(err?.message || err),
    };
  }
}

if (typeof globalThis.self !== 'undefined' && typeof globalThis.self.postMessage === 'function') {
  globalThis.self.onmessage = event => {
    const reply = handleUnifiedV4WorkerRequest(event?.data);
    globalThis.self.postMessage(reply);
  };
}
