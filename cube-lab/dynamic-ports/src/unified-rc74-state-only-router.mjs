// Unified State-Only Router for Approved Staged Rollout Batch 2 (1,347 Cumulative Active Routes = 670 Batch 1 + 677 Batch 2)
// Pinned Sources:
//   Lane 1 V41 MANIFEST.json SHA-256: e5e8700ee93718385c7a903e558a1a61e2e32343530681280d1b644b53bdbca3 (943 active = 883 explicit + 60 legacy)
//   Lane 2 v30 MANIFEST.json SHA-256: 0e9c41c6658eecd8d3de6abfa91428d422778de8851428aa9297a3424fcf4c99 (1,081 active; 0 pairwise overlap -> 2,024 approved active pool)
//   Batch 1 Preserved (670): 483 Lane 1 + 187 Lane 2 | Batch 2 Qualified (677): 240 Lane 1 (V21..V30) + 437 Lane 2 (v6..v18, incl. all 116 remaining dodecahedra)
//   Deferred Batch 3 (677): 220 Lane 1 (V31..V41) + 457 Lane 2 | 0 archived, 0 V42/L2v31+ unreviewed leakage.

import { bandagePorts } from './bandage-ports.mjs';
import { canSolveBandage } from './bandaged-solver-scope.mjs';
import { clearStabilizerTableCache, getStabilizerTableCacheStats } from './fast-stabilizer-chain.mjs';
import {
  LANE2_ALL_ADMITTED_IDS,
  LANE2_DECLINED_CANDIDATES,
  LANE2_DODEC_MINX_IDS,
  LANE2_NXNXM_CUBOID_IDS,
  LANE2_POLYHEDRAL_PRISM_IDS,
  LANE2_PURE_JUMBLING_EXCLUDED_IDS,
  LANE2_STARMINX_III_JUMBLING_AUDIT,
  getLane2SolverScopeMode,
} from './lane2-solver-scope.mjs';
import { createLane2StateSolver } from './lane2-unified-solver.mjs';
import { createUnifiedV41StateSolver } from './unified-v41-solver.mjs';
import {
  ALLOWED_WORKER_ENVELOPE_KEYS,
  ALLOWED_WORKER_SNAPSHOT_KEYS,
  ALLOWED_WORLD_STICKER_KEYS,
  FORBIDDEN_HISTORY_KEYS,
  RHOMDO_RC70_JUMBLING_AUDIT,
  V3_VERIFIED_FINITE_POSE_IDS,
  V4_PRESERVED_COSET_IDS,
  V41_ALL_COSET_GROUPOID_IDS,
  V41_DECLINED_CANDIDATES,
  V41_PURE_JUMBLING_EXCLUDED_IDS,
  assertNoHistoryPayload,
  assertRawUnnormalizedSpec,
  getV41SolverScopeMode,
  parseStrictWorkerEnvelope,
} from './v41-solver-scope.mjs';

export {
  ALLOWED_WORKER_ENVELOPE_KEYS,
  ALLOWED_WORKER_SNAPSHOT_KEYS,
  ALLOWED_WORLD_STICKER_KEYS,
  FORBIDDEN_HISTORY_KEYS,
  LANE2_ALL_ADMITTED_IDS,
  LANE2_DECLINED_CANDIDATES,
  LANE2_DODEC_MINX_IDS,
  LANE2_NXNXM_CUBOID_IDS,
  LANE2_POLYHEDRAL_PRISM_IDS,
  LANE2_PURE_JUMBLING_EXCLUDED_IDS,
  LANE2_STARMINX_III_JUMBLING_AUDIT,
  RHOMDO_RC70_JUMBLING_AUDIT,
  V3_VERIFIED_FINITE_POSE_IDS,
  V4_PRESERVED_COSET_IDS,
  V41_ALL_COSET_GROUPOID_IDS,
  V41_DECLINED_CANDIDATES,
  V41_PURE_JUMBLING_EXCLUDED_IDS,
  assertNoHistoryPayload,
  assertRawUnnormalizedSpec,
  clearStabilizerTableCache,
  getStabilizerTableCacheStats,
  parseStrictWorkerEnvelope,
};

export const PINNED_MANIFEST_SHAS = Object.freeze({
  v41ManifestSha256: 'e5e8700ee93718385c7a903e558a1a61e2e32343530681280d1b644b53bdbca3',
  lane2V30ManifestSha256: '0e9c41c6658eecd8d3de6abfa91428d422778de8851428aa9297a3424fcf4c99',
  batch1PriorQualifiedManifestSha256: '617e0d45ef11898096f91d2e9edf17e5da0f8694dd2e452b6f5b7c9396cb9764',
  batch1StagedCommitSha: '933771137979532aedf639be79d7c7080d9c8960',
  rc72RollbackCommitSha: '30c1c406a67f48ccba46cddecd8937bef1102fbf',
});

export const ARCHIVED_DIRECT_SOLVER_IDS = Object.freeze(
  new Set(['mastermorphix-wall', 'penrose-bandaged']),
);

export const UNREVIEWED_V42_20_IDS = Object.freeze(
  new Set(["14-face-omnitruncated-t-d-hull-hybrid-origin-2-fold-shallow-3-fold","ambo-kis-cube-triangle-only-steep","ambo-truncated-tetrahedron-t-a-t-canonical-tau-0-30-4-axis","catalan-tetrakis-hexahedron-3x3x3-face-axis-cut","chiral-24-face-pentagonal-icositetrahedron-3x3x3-deep-4-fold-face-cut","conway-propellor-po-32-face-deep-3x3x3-face-axis-cut","decagonal-canted-equator-hull-tilt","deltoidal-icositetrahedron-axial-orbit-dual-bevel","doubly-chamfered-cube-c-c-c-deep-mid-3x3x3-cubic","easyball-ac","f-skewb","face-6-axes-4x4x4","hexakis-capped-cuboctahedron-3x3x3-face-axis-cut","masterdoderhombus-truncated","medial-expanded-cube-e-m-c-mid-b-0-28-d-0-26-3x3x3","monoclinic-c-2h-clinodoma-pinacoid-tilt-20-b-3x3x3-orthogonal-core","selective-k4-kis-rhombicuboctahedron-belt-capped-3x3x3","sphere-4x4x4","vertex-turning-rhombicuboctahedron-mid-corner-cut","zzz-3x3x3"]),
);

export const UNREVIEWED_L2V31_PLUS_36_IDS = Object.freeze(
  new Set(["convex-4-to-5-single-y-scutoid-lower-y-3x4x3","convex-4-to-5-single-y-scutoid-upper-y-4x3x3","convex-5-to-6-epithelial-high-y-scutoid-3x3x4","convex-5-to-6-epithelial-twisted-y-scutoid-4x3x3","convex-6-to-7-single-y-scutoid-classic-3x3x3","convex-6-to-7-single-y-scutoid-tapered-3x3x3","convex-6-to-7-single-y-scutoid-upper-y-3x4x3","convex-7-to-8-single-y-scutoid-classic-3x3x3","convex-7-to-8-single-y-scutoid-crown-y-3x3x4","convex-7-to-8-single-y-scutoid-skew-base-4x3x3","elongated-10-gonal-gyrocupolarotunda-prism-belt-3x3x4","elongated-7-gonal-gyrocupolarotunda-prism-belt-3x3x4","generalized-9-gonal-gyrocupolarotunda-steep-3x3x4","generalized-9-gonal-orthocupolarotunda-steep-3x3x4","helicoid-4-to-6-asymmetric-twin-y-scutoid-4x3x3","helicoid-4-to-6-twin-y-scutoid-3x3x3","helicoid-5-to-7-stepped-y-scutoid-3x3x4","helicoid-5-to-7-twin-y-scutoid-3x3x3","helicoid-6-to-8-skew-pitch-scutoid-3x4x3","helicoid-6-to-8-twin-y-scutoid-3x3x3","prismatoid-frustum-3-5-7-expanding-hybrid-3x3x3","prismatoid-frustum-3-6-3-asymmetric-taper-3x3x3","prismatoid-frustum-3-6-4-hybrid-drum-3x3x3","prismatoid-frustum-4-6-8-expanding-hybrid-3x3x3","prismatoid-frustum-4-8-4-tapered-collar-3x3x3","prismatoid-frustum-4-8-5-hybrid-drum-3x3x3","prismatoid-frustum-5-10-5-tapered-collar-3x3x4","skew-waisted-4-to-4-counter-twist-scutoid-3x3x3","skew-waisted-5-to-5-counter-twist-scutoid-3x3x3","skew-waisted-5-to-6-bilobed-scutoid-3x3x3","stepped-double-frustum-4-gon-canted-waist-3x3x4","stepped-double-frustum-4-gon-tapered-spindle-3x3x3","stepped-double-frustum-7-gon-tapered-spindle-3x3x3","triple-y-helicoid-3-to-6-scutoid-3x3x3","triple-y-helicoid-4-to-7-scutoid-3x3x3","unequal-chamfered-square-antiprism-rim-heavy-4-fold"]),
);

export const UNREVIEWED_EXCLUDED_V42_L2V31_IDS = Object.freeze(
  new Set([...UNREVIEWED_V42_20_IDS, ...UNREVIEWED_L2V31_PLUS_36_IDS]),
);

const legacyBandagedSpecMap = new Map(
  bandagePorts()
    .filter(canSolveBandage)
    .map(entry => [entry.id, entry.spec]),
);

export const LEGACY_BANDAGED3_IDS = Object.freeze(new Set(legacyBandagedSpecMap.keys()));

export const RC72_LIVE_SOLVER_81_IDS = Object.freeze(
  new Set([...LEGACY_BANDAGED3_IDS, ...V3_VERIFIED_FINITE_POSE_IDS, ...V4_PRESERVED_COSET_IDS]),
);

export const APPROVED_V41_EXPLICIT_ACTIVE_883_IDS = Object.freeze(
  new Set([...V3_VERIFIED_FINITE_POSE_IDS, ...V41_ALL_COSET_GROUPOID_IDS].filter(id => !ARCHIVED_DIRECT_SOLVER_IDS.has(id))),
);

export const APPROVED_V41_ACTIVE_943_IDS = Object.freeze(
  new Set([...LEGACY_BANDAGED3_IDS, ...APPROVED_V41_EXPLICIT_ACTIVE_883_IDS]),
);

export const APPROVED_L2V30_ACTIVE_1081_IDS = LANE2_ALL_ADMITTED_IDS;

export const APPROVED_FULL_2024_ACTIVE_IDS = Object.freeze(
  new Set([...APPROVED_V41_ACTIVE_943_IDS, ...APPROVED_L2V30_ACTIVE_1081_IDS]),
);

export const BATCH1_LANE1_ACTIVE_483_IDS = Object.freeze(
  new Set(["1-0-void", "14-face-omnitruncated-t-d-hull-3x3x3-2-fold-edge-axis-cut", "180-cube", "1x1x2-roadblock", "2-bar4", "2-solutions-2x2x2", "26-face-doubly-beveled-t-d-hull-3x3x3-2-fold-edge-axis-cut", "2x2x2-4-colors-tetrakis-hexahedron", "2x2x2-anti-cube", "2x2x2-diametric-hexahedron", "2x2x2-dipyramid", "2x2x2-hex-barrel", "2x2x2-junior-bump-cube", "2x2x2-ssd", "2x2x2-symmetric-mirror-blocks", "2x2x5-center-shifted-0-5", "2x2x6-center-shifted", "3-hull-prolate-cross-compound-twist-solid-5x5x5-slim-arm-tri-bar-jack", "38-face-doubly-beveled-o-h-hull-origin-3-fold-skewb-cut", "38-face-doubly-beveled-o-h-hull-shallow-3-fold-apex-cut", "4-corners-rotated", "4-fold-corner-turning-octahedron-4-fold-shallow-corner-cut", "4x4x4-cylinder", "aj-4x4x4-curvy-dino-cube", "arrow-3x3x3", "asym-corners-10400000000000004040000", "axis-2x2x2", "axis-mod", "axis-tetrahedron", "b2a", "babyface-super", "bandaged-2-3-4-cube", "bandaged-36-cube", "bandaged-alcatraz", "bandaged-andrey-yerashkevic-s-bandaged-cube", "bandaged-bandaged-3-plus", "bandaged-bandaged-3-pp", "bandaged-bandaged-bridge", "bandaged-bandaged-cube", "bandaged-bandaged-fortress", "bandaged-bandaged-fortress-plus", "bandaged-bandaged-loop", "bandaged-bandaged-plate", "bandaged-bandaged-roux-cube", "bandaged-bandaged-ruin-cube", "bandaged-bandaged-yz", "bandaged-beginner-y-cube", "bandaged-bell-cube", "bandaged-belt-road", "bandaged-big-block", "bandaged-blanking-cube", "bandaged-blanking-spin-cube", "bandaged-blender-cube", "bandaged-block-built-cube", "bandaged-brickwork-screw", "bandaged-briquette-cube", "bandaged-c-block-cube", "bandaged-cab-5-5-cube", "bandaged-cabe", "bandaged-cannon-cube", "bandaged-chilen-38000000c1c", "bandaged-christian", "bandaged-crab-eats-burger", "bandaged-crab-eats-mushroom", "bandaged-crono", "bandaged-cross-road", "bandaged-danavi-block-i", "bandaged-danavi-block-ii", "bandaged-danavi-block-iii", "bandaged-danavi-block-iv", "bandaged-dead-edge", "bandaged-deadwood-cube", "bandaged-deja-vu", "bandaged-detour", "bandaged-diascostas-lioh-cube", "bandaged-elevator", "bandaged-equator-bandaged-cube", "bandaged-expert-y-cube", "bandaged-gift-cube", "bandaged-grandstand-cube", "bandaged-hinge-cube", "bandaged-ili-cube", "bandaged-kss-castle-cube", "bandaged-long-edge-cube", "bandaged-rayray-2561s-bandaged-cube", "bandaged-snake", "bandaged-spiral-3-cube", "bandaged-spiral-base-cube", "bandaged-split-road-bar", "bandaged-stonehenge", "bandaged-t-plate-cube", "bandaged-z-cube-type-c", "bct-d-4h-wigner-seitz-12-face-tall-c-a-1-48-3x4x5-proportional-cut", "bct-d-4h-wigner-seitz-14-face-compressed-c-a-0-72-3x3x3-face-axis-cut", "bct-d-4h-wigner-seitz-14-face-compressed-c-a-0-72-3x4x5-proportional-cut", "bct-d-4h-wigner-seitz-14-face-compressed-c-a-0-72-4x4x4-face-axis-cut", "bct-d-4h-wigner-seitz-14-face-elongated-c-a-1-24-3x3x3-face-axis-cut", "bct-d-4h-wigner-seitz-14-face-elongated-c-a-1-24-3x4x5-proportional-cut", "bct-d-4h-wigner-seitz-14-face-near-cubic-c-a-0-86-3x3x3-face-axis-cut", "bct-d-4h-wigner-seitz-14-face-near-cubic-c-a-0-86-3x4x5-proportional-cut", "bct-d-4h-wigner-seitz-14-face-near-cubic-c-a-0-86-4x4x4-face-axis-cut", "bermuda-tetrahedral-3", "beveling-axis-cube", "bilunabirotunda-1x1x2-cross", "binary-deep-cube", "bowtie-s-cousin", "bram-3-c23-f13", "bram-3-f13-f23", "bram-4-c14-f14", "bram-4-c34-f14", "breeze-cube", "breeze-cube-equivalent-of-compy-cube", "brixup-cube", "c-2v-hip-roof-wedge-1-0x0-84-3x3x3-face-parallel-2-fold-cut", "c-2v-polar-orthorhombic-stereohedron-10-face-3x3x3-face-axis-cut", "c-2v-steep-roof-wedge-1-0x0-76-3x3x3-face-parallel-2-fold-cut", "catalan-triakis-octahedron-3x3x3-face-axis-cut", "caterpillar-cube", "chamfered-cube-corner-turn-shallow", "cheese-cube", "chiral-24-face-pentagonal-icositetrahedron-2x2x2-4-fold-face-cut", "chiral-38-face-snub-cube-2x2x2-4-fold-face-cut", "chiral-38-face-snub-cube-3x3x3-shallow-4-fold-face-cut", "chiral-o-class-iii-goldberg-o-2-1-30-face-origin-3-fold-vertex-cut", "chiral-t-class-iii-goldberg-t-2-1-16-face-3x3x3-2-fold-edge-axis-cut", "chiral-t-class-iii-goldberg-t-2-1-16-face-deep-3x3x3-2-fold-edge-axis-cut", "chiral-t-class-iii-goldberg-t-2-1-16-face-origin-3-fold-vertex-cut", "chiral-t-class-iii-goldberg-t-3-1-28-face-3x3x3-2-fold-edge-axis-cut", "chiral-t-class-iii-goldberg-t-3-1-28-face-deep-3x3x3-2-fold-edge-axis-cut", "chiral-t-class-iii-goldberg-t-3-1-28-face-origin-3-fold-vertex-cut", "chiral-twisted-4-gon-trapezo-barrel-deep-twist-3x3x3", "chiral-twisted-4-gon-trapezo-barrel-light-twist-4-fold", "chiral-twisted-5-gon-trapezo-barrel-3x3x4-ortho", "chiral-twisted-5-gon-trapezo-barrel-deep-twist-3x3x3", "chiral-twisted-6-gon-trapezo-barrel-4x3x3-ortho", "chiral-twisted-6-gon-trapezo-barrel-deep-twist-3x3x3", "chiral-twisted-7-gon-trapezo-barrel-light-twist-3x3x3", "circle-dino", "class-ii-octahedral-goldberg-o-2-2-38-face-origin-3-fold-vertex-cut", "class-ii-octahedral-goldberg-o-2-2-38-face-shallow-3-fold-vertex-cut", "class-ii-tetrahedral-goldberg-t-2-2-22-face-3x3x3-2-fold-edge-axis-cut", "class-ii-tetrahedral-goldberg-t-2-2-22-face-deep-3x3x3-2-fold-edge-axis-cut", "classic-pyritohedron-h-0-50-3x3x3-2-fold-face-axis-cut", "column", "column-1-layer", "compy-ball", "confusion-cube", "conway-join-ortho-jo-36-face-origin-3-fold-vertex-cut", "conway-ortho-oc-24-face-origin-3-fold-vertex-cut", "conway-ortho-oo-24-face-origin-3-fold-vertex-cut", "conway-propellor-pc-30-face-origin-3-fold-vertex-cut", "conway-propellor-pc-30-face-shallow-3-fold-vertex-cut", "conway-propellor-pt-16-face-3x3x3-2-fold-edge-axis-cut", "conway-propellor-pt-16-face-origin-3-fold-vertex-cut", "conway-whirl-wc-38-face-origin-3-fold-vertex-cut", "conway-whirl-wc-38-face-shallow-3-fold-vertex-cut", "conway-whirl-wt-20-face-origin-3-fold-vertex-cut", "corner-truncated-3x3x3-extended-000-001-010-100", "crazy-dino-cube", "crosskube", "cubemorph-face-1", "cubemorph-face-2", "cubemorph-vertex-3", "cuboctahedron-3x3x3", "cuboctahedron-octahedral-3-layer-shallow", "cuboid-illusion-1x2x3", "curvy-mosaic-cube-plus", "cushion", "cushion-cube", "d-2h-doma-pinacoid-14-face-orthorhombic-a-3x3x3-orthogonal-2-fold-cut", "d-2h-doma-pinacoid-14-face-orthorhombic-a-4x4x4-orthogonal-2-fold-cut", "d-2h-doma-pinacoid-14-face-orthorhombic-b-3x3x3-orthogonal-2-fold-cut", "d-3d-trigonal-deltoidal-trapezohedron-equatorial-staggered-lateral", "d-3d-trigonal-deltoidal-trapezohedron-polar-cap-dual-staggered-lateral", "d-3h-collared-hourglass-double-obelisk-collar-lateral-cut", "d-3h-hourglass-waisted-double-obelisk-waist-lateral-cut", "d-a-hexagonal-prism", "dayan-jewel-1", "dayan-jewel-2", "delta-cube", "dibow-cube", "dino-barrel", "dino-mirror", "dinobar", "dinomorphix", "disdyakis-dodecahedron-skewb", "dodec-123", "dodec-125-i", "dodec-125-ii", "domino-associahedron", "dual-ring-3-zonohedron-broad-waist-3x3x3-ortho", "dual-ring-3-zonohedron-stepped-pitch-3-fold-3-belt", "dual-ring-4-zonohedron-crown-belt-4-fold-2-belt", "dual-ring-4-zonohedron-spindle-belt-4x3x3-ortho", "dual-ring-4-zonohedron-staggered-crown-3-layer-polar", "edge-cube", "edgeosaurus", "elongated-4-ring-7-generator-zonotope-3x3x4", "enabler-cube", "enclosed-cube", "encourager-cube", "escher-s-solid-skewb", "evil-umbrella", "face-turning-skewb", "fax-cube", "fco-d-2h-voronoi-14-face-ratio-1-0-1-18-1-36-3x3x3-face-axis-cut", "fco-d-2h-voronoi-14-face-ratio-1-0-1-25-0-82-3x3x3-face-axis-cut", "fco-d-2h-voronoi-14-face-ratio-1-0-1-42-1-12-3x3x3-face-axis-cut", "fibiks-cube", "fisher-cube-custom-size", "fisher-diamond", "fisher-redi-cube", "fisher-skewb-mirror", "fisher-zock-2x2x3", "flat-pyritohedron-h-0-38-3x3x3-2-fold-face-axis-cut", "flat-star", "flat-starpad", "flopmm", "floppy-super-square-2", "four-layer-thing", "fractal-twist", "generalized-10-gonal-gyrocupolarotunda-steep-4x3x3", "generalized-10-gonal-orthocupolarotunda-steep-4x3x3", "generalized-10-gonal-tall-decagonal-rotunda-4x3x3-ortho", "generalized-5-gonal-gyrocupolarotunda-asymmetric-4x3x3", "generalized-5-gonal-orthocupolarotunda-asymmetric-4x3x3", "generalized-7-gonal-gyrocupolarotunda-broad-3x4x3", "generalized-7-gonal-orthocupolarotunda-broad-3x4x3", "generalized-7-gonal-tall-heptagonal-rotunda-4x3x3-ortho", "generalized-8-gonal-gyrocupolarotunda-steep-4x3x3", "generalized-8-gonal-orthocupolarotunda-steep-4x3x3", "generalized-9-gonal-gyrocupolarotunda-broad-3x4x3", "generalized-9-gonal-orthocupolarotunda-broad-3x4x3", "genomorphix", "gigaminx-slim", "gimmick-2-layers", "greenhill-s-cube", "greenhills-1", "half-compino", "half-cube", "half-dinoid", "half-truncated-ivy-cube", "half-turn-cube", "heartrix-inverted", "helidoctre-cube", "heptagonal-oblate-3-belt-spheroid", "heptagonal-twin-tropic-belt-spheroid", "hex-box", "hexagonal-canted-equator-hull-bi-tilt", "icosharon-skewb", "ivy-icosaeder", "jessen-s-2x2x2", "jewel-tetrahedron", "jing-s-pyraminx-bump", "junior-delta-prism", "junior-pyraminx", "junior-ramp-cube", "kite-cube-i", "kiteminx", "latched-rainbow-ii", "lattice-cube", "laves-phase-frank-kasper-z14-14-face-a-3x3x3-2-fold-edge-axis-cut", "laves-phase-frank-kasper-z14-14-face-a-4x4x4-2-fold-edge-axis-cut", "laves-phase-friauf-z16-16-face-voronoi-a-3x3x3-2-fold-edge-axis-cut", "laves-phase-friauf-z16-16-face-voronoi-b-3x3x3-2-fold-edge-axis-cut", "mad-haus", "magic", "master-cubo-magico", "masterball-cube-2-layers", "mastermorphix-bandaged", "math-cube", "maze-3x3x3", "medial-expanded-cube-e-m-c-anisotropic-z-boost-3x3x3", "mental-block", "mental-block-cube", "mental-bump", "mental-flop", "mini-x-cube", "monoclinic-c-2h-clinodoma-pinacoid-tilt-12-d-3x3x3-orthogonal-core", "monoclinic-c-2h-clinodoma-pinacoid-tilt-15-a-3x3x3-orthogonal-core", "monoclinic-c-2h-clinodoma-pinacoid-tilt-15-a-skewb-3-fold-core", "monoclinic-c-2h-clinodoma-pinacoid-tilt-20-b-skewb-3-fold-core", "monoclinic-c-2h-clinodoma-pinacoid-tilt-24-c-3x3x3-orthogonal-core", "monoclinic-c-2h-clinodoma-pinacoid-tilt-24-c-skewb-3-fold-core", "morningstar-compy", "mystruncated-cube", "n64-2x2x2", "nonagonal-canted-equator-hull-bi-tilt", "oblique-4-gon-wedge-frustum-counter-cant-3x3x4", "oblique-4-gon-wedge-frustum-single-cant-3x3x3", "oblique-5-gon-wedge-frustum-counter-cant-3x4x3", "oblique-5-gon-wedge-frustum-single-cant-3x3x3", "oblique-5-gon-wedge-frustum-twisted-shear-3x3x3", "oblique-6-gon-wedge-frustum-bi-axial-pitch-4x3x3", "oblique-6-gon-wedge-frustum-counter-cant-3x3x4", "oblique-6-gon-wedge-frustum-single-cant-3x3x3", "oblique-7-gon-wedge-frustum-counter-cant-3x3x3", "oblique-8-gon-wedge-frustum-counter-cant-3x4x3", "oblique-9-gon-wedge-frustum-bi-axial-pitch-3x3x4", "oblique-9-gon-wedge-frustum-single-cant-3x3x3", "oblique-sheared-x-parallelepiped-18-deg-3x3x3-orthogonal-core", "oblique-sheared-xy-parallelepiped-24-deg-3x3x3-orthogonal-core", "oblique-triclinic-parallelepiped-a-3x3x3-orthogonal-core", "octa-skewb-2-0", "octagonal-high-dome-rose-gem", "octagonal-step-crown-gem-classic", "octagonal-step-crown-gem-high-table", "octakis-capped-truncated-cube-origin-3-fold-skewb-cut", "octakis-capped-truncated-cube-shallow-3-fold-apex-cut", "octaminx", "octosaurus", "octrignis", "orion", "orion-unbandaged", "penta-nova", "pentagolico-3x3x3-12-colors", "pentagon-puzzle", "pentagonal-prism-2-layers", "pentet", "perezs-square-1", "pocket-jewel", "pocket-star", "prizmix-baby", "propello-2x2x2", "propello-cube-skewb", "pseudo-2x2x2", "pseudo-3x3x3", "pudding-cube", "pyra-cube-i", "pyra-cube-iv", "pyra-cube-ix", "pyra-cube-v", "pyra-cube-vii", "pyra-cube-x", "pyrabrick", "pyramiddle", "pyraminx-bump", "pyraminx-slim-crazy", "pyramorphix", "pyramorphix-master-bump", "pyraufo", "pyrhombic-crystal", "pyritohedron-skewb", "quasi-twist", "redi-kite", "rex-illusion", "rhombic-triacontahedron-skewb", "rhombicuboctahedron-3x3x3", "rhombohedral-d-3d-brillouin-12-face-acute-alpha-68-3x3x3-orthogonal-core", "rhombohedral-d-3d-brillouin-12-face-acute-alpha-76-3x3x3-orthogonal-core", "rocket-twist", "rounded-tetraminx", "rugby-football", "scramble-cube-8", "sharp-corners-40000040010-extended", "six-cube", "skewb-bandaged-01", "skewb-bandaged-05", "skewb-bandaged-06", "skewb-bandaged-09", "skewb-bandaged-10", "skewb-bandaged-11", "skewb-bandaged-12", "skewb-bandaged-13", "skewb-bandaged-14", "skewb-bandaged-15", "skewb-bandaged-16", "skewb-bump", "skewb-kite", "skewb-ornamental", "skewb-star", "skewb-thomas", "skewb-trivial", "skewed-square", "skewskewb", "slice-of-revenge", "spax-cube", "spin-cubelet", "square-1-ii-bandaged", "square-2-bump", "square-antiprism", "square-equal", "squarhedron", "star-of-the-seven", "star-prism-2-layers", "star-prism-baby", "steep-pyritohedron-h-0-78-3x3x3-2-fold-face-axis-cut", "stepped-double-frustum-4-gon-symmetric-barrel-4-fold-belt", "submarine-cube", "super-3x3x3", "t-d-tetrahedron-curvy-tetra-dual-edge", "t-d-tetrahedron-deep-curvy-tetra-edge", "t-d-tetrahedron-deep-jing-vertex", "t-d-tetrahedron-jing-shallow-vertex", "t-d-tetrahedron-mastermorphix-origin-edge", "t-d-triakis-tetrahedron-curvy-tetra-dual-edge", "t-d-triakis-tetrahedron-deep-curvy-tetra-edge", "t-d-triakis-tetrahedron-deep-jing-vertex", "t-d-triakis-tetrahedron-jing-shallow-vertex", "t-d-triakis-tetrahedron-mastermorphix-origin-edge", "t-d-truncated-tetrahedron-curvy-tetra-dual-edge", "t-d-truncated-tetrahedron-deep-curvy-tetra-edge", "t-d-truncated-tetrahedron-deep-jing-vertex", "t-d-truncated-tetrahedron-jing-shallow-vertex", "t-d-truncated-tetrahedron-mastermorphix-origin-edge", "tangram-cube", "tartan-cube-2x2x2", "tetracontahedron-skewb", "tetrakis-hexahedron-edge-030-jumbling", "tetrakis-hexahedron-octahedral-3-layer-shallow", "tetrakis-hexahedron-skewb", "tetrakis-hexahedron-vertex-090", "tetravex-2x2x2", "the-pentagon", "trajber-s-wo-centers", "trendy-2x2x2-kite-cube", "tri-axis-copter-plus", "triagonal-bandaged-prism", "triakis-octahedron-cubic-3-layer-shallow", "triakis-octahedron-skewb-ac", "triakis-skewb", "triangular-antiprism", "triangular-cheese", "triangular-prism-junior", "tricylinder-2x2x2", "trinita", "triple-decky", "truncated-cube-octahedral-3-layer-shallow", "truncated-cuboctahedron-2x2x2", "truncated-cuboctahedron-3x3x3", "truncated-cutter-octagonal-prism", "truncated-octahedron-vertex-3", "twice-ortho-tetrahedron-balanced", "twice-ortho-tetrahedron-edge-raised", "twice-ortho-tetrahedron-tight-crown", "twisted-6", "ultimatestar", "unequal-apex-kis-cube-hx-0-14-hy-0-26-hz-0-38-3x3x3", "unequal-bevel-o-h-26-face-vertex-heavy-u-0-84-v-1-06-origin-3-fold-vertex-cut", "unequal-bevel-t-d-26-face-edge-heavy-0-88-1-02-1-04-0-92-3x3x3-2-fold-edge-axis-cut", "unequal-bevel-t-d-26-face-edge-heavy-0-88-1-02-1-04-0-92-origin-3-fold-vertex-cut", "unequal-bevel-t-d-26-face-face-heavy-0-88-1-04-0-90-1-00-3x3x3-2-fold-edge-axis-cut", "unequal-bevel-t-d-26-face-polar-heavy-0-88-1-06-0-96-1-02-3x3x3-2-fold-edge-axis-cut", "unequal-bevel-t-d-26-face-polar-heavy-0-88-1-06-0-96-1-02-origin-3-fold-vertex-cut", "unequal-bevel-t-d-26-face-polar-heavy-0-88-1-06-0-96-1-02-shallow-3-fold-vertex-cut", "unicorn-2x2x2", "vertex-turning-cube-shallow-corner-cut", "vertex-turning-cuboctahedron-shallow-corner-cut", "vertex-turning-cuboctahedron-skewb-origin-cut", "vertex-turning-deltoidal-icositetrahedron-shallow-corner-cut", "vertex-turning-deltoidal-icositetrahedron-skewb-origin-cut", "vertex-turning-rhombicuboctahedron-shallow-corner-cut", "vertex-turning-rhombicuboctahedron-skewb-origin-cut", "vertex-turning-tetrakis-hexahedron-shallow-corner-cut", "vertex-turning-tetrakis-hexahedron-skewb-origin-cut", "vertex-turning-triakis-octahedron-skewb-origin-cut", "vertex-turning-truncated-cube-shallow-corner-cut", "vertex-turning-truncated-cube-skewb-origin-cut", "vertex-turning-truncated-octahedron-shallow-corner-cut", "vertex-turning-truncated-octahedron-skewb-origin-cut", "vulcanito", "waterman-origin-1-fcc-w-10-14-face-3x3x3-4-fold-cut", "waterman-origin-1-fcc-w-6-26-face-origin-3-fold-vertex-cut", "waterman-origin-1-fcc-w-6-26-face-shallow-3-fold-vertex-cut", "waterman-origin-1-fcc-w-8-14-face-shallow-2-fold-edge-cut", "waterman-origin-1-fcc-w-8-14-face-shallow-3-fold-vertex-cut", "waterman-origin-3-tetrahedral-w-3p75-8-face-3x3x3-2-fold-edge-cut", "waterman-origin-3-tetrahedral-w-3p75-8-face-4x4x4-2-fold-edge-cut", "waterman-origin-4-edge-center-w-2p5-8-face-3x3x3-orthogonal-2-fold-cut", "waterman-origin-4-edge-center-w-2p5-8-face-4x4x4-orthogonal-2-fold-cut", "waterman-origin-4-edge-center-w-4p5-12-face-3x3x3-orthogonal-2-fold-cut", "waterman-origin-4-edge-center-w-4p5-12-face-4x4x4-orthogonal-2-fold-cut", "wide-void-hollow-t-d-truncated-tetrahedron-2-fold-triple-edge-shell", "windmill-3x3x3", "windmill-square-antiprism", "windmill-unequal", "x-block-supreme", "x-cube-2-flat", "x-dino", "x-factor", "yac", "zock-cube", "zonish"]),
);

export const BATCH1_LANE2_ACTIVE_187_IDS = Object.freeze(
  new Set(["1-cap-diminished-truncated-icosahedron-origin-5-fold-cap-cut", "2-stage-3-gonal-prism-antiprism-column-skew-lateral-cut", "2x2x3-bump-tower-cube", "2x2x4-center-shifted", "2x3x3-shape-shifting", "3-axis-menger-tunnel-rhombic-dodecahedron-4-fold-3x3-shell", "3-stage-3-gonal-prism-antiprism-prism-column-skew-lateral", "3x3x1-floppy-blocks", "3x3x10-ii", "3x3x11-ii", "3x3x2-bump-cube", "3x3x4-ai-cube", "3x3x4-ii", "3x4x4-camouflage-ii", "4-color-2x3x3-cube", "alexander-s-star", "alexander-s-star-master", "axisminx", "babyface-1x2x3", "bai-niao-chao-feng-megaminx", "bandaged-2x3x5-fused-chamber-1-1x1x3-1x2x2", "bandaged-2x3x5-fused-chamber-2-1x1x3-2x1x1-2x1x1", "bandaged-2x3x5-fused-chamber-3-1x1x3", "bandaged-2x3x5-fused-chamber-4-1x1x3-1x1x3", "bandaged-2x4x4-fused-chamber-1-1x2x1-2x2x1", "bandaged-2x4x4-fused-chamber-2-1x2x2", "bandaged-2x4x4-fused-chamber-3-1x2x2-2x2x1", "bandaged-2x4x4-fused-chamber-4-1x3x1", "bandaged-3x4x4-fused-chamber-1-1x1x2-1x1x2", "bandaged-3x4x4-fused-chamber-3-1x2x1", "bandaged-3x4x4-fused-chamber-4-1x2x2-1x3x1", "bandcub1-2x2x3-001", "bandcub1-2x2x3-002", "bandcub1-2x2x3-003", "bandcub1-2x2x3-004", "bandcub1-2x2x3-005", "bandcub1-2x2x3-006", "bandcub1-2x2x3-007", "bandcub1-2x2x4-014", "bandcub1-2x2x4-015", "bandcub1-2x2x4-016", "bandcub1-2x2x4-017", "bandcub1-2x2x4-018", "bandcub1-2x2x4-019", "bandcub1-2x2x4-020", "bandcub1-2x3x3-048", "bandcub1-2x3x3-049", "bandcub1-2x3x3-050", "bandcub1-2x3x3-051", "bandcub1-2x3x4-052", "bandcub1-2x3x4-053", "bandcub1-2x3x4-054", "bandcub1-2x3x4-055", "bandcub1-2x3x4-056", "bandcub1-2x3x4-058", "bandcub1-3x3x4-092", "bandcub1-3x3x4-093", "bandcub1-3x3x4-094", "bandcub1-3x3x5-132", "bandcub1-3x3x5-133", "bandcub1-3x3x5-134", "bratwurstminx", "brilliminx", "bump-megaminx", "c-4v-square-royal-crown-8-layer-axial-stack", "c-4v-square-royal-crown-9-layer-axial-stack", "c-4v-square-steep-frustum-8-layer-axial-stack", "c-4v-square-steep-frustum-9-layer-axial-stack", "c-4v-square-tapered-truncated-pyramid-8-layer-axial-stack", "central-void-hollow-rhombic-dodecahedron-4-fold-3x3-shell", "corner-truncated-2x3x7-cuboid", "corner-truncated-2x4x6-cuboid", "corner-truncated-2x5x7-cuboid", "corner-truncated-3x4x6-cuboid", "ctdsphere", "cubic-void-2x3x3", "cuboid-2x3x3-super", "cuboid-3x3x4-bandaged-3", "custom-cuboid-extended-2x3x6", "custom-cuboid-extended-2x5x5", "cut-050", "cut-066-tutt-s-icosaminx", "d-3h-triangular-orthobicupola-dual-axial-lateral", "d-3h-triangular-orthobicupola-equatorial-lateral", "decagonal-prism-megaminx", "deep-central-void-hollow-rhombic-dodecahedron-4-fold-4x4-shell", "dino-dodecahedron", "dodecahedron-2x2x2", "dodecahedron-4x4x4", "dodecahedron-megaminx", "edge-beveled-2x3x7-cuboid", "edge-beveled-2x4x6-cuboid", "edge-beveled-3x4x6-cuboid", "extreme-holey-megaminx", "fisher-cuboid-4x4x5", "floppy-2x2x3", "fto-icosahedron", "globall-flower", "goldberg-14-face-hexagonal-space-filler-b-dual-axial-lateral-2-fold", "goldberg-14-face-hexagonal-space-filler-b-equatorial-lateral-2-fold", "half-and-a-quarter-minx", "half-turn-domino", "halfminx-ii", "hcp-d-3h-trapezorhombic-dodecahedron-compressed-c-a-1-38-dual-3-fold-lateral-2-fold", "hcp-d-3h-trapezorhombic-dodecahedron-compressed-c-a-1-38-equatorial-3-fold-lateral-2-fold", "hcp-d-3h-trapezorhombic-dodecahedron-ideal-c-a-1-633-dual-3-fold-lateral-2-fold", "hcp-d-3h-trapezorhombic-dodecahedron-ideal-c-a-1-633-equatorial-3-fold-lateral-2-fold", "heptagonal-prism-3-layers", "heptaminx", "hexa-floppy", "hexagonal-prism-3-slice-shallow-face-turn", "iq-king-elementary", "johnson-j11-diminished-icosahedron-origin-5-fold-cap-cut", "johnson-j18-elongated-triangular-cupola-4-tier-axial-shallow-lateral", "johnson-j18-elongated-triangular-cupola-dual-axial-lateral", "johnson-j22-gyroelongated-triangular-cupola-basal-equatorial-skew-lateral", "johnson-j22-gyroelongated-triangular-cupola-dual-axial-skew-lateral", "johnson-parabidiminished-icosahedron-origin-5-fold-cap-cut", "kilominx-gem", "latch-megaminx", "latch-pyraminx-corner-type", "mega-icosamoid-unbandaged", "megaflip", "megaminx", "megaminx-ball", "megaminx-ball-6-colors", "megaminx-barrel-bicono", "megaminx-super", "partial-bandaged-octahedron-4-fold-3x3-opposite-octant-lock-x-y-x-y", "pentagonal-prism-3-slice-deep-face-turn", "pentagonal-prism-4-slice-face-turn", "prism-minx", "proportional-asymmetric-2x3x7-cuboid", "proportional-asymmetric-2x4x6-cuboid", "proportional-asymmetric-2x5x7-cuboid", "proportional-asymmetric-3x4x6-cuboid", "pyraminx-duo-super", "rhombic-triacontahedron-megaminx-15-colors", "rhombohedral-d-3d-brillouin-12-face-acute-alpha-68-dual-3-fold-lateral-2-fold", "rhombohedral-d-3d-brillouin-12-face-acute-alpha-68-triple-3-fold-lateral-2-fold", "rotaminx", "siamese-void-pentagons", "skewb-ultimate-master", "slim-3x3x6", "star-prism-5-layers-unbandaged", "stinx", "super-3x3x4-01-cuboid-cube", "super-3x3x6-00-cuboid-cube", "super-babyface-megaminx", "super-simple-overlapping-dodecahedron", "superchop-tetrahedron-180-turn", "traiphum-4x4x5-i", "tricky-2x3x3-ii", "trigonal-d-3d-pinacoid-rhombohedron-20-face-prismatic-rhombo-b-dual-3-fold-lateral-2-fold", "trigonal-d-3d-pinacoid-rhombohedron-20-face-prismatic-rhombo-b-equatorial-3-fold-lateral-2-fold", "trigonal-d-3d-pinacoid-rhombohedron-20-face-prismatic-rhombo-b-triple-3-fold-lateral-2-fold", "triple-fused-skewb-ultimate", "truncated-octahedron-megaminx", "unbandaged-megamoid", "vertex-cut-023-wo-jumbling", "vertex-cut-030-wo-jumbling", "vertex-cut-160-bandaged-pyraminx", "vladimir-s-cheese", "void-2x4x4-axial-tunnel-cuboid", "void-2x5x5-axial-tunnel-cuboid", "void-2x6x6-axial-tunnel-cuboid", "void-3x3x4-3-axis-tunnel-cuboid", "void-3x3x4-axial-tunnel-cuboid", "void-3x3x5-3-axis-tunnel-cuboid", "void-3x3x5-axial-tunnel-cuboid", "void-3x3x6-3-axis-tunnel-cuboid", "void-3x3x7-3-axis-tunnel-cuboid", "void-3x3x8-3-axis-tunnel-cuboid", "void-3x4x4-3-axis-tunnel-cuboid", "void-3x4x4-cross-tunnel-cuboid", "void-3x4x5-3-axis-tunnel-cuboid", "void-3x4x5-axial-tunnel-cuboid", "void-3x4x6-3-axis-tunnel-cuboid", "void-3x4x7-3-axis-tunnel-cuboid", "void-3x5x5-3-axis-tunnel-cuboid", "void-3x5x5-cross-tunnel-cuboid", "void-3x5x6-3-axis-tunnel-cuboid", "void-3x6x6-3-axis-tunnel-cuboid", "void-4x4x5-3-axis-tunnel-cuboid", "void-4x5x5-3-axis-tunnel-cuboid", "void-4x5x6-3-axis-tunnel-cuboid", "void-dodecahedron-void-megaminx"]),
);

export const BATCH1_COMBINED_ACTIVE_670_IDS = Object.freeze(
  new Set([...BATCH1_LANE1_ACTIVE_483_IDS, ...BATCH1_LANE2_ACTIVE_187_IDS]),
);

export const BATCH2_LANE1_ACTIVE_240_IDS = Object.freeze(
  new Set(["1-cap-diminished-rhombicuboctahedron-origin-3-fold-vertex-cut","2-hull-prolate-cross-compound-twist-solid-5x5x5-slim-arm-cross","26-face-great-rhombicuboctahedron-3x3x3-face-axis-cut","26-face-great-rhombicuboctahedron-deep-3x3x3-face-axis-cut","26-face-great-rhombicuboctahedron-origin-3-fold-skewb-cut","26-face-great-rhombicuboctahedron-shallow-3-fold-apex-cut","2x2x2","2x2x2-windmill","3-axis-menger-tunnel-cuboctahedron-4-fold-3x3-shell","3-axis-menger-tunnel-truncated-octahedron-3-fold-dual-corner-shell","3-axis-menger-tunnel-truncated-octahedron-4-fold-3x3-shell","4-fold-corner-turning-octahedron-4-fold-deep-corner-cut","50-face-doubly-beveled-o-h-shell-3-fold-shallow-corner-cut","50-face-doubly-beveled-o-h-shell-3-fold-skewb-origin-cut","50-face-doubly-beveled-o-h-shell-4-fold-shallow-cut","62-face-doubly-beveled-o-h-shell-2-fold-shallow-edge-cut","62-face-doubly-beveled-o-h-shell-3-fold-shallow-corner-cut","62-face-doubly-beveled-o-h-shell-3-fold-skewb-origin-cut","62-face-doubly-beveled-o-h-shell-4-fold-mid-cut","62-face-doubly-beveled-o-h-shell-4-fold-shallow-cut","74-face-triply-beveled-o-h-shell-4-fold-mid-cut","74-face-triply-beveled-o-h-shell-4-fold-shallow-cut","ambo-kis-octahedron-face-spiked","ambo-kis-tetrahedron-prolate","ambo-kis-tetrahedron-shallow","ambo-kis-tetrahedron-steep","ambo-kis-truncated-tetra-balanced","anisotropic-expanded-cube-oblate","anisotropic-expanded-cube-orthorhombic","anisotropic-expanded-cuboctahedron-prolate","anisotropic-expanded-octahedron-oblate","anisotropic-expanded-tetrahedron-orthorhombic","anisotropic-expanded-tetrahedron-prolate","anisotropic-expanded-truncated-tetra-orthorhombic","associahedron-skewb-iii","bitruncated-mastermorphix","c-2v-polar-orthorhombic-stereohedron-10-face-origin-3-fold-vertex-cut","c-2v-polar-orthorhombic-stereohedron-12-face-origin-3-fold-vertex-cut","catmull-clark-tetrahedron-smooth","chimera-skewb","chiral-24-face-pentagonal-icositetrahedron-origin-3-fold-vertex-cut","chiral-38-face-snub-cube-shallow-3-fold-vertex-cut","chiral-o-class-iii-goldberg-o-2-1-30-face-shallow-3-fold-vertex-cut","chiral-o-class-iii-goldberg-o-3-1-54-face-origin-3-fold-vertex-cut","chiral-o-class-iii-goldberg-o-3-1-54-face-shallow-3-fold-vertex-cut","christmas-tree-3x3x3","christoph-s-magic-jewel","class-ii-tetrahedral-goldberg-t-2-2-22-face-origin-3-fold-vertex-cut","class-ii-tetrahedral-goldberg-t-2-2-22-face-shallow-3-fold-vertex-cut","classic-pyritohedron-h-0-50-origin-3-fold-skewb-cut","clover-floppy","confused-ufo","container","corner-truncated-3x3x3-extended-000-001","crazy","cuboctahedron-bump","d-2h-double-wedge-roof-1-0x0-86-3x3x3-face-parallel-2-fold-cut","d-2h-tall-double-wedge-roof-1-0x0-78-3x3x3-face-parallel-2-fold-cut","d-3d-acute-44-deg-trigonal-rhombohedron-dual-3-fold-lateral-2-fold","d-3d-obtuse-64-deg-trigonal-rhombohedron-equatorial-3-fold-lateral-2-fold","d-3d-prolate-38-deg-trigonal-rhombohedron-dual-3-fold-lateral-2-fold","d-3d-steep-48-deg-trigonal-rhombohedron-equatorial-3-fold-lateral-2-fold","decagonal-canted-equator-hull-bi-tilt","deltoidal-icositetrahedron-3x3x3","diamond-2x2x2-silver","doppelkeil","doppelkeil-skewb","double-edge-turning-symmetry","doubly-chamfered-cube-c-c-c-mid-light-4-axis-tetra","doubly-chamfered-octahedron-c-c-o-wide-core-3x3x3","doubly-chamfered-tetrahedron-c-c-t-deep-mid-4-axis","doubly-chamfered-tetrahedron-c-c-t-light-light-4-axis","doubly-chamfered-tetrahedron-c-c-t-mid-light-4-axis","dual-barycentric-tetrahedron-flag-beveled","dual-barycentric-tetrahedron-vertex-heavy","dual-orbit-unequal-kis-truncated-tetrahedron-h6-0-22-h3-0-09-3x3x3","dual-rhombic-beveled-tetrahedron-prolate","dual-rhombic-beveled-tetrahedron-vertex-deep","dual-rhombic-beveled-truncated-tetra-balanced","dual-truncated-propellor-tetrahedron-prolate","edge-cut-090-180-turn","edge-cut-120-180-turn-mastermorphynx","edge-cut-120-mastermorphynx","edge-cut-150-180-turn-mastermorphix","edge-cut-150-mastermorphix","edge-cut-180-090-180-turn","edge-cut-180-120-180-turn-centerless-megamorphix","edge-cut-180-150-180-turn-megamorphix","edge-cut-180-180-turn-pyramorphix","edge-cut-180-pyramorphix","edge-only-halpern-meier-tetrahedron","edge-turning-cuboctahedron-shallow-helicopter-cut","edge-turning-truncated-octahedron-shallow-helicopter-cut","extended-skewb-ultimate","face-6-axes-3x3x3","face-cut-180-skewb-diamond","fish-skewb","flat-pyramid-trapentrix-4","flat-pyramid-tratritrix-2","flat-pyritohedron-h-0-38-origin-3-fold-skewb-cut","flat-pyritohedron-h-0-38-shallow-3-fold-vertex-cut","floppy-super-square-4","four-sided-extended-3x3x3","four-sided-extended-octagon","gem-skewb","gyro-skewb","herschel-skewb","hexakis-capped-cuboctahedron-origin-3-fold-skewb-cut","house-cube","idiot-s-windmill","jade-puzzle","jade-puzzle-junior","jade-skewb","join-expanded-octahedron-balanced","join-expanded-octahedron-prolate","join-expanded-tetrahedron-prolate","join-expanded-truncated-tetra-balanced","join-truncated-tetrahedron-balanced","join-truncated-tetrahedron-vertex-dominant","latched-octahedron-1","laves-phase-frank-kasper-z14-14-face-a-origin-3-fold-vertex-cut","laves-phase-frank-kasper-z14-14-face-a-shallow-3-fold-vertex-cut","laves-phase-friauf-z16-16-face-voronoi-a-origin-3-fold-vertex-cut","laves-phase-friauf-z16-16-face-voronoi-b-origin-3-fold-vertex-cut","mental-flop-professor-2-layers","meta-truncated-tetrahedron-balanced","meta-truncated-tetrahedron-face-dominant","metabidiminished-rhombicuboctahedron-origin-3-fold-vertex-cut","milloctahedron","mini-blocker","oblique-sheared-x-parallelepiped-18-deg-skewb-3-fold-core","oblique-sheared-xy-parallelepiped-24-deg-skewb-3-fold-core","oblique-triclinic-parallelepiped-a-skewb-3-fold-core","oblique-triclinic-parallelepiped-b-3x3x3-orthogonal-core","octaedro-mirror","octagonal-house","octahedron-2x2x2","octahedron-3x3x3","octatomic-2","okki-gem-ii","oloid-3x3x3","ortho-tetrahedron-high-orbit-bevel","parabidiminished-rhombicuboctahedron-origin-3-fold-vertex-cut","pentagonal-pyramid-skewb","propello-octahedron-skewb","propello-tetrahedron-skewb","pyramid-of-egypt-aka-luxor","pyramid-pentahedron-tower-3x3","pyramide-truncada-3x3x3","radio-cube-3-wo-jumbling","rhombic-edge-beveled-join-tetrahedron-deep","rhombic-edge-beveled-join-tetrahedron-shallow","rhombohedral-d-3d-brillouin-12-face-acute-alpha-76-equatorial-3-fold-lateral-2-fold","rhombohedral-d-3d-brillouin-14-face-obtuse-alpha-112-equatorial-3-fold-lateral-2-fold","scramble-cube-4","selective-belt-cantellated-cube-deep-belt","selective-belt-cantellated-cube-polar","selective-belt-cantellated-cuboctahedron-equatorial","selective-belt-cantellated-cuboctahedron-polar","selective-belt-cantellated-octahedron-deep-belt","selective-belt-cantellated-octahedron-equatorial","selective-belt-cantellated-octahedron-polar","selective-belt-cantellated-tetrahedron-deep-belt","selective-belt-cantellated-tetrahedron-polar","shard-madness","sharp-edges-51d2e28000","shifted-cuboctahedron","skewb-petrial","skewbdiamond-squarepyramid","skewed-cube","snubskewb","split-hexagem","steep-pyritohedron-h-0-78-origin-3-fold-skewb-cut","stellated-octahedron-skewb","stretchex-sharp-corners-8800101000","sunlight-6-colors","sunshine-12-colors","tetrahedral-dual-geodesic-g-2-0-pole-depressed","tetrahedral-dual-geodesic-g-2-0-uniform","tetrahedral-dual-geodesic-g-3-0-pole-raised","tetrahedral-dual-geodesic-g-3-0-uniform","tetrahedral-dual-geodesic-g-4-0-uniform","tetrakis-hexahedron-2x2x2","tetrakis-hexahedron-3x3x3-24-colors","the-pyramid","trapentrix-tetrahedron","triakis-octahedron-long-edge-dual-bevel","triakis-tetrahedron-base-orbit-dual-bevel","triakis-tetrahedron-long-edge-dual-bevel","triakis-tetrahedron-prolate-dual-bevel","triakis-tetrahedron-split-orbit-dual-bevel","tridiminished-rhombicuboctahedron-origin-3-fold-vertex-cut","truncated-cube-edge-turning-shallow","truncated-cube-skewb","truncated-cuboctahedron-skewb","truncated-kis-tetrahedron-balanced","truncated-kis-tetrahedron-deep-vertex","truncated-pyramorphix","unequal-bevel-o-h-26-face-deep-edge-u-1-04-v-0-84-origin-3-fold-vertex-cut","unequal-bevel-o-h-26-face-deep-vertex-u-0-80-v-1-02-origin-3-fold-vertex-cut","unequal-bevel-o-h-26-face-edge-heavy-u-1-08-v-0-88-origin-3-fold-vertex-cut","unequal-bevel-t-d-26-face-compact-0-88-0-98-0-94-0-96-origin-3-fold-vertex-cut","unequal-bevel-t-d-26-face-compact-0-88-0-98-0-94-0-96-shallow-3-fold-vertex-cut","unequal-bevel-t-d-26-face-face-heavy-0-88-1-04-0-90-1-00-origin-3-fold-vertex-cut","unequal-bevel-t-d-26-face-face-heavy-0-88-1-04-0-90-1-00-shallow-3-fold-vertex-cut","unequal-cantitruncated-cube-deep-omni-a-0-15-t-0-22-4-axis","unequal-cantitruncated-cube-z-anisotropic-3x3x3","unequal-cantitruncated-tetrahedron-edge-heavy-a-0-22-t-0-14-4-axis","unequal-cantitruncated-triakis-tetrahedron-edge-heavy-4-axis","unequal-chamfered-cuboctahedron-z-weighted-3x3x3","unequal-truncated-ambo-cube-polar-0-16-eq-0-38-3x3x3","unequal-truncated-ambo-cube-polar-0-38-eq-0-16-3x3x3","v-skewb-x","vertex-cut-060","vertex-cut-090","vertex-cut-105","vertex-cut-120-trajber-s-wo-centers","vertex-cut-140-pyramiddle","vertex-cut-180-skewb","void-beveled-octahedron-4-layer-tunnel","void-chamfered-octahedron-3-axis-tunnel","void-truncated-octahedron-3-axis-tunnel","waterman-origin-2-octahedral-w-5-14-face-origin-3-fold-vertex-cut","waterman-origin-2-octahedral-w-5-14-face-shallow-3-fold-vertex-cut","waterman-origin-2-octahedral-w-9-56-face-origin-3-fold-vertex-cut","waterman-origin-2-octahedral-w-9-56-face-shallow-3-fold-vertex-cut","waterman-origin-3-tetrahedral-w-3p75-8-face-hybrid-origin-2-fold-shallow-3-fold","waterman-origin-3-tetrahedral-w-3p75-8-face-origin-3-fold-vertex-cut","waterman-origin-3-tetrahedral-w-6p75-28-face-3x3x3-2-fold-edge-cut","waterman-origin-3-tetrahedral-w-6p75-28-face-origin-3-fold-vertex-cut","waterman-origin-3-tetrahedral-w-8p75-14-face-3x3x3-2-fold-edge-cut","waterman-origin-3-tetrahedral-w-8p75-14-face-origin-3-fold-vertex-cut","waterman-origin-3-tetrahedral-w-8p75-14-face-shallow-3-fold-vertex-cut","waterman-origin-4-edge-center-w-4p5-12-face-diagonal-6-axis-2-fold-cut","waterman-origin-4-edge-center-w-6p5-22-face-3x3x3-orthogonal-2-fold-cut","waterman-origin-4-edge-center-w-8p5-28-face-3x3x3-orthogonal-2-fold-cut","weaire-phelan-pyritohedral-12-face-h-0-56-origin-3-fold-vertex-cut","weaire-phelan-pyritohedral-12-face-h-0-64-origin-3-fold-vertex-cut","weaire-phelan-tetrakaidecahedron-14-face-a-origin-3-fold-vertex-cut","windmill-mental-block"]),
);

export const BATCH2_LANE2_ACTIVE_437_IDS = Object.freeze(
  new Set(["1-cap-skew-gyrate-rhombicosidodecahedron-3x3x3-orthogonal-core","1x2x3","1x2x4","1x2x5","1x2x6","1x2x7","1x2x8","1x2x9","1x3x4","1x3x5","1x3x6","1x3x7","1x3x8","1x3x9","1x4x4","1x4x5","1x4x6","1x4x7","1x5x5","1x5x6","1x5x7","1x6x6","1x6x7","1x7x7","2x2x11","2x2x13","2x2x2-transform-pyraminx-bamianti","2x2x2-transform-pyraminx-liuselingjing","2x2x3x3","2x2x5","2x2x7","2x2x9","2x3x4","ambo-kis-dodecahedron-dual-height-alpha","ambo-kis-dodecahedron-dual-height-beta","ambo-kis-dodecahedron-pentagon-only-shallow","ambo-kis-dodecahedron-pentagon-only-steep","ambo-kis-dodecahedron-prolate","ambo-kis-dodecahedron-triangle-only-steep","ambo-truncated-dodecahedron-t-a-d-deep-tau-0-38-3x3x3","ambo-truncated-icosahedron-t-a-i-shallow-tau-0-20-3x3x3","ambo-truncated-rhombic-dodecahedron-t-a-rd-tau-0-24-3x3x3","anisotropic-rhombic-7-generator-zonotope-3x4x3","asymmetric-octahedron-elongated-1-00x0-78x0-62-3x4x5-proportional-axis-cut","asymmetric-octahedron-elongated-1-00x0-78x0-62-3x5x5-wide-core-axis-cut","asymmetric-octahedron-elongated-1-00x0-78x0-62-4x5x6-deep-band-axis-cut","asymmetric-octahedron-stretched-1-00x0-86x0-72-3x5x5-wide-core-axis-cut","asymmetric-octahedron-stretched-1-00x0-86x0-72-4x5x6-deep-band-axis-cut","asymmetric-octahedron-truncated-elongated-1-00x0-76x0-60-3x4x5-proportional-axis-cut","asymmetric-octahedron-truncated-elongated-1-00x0-76x0-60-3x5x5-wide-core-axis-cut","asymmetric-octahedron-truncated-elongated-1-00x0-76x0-60-4x4x5-multi-depth-axis-cut","asymmetric-octahedron-truncated-stretched-1-00x0-84x0-68-3x4x5-proportional-axis-cut","asymmetric-octahedron-truncated-stretched-1-00x0-84x0-68-3x5x5-wide-core-axis-cut","asymmetric-octahedron-truncated-stretched-1-00x0-84x0-68-4x4x5-multi-depth-axis-cut","asymmetric-octahedron-truncated-stretched-1-00x0-84x0-68-4x5x6-deep-band-axis-cut","axis-2x3x3","bandaged-2x3x5-fused-chamber-10-1x2x2","bandaged-2x3x5-fused-chamber-11-1x1x2-1x2x1-2x2x1","bandaged-2x3x5-fused-chamber-12-1x2x1","bandaged-2x3x5-fused-chamber-13-1x1x2-2x1x2","bandaged-2x3x5-fused-chamber-14-1x1x3-1x2x1-2x1x2","bandaged-2x3x5-fused-chamber-15-2x1x1","bandaged-2x3x5-fused-chamber-16-1x1x2-2x2x1","bandaged-2x3x5-fused-chamber-17-2x1x2","bandaged-2x3x5-fused-chamber-18-1x1x3-1x2x2","bandaged-2x3x5-fused-chamber-19-2x1x1-2x2x1","bandaged-2x3x5-fused-chamber-20-2x1x2-2x1x2-2x2x1","bandaged-2x3x5-fused-chamber-5-1x1x2","bandaged-2x3x5-fused-chamber-6-2x1x2","bandaged-2x3x5-fused-chamber-7-1x1x2-1x1x2-2x1x1","bandaged-2x3x5-fused-chamber-8-1x3x1","bandaged-2x3x5-fused-chamber-9-1x1x3","bandaged-2x4x4-fused-chamber-10-1x1x2-2x1x2-2x2x1","bandaged-2x4x4-fused-chamber-11-1x2x1","bandaged-2x4x4-fused-chamber-12-1x1x3-2x2x1","bandaged-2x4x4-fused-chamber-13-2x2x1","bandaged-2x4x4-fused-chamber-14-1x2x1-2x1x1","bandaged-2x4x4-fused-chamber-15-1x1x2-2x1x1-2x1x2","bandaged-2x4x4-fused-chamber-16-2x1x1","bandaged-2x4x4-fused-chamber-17-1x1x2-1x1x3","bandaged-2x4x4-fused-chamber-18-2x1x1","bandaged-2x4x4-fused-chamber-19-2x1x1-2x1x1","bandaged-2x4x4-fused-chamber-20-1x3x1-2x2x1","bandaged-2x4x4-fused-chamber-5-1x1x3-1x2x1-1x2x2","bandaged-2x4x4-fused-chamber-6-2x2x1-2x2x1","bandaged-2x4x4-fused-chamber-7-2x2x1","bandaged-2x4x4-fused-chamber-8-1x1x3-1x3x1","bandaged-3x4x4-fused-chamber-10-2x1x1","bandaged-3x4x4-fused-chamber-16-1x1x3-1x1x3","bandaged-3x4x4-fused-chamber-20-2x1x2-2x2x1-2x2x1","bandaged-3x4x4-fused-chamber-5-1x1x2","bandaged-3x4x4-fused-chamber-6-1x1x2-1x2x2","bandcub1-2x2x3-008","bandcub1-2x2x3-009","bandcub1-2x2x3-010","bandcub1-2x2x3-011","bandcub1-2x2x3-012","bandcub1-2x2x3-013","bandcub1-2x2x4-021","bandcub1-2x2x4-022","bandcub1-2x2x4-023","bandcub1-2x2x4-024","bandcub1-2x2x4-025","bandcub1-2x2x4-026","bandcub1-2x2x4-027","bandcub1-2x2x4-028","bandcub1-2x2x4-029","bandcub1-2x2x4-030","bandcub1-2x2x4-031","bandcub1-2x2x4-032","bandcub1-2x2x4-033","bandcub1-2x2x4-034","bandcub1-2x2x4-035","bandcub1-2x2x4-036","bandcub1-2x2x4-037","bandcub1-2x2x4-038","bandcub1-2x2x4-039","bandcub1-2x2x4-040","bandcub1-2x2x4-041","bandcub1-2x2x4-042","bandcub1-2x2x4-043","bandcub1-2x2x4-044","bandcub1-2x2x4-045","bandcub1-2x2x4-046","bandcub1-2x2x4-047","bandcub1-2x2x4-214","bandcub1-2x2x4-215","bandcub1-2x2x4-216","bandcub1-2x2x4-217","bandcub1-2x2x4-218","bandcub1-2x2x4-219","bandcub1-2x2x4-220","bandcub1-2x2x4-221","bandcub1-2x2x4-222","bandcub1-2x2x4-223","bandcub1-2x2x4-224","bandcub1-2x2x4-225","bandcub1-2x2x4-226","bandcub1-2x2x4-227","bandcub1-2x3x4-059","bandcub1-2x3x4-060","bandcub1-2x3x4-061","bandcub1-2x3x4-062","bandcub1-2x3x4-063","bandcub1-2x3x4-064","bandcub1-2x3x4-065","bandcub1-2x3x4-066","bandcub1-2x3x4-067","bandcub1-2x3x4-068","bandcub1-2x3x4-069","bandcub1-2x3x4-070","bandcub1-2x3x4-071","bandcub1-2x3x4-072","bandcub1-2x3x4-073","bandcub1-2x3x4-074","bandcub1-2x3x4-075","bandcub1-2x3x4-076","bandcub1-2x3x4-077","bandcub1-2x3x4-078","bandcub1-2x3x4-079","bandcub1-2x3x4-080","bandcub1-2x3x4-081","bandcub1-2x3x4-082","bandcub1-2x3x4-083","bandcub1-2x3x4-084","bandcub1-2x3x4-085","bandcub1-2x3x4-086","bandcub1-2x3x4-087","bandcub1-2x3x4-088","bandcub1-2x3x4-089","bandcub1-2x3x4-090","bandcub1-2x3x4-091","bandcub1-2x3x4-228","bandcub1-2x3x4-229","bandcub1-2x3x4-230","bandcub1-2x3x4-231","bandcub1-2x3x4-232","bandcub1-2x3x4-233","bandcub1-2x3x4-234","bandcub1-2x3x4-235","bandcub1-2x3x4-236","bandcub1-2x3x4-237","bandcub1-2x3x4-238","bandcub1-2x3x4-239","bandcub1-2x3x4-240","bandcub1-2x3x4-241","bandcub1-3x3x4-095","bandcub1-3x3x4-096","bandcub1-3x3x4-097","bandcub1-3x3x4-098","bandcub1-3x3x4-099","bandcub1-3x3x4-100","bandcub1-3x3x4-101","bandcub1-3x3x4-102","bandcub1-3x3x4-103","bandcub1-3x3x4-104","bandcub1-3x3x4-105","bandcub1-3x3x4-106","bandcub1-3x3x4-107","bandcub1-3x3x4-108","bandcub1-3x3x4-109","bandcub1-3x3x4-110","bandcub1-3x3x4-111","bandcub1-3x3x4-112","bandcub1-3x3x4-113","bandcub1-3x3x4-114","bandcub1-3x3x4-115","bandcub1-3x3x4-116","bandcub1-3x3x4-117","bandcub1-3x3x4-118","bandcub1-3x3x4-120","bandcub1-3x3x4-121","bandcub1-3x3x4-122","bandcub1-3x3x4-123","bandcub1-3x3x4-124","bandcub1-3x3x4-126","bandcub1-3x3x4-127","bandcub1-3x3x4-128","bandcub1-3x3x4-129","bandcub1-3x3x4-130","bandcub1-3x3x4-131","bandcub1-3x3x4-243","bandcub1-3x3x4-244","bandcub1-3x3x4-245","bandcub1-3x3x4-246","bandcub1-3x3x4-247","bandcub1-3x3x4-248","bandcub1-3x3x4-249","bandcub1-3x3x4-250","bandcub1-3x3x5-135","bandcub1-3x3x5-136","bandcub1-3x3x5-137","bandcub1-3x3x5-138","bandcub1-3x3x5-139","bandcub1-3x3x5-140","bandcub1-3x3x5-141","bandcub1-3x3x5-142","bandcub1-3x3x5-143","bandcub1-3x3x5-144","bandcub1-3x3x5-145","bandcub1-3x3x5-146","bandcub1-3x3x5-147","bandcub1-3x3x5-148","bandcub1-3x3x5-149","bandcub1-3x3x5-150","bandcub1-3x3x5-151","bandcub1-3x3x5-152","bandcub1-3x3x5-153","bandcub1-3x3x5-154","bandcub1-3x3x5-155","bandcub1-3x3x5-157","bandcub1-3x3x5-158","bandcub1-3x3x5-159","bandcub1-3x3x5-160","bandcub1-3x3x5-161","bandcub1-3x3x5-164","bandcub1-3x3x5-167","bandcub1-3x3x5-168","bandcub1-3x3x5-170","bandcub1-3x3x5-172","bilinski-16-face-x-belted-zonotope-3x3x3-ortho","bilinski-16-face-x-belted-zonotope-4x3x3-split","bilinski-16-face-z-belted-zonotope-3x3x3-ortho","bilinski-16-face-z-belted-zonotope-3x3x4-polar-belt","bilinski-20-face-twin-belt-zonotope-4x3x3-ortho","bilinski-24-face-stretched-cross-belt-3x4x3-ortho","bilinski-dodecahedron-3x3x4-polar-split","bilinski-dodecahedron-3x4x3-meridian-split","bilinski-dodecahedron-4x3x3-axial-split","bilinski-dodecahedron-4x4x3-bi-meridian","bilinski-dodecahedron-canonical-3x3x3-orthogonal-cut","bilinski-dodecahedron-deep-core-3x3x3-narrow-core","bilinski-dodecahedron-shallow-cap-3x3x3-wide-core","c-4v-square-broad-truncated-pyramid-8-layer-axial-stack","c-4v-square-broad-truncated-pyramid-9-layer-axial-stack","c-4v-square-stepped-crown-8-layer-axial-stack","c-4v-square-stepped-crown-9-layer-axial-stack","c-4v-square-tapered-truncated-pyramid-9-layer-axial-stack","c-5v-pentagonal-royal-crown-8-layer-axial-stack","c-5v-pentagonal-royal-crown-9-layer-axial-stack","c-5v-pentagonal-steep-frustum-8-layer-axial-stack","c-5v-pentagonal-steep-frustum-9-layer-axial-stack","c-5v-pentagonal-stepped-crown-8-layer-axial-stack","c-5v-pentagonal-stepped-crown-9-layer-axial-stack","c-5v-pentagonal-tapered-truncated-pyramid-8-layer-axial-stack","catalan-disdyakis-dodecahedron-3x3x3-face-axis-cut","catalan-disdyakis-dodecahedron-4x4x4-face-axis-cut","catmull-clark-dodecahedron-creased","catmull-clark-dodecahedron-smooth","catmull-clark-icosahedron-face-swollen","cheese-1x2x3","corner-chamfered-block-golden-stepped-1-00x0-82x0-64-2x3x5-asymmetric-narrow-band","corner-chamfered-block-golden-stepped-1-00x0-82x0-64-2x4x5-asymmetric-wide-band","corner-chamfered-block-golden-stepped-1-00x0-82x0-64-3x4x5-proportional-thin-core","corner-chamfered-block-golden-stepped-1-00x0-82x0-64-3x4x5-proportional-wide-core","corner-chamfered-block-slim-slab-1-00x0-74x0-54-3x4x5-proportional-thin-core","corner-truncated-2x4x8-cuboid","corner-truncated-2x5x8-cuboid","corner-truncated-3x5x7-cuboid","cube-octahedron-6-generator-zonotope-1-1-ratio-3x3x3","cube-octahedron-6-generator-zonotope-2-1-ratio-3x3x3","cuboidal-pentagonal-ghost-floppy","doubly-chamfered-dodecahedron-c-c-d-light-light-3x3x3","doubly-chamfered-rhombic-dodecahedron-c-c-rd-3x3x3","dual-barycentric-icosahedron-flag-beveled","edge-beveled-2x4x8-cuboid","edge-beveled-2x5x7-cuboid","edge-beveled-2x5x8-cuboid","edge-beveled-block-golden-stepped-1-00x0-82x0-64-2x3x5-asymmetric-narrow-band","edge-beveled-block-golden-stepped-1-00x0-82x0-64-2x4x5-asymmetric-wide-band","edge-beveled-block-golden-stepped-1-00x0-82x0-64-3x4x5-proportional-thin-core","edge-beveled-block-golden-stepped-1-00x0-82x0-64-3x4x5-proportional-wide-core","edge-beveled-block-slim-slab-1-00x0-74x0-54-3x4x5-proportional-thin-core","edge-beveled-block-slim-slab-1-00x0-74x0-54-3x4x5-proportional-wide-core","half-truncated-cuboid","hcp-d-3h-trapezorhombic-dodecahedron-elongated-c-a-1-88-dual-3-fold-lateral-2-fold","hcp-d-3h-trapezorhombic-dodecahedron-elongated-c-a-1-88-equatorial-3-fold-lateral-2-fold","hcp-d-3h-trapezorhombic-dodecahedron-ultra-tall-c-a-2-10-dual-3-fold-lateral-2-fold","hcp-d-3h-trapezorhombic-dodecahedron-ultra-tall-c-a-2-10-equatorial-3-fold-lateral-2-fold","heptagonal-prism-3-slice-deep-face-turn","heptagonal-prism-3-slice-shallow-face-turn","heptagonal-prism-4-slice-face-turn","icosahedral-v2-geodesic-bi-dome-truncated","icosahedral-v2-geodesic-dome-5-8","icosahedral-v2-prolate-geodesic-dome","johnson-j11-diminished-icosahedron-3x3x3-orthogonal-core","johnson-j18-elongated-triangular-cupola-triple-axial-lateral","johnson-j26-gyrobifastigium-canonical-1-1-3x4x5-proportional-2-fold-cut","johnson-j62-metabidiminished-icosahedron-3x3x3-orthogonal-core","johnson-j68-augmented-truncated-dodecahedron-3x3x3-orthogonal-core","johnson-j69-parabiaugmented-truncated-dodecahedron-3x3x3-orthogonal-core","johnson-j70-metabiaugmented-truncated-dodecahedron-3x3x3-orthogonal-core","johnson-j72-gyrate-rhombicosidodecahedron-3x3x3-orthogonal-core","johnson-j73-parabigyrate-rhombicosidodecahedron-3x3x3-orthogonal-core","johnson-j74-metabigyrate-rhombicosidodecahedron-3x3x3-orthogonal-core","johnson-j76-diminished-rhombicosidodecahedron-3x3x3-orthogonal-core","johnson-j76-diminished-rhombicosidodecahedron-4x4x4-orthogonal-core","johnson-j80-parabidiminished-rhombicosidodecahedron-3x3x3-orthogonal-core","johnson-j80-parabidiminished-rhombicosidodecahedron-4x4x4-orthogonal-core","johnson-j81-metabidiminished-rhombicosidodecahedron-3x3x3-orthogonal-core","johnson-parabidiminished-icosahedron-3x3x3-orthogonal-core","join-expanded-dodecahedron-balanced","join-expanded-dodecahedron-deep-seam","latch-pyraminx-edge-type","latch-pyraminx-master-i","medial-expanded-dodecahedron-e-m-d-wide-b-0-30-d-0-26-3x3x3","medial-expanded-icosahedron-e-m-i-polar-boost-3x3x3","medial-expanded-icosahedron-e-m-i-wide-b-0-30-d-0-26-3x3x3","meta-truncated-dodecahedron-balanced","meta-truncated-dodecahedron-face-dominant","metabidiminished-truncated-icosahedron-3x3x3-orthogonal-core","metabigyrate-skew-18-rhombicosidodecahedron-3x3x3-orthogonal-core","nonagonal-domino","octahedral-diagonal-7-generator-zonotope-3x3x3","ortho-dodecahedron-pentagonal-orbit-bevel","ortho-icosahedron-face-orbit-bevel","ortho-icosahedron-pentagonal-orbit-bevel","parabidiminished-truncated-icosahedron-3x3x3-orthogonal-core","parabigyrate-skew-18-rhombicosidodecahedron-3x3x3-orthogonal-core","partial-bandaged-2x3x4-asymmetric-cuboid-1-1x1x2-1x2x2","partial-bandaged-2x3x4-asymmetric-cuboid-3-1x2x1-2x1x1","partial-bandaged-2x3x4-asymmetric-cuboid-4-1x1x3","partial-bandaged-2x3x4-asymmetric-cuboid-5-1x2x1-2x1x1","partial-bandaged-2x3x4-asymmetric-cuboid-6-1x2x2-2x1x2-2x1x2","partial-bandaged-2x4x5-asymmetric-cuboid-1-1x3x1-2x2x1","partial-bandaged-2x4x5-asymmetric-cuboid-2-1x2x1","partial-bandaged-2x4x5-asymmetric-cuboid-3-1x3x1-1x3x1-2x1x2","partial-bandaged-2x4x5-asymmetric-cuboid-4-2x1x1","partial-bandaged-2x4x5-asymmetric-cuboid-5-1x1x2-1x1x3","partial-bandaged-2x4x5-asymmetric-cuboid-6-1x1x3","partial-bandaged-3x3x5-asymmetric-cuboid-3-1x2x2","partial-bandaged-3x3x5-asymmetric-cuboid-5-1x3x1","partial-bandaged-3x3x5-asymmetric-cuboid-6-1x1x3-2x1x1","partial-bandaged-rhombic-dodecahedron-4-fold-3x3-opposite-octant-lock-x-y-x-y","pentagonal-prism-5-slice-face-turn","polar-5-zonohedron-broad-spindle-3x3x3-orthogonal-cut","polar-5-zonohedron-oblate-spindle-4x3x3-orthogonal-cut","polar-6-zonohedron-steep-hexa-spindle-6-fold-3-belt-cut","polar-6-zonohedron-wide-hexa-spindle-4x4x3-ortho","polar-7-zonohedron-mid-hepta-spindle-3x3x3-ortho","proportional-asymmetric-2x4x8-cuboid","proportional-asymmetric-2x5x8-cuboid","proportional-asymmetric-3x5x7-cuboid","proportional-cuboid-broad-brick-1-00x0-88x0-58-3x4x5-proportional-thin-core","proportional-cuboid-broad-brick-1-00x0-88x0-58-3x4x5-proportional-wide-core","proportional-cuboid-golden-stepped-1-00x0-82x0-64-2x3x5-asymmetric-narrow-band","proportional-cuboid-golden-stepped-1-00x0-82x0-64-2x4x5-asymmetric-wide-band","proportional-cuboid-golden-stepped-1-00x0-82x0-64-3x4x5-proportional-thin-core","proportional-cuboid-golden-stepped-1-00x0-82x0-64-3x4x5-proportional-wide-core","proportional-cuboid-slim-slab-1-00x0-74x0-54-2x3x5-asymmetric-narrow-band","proportional-cuboid-slim-slab-1-00x0-74x0-54-2x4x5-asymmetric-wide-band","proportional-cuboid-slim-slab-1-00x0-74x0-54-3x4x5-proportional-thin-core","proportional-cuboid-slim-slab-1-00x0-74x0-54-3x4x5-proportional-wide-core","pyraminx-slim-master-crazy","rainbow-cube-dodecahedron","rex-2x3x3","rhombic-dodecahedron-2x2x2","rhombic-dodecahedron-4x4x4","rhombic-dodecahedron-split-orbit-dual-bevel","rhombic-icosahedron-20-face-4x3x3-ortho","rhombic-icosahedron-dual-belt-30-face-3x4x3-ortho","rhombic-icosahedron-prolate-belt-3x3x4-ortho","rhombic-triacontahedron-2x2x2","rhombic-triacontahedron-3x3x3-extended","rhombic-triacontahedron-3x3x3-truncated","rhombic-triacontahedron-4x4x4","rhombic-triacontahedron-golden-box-3x3x3-cut","rhombic-triacontahedron-golden-box-4x3x3-cut","rhombic-triacontahedron-oblate-z-compressed-3x3x3","rhombic-triacontahedron-prolate-z-stretched-3x3x3","rhombic-triacontahedron-triaxial-stretched-3x3x3","rhombic-triacontahedron-x-belted-40-face-zonotope-4x3x3","rhombicosidodecahedron-3x3x3","split-1x2x3-ii","splitted-2x2x4","truncated-kis-dodecahedron-balanced","truncated-kis-dodecahedron-deep-apex","truncated-kis-dodecahedron-deep-vertex","truncated-kis-icosahedron-balanced","truncated-kis-icosahedron-deep-apex","truncated-kis-icosahedron-deep-vertex","uncanny-2x3x3","unequal-apex-kis-dodecahedron-belt-capped-0-06-vs-0-20-3x3x3","unequal-apex-kis-dodecahedron-polar-capped-0-24-vs-0-08-3x3x3","unequal-apex-kis-dodecahedron-z-selective-0-26-3x3x4","unequal-apex-kis-icosahedron-polar-cap-selective-0-18-3x3x3","unequal-cantitruncated-dodecahedron-vertex-heavy-a-0-05-t-0-14-3x3x3","unequal-cantitruncated-icosahedron-deep-omni-a-0-09-t-0-13-3x3x3","unequal-cantitruncated-icosahedron-vertex-heavy-a-0-06-t-0-16-3x3x3","unequal-cantitruncated-rhombic-dodecahedron-edge-heavy-3x3x3","unequal-chamfered-rhombic-dodecahedron-z-rim-3x3x3","unequal-rectified-rhombic-dodecahedron-0-28-vs-0-44-3x3x3","void-4x4x5-axial-tunnel-cuboid","void-4x4x6-3-axis-tunnel-cuboid","void-4x4x7-3-axis-tunnel-cuboid","void-cuboid","windmill-rhombic-dodecahedron"]),
);

export const BATCH2_NEW_ACTIVE_677_IDS = Object.freeze(
  new Set([...BATCH2_LANE1_ACTIVE_240_IDS, ...BATCH2_LANE2_ACTIVE_437_IDS]),
);

export const COMBINED_LANE1_ACTIVE_723_IDS = Object.freeze(
  new Set([...BATCH1_LANE1_ACTIVE_483_IDS, ...BATCH2_LANE1_ACTIVE_240_IDS]),
);

export const COMBINED_LANE2_ACTIVE_624_IDS = Object.freeze(
  new Set([...BATCH1_LANE2_ACTIVE_187_IDS, ...BATCH2_LANE2_ACTIVE_437_IDS]),
);

export const COMBINED_ACTIVE_SOLVER_IDS = Object.freeze(
  new Set([...COMBINED_LANE1_ACTIVE_723_IDS, ...COMBINED_LANE2_ACTIVE_624_IDS]),
);

export const DEFERRED_BATCH3_ACTIVE_677_IDS = Object.freeze(
  new Set([...APPROVED_FULL_2024_ACTIVE_IDS].filter(id => !COMBINED_ACTIVE_SOLVER_IDS.has(id))),
);

export const COMBINED_NON_LEGACY_SOLVER_IDS = Object.freeze(
  new Set([...COMBINED_ACTIVE_SOLVER_IDS].filter(id => !LEGACY_BANDAGED3_IDS.has(id))),
);

export const COMBINED_PURE_JUMBLING_EXCLUDED_IDS = Object.freeze(
  new Set([...V41_PURE_JUMBLING_EXCLUDED_IDS, ...LANE2_PURE_JUMBLING_EXCLUDED_IDS]),
);

export const COMBINED_DECLINED_CANDIDATE_IDS = Object.freeze(
  new Set([
    ...V41_DECLINED_CANDIDATES.map(c => c.id),
    ...LANE2_DECLINED_CANDIDATES.map(c => c.id),
  ]),
);

export function assertUnifiedRouterDisjointness() {
  if (LEGACY_BANDAGED3_IDS.size !== 60) {
    throw new Error('Expected 60 legacy Bandaged-3 routes, got ' + LEGACY_BANDAGED3_IDS.size);
  }
  if (RC72_LIVE_SOLVER_81_IDS.size !== 81) {
    throw new Error('Expected 81 frozen RC72 live solver routes, got ' + RC72_LIVE_SOLVER_81_IDS.size);
  }
  if (APPROVED_V41_EXPLICIT_ACTIVE_883_IDS.size !== 883 || APPROVED_V41_ACTIVE_943_IDS.size !== 943) {
    throw new Error('Unexpected V41 active route counts: explicit=' + APPROVED_V41_EXPLICIT_ACTIVE_883_IDS.size + ', total=' + APPROVED_V41_ACTIVE_943_IDS.size);
  }
  if (APPROVED_L2V30_ACTIVE_1081_IDS.size !== 1081 || APPROVED_FULL_2024_ACTIVE_IDS.size !== 2024) {
    throw new Error('Cross-lane overlap or count mismatch in approved 2,024 pool: ' + APPROVED_FULL_2024_ACTIVE_IDS.size);
  }
  if (
    BATCH1_COMBINED_ACTIVE_670_IDS.size !== 670 ||
    BATCH2_LANE1_ACTIVE_240_IDS.size !== 240 ||
    BATCH2_LANE2_ACTIVE_437_IDS.size !== 437 ||
    BATCH2_NEW_ACTIVE_677_IDS.size !== 677 ||
    COMBINED_LANE1_ACTIVE_723_IDS.size !== 723 ||
    COMBINED_LANE2_ACTIVE_624_IDS.size !== 624 ||
    COMBINED_ACTIVE_SOLVER_IDS.size !== 1347 ||
    COMBINED_NON_LEGACY_SOLVER_IDS.size !== 1287 ||
    DEFERRED_BATCH3_ACTIVE_677_IDS.size !== 677
  ) {
    throw new Error('Batch 2 route count mismatch: combined=' + COMBINED_ACTIVE_SOLVER_IDS.size + ', batch2New=' + BATCH2_NEW_ACTIVE_677_IDS.size + ', deferredBatch3=' + DEFERRED_BATCH3_ACTIVE_677_IDS.size);
  }
  for (const id of RC72_LIVE_SOLVER_81_IDS) {
    if (!COMBINED_ACTIVE_SOLVER_IDS.has(id)) throw new Error('RC72 baseline solver regression on route: ' + id);
  }
  for (const id of BATCH1_COMBINED_ACTIVE_670_IDS) {
    if (BATCH2_NEW_ACTIVE_677_IDS.has(id)) throw new Error('Batch 1 / Batch 2 overlap on route: ' + id);
  }
  for (const id of COMBINED_ACTIVE_SOLVER_IDS) {
    if (!APPROVED_FULL_2024_ACTIVE_IDS.has(id)) throw new Error('Batch 2 route outside approved 2,024 pool: ' + id);
    if (ARCHIVED_DIRECT_SOLVER_IDS.has(id) || UNREVIEWED_EXCLUDED_V42_L2V31_IDS.has(id) || COMBINED_PURE_JUMBLING_EXCLUDED_IDS.has(id) || COMBINED_DECLINED_CANDIDATE_IDS.has(id)) {
      throw new Error('Route leaked into archived/unreviewed/excluded/declined set: ' + id);
    }
  }
  return true;
}

assertUnifiedRouterDisjointness();

export function getIntegratedRouteDescriptor(id, legacyIds = LEGACY_BANDAGED3_IDS) {
  if (typeof id !== 'string' || !id) return null;
  if (!COMBINED_ACTIVE_SOLVER_IDS.has(id)) return null;
  if (UNREVIEWED_EXCLUDED_V42_L2V31_IDS.has(id) || ARCHIVED_DIRECT_SOLVER_IDS.has(id) || COMBINED_PURE_JUMBLING_EXCLUDED_IDS.has(id) || COMBINED_DECLINED_CANDIDATE_IDS.has(id)) {
    return null;
  }
  const inL1 = COMBINED_LANE1_ACTIVE_723_IDS.has(id);
  const inL2 = COMBINED_LANE2_ACTIVE_624_IDS.has(id);
  const v41Mode = inL1 ? getV41SolverScopeMode(id, legacyIds) : null;
  const lane2Mode = inL2 ? getLane2SolverScopeMode(id) : null;
  if (v41Mode && lane2Mode) throw new Error("Cross-lane routing collision on route '" + id + "'.");
  if (v41Mode) {
    const batch = BATCH1_LANE1_ACTIVE_483_IDS.has(id) ? 1 : 2;
    return Object.freeze({ id, lane: batch === 1 ? 'lane1-v41-batch1' : 'lane1-v41-batch2', batch, mode: v41Mode, activeCatalog: true });
  }
  if (lane2Mode) {
    const batch = BATCH1_LANE2_ACTIVE_187_IDS.has(id) ? 1 : 2;
    return Object.freeze({ id, lane: batch === 1 ? 'lane2-v30-batch1' : 'lane2-v30-batch2', batch, mode: lane2Mode, activeCatalog: true });
  }
  return null;
}

export function getUnifiedRc74SolverScopeMode(id, legacyIds = LEGACY_BANDAGED3_IDS) {
  return getIntegratedRouteDescriptor(id, legacyIds)?.mode ?? null;
}

export function createUnifiedRc74StateSolver({ id, spec, onProgress = null }) {
  if (typeof id !== 'string' || !id) {
    throw new TypeError('createUnifiedRc74StateSolver requires a non-empty string id.');
  }
  const desc = getIntegratedRouteDescriptor(id, LEGACY_BANDAGED3_IDS);
  if (!desc) {
    throw new Error("Route '" + id + "' is outside approved Batch 1+2 (1,347-route V41 + Lane 2 v30) state-only solver scope.");
  }
  if (desc.mode === 'legacy-bandaged3') {
    if (spec !== undefined && spec !== null) assertRawUnnormalizedSpec(spec);
  } else {
    assertRawUnnormalizedSpec(spec);
  }
  const targetSpec = desc.mode === 'legacy-bandaged3' ? (spec ?? legacyBandagedSpecMap.get(id)) : spec;
  const inner = desc.lane.startsWith('lane1-')
    ? createUnifiedV41StateSolver({ id, spec: targetSpec, onProgress })
    : createLane2StateSolver({ id, spec: targetSpec, onProgress });

  return Object.freeze({
    id,
    supported: true,
    lane: desc.lane,
    batch: desc.batch,
    mode: desc.mode,
    activeCatalog: true,
    strategy: inner.strategy,
    stats: inner.stats,
    stabilizerCacheHit: Boolean(inner.stabilizerCacheHit),
    solve(rawInput) {
      assertNoHistoryPayload(rawInput, 'rc74.batch2_1347.solve(' + id + ')');
      const res = inner.solve(rawInput);
      return { ...res, lane: desc.lane, batch: desc.batch, mode: desc.mode };
    },
  });
}

export function createUnifiedRc74WorkerRouter({ maxCachedSolvers = 4 } = {}) {
  const solverCache = new Map();

  function getOrBuildSolver(id, rawSpec, desc, onProgress) {
    if (solverCache.has(id)) {
      const existing = solverCache.get(id);
      solverCache.delete(id);
      solverCache.set(id, existing);
      return { solver: existing, solverCacheHit: true, stabilizerCacheHit: true, buildMs: 0 };
    }
    if (solverCache.size >= maxCachedSolvers) {
      const oldestKey = solverCache.keys().next().value;
      solverCache.delete(oldestKey);
    }
    const t0 = performance.now();
    const built = createUnifiedRc74StateSolver({
      id,
      spec: desc.mode === 'legacy-bandaged3' ? (rawSpec ?? legacyBandagedSpecMap.get(id)) : rawSpec,
      onProgress,
    });
    const buildMs = +(performance.now() - t0).toFixed(2);
    solverCache.set(id, built);
    return { solver: built, solverCacheHit: false, stabilizerCacheHit: Boolean(built.stabilizerCacheHit), buildMs };
  }

  function handleWorkerMessage(data, { onProgress = null } = {}) {
    try {
      const { id, rawSpec, cleanSnapshot } = parseStrictWorkerEnvelope(data);
      const desc = getIntegratedRouteDescriptor(id, LEGACY_BANDAGED3_IDS);
      if (!desc) {
        throw new Error("Route '" + id + "' is outside approved Batch 1+2 (1,347-route V41 + Lane 2 v30) state-only solver scope.");
      }
      if (desc.mode === 'legacy-bandaged3') {
        if (rawSpec !== undefined && rawSpec !== null) assertRawUnnormalizedSpec(rawSpec);
      } else {
        assertRawUnnormalizedSpec(rawSpec);
      }
      const { solver, solverCacheHit, stabilizerCacheHit, buildMs } = getOrBuildSolver(id, rawSpec, desc, onProgress);
      if (typeof onProgress === 'function' && buildMs >= 200) {
        onProgress({ stage: 'solving', elapsedMs: buildMs, detail: 'Searching verified state-only solution…' });
      }
      const tSolve = performance.now();
      const res = solver.solve(cleanSnapshot);
      const solveMs = +(performance.now() - tSolve).toFixed(2);
      return {
        ok: true,
        lane: desc.lane,
        batch: desc.batch,
        mode: desc.mode,
        moves: res.solved && Array.isArray(res.moves) ? res.moves : null,
        strategy: res.strategy ?? null,
        method: res.method ?? null,
        solverCacheHit,
        stabilizerCacheHit,
        buildMs,
        solveMs,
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
        lane: null,
        batch: null,
        mode: null,
        moves: null,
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
    getStabilizerCacheStats: getStabilizerTableCacheStats,
  });
}
