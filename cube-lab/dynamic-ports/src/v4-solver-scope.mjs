// Unified V4 State-Only Solver Scope, Declined Candidate Ledger, and Strict Payload Guards

import { FORBIDDEN_HISTORY_KEYS, assertNoHistoryPayload } from '../solvers/index.mjs';

export { FORBIDDEN_HISTORY_KEYS, assertNoHistoryPayload };

export const V3_VERIFIED_FINITE_POSE_IDS = Object.freeze(
  new Set([
    'cuboid-illusion-1x2x3',
    'mystruncated-cube',
    '4x4x4-cylinder',
    'bandaged-danavi-block-iv',
  ]),
);

export const V4_HOME_BLOCKED_COSET_IDS = Object.freeze(
  new Set([
    'bermuda-tetrahedral-3',
    'pyraufo',
    'fibiks-cube',
    'orion-unbandaged',
    'mastermorphix-bandaged',
    'triagonal-bandaged-prism',
    'skewb-bandaged-01',
    'skewb-bandaged-05',
    'skewb-bandaged-06',
    'skewb-bandaged-09',
    'skewb-bandaged-10',
    'skewb-bandaged-11',
    'skewb-bandaged-12',
    'skewb-bandaged-13',
    'skewb-bandaged-14',
    'skewb-bandaged-15',
    'skewb-bandaged-16',
  ]),
);

export const V4_PURE_JUMBLING_EXCLUDED_IDS = Object.freeze(
  new Set([
    'tetragon',
    '3x3x11',
    'positronic-cube',
    'diamond-duet',
    'melty-d',
    'mystic-puzzle-5',
    'octoloid-1',
    'sloppy-cube',
    'bubblism512',
  ]),
);

export const V4_DECLINED_HOME_BLOCKED_CANDIDATES = Object.freeze([
  Object.freeze({ id: 'bermuda-skewb', wave: 'RC-5', cosets: 20, reason: 'dense-pure-jumbling-frame-pose-not-spanned-by-unblocked-whole-axis-turns' }),
  Object.freeze({ id: 'mastermorphix-wall', wave: 'RC-13', cosets: 10, reason: 'incomplete-infinite-so3-frame-unwind-at-deep-scramble-L250' }),
  Object.freeze({ id: 'square-1-ii-bandaged', wave: 'RC-4', cosets: 4, reason: 'coset-spanning-tree-loops-under-generate-full-slice-subgroup-at-L20' }),
  Object.freeze({ id: 'penrose-bandaged', wave: 'RC-6', cosets: 4, reason: 'untouched-stage-worldStickers-codec-rotates-framePose-outside-part-orbits' }),
  Object.freeze({ id: 'column', wave: 'RC-7', cosets: 28, reason: 'untouched-stage-worldStickers-codec-rotates-framePose-into-unreachable-cut-coset' }),
  Object.freeze({ id: 'dodec-125-ii', wave: 'RC-11', cosets: 2, reason: 'untouched-stage-worldStickers-codec-rotates-framePose-into-unreachable-cut-coset' }),
  Object.freeze({ id: 'bubblism512', wave: 'RC-14', cosets: 16, reason: 'infinite-so3-pure-jumbling-part-orbit-exceeds-240-cap' }),
  Object.freeze({ id: 'skewb-bandaged-02', wave: 'RC-5', cosets: '>256', reason: 'reachable-cut-span-coset-graph-exceeds-256-cap' }),
  Object.freeze({ id: 'skewb-bandaged-03', wave: 'RC-5', cosets: '>120', reason: 'reachable-cut-span-coset-graph-exceeds-120-cap' }),
  Object.freeze({ id: 'skewb-bandaged-04', wave: 'RC-5', cosets: '>120', reason: 'reachable-cut-span-coset-graph-exceeds-120-cap' }),
  Object.freeze({ id: 'skewb-bandaged-07', wave: 'RC-5', cosets: '>120', reason: 'reachable-cut-span-coset-graph-exceeds-120-cap' }),
  Object.freeze({ id: 'skewb-bandaged-08', wave: 'RC-5', cosets: '>120', reason: 'reachable-cut-span-coset-graph-exceeds-120-cap' }),
]);

export const ALLOWED_WORKER_ENVELOPE_KEYS = Object.freeze(new Set(['id', 'snapshot', 'rawSpec']));
export const ALLOWED_WORKER_SNAPSHOT_KEYS = Object.freeze(new Set(['framePose', 'partPoses']));

export function getV4SolverScopeMode(id, legacyBandagedIds = null) {
  if (typeof id !== 'string' || !id) return null;
  if (V4_PURE_JUMBLING_EXCLUDED_IDS.has(id)) return null;
  if (legacyBandagedIds && legacyBandagedIds.has(id)) return 'legacy-bandaged3';
  if (V3_VERIFIED_FINITE_POSE_IDS.has(id)) return 'v3-finite-pose';
  if (V4_HOME_BLOCKED_COSET_IDS.has(id)) return 'v4-home-blocked-coset';
  return null;
}

export function assertRawUnnormalizedSpec(rawSpec) {
  if (!rawSpec || typeof rawSpec !== 'object' || Array.isArray(rawSpec) || ArrayBuffer.isView(rawSpec)) {
    throw new TypeError('Missing or non-object rawSpec.');
  }
  assertNoHistoryPayload(rawSpec, 'v4.rawSpec');
  if (!Array.isArray(rawSpec.axes) || rawSpec.axes.length === 0) {
    throw new TypeError('rawSpec missing non-empty axes array.');
  }
  if (!Array.isArray(rawSpec.parts) || rawSpec.parts.length === 0) {
    throw new TypeError('rawSpec missing non-empty parts array.');
  }
  for (let i = 0; i < rawSpec.axes.length; i++) {
    const ax = rawSpec.axes[i];
    const hasRawAngles = Array.isArray(ax?.turningAngles) || typeof ax?.turningAngle === 'number';
    if (!hasRawAngles || (!Array.isArray(ax?.turningAngles) && Array.isArray(ax?.layers))) {
      throw new TypeError(`Normalized sim.spec rejected on axis ${i}: V4 solver requires original raw puzzle spec.`);
    }
  }
}

export function parseStrictWorkerEnvelope(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || ArrayBuffer.isView(data)) {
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
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot) || ArrayBuffer.isView(snapshot)) {
    throw new TypeError('Worker requires plain snapshot object.');
  }
  assertNoHistoryPayload(snapshot, 'v4.worker.snapshot');
  for (const key of Object.keys(snapshot)) {
    if (!ALLOWED_WORKER_SNAPSHOT_KEYS.has(key)) {
      throw new Error(`Forbidden snapshot key: ${key}`);
    }
  }
  if (!Array.isArray(snapshot.framePose) || snapshot.framePose.length !== 16 || !Array.isArray(snapshot.partPoses)) {
    throw new TypeError('Invalid framePose/partPoses shape.');
  }
  return {
    id,
    rawSpec,
    cleanSnapshot: {
      framePose: Array.from(snapshot.framePose),
      partPoses: snapshot.partPoses.map(pose => {
        if (!Array.isArray(pose) || pose.length !== 16) {
          throw new TypeError('Invalid partPose matrix shape in worker snapshot.');
        }
        return Array.from(pose);
      }),
    },
  };
}
