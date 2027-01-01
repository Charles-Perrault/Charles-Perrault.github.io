// Unified V41 Constructive State-Only Solver (Browser-Relative Import Header Adaptation)

import { createCosetGroupoidV41Solver } from './home-blocked-coset-v41-solver.mjs';
import {
  auditWorldStickersGaugeAccuracy,
  detectEmpiricalRigidBlocks,
  isFramePoseCompatibleWithAxes,
  solveFinitePoseWithStickerGauge,
  verifyWithDirectWorldOracle,
} from './oracle-and-gauge.mjs';
import {
  assertNoHistoryPayload,
  assertRawUnnormalizedSpec,
  getV41SolverScopeMode,
  parseStrictWorkerEnvelope,
} from './v41-solver-scope.mjs';
import { bandagePorts } from './bandage-ports.mjs';
import { canSolveBandage } from './bandaged-solver-scope.mjs';
import { solveBandaged3State } from './bandaged-solver/index.mjs';
import { createDynamicSimulator } from './dynamic-simulator.mjs';
import {
  createStatic39GateSolver,
  normalizeDynamicImportedState,
  verifyDynamicSolutionAndExactInverses,
} from '../solvers/index.mjs';
import { closeFinitePoseGroup } from '../solvers/rc59-imported-state-codec.mjs';

let _cachedLegacyMap = null;
function getLegacyBandagedSpecMap() {
  if (!_cachedLegacyMap) {
    _cachedLegacyMap = new Map(bandagePorts().filter(canSolveBandage).map(entry => [entry.id, entry.spec]));
  }
  return _cachedLegacyMap;
}

export function createUnifiedV41StateSolver({ id, spec, onProgress = null }) {
  if (typeof id !== 'string' || !id) {
    throw new TypeError('createUnifiedV41StateSolver requires a non-empty string id.');
  }
  const legacyMap = getLegacyBandagedSpecMap();
  const mode = getV41SolverScopeMode(id, legacyMap);
  if (!mode) {
    throw new Error('Route \'' + id + '\' is outside unified V41 state-only solver scope.');
  }

  if (mode === 'legacy-bandaged3') {
    if (spec !== undefined && spec !== null) {
      assertRawUnnormalizedSpec(spec);
    }
    const targetSpec = spec ?? legacyMap.get(id);
    assertRawUnnormalizedSpec(targetSpec);
    return Object.freeze({
      id,
      supported: true,
      mode,
      strategy: 'legacy-bandaged3',
      stats: Object.freeze({ id, mode }),
      solve(rawInput) {
        assertNoHistoryPayload(rawInput, 'v41.legacy.solve(' + id + ')');
        const rawNorm = normalizeDynamicImportedState(targetSpec, rawInput);
        if (!isFramePoseCompatibleWithAxes(targetSpec, rawNorm.framePose)) {
          return { solved: false, moves: null, mode, strategy: 'legacy-bandaged3', method: 'unreachable-frame-pose' };
        }
        const clean = {
          framePose: Array.from(rawNorm.framePose),
          partPoses: rawNorm.partPoses.map(p => Array.from(p)),
        };
        let res;
        try {
          res = solveBandaged3State(targetSpec, clean);
        } catch {
          return { solved: false, moves: null, mode, strategy: 'legacy-bandaged3', method: 'off-orbit-rejected' };
        }
        if (!res.solved || !Array.isArray(res.moves)) {
          return { solved: false, moves: null, mode, strategy: 'legacy-bandaged3', method: 'unreachable' };
        }
        const ver = verifyDynamicSolutionAndExactInverses(targetSpec, rawNorm, res.moves);
        if (!ver.valid) {
          return { solved: false, moves: null, mode, strategy: 'legacy-bandaged3', method: 'verifier-rejected' };
        }
        const orc = verifyWithDirectWorldOracle(targetSpec, rawNorm, res.moves);
        if (!orc.valid) {
          return { solved: false, moves: null, mode, strategy: 'legacy-bandaged3', method: 'oracle-rejected' };
        }
        return {
          solved: true,
          moves: res.moves,
          exactInverses: ver.exactInverses,
          canonicalSnapshot: rawNorm,
          mode,
          strategy: 'legacy-bandaged3',
          method: 'legacy-bandaged3',
          oracleMaxVertexDiff: orc.maxVertexDiff,
          oracleMaxFaceVertexDiff: orc.maxFaceVertexDiff,
          oracleMaxFaceNormalDiff: orc.maxFaceNormalDiff,
          oracleMaxAxisNormalDiff: orc.maxAxisNormalDiff,
          oracleSolvedVerified: orc.oracleSolvedVerified,
        };
      },
    });
  }

  assertRawUnnormalizedSpec(spec);

  if (mode === 'v3-finite-pose') {
    const baseSolver = createStatic39GateSolver({ id, spec });
    if (!baseSolver.supported) {
      throw new Error('V3 finite-pose solver declined route \'' + id + '\': ' + (baseSolver.reason ?? 'unsupported'));
    }
    let lazyPg = undefined;
    let lazyBlocks = null;
    const ensureGaugeContext = () => {
      if (lazyPg === undefined) {
        lazyPg = closeFinitePoseGroup(createDynamicSimulator(spec), 240);
        lazyBlocks = detectEmpiricalRigidBlocks(spec);
      }
    };
    const primaryStrategy = Array.isArray(baseSolver.strategies) ? baseSolver.strategies[0] : 'v3-finite-pose';
    return Object.freeze({
      id,
      supported: true,
      mode,
      strategy: primaryStrategy,
      stats: Object.freeze({ id, mode, strategies: baseSolver.strategies ?? [primaryStrategy] }),
      solve(rawInput) {
        assertNoHistoryPayload(rawInput, 'v41.v3.solve(' + id + ')');
        const isWorldStickers = Boolean(rawInput && Array.isArray(rawInput.worldStickers));
        const rawNorm = normalizeDynamicImportedState(spec, rawInput);
        if (!isFramePoseCompatibleWithAxes(spec, rawNorm.framePose)) {
          return {
            solved: false,
            moves: null,
            mode,
            strategy: primaryStrategy,
            method: 'unreachable-frame-pose',
          };
        }
        let direct;
        try {
          direct = baseSolver.solve(rawNorm);
        } catch {
          direct = { solved: false, moves: null, strategy: primaryStrategy, method: 'off-orbit-rejected' };
        }
        if (direct.solved && Array.isArray(direct.moves)) {
          const ver = verifyDynamicSolutionAndExactInverses(spec, rawNorm, direct.moves);
          const orc = ver.valid ? verifyWithDirectWorldOracle(spec, rawNorm, direct.moves) : { valid: false };
          if (ver.valid && orc.valid) {
            const gaugeAudit = isWorldStickers ? auditWorldStickersGaugeAccuracy(spec, rawInput.worldStickers, rawNorm) : null;
            if (!gaugeAudit || gaugeAudit.valid) {
              return {
                solved: true,
                moves: direct.moves,
                exactInverses: ver.exactInverses,
                canonicalSnapshot: rawNorm,
                mode,
                strategy: direct.strategy ?? primaryStrategy,
                method: direct.method ?? primaryStrategy,
                oracleMaxVertexDiff: orc.maxVertexDiff,
                oracleMaxFaceVertexDiff: orc.maxFaceVertexDiff,
                oracleMaxFaceNormalDiff: orc.maxFaceNormalDiff,
          oracleMaxAxisNormalDiff: orc.maxAxisNormalDiff,
                oracleSolvedVerified: orc.oracleSolvedVerified,
                gaugeMaxVertexDiff: gaugeAudit ? gaugeAudit.maxVertexDiff : null,
              };
            }
          }
        }
        if (rawNorm.importedFromStickerCloud) {
          ensureGaugeContext();
          const gauged = solveFinitePoseWithStickerGauge(spec, baseSolver, lazyPg, lazyBlocks, rawNorm);
          if (gauged) {
            const gaugeAudit = isWorldStickers ? auditWorldStickersGaugeAccuracy(spec, rawInput.worldStickers, gauged.canonicalSnapshot) : null;
            if (!gaugeAudit || gaugeAudit.valid) {
              return { ...gauged, mode, gaugeMaxVertexDiff: gaugeAudit ? gaugeAudit.maxVertexDiff : null };
            }
          }
        }
        return {
          solved: false,
          moves: null,
          mode,
          strategy: direct.strategy ?? primaryStrategy,
          method: direct.method ?? 'unreachable',
        };
      },
    });
  }

  if (typeof onProgress === 'function') {
    onProgress({ stage: 'v41-coset-build', elapsedMs: 0, detail: 'Building coset & stabilizer tables…' });
  }
  const cosetSolver = createCosetGroupoidV41Solver({ id, spec });
  return Object.freeze({
    id,
    supported: true,
    mode,
    strategy: cosetSolver.strategy,
    stats: cosetSolver.stats,
    solve(rawInput) {
      const res = cosetSolver.solve(rawInput);
      return { ...res, mode };
    },
  });
}

export function createUnifiedV41WorkerHandler({ maxCachedSolvers = 6 } = {}) {
  const solverCache = new Map();
  const legacyMap = getLegacyBandagedSpecMap();

  function getOrBuildSolver(id, rawSpec, mode) {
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
    const built = createUnifiedV41StateSolver({
      id,
      spec: mode === 'legacy-bandaged3' ? (rawSpec ?? legacyMap.get(id)) : rawSpec,
    });
    solverCache.set(id, built);
    return built;
  }

  function handleWorkerMessage(data) {
    try {
      const { id, rawSpec, cleanSnapshot } = parseStrictWorkerEnvelope(data);
      const mode = getV41SolverScopeMode(id, legacyMap);
      if (!mode) {
        throw new Error('Route \'' + id + '\' is outside unified V41 state-only solver scope.');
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
        oracleMaxFaceVertexDiff: res.oracleMaxFaceVertexDiff ?? null,
        oracleMaxFaceNormalDiff: res.oracleMaxFaceNormalDiff ?? null,
        oracleMaxAxisNormalDiff: res.oracleMaxAxisNormalDiff ?? null,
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
