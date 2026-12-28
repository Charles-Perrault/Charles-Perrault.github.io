// Portable RC61 State-Only Solver Candidate: Off-Home Locus-Wreath (M > P)
// + Static Klein SO(3) Nonfinite Rigidity Classifier.
//
// Strict Guarantees:
// 1. Zero scramble/move history accepted (recursive depth-4 FORBIDDEN_HISTORY_KEYS check + raw array rejection).
// 2. Reverse-scramble / undoStack is NEVER treated as a solver.
// 3. Every solution is replayed forward to isSolved() === true AND backward via step-by-step legal
//    exactInverses on a clean DynamicSimulator instance (verifyDynamicSolutionAndExactInverses).
// 4. Honest scope reporting: infinite-SO(3) jumbling states outside regular/shallow return strictly
//    emit solved: false, moves: null, moveCount: -1.

import { createDynamicSimulator } from '../sim/dynamic-simulator.mjs';
import { IDENTITY_MAT4 } from '../sim/math3d.mjs';
import { LOCUS_MERGE_TOL, LOCUS_MIN_SEPARATION, tryBuildBandagedLocusWreathModel } from './bandaged-locus-wreath-tier.mjs';
import { createPortableBandaged3Solver } from './bandaged3-complete-64-solver.mjs';
import { tryBuildOrbitLocusCascadeModel } from './orbit-locus-tier.mjs';
import {
  canonicalPrincipalMoves,
  compactAxisLayerMoves,
  createRc59DynamicSolver,
} from './rc59-dynamic-constructive-solver.mjs';
import {
  assertNoHistoryPayload,
  exportAnonymousWorldStickers,
  FORBIDDEN_HISTORY_KEYS,
  normalizeDynamicImportedState,
  restoreNormalizedState,
  verifyDynamicSolutionAndExactInverses,
} from './rc59-imported-state-codec.mjs';
import { classifyPoseGroupRigidity } from './so3-nonfinite-classifier.mjs';

export {
  assertNoHistoryPayload,
  canonicalPrincipalMoves,
  classifyPoseGroupRigidity,
  exportAnonymousWorldStickers,
  FORBIDDEN_HISTORY_KEYS,
  normalizeDynamicImportedState,
  LOCUS_MERGE_TOL,
  LOCUS_MIN_SEPARATION,
  tryBuildBandagedLocusWreathModel,
  verifyDynamicSolutionAndExactInverses,
};

const BANDAGED_4_IDS = new Set([
  'bandaged-beni-s-cube',
  'bandaged-chest-cube',
  'bandaged-crab-cube',
  'bandaged-danavi-block-iv',
]);

export function createStatic39GateSolver(entryOrSpec) {
  const id = entryOrSpec?.id ?? entryOrSpec?.spec?.id ?? 'unknown';
  const spec = entryOrSpec?.spec ?? entryOrSpec;

  if (BANDAGED_4_IDS.has(id) || entryOrSpec?.cohort === 'remaining-bandaged-4') {
    const b3Solver = createPortableBandaged3Solver(entryOrSpec);
    return {
      id,
      supported: true,
      strategies: ['constructive-bandaged3-complete'],
      poseGroupRigidity: classifyPoseGroupRigidity(spec),
      solve(rawInput) {
        const t0 = performance.now();
        const norm = normalizeDynamicImportedState(spec, rawInput);
        const b3Res = b3Solver.solve({ framePose: IDENTITY_MAT4.slice(), partPoses: norm.partPoses });
        if (!b3Res?.solved || !Array.isArray(b3Res.moves)) {
          return {
            solved: false,
            moves: null,
            moveCount: -1,
            strategy: 'constructive-bandaged3-complete',
            method: b3Res?.method ?? 'bandaged3-unsolved',
            elapsedMs: performance.now() - t0,
          };
        }
        const compacted = compactAxisLayerMoves(b3Res.moves);
        for (const cand of [compacted, b3Res.moves]) {
          const ver = verifyDynamicSolutionAndExactInverses(spec, norm, cand);
          if (ver.valid) {
            return {
              solved: true,
              moves: cand,
              exactInverses: ver.exactInverses,
              moveCount: cand.length,
              maxStepInverseError: ver.maxStepInverseError,
              strategy: 'constructive-bandaged3-complete',
              method: b3Res.method,
              importedFromStickerCloud: norm.importedFromStickerCloud,
              elapsedMs: performance.now() - t0,
            };
          }
        }
        return {
          solved: false,
          moves: null,
          moveCount: -1,
          strategy: 'constructive-bandaged3-complete',
          method: 'verification-rejected',
          elapsedMs: performance.now() - t0,
        };
      },
    };
  }

  const poseGroupRigidity = classifyPoseGroupRigidity(spec);
  const baseDyn = createRc59DynamicSolver(spec);
  const hasFastSlotCascade = baseDyn.strategies.some(s =>
    s === 'constructive-world-slot-cascade' || s === 'constructive-frame-slot-cascade'
  );
  const orbitModel = hasFastSlotCascade ? null : tryBuildOrbitLocusCascadeModel(spec);
  let cachedBandagedLocus = undefined;
  const getBandagedLocusModel = () => {
    if (cachedBandagedLocus === undefined) {
      cachedBandagedLocus =
        !hasFastSlotCascade && !orbitModel && poseGroupRigidity.isFinitePoseGroup
          ? tryBuildBandagedLocusWreathModel(spec)
          : null;
    }
    return cachedBandagedLocus;
  };
  const workSim = createDynamicSimulator(spec);
  const worldRotInvariantStatic =
    !workSim.axes.some(ax => ax.turnAxesWithLayer !== -1 || ax.turnAxesWithPartNo !== -1) &&
    !spec.requireHomePlanes &&
    !spec.savedStateDeclaration &&
    spec.solvedRule !== 'saved-sticker-layout';

  const strategies = [...baseDyn.strategies];
  if (orbitModel && !strategies.includes(orbitModel.strategy)) {
    strategies.unshift(orbitModel.strategy);
  }
  const supported = strategies.length > 0 || (poseGroupRigidity.isFinitePoseGroup && Boolean(getBandagedLocusModel()));

  return {
    id,
    supported,
    strategies,
    poseGroupRigidity,
    getLocusMeta() {
      return orbitModel?.locusMeta ?? getBandagedLocusModel()?.locusMeta ?? null;
    },
    solve(rawInput) {
      const t0 = performance.now();
      const norm = normalizeDynamicImportedState(spec, rawInput);
      restoreNormalizedState(workSim, norm);
      if (workSim.isSolved()) {
        return {
          solved: true,
          moves: [],
          exactInverses: [],
          moveCount: 0,
          maxStepInverseError: 0,
          strategy: 'already-solved',
          method: 'already-solved',
          elapsedMs: performance.now() - t0,
        };
      }

      const workNorm = worldRotInvariantStatic
        ? { framePose: IDENTITY_MAT4.slice(), partPoses: norm.partPoses }
        : norm;

      if (orbitModel) {
        restoreNormalizedState(workSim, workNorm);
        const oRes = orbitModel.solveSim(workSim);
        if (oRes?.solved && Array.isArray(oRes.moves)) {
          const compacted = compactAxisLayerMoves(oRes.moves);
          for (const cand of [compacted, oRes.moves]) {
            const ver = verifyDynamicSolutionAndExactInverses(spec, norm, cand);
            if (ver.valid) {
              return {
                solved: true,
                moves: cand,
                exactInverses: ver.exactInverses,
                moveCount: cand.length,
                maxStepInverseError: ver.maxStepInverseError,
                strategy: orbitModel.strategy,
                method: oRes.method,
                locusMeta: orbitModel.locusMeta,
                importedFromStickerCloud: norm.importedFromStickerCloud,
                elapsedMs: performance.now() - t0,
              };
            }
          }
        }
      }

      const baseRes = baseDyn.solve(norm);
      if (baseRes.solved) {
        return norm.importedFromStickerCloud ? { ...baseRes, importedFromStickerCloud: true } : baseRes;
      }

      // Fallback strictly for finite-pose M > P off-home air/overhang locus specs (e.g. post-prefix-collision)
      const bLocus = getBandagedLocusModel();
      if (bLocus) {
        restoreNormalizedState(workSim, workNorm);
        const lRes = bLocus.solveSim(workSim);
        if (lRes?.solved && Array.isArray(lRes.moves)) {
          const compacted = compactAxisLayerMoves(lRes.moves);
          for (const cand of [compacted, lRes.moves]) {
            const ver = verifyDynamicSolutionAndExactInverses(spec, norm, cand);
            if (ver.valid) {
              return {
                solved: true,
                moves: cand,
                exactInverses: ver.exactInverses,
                moveCount: cand.length,
                maxStepInverseError: ver.maxStepInverseError,
                strategy: bLocus.strategy,
                method: lRes.method,
                locusMeta: bLocus.locusMeta,
                importedFromStickerCloud: norm.importedFromStickerCloud,
                elapsedMs: performance.now() - t0,
              };
            }
          }
        }
        return {
          solved: false,
          moves: null,
          moveCount: -1,
          strategy: bLocus.strategy,
          method: lRes?.method ?? baseRes.method,
          elapsedMs: performance.now() - t0,
        };
      }

      return baseRes;
    },
  };
}
