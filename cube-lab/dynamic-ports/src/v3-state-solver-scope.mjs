// Dynamic State-Only Solver Scope Bridge for RC72 Unified V4 Candidate Stage

import {
  V3_VERIFIED_FINITE_POSE_IDS as V3_BASE_FINITE_POSE_IDS,
  V4_DECLINED_HOME_BLOCKED_CANDIDATES,
  V4_HOME_BLOCKED_COSET_IDS,
  V4_PURE_JUMBLING_EXCLUDED_IDS,
  getV4SolverScopeMode,
} from './v4-solver-scope.mjs';

export {
  V3_BASE_FINITE_POSE_IDS,
  V4_DECLINED_HOME_BLOCKED_CANDIDATES,
  V4_HOME_BLOCKED_COSET_IDS,
  V4_PURE_JUMBLING_EXCLUDED_IDS,
  getV4SolverScopeMode,
};

export const V3_VERIFIED_FINITE_POSE_IDS = Object.freeze(
  new Set([
    ...V3_BASE_FINITE_POSE_IDS,
    ...V4_HOME_BLOCKED_COSET_IDS,
  ]),
);

export const V3_BOUNDED_REGULAR_SUBGROUP_IDS = Object.freeze(new Set());

export const V3_PURE_JUMBLING_EXCLUDED_IDS = Object.freeze(
  new Set([
    'tetragon',
    '3x3x11',
    'positronic-cube',
  ]),
);

export function getV3SolverScopeMode(id) {
  return getV4SolverScopeMode(id, null);
}
