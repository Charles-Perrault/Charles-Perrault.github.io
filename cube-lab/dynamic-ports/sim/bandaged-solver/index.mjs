// Public API for Cube Lab Fixed Bandaged-3 Quality State-Only Solvers

export {
  compileBandagedModel,
  LEGAL_REL_MOVES_BY_BLOCKED6,
  NUM_REL_MOVES,
  REL_MOVES,
  REL_MOVE_INV,
} from './bandaged3-model.mjs';

export {
  createBandaged3Solver,
  resetBandaged3SolverCaches,
} from './bandaged3-solver.mjs';

export {
  stripToStateOnlySnapshot,
  generateNativeScrambledState,
  verifySolutionOnCleanSimulator,
} from './independent-verifier.mjs';

import {
  compileBandagedModel,
  LEGAL_REL_MOVES_BY_BLOCKED6,
  NUM_REL_MOVES,
  REL_MOVES,
} from './bandaged3-model.mjs';
import { createBandaged3Solver, resetBandaged3SolverCaches } from './bandaged3-solver.mjs';
import { stripToStateOnlySnapshot } from './independent-verifier.mjs';

export const BANDAGED3_SCRAMBLE_RECOMMENDATIONS = Object.freeze({
  86: Object.freeze({ sourceId: 86, id: 'bandaged-2-3-4-cube', name: '2-3-4 Cube', light: 14, normal: 30, tier: 'high-entropy' }),
  95: Object.freeze({ sourceId: 95, id: 'bandaged-36-cube', name: '36 Cube', light: 14, normal: 30, tier: 'high-entropy' }),
  110: Object.freeze({ sourceId: 110, id: 'bandaged-bandaged-bridge', name: 'Bandaged Bridge', light: 14, normal: 30, tier: 'high-entropy' }),
  116: Object.freeze({ sourceId: 116, id: 'bandaged-bandaged-roux-cube', name: 'Bandaged Roux Cube', light: 10, normal: 20, tier: 'compact-bandaged' }),
  119: Object.freeze({ sourceId: 119, id: 'bandaged-beginner-y-cube', name: 'Beginner Y-Cube', light: 14, normal: 30, tier: 'high-entropy' }),
  120: Object.freeze({ sourceId: 120, id: 'bandaged-bell-cube', name: 'Bell Cube', light: 14, normal: 30, tier: 'high-entropy' }),
  133: Object.freeze({ sourceId: 133, id: 'bandaged-brickwork-screw', name: 'Brickwork Screw', light: 20, normal: 45, tier: 'corridor' }),
  134: Object.freeze({ sourceId: 134, id: 'bandaged-briquette-cube', name: 'Briquette Cube', light: 10, normal: 20, tier: 'compact-bandaged' }),
  135: Object.freeze({ sourceId: 135, id: 'bandaged-c-block-cube', name: 'C-Block Cube', light: 14, normal: 30, tier: 'high-entropy' }),
  162: Object.freeze({ sourceId: 162, id: 'bandaged-diascostas-lioh-cube', name: "Diascosta's Lioh Cube", light: 14, normal: 30, tier: 'high-entropy' }),
  169: Object.freeze({ sourceId: 169, id: 'bandaged-elevator', name: 'Elevator', light: 16, normal: 35, tier: 'corridor' }),
  171: Object.freeze({ sourceId: 171, id: 'bandaged-equator-bandaged-cube', name: 'Equator Bandaged Cube', light: 10, normal: 20, tier: 'compact-bandaged' }),
  173: Object.freeze({ sourceId: 173, id: 'bandaged-expert-y-cube', name: 'Expert Y-Cube', light: 14, normal: 30, tier: 'high-entropy' }),
  186: Object.freeze({ sourceId: 186, id: 'bandaged-gift-cube', name: 'Gift Cube', light: 10, normal: 20, tier: 'compact-bandaged' }),
  187: Object.freeze({ sourceId: 187, id: 'bandaged-grandstand-cube', name: 'Grandstand Cube', light: 10, normal: 20, tier: 'compact-bandaged' }),
  190: Object.freeze({ sourceId: 190, id: 'bandaged-hinge-cube', name: 'Hinge Cube', light: 20, normal: 45, tier: 'corridor' }),
  193: Object.freeze({ sourceId: 193, id: 'bandaged-ili-cube', name: 'ILi Cube', light: 14, normal: 30, tier: 'high-entropy' }),
  197: Object.freeze({ sourceId: 197, id: 'bandaged-kss-castle-cube', name: "KS's Castle Cube", light: 20, normal: 45, tier: 'corridor' }),
  198: Object.freeze({ sourceId: 198, id: 'bandaged-long-edge-cube', name: 'Long Edge Cube', light: 12, normal: 25, tier: 'medium-entropy' }),
  222: Object.freeze({ sourceId: 222, id: 'bandaged-rayray-2561s-bandaged-cube', name: "Rayray_2561's Bandaged Cube", light: 14, normal: 30, tier: 'high-entropy' }),
  245: Object.freeze({ sourceId: 245, id: 'bandaged-spiral-base-cube', name: 'Spiral Base Cube', light: 14, normal: 30, tier: 'high-entropy' }),
  248: Object.freeze({ sourceId: 248, id: 'bandaged-spiral-3-cube', name: 'Spiral-3 Cube', light: 20, normal: 45, tier: 'corridor' }),
  259: Object.freeze({ sourceId: 259, id: 'bandaged-t-plate-cube', name: 'T-Plate Cube', light: 10, normal: 20, tier: 'compact-bandaged' }),
  272: Object.freeze({ sourceId: 272, id: 'bandaged-z-cube-type-c', name: 'Z-Cube Type C', light: 14, normal: 30, tier: 'high-entropy' }),
});

const SCRAMBLE_BY_ID = new Map(
  Object.values(BANDAGED3_SCRAMBLE_RECOMMENDATIONS).flatMap(r => [
    [r.sourceId, r],
    [String(r.sourceId), r],
    [r.id, r],
    [r.name, r],
  ])
);

/**
 * Fast structural scramble-length estimator (<2ms) for arbitrary Fixed Bandaged-3 specs.
 */
export function computeRecommendedScrambleLengths(entryOrSpec) {
  const spec = entryOrSpec?.spec ?? entryOrSpec;
  const model = compileBandagedModel(spec);
  const startBr = new Uint8Array(model.numBlocks);
  const homeMoves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(startBr)];
  if (homeMoves.length === 0) {
    return Object.freeze({ id: spec.id, name: spec.name, light: 0, normal: 0, tier: 'locked' });
  }

  const seenBonds = new Map([[model.bondKeyOf(startBr), 0]]);
  const q = [startBr];
  let maxBondDist = 0;
  let sumBranch = 0;
  for (let h = 0; h < q.length && seenBonds.size < 30000; h++) {
    const br = q[h];
    const d = seenBonds.get(model.bondKeyOf(br));
    if (d > maxBondDist) maxBondDist = d;
    const moves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(br)];
    sumBranch += moves.length;
    for (let i = 0; i < moves.length; i++) {
      const mId = moves[i];
      const nxt = new Uint8Array(model.numBlocks);
      for (let b = 0; b < model.numBlocks; b++) {
        nxt[b] = model.BLOCK_NEXT_ROT[(b * 24 + br[b]) * NUM_REL_MOVES + mId];
      }
      const nbk = model.bondKeyOf(nxt);
      if (!seenBonds.has(nbk)) {
        seenBonds.set(nbk, d + 1);
        q.push(nxt);
      }
    }
  }
  const avgBranch = sumBranch / q.length;

  // Quick 2000-state BFS to detect tiny complete state spaces (e.g., Big Block / 2x2x3 style)
  const s0 = model.createSolvedState();
  const packQuick = st => {
    let k = 0n;
    for (let i = 0; i < 8; i++) k = (k << 5n) | BigInt((st.cp[i] << 2) | st.co[i]);
    for (let i = 0; i < 12; i++) k = (k << 5n) | BigInt((st.ep[i] << 1) | st.eo[i]);
    return k;
  };
  const seenStates = new Map([[packQuick(s0), 0]]);
  const sq = [s0];
  let maxStateDist = 0;
  for (let h = 0; h < sq.length && seenStates.size < 2000; h++) {
    const cur = sq[h];
    const d = seenStates.get(packQuick(cur));
    if (d > maxStateDist) maxStateDist = d;
    const moves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(cur.blockRot)];
    for (let i = 0; i < moves.length; i++) {
      const nxt = model.applyRelMove(cur, moves[i]);
      const k = packQuick(nxt);
      if (!seenStates.has(k)) {
        seenStates.set(k, d + 1);
        if (seenStates.size >= 2000) break;
        sq.push(nxt);
      }
    }
  }

  if (seenStates.size < 2000) {
    const light = Math.max(4, Math.min(10, maxStateDist));
    const normal = Math.max(light + 4, Math.min(20, maxStateDist * 2));
    return Object.freeze({ id: spec.id, name: spec.name, light, normal, tier: 'micro-orbit' });
  }
  if (maxBondDist >= 13 || (seenBonds.size >= 1200 && avgBranch < 8.0)) {
    return Object.freeze({ id: spec.id, name: spec.name, light: 20, normal: 45, tier: 'corridor' });
  }
  if (avgBranch >= 9.2) {
    return Object.freeze({ id: spec.id, name: spec.name, light: 14, normal: 30, tier: 'high-entropy' });
  }
  if (avgBranch >= 7.2) {
    return Object.freeze({ id: spec.id, name: spec.name, light: 12, normal: 25, tier: 'medium-entropy' });
  }
  return Object.freeze({ id: spec.id, name: spec.name, light: 10, normal: 20, tier: 'compact-bandaged' });
}

export function getRecommendedScrambleLengths(keyOrSpec) {
  if (keyOrSpec && typeof keyOrSpec === 'object') {
    if (keyOrSpec.sourceId !== undefined && SCRAMBLE_BY_ID.has(keyOrSpec.sourceId)) {
      return SCRAMBLE_BY_ID.get(keyOrSpec.sourceId);
    }
    if (keyOrSpec.id !== undefined && SCRAMBLE_BY_ID.has(keyOrSpec.id)) {
      return SCRAMBLE_BY_ID.get(keyOrSpec.id);
    }
    const computed = computeRecommendedScrambleLengths(keyOrSpec);
    if (keyOrSpec.sourceId !== undefined) SCRAMBLE_BY_ID.set(keyOrSpec.sourceId, computed);
    if (keyOrSpec.id !== undefined) SCRAMBLE_BY_ID.set(keyOrSpec.id, computed);
    return computed;
  }
  return SCRAMBLE_BY_ID.get(keyOrSpec) ?? null;
}

const SOLVER_INSTANCE_CACHE = new Map();

export function clearSolverInstanceCache() {
  SOLVER_INSTANCE_CACHE.clear();
  resetBandaged3SolverCaches();
}

/**
 * Convenience state-only solve helper with per-puzzle solver caching and mandatory clean-simulator verification.
 */
export function solveBandaged3State(rawSpec, stateOnlyInput, options = {}) {
  const stripped = stripToStateOnlySnapshot(stateOnlyInput);
  const spec = rawSpec.spec ?? rawSpec;
  let solver = options.freshSolver ? null : SOLVER_INSTANCE_CACHE.get(spec.id);
  if (!solver) {
    solver = createBandaged3Solver(spec, options);
    if (!options.freshSolver) SOLVER_INSTANCE_CACHE.set(spec.id, solver);
  }
  return solver.solve(stripped, options);
}
