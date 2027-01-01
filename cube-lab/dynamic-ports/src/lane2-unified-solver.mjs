// Isolated Lane 2 v30 Compact-Move Constructive State-Only Solver & Bounded-LRU Worker Dispatcher
// Strictly disjoint from Lane 1 (V1..V42+) active-catalog routes.

import { buildConstructiveLane2Engine } from './lane2-groupoid-solver.mjs';
import {
  LANE2_SHAPE_GROUPOID_COSET_IDS,
  assertDisjointFromLane1,
  assertNoHistoryPayload,
  assertRawUnnormalizedSpec,
  getLane2SolverScopeMode,
  parseStrictWorkerEnvelope,
} from './lane2-solver-scope.mjs';

export function createLane2StateSolver({ id, spec, onProgress = null }) {
  if (typeof id !== 'string' || !id) {
    throw new TypeError('createLane2StateSolver requires a non-empty string id.');
  }
  assertDisjointFromLane1(id);
  const mode = getLane2SolverScopeMode(id);
  if (!mode) {
    throw new Error('Route \'' + id + '\' is outside isolated Lane 2 state-only solver scope.');
  }
  assertRawUnnormalizedSpec(spec);
  const useShapeCoset = LANE2_SHAPE_GROUPOID_COSET_IDS.has(id);
  const strategy = useShapeCoset
    ? mode + '-shape-groupoid-coset-v30'
    : mode + '-coset-groupoid-v30';
  return buildConstructiveLane2Engine({
    id,
    spec,
    mode,
    strategy,
    assertNoHistoryFn: assertNoHistoryPayload,
    useShapeCoset,
    maxCosets: useShapeCoset ? 640 : 448,
    maxOrbitPerPart: 240,
    maxReducedDegree: 1440,
    maxBuildMs: 9600,
    onProgress,
  });
}

export function createLane2WorkerHandler({ maxCachedSolvers = 6 } = {}) {
  const solverCache = new Map();

  function getOrBuildSolver(id, rawSpec) {
    if (solverCache.has(id)) {
      const existing = solverCache.get(id);
      solverCache.delete(id);
      solverCache.set(id, existing);
      return existing;
    }
    if (solverCache.size >= maxCachedSolvers) {
      const oldestKey = solverCache.keys().next().value;
      solverCache.delete(oldestKey);
    }
    const built = createLane2StateSolver({ id, spec: rawSpec });
    solverCache.set(id, built);
    return built;
  }

  function handleWorkerMessage(data) {
    try {
      const { id, rawSpec, cleanSnapshot } = parseStrictWorkerEnvelope(data);
      assertDisjointFromLane1(id);
      const mode = getLane2SolverScopeMode(id);
      if (!mode) {
        throw new Error('Route \'' + id + '\' is outside isolated Lane 2 state-only solver scope.');
      }
      assertRawUnnormalizedSpec(rawSpec);
      const solver = getOrBuildSolver(id, rawSpec);
      const res = solver.solve(cleanSnapshot);
      return {
        ok: true,
        moves: res.solved && Array.isArray(res.moves) ? res.moves : null,
        mode,
        strategy: res.strategy ?? null,
        method: res.method ?? null,
        oracleMaxVertexDiff: res.oracleMaxVertexDiff ?? null,
        oracleMaxFaceVertexDiff: res.oracleMaxFaceVertexDiff ?? null,
        oracleMaxFaceNormalDiff: res.oracleMaxFaceNormalDiff ?? null,
        oracleMaxAxisNormalDiff: res.oracleMaxAxisNormalDiff ?? null,
        oracleSolvedVerified: res.oracleSolvedVerified ?? false,
        gaugeMaxVertexDiff: res.gaugeMaxVertexDiff ?? null,
        canonicalSnapshot: res.canonicalSnapshot ?? null,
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

  return Object.freeze({
    handleWorkerMessage,
    clearCache() {
      solverCache.clear();
    },
    getCachedIds() {
      return [...solverCache.keys()];
    },
  });
}
