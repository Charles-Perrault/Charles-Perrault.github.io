// Unified State-Only Router for Approved Staged Rollout Batch 1 (670 Active Routes)
// Pinned Sources:
//   Lane 1 V41 MANIFEST.json SHA-256: e5e8700ee93718385c7a903e558a1a61e2e32343530681280d1b644b53bdbca3 (943 active = 883 explicit + 60 legacy)
//   Lane 2 v30 MANIFEST.json SHA-256: 0e9c41c6658eecd8d3de6abfa91428d422778de8851428aa9297a3424fcf4c99 (1,081 active; 0 pairwise overlap -> 2,024 approved active pool)
//   Batch 1 Active Allowlist (670): 483 Lane 1 active + 187 Lane 2 active (0 archived, 0 V42/L2v31 unreviewed leakage).

import { bandagePorts } from './bandage-ports.mjs';
import { canSolveBandage } from './bandaged-solver-scope.mjs';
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
  parseStrictWorkerEnvelope,
};

export const PINNED_MANIFEST_SHAS = Object.freeze({
  v41ManifestSha256: 'e5e8700ee93718385c7a903e558a1a61e2e32343530681280d1b644b53bdbca3',
  lane2V30ManifestSha256: '0e9c41c6658eecd8d3de6abfa91428d422778de8851428aa9297a3424fcf4c99',
  batch1PriorQualifiedManifestSha256: '617e0d45ef11898096f91d2e9edf17e5da0f8694dd2e452b6f5b7c9396cb9764',
  rc72RollbackCommitSha: '30c1c406a67f48ccba46cddecd8937bef1102fbf',
});

export const ARCHIVED_DIRECT_SOLVER_IDS = Object.freeze(
  new Set(['mastermorphix-wall', 'penrose-bandaged']),
);

export const UNREVIEWED_EXCLUDED_V42_L2V31_IDS = Object.freeze(
  new Set(["14-face-omnitruncated-t-d-hull-hybrid-origin-2-fold-shallow-3-fold", "ambo-kis-cube-triangle-only-steep", "ambo-truncated-tetrahedron-t-a-t-canonical-tau-0-30-4-axis", "catalan-tetrakis-hexahedron-3x3x3-face-axis-cut", "chiral-24-face-pentagonal-icositetrahedron-3x3x3-deep-4-fold-face-cut", "conway-propellor-po-32-face-deep-3x3x3-face-axis-cut", "decagonal-canted-equator-hull-tilt", "deltoidal-icositetrahedron-axial-orbit-dual-bevel", "doubly-chamfered-cube-c-c-c-deep-mid-3x3x3-cubic", "easyball-ac", "f-skewb", "face-6-axes-4x4x4", "hexakis-capped-cuboctahedron-3x3x3-face-axis-cut", "masterdoderhombus-truncated", "medial-expanded-cube-e-m-c-mid-b-0-28-d-0-26-3x3x3", "monoclinic-c-2h-clinodoma-pinacoid-tilt-20-b-3x3x3-orthogonal-core", "selective-k4-kis-rhombicuboctahedron-belt-capped-3x3x3", "sphere-4x4x4", "vertex-turning-rhombicuboctahedron-mid-corner-cut", "zzz-3x3x3"]),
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

export const COMBINED_ACTIVE_SOLVER_IDS = Object.freeze(
  new Set([...BATCH1_LANE1_ACTIVE_483_IDS, ...BATCH1_LANE2_ACTIVE_187_IDS]),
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
  if (APPROVED_L2V30_ACTIVE_1081_IDS.size !== 1081) {
    throw new Error('Expected 1,081 Lane 2 v30 active routes, got ' + APPROVED_L2V30_ACTIVE_1081_IDS.size);
  }
  if (APPROVED_FULL_2024_ACTIVE_IDS.size !== 2024) {
    throw new Error('Cross-lane overlap or count mismatch in approved 2,024 pool: ' + APPROVED_FULL_2024_ACTIVE_IDS.size);
  }
  if (BATCH1_LANE1_ACTIVE_483_IDS.size !== 483 || BATCH1_LANE2_ACTIVE_187_IDS.size !== 187 || COMBINED_ACTIVE_SOLVER_IDS.size !== 670 || COMBINED_NON_LEGACY_SOLVER_IDS.size !== 610) {
    throw new Error('Batch 1 route count mismatch: active=' + COMBINED_ACTIVE_SOLVER_IDS.size + ', nonLegacy=' + COMBINED_NON_LEGACY_SOLVER_IDS.size);
  }
  for (const id of RC72_LIVE_SOLVER_81_IDS) {
    if (!COMBINED_ACTIVE_SOLVER_IDS.has(id)) {
      throw new Error('RC72 baseline solver regression on route: ' + id);
    }
  }
  for (const id of COMBINED_ACTIVE_SOLVER_IDS) {
    if (!APPROVED_FULL_2024_ACTIVE_IDS.has(id)) {
      throw new Error('Batch 1 route outside approved 2,024 pool: ' + id);
    }
    if (ARCHIVED_DIRECT_SOLVER_IDS.has(id) || UNREVIEWED_EXCLUDED_V42_L2V31_IDS.has(id) || COMBINED_PURE_JUMBLING_EXCLUDED_IDS.has(id) || COMBINED_DECLINED_CANDIDATE_IDS.has(id)) {
      throw new Error('Batch 1 route leaked into archived/unreviewed/excluded/declined set: ' + id);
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
  const v41Mode = BATCH1_LANE1_ACTIVE_483_IDS.has(id) ? getV41SolverScopeMode(id, legacyIds) : null;
  const lane2Mode = BATCH1_LANE2_ACTIVE_187_IDS.has(id) ? getLane2SolverScopeMode(id) : null;
  if (v41Mode && lane2Mode) {
    throw new Error("Cross-lane routing collision on route '" + id + "'.");
  }
  if (v41Mode) {
    return Object.freeze({
      id,
      lane: 'lane1-v41-batch1',
      mode: v41Mode,
      activeCatalog: true,
    });
  }
  if (lane2Mode) {
    return Object.freeze({
      id,
      lane: 'lane2-v30-batch1',
      mode: lane2Mode,
      activeCatalog: true,
    });
  }
  return null;
}

export function getUnifiedRc74SolverScopeMode(id, legacyIds = LEGACY_BANDAGED3_IDS) {
  return getIntegratedRouteDescriptor(id, legacyIds)?.mode ?? null;
}

export function createUnifiedRc74StateSolver({ id, spec }) {
  if (typeof id !== 'string' || !id) {
    throw new TypeError('createUnifiedRc74StateSolver requires a non-empty string id.');
  }
  const desc = getIntegratedRouteDescriptor(id, LEGACY_BANDAGED3_IDS);
  if (!desc) {
    throw new Error(
      "Route '" + id + "' is outside approved Batch 1 (670-route V41 + Lane 2 v30) state-only solver scope.",
    );
  }
  if (desc.mode === 'legacy-bandaged3') {
    if (spec !== undefined && spec !== null) assertRawUnnormalizedSpec(spec);
  } else {
    assertRawUnnormalizedSpec(spec);
  }
  const targetSpec = desc.mode === 'legacy-bandaged3' ? (spec ?? legacyBandagedSpecMap.get(id)) : spec;
  const inner =
    desc.lane === 'lane1-v41-batch1'
      ? createUnifiedV41StateSolver({ id, spec: targetSpec })
      : createLane2StateSolver({ id, spec: targetSpec });

  return Object.freeze({
    id,
    supported: true,
    lane: desc.lane,
    mode: desc.mode,
    activeCatalog: true,
    strategy: inner.strategy,
    stats: inner.stats,
    solve(rawInput) {
      assertNoHistoryPayload(rawInput, 'rc74.batch1_670.solve(' + id + ')');
      const res = inner.solve(rawInput);
      return { ...res, lane: desc.lane, mode: desc.mode };
    },
  });
}

export function createUnifiedRc74WorkerRouter({ maxCachedSolvers = 6 } = {}) {
  const solverCache = new Map();

  function getOrBuildSolver(id, rawSpec, desc) {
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
    const built = createUnifiedRc74StateSolver({
      id,
      spec: desc.mode === 'legacy-bandaged3' ? (rawSpec ?? legacyBandagedSpecMap.get(id)) : rawSpec,
    });
    solverCache.set(id, built);
    return built;
  }

  function handleWorkerMessage(data) {
    try {
      const { id, rawSpec, cleanSnapshot } = parseStrictWorkerEnvelope(data);
      const desc = getIntegratedRouteDescriptor(id, LEGACY_BANDAGED3_IDS);
      if (!desc) {
        throw new Error(
          "Route '" + id + "' is outside approved Batch 1 (670-route V41 + Lane 2 v30) state-only solver scope.",
        );
      }
      if (desc.mode === 'legacy-bandaged3') {
        if (rawSpec !== undefined && rawSpec !== null) assertRawUnnormalizedSpec(rawSpec);
      } else {
        assertRawUnnormalizedSpec(rawSpec);
      }
      const solver = getOrBuildSolver(id, rawSpec, desc);
      const res = solver.solve(cleanSnapshot);
      return {
        ok: true,
        lane: desc.lane,
        mode: desc.mode,
        moves: res.solved && Array.isArray(res.moves) ? res.moves : null,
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
        lane: null,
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
  });
}
