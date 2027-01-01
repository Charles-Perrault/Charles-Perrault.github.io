// Unified V41 State-Only Solver Scope and Fail-Closed Guards

import {
  V6_PURE_JUMBLING_EXCLUDED_IDS,
  V7_PURE_JUMBLING_EXCLUDED_IDS,
  V8_PURE_JUMBLING_EXCLUDED_IDS,
  V9_PURE_JUMBLING_EXCLUDED_IDS,
  V10_PURE_JUMBLING_EXCLUDED_IDS,
  V11_PURE_JUMBLING_EXCLUDED_IDS,
  V12_PURE_JUMBLING_EXCLUDED_IDS,
  V13_PURE_JUMBLING_EXCLUDED_IDS,
  V14_PURE_JUMBLING_EXCLUDED_IDS,
  V15_PURE_JUMBLING_EXCLUDED_IDS,
  V16_PURE_JUMBLING_EXCLUDED_IDS,
  V17_PURE_JUMBLING_EXCLUDED_IDS,
  V18_PURE_JUMBLING_EXCLUDED_IDS,
  V19_PURE_JUMBLING_EXCLUDED_IDS,
  V20_PURE_JUMBLING_EXCLUDED_IDS,
  V21_PURE_JUMBLING_EXCLUDED_IDS,
  V22_PURE_JUMBLING_EXCLUDED_IDS,
  V23_PURE_JUMBLING_EXCLUDED_IDS,
  V24_PURE_JUMBLING_EXCLUDED_IDS,
  V25_PURE_JUMBLING_EXCLUDED_IDS,
  V26_PURE_JUMBLING_EXCLUDED_IDS,
  V27_PURE_JUMBLING_EXCLUDED_IDS,
  V28_PURE_JUMBLING_EXCLUDED_IDS,
  V29_PURE_JUMBLING_EXCLUDED_IDS,
  V30_PURE_JUMBLING_EXCLUDED_IDS,
  V31_PURE_JUMBLING_EXCLUDED_IDS,
  V32_PURE_JUMBLING_EXCLUDED_IDS,
  V33_PURE_JUMBLING_EXCLUDED_IDS,
  V34_PURE_JUMBLING_EXCLUDED_IDS,
  V35_PURE_JUMBLING_EXCLUDED_IDS,
  V36_PURE_JUMBLING_EXCLUDED_IDS,
  V37_PURE_JUMBLING_EXCLUDED_IDS,
  V38_PURE_JUMBLING_EXCLUDED_IDS,
  V39_PURE_JUMBLING_EXCLUDED_IDS,
  V40_PURE_JUMBLING_EXCLUDED_IDS,
  V41_PURE_JUMBLING_EXCLUDED_IDS,
  RHOMDO_RC70_JUMBLING_AUDIT,
  V41_DECLINED_CANDIDATES,
  V41_DECLINED_ID_SET,
} from './v41-solver-exclusions.mjs';
import {
  FORBIDDEN_HISTORY_KEYS as STAGE_FORBIDDEN_HISTORY_KEYS,
  assertNoHistoryPayload as stageAssertNoHistoryPayload,
} from '../solvers/index.mjs';

export const FORBIDDEN_HISTORY_KEYS = Object.freeze([...STAGE_FORBIDDEN_HISTORY_KEYS, 'turnHistory', 'turnLog', 'moveLog', 'scrambleLog', 'actionHistory', 'inverseMoves', 'reverseScramble']);
const FORBIDDEN_KEY_SET = new Set(FORBIDDEN_HISTORY_KEYS);
function isPlainObject(val) { return Boolean(val) && typeof val === "object" && !Array.isArray(val) && !ArrayBuffer.isView(val); }

export function assertNoHistoryPayload(payload, context = 'v41.payload') {
  stageAssertNoHistoryPayload(payload, context);
  const seen = new WeakSet();
  function walk(node, loc) {
    if (!node || typeof node !== "object" || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { for (let i = 0; i < node.length; i++) walk(node[i], loc + "[" + i + "]"); return; }
    if (ArrayBuffer.isView(node)) return;
    for (const key of Object.keys(node)) {
      if (FORBIDDEN_KEY_SET.has(key)) throw new Error("Forbidden history key " + key + " rejected at " + loc + "." + key);
      walk(node[key], loc + "." + key);
    }
  }
  walk(payload, context);
}

export const V3_VERIFIED_FINITE_POSE_IDS = Object.freeze(
  new Set([
    "cuboid-illusion-1x2x3",
    "mystruncated-cube",
    "4x4x4-cylinder",
    "bandaged-danavi-block-iv",
  ]),
);

export const V4_PRESERVED_COSET_IDS = Object.freeze(
  new Set([
    "bermuda-tetrahedral-3",
    "pyraufo",
    "fibiks-cube",
    "orion-unbandaged",
    "mastermorphix-bandaged",
    "triagonal-bandaged-prism",
    "skewb-bandaged-01",
    "skewb-bandaged-05",
    "skewb-bandaged-06",
    "skewb-bandaged-09",
    "skewb-bandaged-10",
    "skewb-bandaged-11",
    "skewb-bandaged-12",
    "skewb-bandaged-13",
    "skewb-bandaged-14",
    "skewb-bandaged-15",
    "skewb-bandaged-16",
  ]),
);

export const V5_PRESERVED_NEW_COSET_IDS = Object.freeze(
  new Set([
    "dodec-125-ii",
    "penrose-bandaged",
    "column",
    "square-1-ii-bandaged",
    "mastermorphix-wall",
  ]),
);
export const V5_PRESERVED_COSET_IDS = Object.freeze(new Set([...V4_PRESERVED_COSET_IDS, ...V5_PRESERVED_NEW_COSET_IDS]));

export const V6_PRESERVED_NEW_HOME_BLOCKED_IDS = Object.freeze(
  new Set([
    "1x1x2-roadblock",
    "2x2x5-center-shifted-0-5",
    "2x2x6-center-shifted",
    "pseudo-2x2x2",
    "zock-cube",
    "tri-axis-copter-plus",
    "unicorn-2x2x2",
    "fisher-zock-2x2x3",
    "four-layer-thing",
    "greenhills-1",
    "perezs-square-1",
    "truncated-cutter-octagonal-prism",
    "domino-associahedron",
  ]),
);
export const V6_HOME_BLOCKED_COSET_IDS = Object.freeze(new Set([...V5_PRESERVED_COSET_IDS, ...V6_PRESERVED_NEW_HOME_BLOCKED_IDS]));
export const V6_FINITE_POSE_COSET_IDS = Object.freeze(
  new Set([
    "half-dinoid",
    "caterpillar-cube",
    "2x2x2-anti-cube",
    "orion",
  ]),
);

export const V7_PRESERVED_NEW_CORNER_EDGE_POLYHEDRAL_IDS = Object.freeze(
  new Set([
    "kiteminx",
    "redi-kite",
    "disdyakis-dodecahedron-skewb",
    "pyrhombic-crystal",
    "skewb-kite",
    "rhombic-triacontahedron-skewb",
    "triakis-octahedron-skewb-ac",
    "triakis-skewb",
    "dodec-123",
    "dodec-125-i",
    "dinobar",
    "ivy-icosaeder",
    "octaminx",
    "fisher-diamond",
    "octa-skewb-2-0",
    "squarhedron",
    "magic",
    "trajber-s-wo-centers",
    "axis-tetrahedron",
    "flopmm",
    "pyramorphix-master-bump",
    "pyramorphix",
    "genomorphix",
    "pyrabrick",
    "pyramiddle",
    "pyraminx-bump",
    "rounded-tetraminx",
    "jewel-tetrahedron",
    "jing-s-pyraminx-bump",
    "tetrakis-hexahedron-skewb",
    "dinomorphix",
    "junior-pyraminx",
    "tetrakis-hexahedron-octahedral-3-layer-shallow",
    "triakis-octahedron-cubic-3-layer-shallow",
    "face-turning-skewb",
  ]),
);
export const V7_CORNER_EDGE_POLYHEDRAL_IDS = V7_PRESERVED_NEW_CORNER_EDGE_POLYHEDRAL_IDS;
export const V7_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V6_HOME_BLOCKED_COSET_IDS, ...V6_FINITE_POSE_COSET_IDS, ...V7_CORNER_EDGE_POLYHEDRAL_IDS]));

export const V8_PRESERVED_NEW_OTHER_SHAPES_POLYHEDRAL_IDS = Object.freeze(
  new Set([
    "rocket-twist",
    "heartrix-inverted",
    "square-antiprism",
    "triangular-antiprism",
    "windmill-square-antiprism",
    "junior-delta-prism",
    "octrignis",
    "vulcanito",
    "dibow-cube",
    "bilunabirotunda-1x1x2-cross",
    "flat-starpad",
    "d-a-hexagonal-prism",
    "hex-box",
    "gigaminx-slim",
    "penta-nova",
    "pentagon-puzzle",
    "pentagonal-prism-2-layers",
    "star-prism-baby",
    "pentet",
    "prizmix-baby",
    "triangular-cheese",
    "junior-ramp-cube",
    "gimmick-2-layers",
    "triangular-prism-junior",
    "star-prism-2-layers",
    "pocket-star",
    "flat-star",
    "star-of-the-seven",
    "x-cube-2-flat",
    "mini-x-cube",
    "the-pentagon",
  ]),
);
export const V8_NEW_OTHER_SHAPES_POLYHEDRAL_IDS = V8_PRESERVED_NEW_OTHER_SHAPES_POLYHEDRAL_IDS;
export const V8_OTHER_SHAPES_POLYHEDRAL_IDS = V8_PRESERVED_NEW_OTHER_SHAPES_POLYHEDRAL_IDS;
export const V8_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V7_ALL_COSET_GROUPOID_IDS, ...V8_OTHER_SHAPES_POLYHEDRAL_IDS]));

export const V9_PRESERVED_NEW_GEARS_CIRCLES_IDS = Object.freeze(
  new Set([
    "2x2x2-hex-barrel",
    "dino-barrel",
    "pyraminx-slim-crazy",
    "tricylinder-2x2x2",
    "masterball-cube-2-layers",
    "rugby-football",
    "compy-ball",
    "3-hull-prolate-cross-compound-twist-solid-5x5x5-slim-arm-tri-bar-jack",
    "dual-ring-3-zonohedron-stepped-pitch-3-fold-3-belt",
    "dual-ring-3-zonohedron-broad-waist-3x3x3-ortho",
    "dual-ring-4-zonohedron-crown-belt-4-fold-2-belt",
    "dual-ring-4-zonohedron-staggered-crown-3-layer-polar",
    "dual-ring-4-zonohedron-spindle-belt-4x3x3-ortho",
    "elongated-4-ring-7-generator-zonotope-3x3x4",
    "stepped-double-frustum-4-gon-symmetric-barrel-4-fold-belt",
    "oblique-4-gon-wedge-frustum-single-cant-3x3x3",
    "oblique-4-gon-wedge-frustum-counter-cant-3x3x4",
    "oblique-5-gon-wedge-frustum-single-cant-3x3x3",
    "oblique-5-gon-wedge-frustum-counter-cant-3x4x3",
    "oblique-5-gon-wedge-frustum-twisted-shear-3x3x3",
    "oblique-6-gon-wedge-frustum-single-cant-3x3x3",
    "oblique-6-gon-wedge-frustum-counter-cant-3x3x4",
    "oblique-6-gon-wedge-frustum-bi-axial-pitch-4x3x3",
    "oblique-7-gon-wedge-frustum-counter-cant-3x3x3",
    "oblique-8-gon-wedge-frustum-counter-cant-3x4x3",
    "oblique-9-gon-wedge-frustum-single-cant-3x3x3",
    "oblique-9-gon-wedge-frustum-bi-axial-pitch-3x3x4",
    "chiral-twisted-4-gon-trapezo-barrel-light-twist-4-fold",
    "chiral-twisted-4-gon-trapezo-barrel-deep-twist-3x3x3",
    "chiral-twisted-5-gon-trapezo-barrel-deep-twist-3x3x3",
    "chiral-twisted-5-gon-trapezo-barrel-3x3x4-ortho",
    "chiral-twisted-6-gon-trapezo-barrel-deep-twist-3x3x3",
    "chiral-twisted-6-gon-trapezo-barrel-4x3x3-ortho",
    "chiral-twisted-7-gon-trapezo-barrel-light-twist-3x3x3",
  ]),
);
export const V9_NEW_GEARS_CIRCLES_IDS = V9_PRESERVED_NEW_GEARS_CIRCLES_IDS;
export const V9_GEARS_CIRCLES_IDS = V9_PRESERVED_NEW_GEARS_CIRCLES_IDS;
export const V9_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V8_ALL_COSET_GROUPOID_IDS, ...V9_GEARS_CIRCLES_IDS]));

export const V10_PRESERVED_NEW_EXTRAS_IDS = Object.freeze(
  new Set([
    "column-1-layer",
    "evil-umbrella",
    "dayan-jewel-1",
    "fractal-twist",
    "quasi-twist",
    "bowtie-s-cousin",
    "generalized-7-gonal-tall-heptagonal-rotunda-4x3x3-ortho",
    "generalized-10-gonal-tall-decagonal-rotunda-4x3x3-ortho",
    "generalized-5-gonal-orthocupolarotunda-asymmetric-4x3x3",
    "generalized-7-gonal-orthocupolarotunda-broad-3x4x3",
    "generalized-8-gonal-orthocupolarotunda-steep-4x3x3",
    "generalized-10-gonal-orthocupolarotunda-steep-4x3x3",
    "generalized-5-gonal-gyrocupolarotunda-asymmetric-4x3x3",
    "generalized-8-gonal-gyrocupolarotunda-steep-4x3x3",
    "generalized-10-gonal-gyrocupolarotunda-steep-4x3x3",
    "trinita",
    "dayan-jewel-2",
    "d-3d-trigonal-deltoidal-trapezohedron-equatorial-staggered-lateral",
    "d-3d-trigonal-deltoidal-trapezohedron-polar-cap-dual-staggered-lateral",
    "bct-d-4h-wigner-seitz-14-face-compressed-c-a-0-72-3x4x5-proportional-cut",
    "bct-d-4h-wigner-seitz-14-face-near-cubic-c-a-0-86-3x4x5-proportional-cut",
    "bct-d-4h-wigner-seitz-14-face-elongated-c-a-1-24-3x4x5-proportional-cut",
    "bct-d-4h-wigner-seitz-12-face-tall-c-a-1-48-3x4x5-proportional-cut",
    "generalized-9-gonal-orthocupolarotunda-broad-3x4x3",
    "generalized-7-gonal-gyrocupolarotunda-broad-3x4x3",
    "generalized-9-gonal-gyrocupolarotunda-broad-3x4x3",
  ]),
);
export const V10_NEW_EXTRAS_IDS = V10_PRESERVED_NEW_EXTRAS_IDS;
export const V10_EXTRAS_IDS = V10_PRESERVED_NEW_EXTRAS_IDS;
export const V10_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V9_ALL_COSET_GROUPOID_IDS, ...V10_EXTRAS_IDS]));

export const V11_PRESERVED_NEW_CUBE_VARIANTS_IDS = Object.freeze(
  new Set([
    "master-cubo-magico",
    "pudding-cube",
    "bram-3-f13-f23",
    "cubemorph-face-1",
    "cubemorph-face-2",
    "mental-bump",
    "skewed-square",
    "yac",
    "x-factor",
    "binary-deep-cube",
    "1-0-void",
    "axis-mod",
    "enabler-cube",
    "mental-flop",
    "half-cube",
    "half-turn-cube",
    "breeze-cube-equivalent-of-compy-cube",
    "scramble-cube-8",
    "180-cube",
    "square-2-bump",
    "square-equal",
    "breeze-cube",
    "encourager-cube",
    "fisher-cube-custom-size",
  ]),
);
export const V11_NEW_CUBE_VARIANTS_IDS = V11_PRESERVED_NEW_CUBE_VARIANTS_IDS;
export const V11_CUBE_VARIANTS_IDS = V11_PRESERVED_NEW_CUBE_VARIANTS_IDS;
export const V11_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V10_ALL_COSET_GROUPOID_IDS, ...V11_CUBE_VARIANTS_IDS]));

export const V12_PRESERVED_NEW_BLOCKED_SHIFTING_IDS = Object.freeze(
  new Set([
    "2-bar4",
    "b2a",
    "cuboctahedron-3x3x3",
    "latched-rainbow-ii",
    "rhombicuboctahedron-3x3x3",
    "truncated-cuboctahedron-3x3x3",
    "truncated-cuboctahedron-2x2x2",
    "2x2x2-diametric-hexahedron",
    "d-3h-hourglass-waisted-double-obelisk-waist-lateral-cut",
    "d-3h-collared-hourglass-double-obelisk-collar-lateral-cut",
    "babyface-super",
    "2-solutions-2x2x2",
    "maze-3x3x3",
    "pentagolico-3x3x3-12-colors",
    "tartan-cube-2x2x2",
    "tetravex-2x2x2",
    "greenhill-s-cube",
    "math-cube",
    "axis-2x2x2",
    "mental-block-cube",
    "mental-block",
    "floppy-super-square-2",
    "x-block-supreme",
    "2x2x2-dipyramid",
    "2x2x2-ssd",
  ]),
);
export const V12_NEW_BLOCKED_SHIFTING_IDS = V12_PRESERVED_NEW_BLOCKED_SHIFTING_IDS;
export const V12_BLOCKED_SHIFTING_IDS = V12_PRESERVED_NEW_BLOCKED_SHIFTING_IDS;
export const V12_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V11_ALL_COSET_GROUPOID_IDS, ...V12_BLOCKED_SHIFTING_IDS]));

export const V13_PRESERVED_NEW_CORNER_EDGE_TURNING_IDS = Object.freeze(
  new Set([
    "t-d-tetrahedron-jing-shallow-vertex",
    "t-d-tetrahedron-mastermorphix-origin-edge",
    "t-d-tetrahedron-curvy-tetra-dual-edge",
    "t-d-tetrahedron-deep-curvy-tetra-edge",
    "t-d-tetrahedron-deep-jing-vertex",
    "t-d-truncated-tetrahedron-jing-shallow-vertex",
    "t-d-truncated-tetrahedron-mastermorphix-origin-edge",
    "t-d-truncated-tetrahedron-curvy-tetra-dual-edge",
    "t-d-truncated-tetrahedron-deep-curvy-tetra-edge",
    "t-d-truncated-tetrahedron-deep-jing-vertex",
    "t-d-triakis-tetrahedron-jing-shallow-vertex",
    "t-d-triakis-tetrahedron-mastermorphix-origin-edge",
    "t-d-triakis-tetrahedron-curvy-tetra-dual-edge",
    "t-d-triakis-tetrahedron-deep-curvy-tetra-edge",
    "t-d-triakis-tetrahedron-deep-jing-vertex",
    "vertex-turning-cube-shallow-corner-cut",
    "vertex-turning-cuboctahedron-skewb-origin-cut",
    "vertex-turning-cuboctahedron-shallow-corner-cut",
    "vertex-turning-truncated-cube-skewb-origin-cut",
    "vertex-turning-truncated-cube-shallow-corner-cut",
    "vertex-turning-truncated-octahedron-skewb-origin-cut",
    "vertex-turning-truncated-octahedron-shallow-corner-cut",
    "vertex-turning-rhombicuboctahedron-skewb-origin-cut",
    "vertex-turning-rhombicuboctahedron-shallow-corner-cut",
    "vertex-turning-tetrakis-hexahedron-skewb-origin-cut",
    "vertex-turning-tetrakis-hexahedron-shallow-corner-cut",
    "vertex-turning-triakis-octahedron-skewb-origin-cut",
    "vertex-turning-deltoidal-icositetrahedron-skewb-origin-cut",
    "vertex-turning-deltoidal-icositetrahedron-shallow-corner-cut",
    "4-fold-corner-turning-octahedron-4-fold-shallow-corner-cut",
  ]),
);
export const V13_NEW_CORNER_EDGE_TURNING_IDS = V13_PRESERVED_NEW_CORNER_EDGE_TURNING_IDS;
export const V13_CORNER_EDGE_TURNING_IDS = V13_PRESERVED_NEW_CORNER_EDGE_TURNING_IDS;
export const V13_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V12_ALL_COSET_GROUPOID_IDS, ...V13_CORNER_EDGE_TURNING_IDS]));

export const V14_PRESERVED_NEW_CUBIC_BLOCKED_SHIFTING_IDS = Object.freeze(
  new Set([
    "mad-haus",
    "2x2x2-junior-bump-cube",
    "2x2x2-symmetric-mirror-blocks",
    "beveling-axis-cube",
    "spax-cube",
    "windmill-3x3x3",
    "pseudo-3x3x3",
    "arrow-3x3x3",
    "six-cube",
    "windmill-unequal",
    "super-3x3x3",
    "brixup-cube",
    "jessen-s-2x2x2",
    "n64-2x2x2",
    "pocket-jewel",
    "slice-of-revenge",
    "trendy-2x2x2-kite-cube",
    "4-corners-rotated",
    "asym-corners-10400000000000004040000",
    "cushion-cube",
    "cushion",
    "edge-cube",
    "enclosed-cube",
    "pyra-cube-i",
    "corner-truncated-3x3x3-extended-000-001-010-100",
  ]),
);
export const V14_NEW_CUBIC_BLOCKED_SHIFTING_IDS = V14_PRESERVED_NEW_CUBIC_BLOCKED_SHIFTING_IDS;
export const V14_CUBIC_BLOCKED_SHIFTING_IDS = V14_PRESERVED_NEW_CUBIC_BLOCKED_SHIFTING_IDS;
export const V14_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V13_ALL_COSET_GROUPOID_IDS, ...V14_CUBIC_BLOCKED_SHIFTING_IDS]));

export const V15_PRESERVED_NEW_CUBIC_CORNER_EDGE_IDS = Object.freeze(
  new Set([
    "fisher-skewb-mirror",
    "fisher-redi-cube",
    "skewb-thomas",
    "skewskewb",
    "dino-mirror",
    "rex-illusion",
    "skewb-bump",
    "skewb-trivial",
    "half-truncated-ivy-cube",
    "propello-cube-skewb",
    "pyritohedron-skewb",
    "zonish",
    "escher-s-solid-skewb",
    "skewb-star",
    "x-dino",
    "helidoctre-cube",
    "icosharon-skewb",
    "skewb-ornamental",
    "tetracontahedron-skewb",
    "octakis-capped-truncated-cube-origin-3-fold-skewb-cut",
    "38-face-doubly-beveled-o-h-hull-origin-3-fold-skewb-cut",
    "bram-3-c23-f13",
    "bram-4-c14-f14",
    "bram-4-c34-f14",
    "cubemorph-vertex-3",
  ]),
);
export const V15_NEW_CUBIC_CORNER_EDGE_IDS = V15_PRESERVED_NEW_CUBIC_CORNER_EDGE_IDS;
export const V15_CUBIC_CORNER_EDGE_IDS = V15_PRESERVED_NEW_CUBIC_CORNER_EDGE_IDS;
export const V15_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V14_ALL_COSET_GROUPOID_IDS, ...V15_CUBIC_CORNER_EDGE_IDS]));

export const V16_PRESERVED_NEW_ISOTROPIC_CUBIC_IDS = Object.freeze(
  new Set([
    "crosskube",
    "morningstar-compy",
    "38-face-doubly-beveled-o-h-hull-shallow-3-fold-apex-cut",
    "propello-2x2x2",
    "2x2x2-4-colors-tetrakis-hexahedron",
    "pyra-cube-iv",
    "pyra-cube-ix",
    "pyra-cube-v",
    "pyra-cube-vii",
    "pyra-cube-x",
    "sharp-corners-40000040010-extended",
    "14-face-omnitruncated-t-d-hull-3x3x3-2-fold-edge-axis-cut",
    "26-face-doubly-beveled-t-d-hull-3x3x3-2-fold-edge-axis-cut",
    "waterman-origin-1-fcc-w-10-14-face-3x3x3-4-fold-cut",
    "conway-propellor-pt-16-face-3x3x3-2-fold-edge-axis-cut",
    "tetrakis-hexahedron-edge-030-jumbling",
    "half-compino",
    "chamfered-cube-corner-turn-shallow",
    "octakis-capped-truncated-cube-shallow-3-fold-apex-cut",
    "confusion-cube",
    "delta-cube",
    "fax-cube",
    "edgeosaurus",
    "octosaurus",
    "spin-cubelet",
  ]),
);
export const V16_NEW_ISOTROPIC_CUBIC_IDS = V16_PRESERVED_NEW_ISOTROPIC_CUBIC_IDS;
export const V16_ISOTROPIC_CUBIC_IDS = V16_PRESERVED_NEW_ISOTROPIC_CUBIC_IDS;
export const V16_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V15_ALL_COSET_GROUPOID_IDS, ...V16_ISOTROPIC_CUBIC_IDS]));

export const V17_PRESERVED_NEW_ISOTROPIC_CUBIC_IDS = Object.freeze(
  new Set([
    "cheese-cube",
    "triple-decky",
    "submarine-cube",
    "kite-cube-i",
    "tangram-cube",
    "twisted-6",
    "tetrakis-hexahedron-vertex-090",
    "waterman-origin-1-fcc-w-6-26-face-origin-3-fold-vertex-cut",
    "waterman-origin-1-fcc-w-6-26-face-shallow-3-fold-vertex-cut",
    "waterman-origin-1-fcc-w-8-14-face-shallow-3-fold-vertex-cut",
    "waterman-origin-1-fcc-w-8-14-face-shallow-2-fold-edge-cut",
    "conway-propellor-pt-16-face-origin-3-fold-vertex-cut",
    "conway-whirl-wt-20-face-origin-3-fold-vertex-cut",
    "conway-propellor-pc-30-face-origin-3-fold-vertex-cut",
    "conway-whirl-wc-38-face-origin-3-fold-vertex-cut",
    "conway-propellor-pc-30-face-shallow-3-fold-vertex-cut",
    "conway-whirl-wc-38-face-shallow-3-fold-vertex-cut",
    "conway-ortho-oc-24-face-origin-3-fold-vertex-cut",
    "conway-ortho-oo-24-face-origin-3-fold-vertex-cut",
    "conway-join-ortho-jo-36-face-origin-3-fold-vertex-cut",
    "ultimatestar",
    "aj-4x4x4-curvy-dino-cube",
    "curvy-mosaic-cube-plus",
    "lattice-cube",
    "circle-dino",
  ]),
);
export const V17_NEW_ISOTROPIC_CUBIC_IDS = V17_PRESERVED_NEW_ISOTROPIC_CUBIC_IDS;
export const V17_ISOTROPIC_CUBIC_IDS = V17_PRESERVED_NEW_ISOTROPIC_CUBIC_IDS;
export const V17_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V16_ALL_COSET_GROUPOID_IDS, ...V17_ISOTROPIC_CUBIC_IDS]));

export const V18_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "crazy-dino-cube",
    "d-2h-doma-pinacoid-14-face-orthorhombic-a-3x3x3-orthogonal-2-fold-cut",
    "monoclinic-c-2h-clinodoma-pinacoid-tilt-15-a-3x3x3-orthogonal-core",
    "d-2h-doma-pinacoid-14-face-orthorhombic-a-4x4x4-orthogonal-2-fold-cut",
    "d-2h-doma-pinacoid-14-face-orthorhombic-b-3x3x3-orthogonal-2-fold-cut",
    "chiral-t-class-iii-goldberg-t-2-1-16-face-3x3x3-2-fold-edge-axis-cut",
    "chiral-t-class-iii-goldberg-t-3-1-28-face-3x3x3-2-fold-edge-axis-cut",
    "chiral-t-class-iii-goldberg-t-2-1-16-face-deep-3x3x3-2-fold-edge-axis-cut",
    "monoclinic-c-2h-clinodoma-pinacoid-tilt-24-c-3x3x3-orthogonal-core",
    "monoclinic-c-2h-clinodoma-pinacoid-tilt-12-d-3x3x3-orthogonal-core",
    "chiral-t-class-iii-goldberg-t-3-1-28-face-deep-3x3x3-2-fold-edge-axis-cut",
    "class-ii-tetrahedral-goldberg-t-2-2-22-face-3x3x3-2-fold-edge-axis-cut",
    "class-ii-tetrahedral-goldberg-t-2-2-22-face-deep-3x3x3-2-fold-edge-axis-cut",
    "monoclinic-c-2h-clinodoma-pinacoid-tilt-15-a-skewb-3-fold-core",
    "chiral-t-class-iii-goldberg-t-2-1-16-face-origin-3-fold-vertex-cut",
    "chiral-t-class-iii-goldberg-t-3-1-28-face-origin-3-fold-vertex-cut",
    "monoclinic-c-2h-clinodoma-pinacoid-tilt-20-b-skewb-3-fold-core",
    "monoclinic-c-2h-clinodoma-pinacoid-tilt-24-c-skewb-3-fold-core",
    "class-ii-octahedral-goldberg-o-2-2-38-face-origin-3-fold-vertex-cut",
    "class-ii-octahedral-goldberg-o-2-2-38-face-shallow-3-fold-vertex-cut",
    "heptagonal-oblate-3-belt-spheroid",
    "heptagonal-twin-tropic-belt-spheroid",
    "truncated-octahedron-vertex-3",
    "hexagonal-canted-equator-hull-bi-tilt",
    "chiral-o-class-iii-goldberg-o-2-1-30-face-origin-3-fold-vertex-cut",
  ]),
);
export const V18_NEW_DISJOINT_EXPANSION_IDS = V18_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V18_DISJOINT_EXPANSION_IDS = V18_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V18_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V17_ALL_COSET_GROUPOID_IDS, ...V18_DISJOINT_EXPANSION_IDS]));

export const V19_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "bct-d-4h-wigner-seitz-14-face-compressed-c-a-0-72-3x3x3-face-axis-cut",
    "fco-d-2h-voronoi-14-face-ratio-1-0-1-18-1-36-3x3x3-face-axis-cut",
    "bct-d-4h-wigner-seitz-14-face-compressed-c-a-0-72-4x4x4-face-axis-cut",
    "catalan-triakis-octahedron-3x3x3-face-axis-cut",
    "medial-expanded-cube-e-m-c-anisotropic-z-boost-3x3x3",
    "oblique-sheared-x-parallelepiped-18-deg-3x3x3-orthogonal-core",
    "c-2v-hip-roof-wedge-1-0x0-84-3x3x3-face-parallel-2-fold-cut",
    "waterman-origin-4-edge-center-w-2p5-8-face-3x3x3-orthogonal-2-fold-cut",
    "waterman-origin-4-edge-center-w-2p5-8-face-4x4x4-orthogonal-2-fold-cut",
    "waterman-origin-3-tetrahedral-w-3p75-8-face-3x3x3-2-fold-edge-cut",
    "rhombohedral-d-3d-brillouin-12-face-acute-alpha-68-3x3x3-orthogonal-core",
    "bct-d-4h-wigner-seitz-14-face-near-cubic-c-a-0-86-3x3x3-face-axis-cut",
    "fco-d-2h-voronoi-14-face-ratio-1-0-1-25-0-82-3x3x3-face-axis-cut",
    "bct-d-4h-wigner-seitz-14-face-near-cubic-c-a-0-86-4x4x4-face-axis-cut",
    "unequal-apex-kis-cube-hx-0-14-hy-0-26-hz-0-38-3x3x3",
    "oblique-sheared-xy-parallelepiped-24-deg-3x3x3-orthogonal-core",
    "c-2v-steep-roof-wedge-1-0x0-76-3x3x3-face-parallel-2-fold-cut",
    "waterman-origin-3-tetrahedral-w-3p75-8-face-4x4x4-2-fold-edge-cut",
    "waterman-origin-4-edge-center-w-4p5-12-face-3x3x3-orthogonal-2-fold-cut",
    "waterman-origin-4-edge-center-w-4p5-12-face-4x4x4-orthogonal-2-fold-cut",
    "nonagonal-canted-equator-hull-bi-tilt",
    "rhombohedral-d-3d-brillouin-12-face-acute-alpha-76-3x3x3-orthogonal-core",
    "bct-d-4h-wigner-seitz-14-face-elongated-c-a-1-24-3x3x3-face-axis-cut",
    "fco-d-2h-voronoi-14-face-ratio-1-0-1-42-1-12-3x3x3-face-axis-cut",
    "oblique-triclinic-parallelepiped-a-3x3x3-orthogonal-core",
  ]),
);
export const V19_NEW_DISJOINT_EXPANSION_IDS = V19_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V19_DISJOINT_EXPANSION_IDS = V19_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V19_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V18_ALL_COSET_GROUPOID_IDS, ...V19_DISJOINT_EXPANSION_IDS]));

export const V20_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "c-2v-polar-orthorhombic-stereohedron-10-face-3x3x3-face-axis-cut",
    "unequal-bevel-t-d-26-face-polar-heavy-0-88-1-06-0-96-1-02-3x3x3-2-fold-edge-axis-cut",
    "unequal-bevel-t-d-26-face-edge-heavy-0-88-1-02-1-04-0-92-3x3x3-2-fold-edge-axis-cut",
    "unequal-bevel-t-d-26-face-face-heavy-0-88-1-04-0-90-1-00-3x3x3-2-fold-edge-axis-cut",
    "classic-pyritohedron-h-0-50-3x3x3-2-fold-face-axis-cut",
    "chiral-38-face-snub-cube-2x2x2-4-fold-face-cut",
    "chiral-24-face-pentagonal-icositetrahedron-2x2x2-4-fold-face-cut",
    "cuboctahedron-octahedral-3-layer-shallow",
    "octagonal-step-crown-gem-classic",
    "twice-ortho-tetrahedron-balanced",
    "laves-phase-friauf-z16-16-face-voronoi-a-3x3x3-2-fold-edge-axis-cut",
    "unequal-bevel-t-d-26-face-polar-heavy-0-88-1-06-0-96-1-02-origin-3-fold-vertex-cut",
    "unequal-bevel-t-d-26-face-polar-heavy-0-88-1-06-0-96-1-02-shallow-3-fold-vertex-cut",
    "unequal-bevel-o-h-26-face-vertex-heavy-u-0-84-v-1-06-origin-3-fold-vertex-cut",
    "octagonal-step-crown-gem-high-table",
    "twice-ortho-tetrahedron-edge-raised",
    "twice-ortho-tetrahedron-tight-crown",
    "laves-phase-friauf-z16-16-face-voronoi-b-3x3x3-2-fold-edge-axis-cut",
    "chiral-38-face-snub-cube-3x3x3-shallow-4-fold-face-cut",
    "truncated-cube-octahedral-3-layer-shallow",
    "octagonal-high-dome-rose-gem",
    "wide-void-hollow-t-d-truncated-tetrahedron-2-fold-triple-edge-shell",
    "laves-phase-frank-kasper-z14-14-face-a-3x3x3-2-fold-edge-axis-cut",
    "laves-phase-frank-kasper-z14-14-face-a-4x4x4-2-fold-edge-axis-cut",
    "unequal-bevel-t-d-26-face-edge-heavy-0-88-1-02-1-04-0-92-origin-3-fold-vertex-cut",
    "flat-pyritohedron-h-0-38-3x3x3-2-fold-face-axis-cut",
    "steep-pyritohedron-h-0-78-3x3x3-2-fold-face-axis-cut",
  ]),
);
export const V20_NEW_DISJOINT_EXPANSION_IDS = V20_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V20_DISJOINT_EXPANSION_IDS = V20_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V20_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V19_ALL_COSET_GROUPOID_IDS, ...V20_DISJOINT_EXPANSION_IDS]));

export const V21_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "meta-truncated-tetrahedron-balanced",
    "meta-truncated-tetrahedron-face-dominant",
    "join-expanded-tetrahedron-prolate",
    "join-expanded-octahedron-balanced",
    "catmull-clark-tetrahedron-smooth",
    "join-truncated-tetrahedron-balanced",
    "join-truncated-tetrahedron-vertex-dominant",
    "anisotropic-expanded-tetrahedron-orthorhombic",
    "anisotropic-expanded-tetrahedron-prolate",
    "anisotropic-expanded-cube-orthorhombic",
    "unequal-truncated-ambo-cube-polar-0-38-eq-0-16-3x3x3",
    "unequal-truncated-ambo-cube-polar-0-16-eq-0-38-3x3x3",
    "join-expanded-octahedron-prolate",
    "anisotropic-expanded-cube-oblate",
    "dual-barycentric-tetrahedron-vertex-heavy",
    "join-expanded-truncated-tetra-balanced",
    "dual-rhombic-beveled-tetrahedron-vertex-deep",
    "dual-rhombic-beveled-tetrahedron-prolate",
    "ambo-kis-tetrahedron-shallow",
    "ambo-kis-tetrahedron-steep",
    "anisotropic-expanded-octahedron-oblate",
    "anisotropic-expanded-cuboctahedron-prolate",
    "anisotropic-expanded-truncated-tetra-orthorhombic",
    "50-face-doubly-beveled-o-h-shell-4-fold-shallow-cut",
    "dual-barycentric-tetrahedron-flag-beveled",
    "ambo-kis-tetrahedron-prolate",
    "ambo-kis-octahedron-face-spiked",
  ]),
);
export const V21_NEW_DISJOINT_EXPANSION_IDS = V21_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V21_DISJOINT_EXPANSION_IDS = V21_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V21_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V20_ALL_COSET_GROUPOID_IDS, ...V21_DISJOINT_EXPANSION_IDS]));

export const V22_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "triakis-tetrahedron-split-orbit-dual-bevel",
    "truncated-kis-tetrahedron-balanced",
    "truncated-kis-tetrahedron-deep-vertex",
    "doubly-chamfered-octahedron-c-c-o-wide-core-3x3x3",
    "unequal-chamfered-cuboctahedron-z-weighted-3x3x3",
    "triakis-tetrahedron-base-orbit-dual-bevel",
    "triakis-tetrahedron-long-edge-dual-bevel",
    "triakis-tetrahedron-prolate-dual-bevel",
    "triakis-octahedron-long-edge-dual-bevel",
    "doubly-chamfered-tetrahedron-c-c-t-light-light-4-axis",
    "doubly-chamfered-tetrahedron-c-c-t-mid-light-4-axis",
    "doubly-chamfered-tetrahedron-c-c-t-deep-mid-4-axis",
    "doubly-chamfered-cube-c-c-c-mid-light-4-axis-tetra",
    "tetrahedral-dual-geodesic-g-2-0-uniform",
    "tetrahedral-dual-geodesic-g-2-0-pole-depressed",
    "tetrahedral-dual-geodesic-g-3-0-uniform",
    "tetrahedral-dual-geodesic-g-3-0-pole-raised",
    "tetrahedral-dual-geodesic-g-4-0-uniform",
    "milloctahedron",
    "octahedron-3x3x3",
    "shifted-cuboctahedron",
    "deltoidal-icositetrahedron-3x3x3",
    "tetrakis-hexahedron-2x2x2",
    "tetrakis-hexahedron-3x3x3-24-colors",
    "chimera-skewb",
    "octahedron-2x2x2",
    "latched-octahedron-1",
    "2x2x2",
  ]),
);
export const V22_NEW_DISJOINT_EXPANSION_IDS = V22_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V22_DISJOINT_EXPANSION_IDS = V22_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V22_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V21_ALL_COSET_GROUPOID_IDS, ...V22_DISJOINT_EXPANSION_IDS]));

export const V23_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "waterman-origin-4-edge-center-w-6p5-22-face-3x3x3-orthogonal-2-fold-cut",
    "waterman-origin-3-tetrahedral-w-6p75-28-face-3x3x3-2-fold-edge-cut",
    "unequal-cantitruncated-cube-z-anisotropic-3x3x3",
    "d-2h-double-wedge-roof-1-0x0-86-3x3x3-face-parallel-2-fold-cut",
    "waterman-origin-4-edge-center-w-8p5-28-face-3x3x3-orthogonal-2-fold-cut",
    "unequal-bevel-o-h-26-face-edge-heavy-u-1-08-v-0-88-origin-3-fold-vertex-cut",
    "oblique-triclinic-parallelepiped-b-3x3x3-orthogonal-core",
    "d-2h-tall-double-wedge-roof-1-0x0-78-3x3x3-face-parallel-2-fold-cut",
    "truncated-cube-edge-turning-shallow",
    "decagonal-canted-equator-hull-bi-tilt",
    "waterman-origin-3-tetrahedral-w-8p75-14-face-3x3x3-2-fold-edge-cut",
    "classic-pyritohedron-h-0-50-origin-3-fold-skewb-cut",
    "unequal-bevel-t-d-26-face-face-heavy-0-88-1-04-0-90-1-00-origin-3-fold-vertex-cut",
    "unequal-bevel-t-d-26-face-face-heavy-0-88-1-04-0-90-1-00-shallow-3-fold-vertex-cut",
    "chiral-24-face-pentagonal-icositetrahedron-origin-3-fold-vertex-cut",
    "flat-pyritohedron-h-0-38-shallow-3-fold-vertex-cut",
    "chiral-38-face-snub-cube-shallow-3-fold-vertex-cut",
    "flat-pyritohedron-h-0-38-origin-3-fold-skewb-cut",
    "unequal-bevel-o-h-26-face-deep-vertex-u-0-80-v-1-02-origin-3-fold-vertex-cut",
    "dual-orbit-unequal-kis-truncated-tetrahedron-h6-0-22-h3-0-09-3x3x3",
    "chiral-o-class-iii-goldberg-o-3-1-54-face-origin-3-fold-vertex-cut",
    "class-ii-tetrahedral-goldberg-t-2-2-22-face-origin-3-fold-vertex-cut",
    "chiral-o-class-iii-goldberg-o-2-1-30-face-shallow-3-fold-vertex-cut",
    "unequal-bevel-t-d-26-face-compact-0-88-0-98-0-94-0-96-origin-3-fold-vertex-cut",
    "unequal-bevel-t-d-26-face-compact-0-88-0-98-0-94-0-96-shallow-3-fold-vertex-cut",
    "unequal-bevel-o-h-26-face-deep-edge-u-1-04-v-0-84-origin-3-fold-vertex-cut",
    "class-ii-tetrahedral-goldberg-t-2-2-22-face-shallow-3-fold-vertex-cut",
    "chiral-o-class-iii-goldberg-o-3-1-54-face-shallow-3-fold-vertex-cut",
  ]),
);
export const V23_NEW_DISJOINT_EXPANSION_IDS = V23_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V23_DISJOINT_EXPANSION_IDS = V23_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V23_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V22_ALL_COSET_GROUPOID_IDS, ...V23_DISJOINT_EXPANSION_IDS]));

export const V24_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "ortho-tetrahedron-high-orbit-bevel",
    "steep-pyritohedron-h-0-78-origin-3-fold-skewb-cut",
    "rhombic-edge-beveled-join-tetrahedron-shallow",
    "rhombic-edge-beveled-join-tetrahedron-deep",
    "d-3d-prolate-38-deg-trigonal-rhombohedron-dual-3-fold-lateral-2-fold",
    "hexakis-capped-cuboctahedron-origin-3-fold-skewb-cut",
    "4-fold-corner-turning-octahedron-4-fold-deep-corner-cut",
    "oblique-sheared-x-parallelepiped-18-deg-skewb-3-fold-core",
    "d-3d-acute-44-deg-trigonal-rhombohedron-dual-3-fold-lateral-2-fold",
    "oblique-sheared-xy-parallelepiped-24-deg-skewb-3-fold-core",
    "d-3d-steep-48-deg-trigonal-rhombohedron-equatorial-3-fold-lateral-2-fold",
    "selective-belt-cantellated-tetrahedron-polar",
    "selective-belt-cantellated-tetrahedron-deep-belt",
    "selective-belt-cantellated-cube-polar",
    "edge-turning-cuboctahedron-shallow-helicopter-cut",
    "oblique-triclinic-parallelepiped-a-skewb-3-fold-core",
    "d-3d-obtuse-64-deg-trigonal-rhombohedron-equatorial-3-fold-lateral-2-fold",
    "selective-belt-cantellated-cube-deep-belt",
    "selective-belt-cantellated-octahedron-equatorial",
    "selective-belt-cantellated-octahedron-polar",
    "selective-belt-cantellated-octahedron-deep-belt",
    "selective-belt-cantellated-cuboctahedron-equatorial",
    "selective-belt-cantellated-cuboctahedron-polar",
    "edge-turning-truncated-octahedron-shallow-helicopter-cut",
    "dual-rhombic-beveled-truncated-tetra-balanced",
    "ambo-kis-truncated-tetra-balanced",
    "dual-truncated-propellor-tetrahedron-prolate",
    "void-truncated-octahedron-3-axis-tunnel",
  ]),
);
export const V24_NEW_DISJOINT_EXPANSION_IDS = V24_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V24_DISJOINT_EXPANSION_IDS = V24_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V24_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V23_ALL_COSET_GROUPOID_IDS, ...V24_DISJOINT_EXPANSION_IDS]));

export const V25_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "waterman-origin-3-tetrahedral-w-3p75-8-face-origin-3-fold-vertex-cut",
    "waterman-origin-2-octahedral-w-5-14-face-origin-3-fold-vertex-cut",
    "waterman-origin-2-octahedral-w-5-14-face-shallow-3-fold-vertex-cut",
    "waterman-origin-3-tetrahedral-w-3p75-8-face-hybrid-origin-2-fold-shallow-3-fold",
    "waterman-origin-3-tetrahedral-w-6p75-28-face-origin-3-fold-vertex-cut",
    "waterman-origin-4-edge-center-w-4p5-12-face-diagonal-6-axis-2-fold-cut",
    "waterman-origin-2-octahedral-w-9-56-face-origin-3-fold-vertex-cut",
    "waterman-origin-2-octahedral-w-9-56-face-shallow-3-fold-vertex-cut",
    "waterman-origin-3-tetrahedral-w-8p75-14-face-origin-3-fold-vertex-cut",
    "waterman-origin-3-tetrahedral-w-8p75-14-face-shallow-3-fold-vertex-cut",
    "void-chamfered-octahedron-3-axis-tunnel",
    "void-beveled-octahedron-4-layer-tunnel",
    "unequal-cantitruncated-tetrahedron-edge-heavy-a-0-22-t-0-14-4-axis",
    "unequal-cantitruncated-cube-deep-omni-a-0-15-t-0-22-4-axis",
    "unequal-cantitruncated-triakis-tetrahedron-edge-heavy-4-axis",
    "face-6-axes-3x3x3",
    "cuboctahedron-bump",
    "v-skewb-x",
    "snubskewb",
    "truncated-cube-skewb",
    "truncated-cuboctahedron-skewb",
    "christoph-s-magic-jewel",
    "truncated-pyramorphix",
    "sunlight-6-colors",
    "sunshine-12-colors",
    "jade-puzzle-junior",
    "jade-puzzle",
    "jade-skewb",
  ]),
);
export const V25_NEW_DISJOINT_EXPANSION_IDS = V25_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V25_DISJOINT_EXPANSION_IDS = V25_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V25_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V24_ALL_COSET_GROUPOID_IDS, ...V25_DISJOINT_EXPANSION_IDS]));

export const V26_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "edge-only-halpern-meier-tetrahedron",
    "octaedro-mirror",
    "octatomic-2",
    "propello-octahedron-skewb",
    "propello-tetrahedron-skewb",
    "stellated-octahedron-skewb",
    "edge-cut-180-120-180-turn-centerless-megamorphix",
    "vertex-cut-105",
    "edge-cut-150-mastermorphix",
    "edge-cut-120-mastermorphynx",
    "edge-cut-090-180-turn",
    "edge-cut-120-180-turn-mastermorphynx",
    "edge-cut-150-180-turn-mastermorphix",
    "edge-cut-180-090-180-turn",
    "vertex-cut-120-trajber-s-wo-centers",
    "edge-cut-180-150-180-turn-megamorphix",
    "okki-gem-ii",
    "vertex-cut-060",
    "face-cut-180-skewb-diamond",
    "vertex-cut-090",
    "vertex-cut-140-pyramiddle",
    "edge-cut-180-180-turn-pyramorphix",
    "edge-cut-180-pyramorphix",
    "trapentrix-tetrahedron",
    "vertex-cut-180-skewb",
    "crazy",
  ]),
);
export const V26_NEW_DISJOINT_EXPANSION_IDS = V26_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V26_DISJOINT_EXPANSION_IDS = V26_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V26_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V25_ALL_COSET_GROUPOID_IDS, ...V26_DISJOINT_EXPANSION_IDS]));

export const V27_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "diamond-2x2x2-silver",
    "split-hexagem",
    "flat-pyramid-tratritrix-2",
    "associahedron-skewb-iii",
    "container",
    "doppelkeil-skewb",
    "extended-skewb-ultimate",
    "fish-skewb",
    "gem-skewb",
    "gyro-skewb",
    "herschel-skewb",
    "pentagonal-pyramid-skewb",
    "pyramid-pentahedron-tower-3x3",
    "shard-madness",
    "skewbdiamond-squarepyramid",
    "windmill-mental-block",
    "clover-floppy",
    "skewb-petrial",
    "floppy-super-square-4",
    "stretchex-sharp-corners-8800101000",
    "bitruncated-mastermorphix",
    "confused-ufo",
    "the-pyramid",
    "flat-pyramid-trapentrix-4",
  ]),
);
export const V27_NEW_DISJOINT_EXPANSION_IDS = V27_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V27_DISJOINT_EXPANSION_IDS = V27_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V27_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V26_ALL_COSET_GROUPOID_IDS, ...V27_DISJOINT_EXPANSION_IDS]));

export const V28_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "2x2x2-windmill",
    "scramble-cube-4",
    "mental-flop-professor-2-layers",
    "pyramid-of-egypt-aka-luxor",
    "christmas-tree-3x3x3",
    "pyramide-truncada-3x3x3",
    "sharp-edges-51d2e28000",
    "skewed-cube",
    "four-sided-extended-3x3x3",
    "four-sided-extended-octagon",
    "mini-blocker",
    "house-cube",
    "idiot-s-windmill",
    "oloid-3x3x3",
    "doppelkeil",
    "octagonal-house",
    "double-edge-turning-symmetry",
    "corner-truncated-3x3x3-extended-000-001",
    "radio-cube-3-wo-jumbling",
  ]),
);
export const V28_NEW_DISJOINT_EXPANSION_IDS = V28_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V28_DISJOINT_EXPANSION_IDS = V28_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V28_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V27_ALL_COSET_GROUPOID_IDS, ...V28_DISJOINT_EXPANSION_IDS]));

export const V29_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "26-face-great-rhombicuboctahedron-origin-3-fold-skewb-cut",
    "50-face-doubly-beveled-o-h-shell-3-fold-skewb-origin-cut",
    "62-face-doubly-beveled-o-h-shell-3-fold-skewb-origin-cut",
    "62-face-doubly-beveled-o-h-shell-4-fold-shallow-cut",
    "74-face-triply-beveled-o-h-shell-4-fold-shallow-cut",
    "26-face-great-rhombicuboctahedron-shallow-3-fold-apex-cut",
    "50-face-doubly-beveled-o-h-shell-3-fold-shallow-corner-cut",
    "62-face-doubly-beveled-o-h-shell-3-fold-shallow-corner-cut",
    "26-face-great-rhombicuboctahedron-3x3x3-face-axis-cut",
    "26-face-great-rhombicuboctahedron-deep-3x3x3-face-axis-cut",
    "62-face-doubly-beveled-o-h-shell-4-fold-mid-cut",
    "74-face-triply-beveled-o-h-shell-4-fold-mid-cut",
    "62-face-doubly-beveled-o-h-shell-2-fold-shallow-edge-cut",
  ]),
);
export const V29_NEW_DISJOINT_EXPANSION_IDS = V29_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V29_DISJOINT_EXPANSION_IDS = V29_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V29_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V28_ALL_COSET_GROUPOID_IDS, ...V29_DISJOINT_EXPANSION_IDS]));

export const V30_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "2-hull-prolate-cross-compound-twist-solid-5x5x5-slim-arm-cross",
    "1-cap-diminished-rhombicuboctahedron-origin-3-fold-vertex-cut",
    "c-2v-polar-orthorhombic-stereohedron-10-face-origin-3-fold-vertex-cut",
    "c-2v-polar-orthorhombic-stereohedron-12-face-origin-3-fold-vertex-cut",
    "laves-phase-frank-kasper-z14-14-face-a-origin-3-fold-vertex-cut",
    "laves-phase-friauf-z16-16-face-voronoi-a-origin-3-fold-vertex-cut",
    "laves-phase-friauf-z16-16-face-voronoi-b-origin-3-fold-vertex-cut",
    "metabidiminished-rhombicuboctahedron-origin-3-fold-vertex-cut",
    "parabidiminished-rhombicuboctahedron-origin-3-fold-vertex-cut",
    "tridiminished-rhombicuboctahedron-origin-3-fold-vertex-cut",
    "weaire-phelan-pyritohedral-12-face-h-0-56-origin-3-fold-vertex-cut",
    "weaire-phelan-pyritohedral-12-face-h-0-64-origin-3-fold-vertex-cut",
    "weaire-phelan-tetrakaidecahedron-14-face-a-origin-3-fold-vertex-cut",
    "3-axis-menger-tunnel-cuboctahedron-4-fold-3x3-shell",
    "3-axis-menger-tunnel-truncated-octahedron-3-fold-dual-corner-shell",
    "3-axis-menger-tunnel-truncated-octahedron-4-fold-3x3-shell",
    "laves-phase-frank-kasper-z14-14-face-a-shallow-3-fold-vertex-cut",
    "rhombohedral-d-3d-brillouin-12-face-acute-alpha-76-equatorial-3-fold-lateral-2-fold",
    "rhombohedral-d-3d-brillouin-14-face-obtuse-alpha-112-equatorial-3-fold-lateral-2-fold",
  ]),
);
export const V30_NEW_DISJOINT_EXPANSION_IDS = V30_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V30_DISJOINT_EXPANSION_IDS = V30_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V30_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V29_ALL_COSET_GROUPOID_IDS, ...V30_DISJOINT_EXPANSION_IDS]));

export const V31_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "1-cap-diminished-rhombicuboctahedron-3x3x3-face-axis-cut",
    "catalan-triakis-tetrahedron-2-fold-face-axis-dual-cut",
    "bct-d-4h-wigner-seitz-12-face-tall-c-a-1-48-3x3x3-face-axis-cut",
    "dual-truncated-propellor-cuboctahedron-dextro",
    "fco-d-2h-voronoi-14-face-ratio-1-0-0-84-1-34-3x3x3-face-axis-cut",
    "dual-rhombic-beveled-cube-face-deep",
    "metabidiminished-rhombicuboctahedron-3x3x3-face-axis-cut",
    "dual-truncated-propellor-truncated-tetra-dextro",
    "parabidiminished-rhombicuboctahedron-3x3x3-face-axis-cut",
    "unequal-rectified-cuboctahedron-z-weighted-0-28-vs-0-44",
    "dual-truncated-propellor-cube-deep-twist",
    "tridiminished-rhombicuboctahedron-3x3x3-face-axis-cut",
    "unequal-rectified-rhombicuboctahedron-sq-sq-0-30-tri-sq-0-50",
    "dual-truncated-propellor-cube-dextro",
    "unequal-rectified-truncated-octahedron-hex-hex-0-26-sq-hex-0-50",
    "unequal-rectified-truncated-octahedron-hex-hex-0-50-sq-hex-0-26",
    "join-expanded-cube-balanced",
    "join-expanded-cube-deep-seam",
    "bct-d-4h-wigner-seitz-12-face-tall-c-a-1-48-4x4x4-face-axis-cut",
    "bct-d-4h-wigner-seitz-14-face-elongated-c-a-1-24-4x4x4-face-axis-cut",
  ]),
);
export const V31_NEW_DISJOINT_EXPANSION_IDS = V31_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V31_DISJOINT_EXPANSION_IDS = V31_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V31_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V30_ALL_COSET_GROUPOID_IDS, ...V31_DISJOINT_EXPANSION_IDS]));

export const V32_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "unequal-rectified-truncated-cube-oct-oct-0-26-tri-oct-0-50",
    "unequal-rectified-truncated-cube-oct-oct-0-50-tri-oct-0-26",
    "rhombohedral-d-3d-brillouin-12-face-acute-alpha-76-dual-3-fold-lateral-2-fold",
    "rhombohedral-d-3d-brillouin-14-face-obtuse-alpha-112-dual-3-fold-lateral-2-fold",
    "rhombohedral-d-3d-brillouin-12-face-acute-alpha-76-triple-3-fold-lateral-2-fold",
    "rhombohedral-d-3d-brillouin-14-face-obtuse-alpha-112-triple-3-fold-lateral-2-fold",
    "bct-d-4h-wigner-seitz-14-face-elongated-c-a-1-24-diagonal-6-axis-edge-cut",
    "3-axis-cross-tunnel-t-d-truncated-tetrahedron-hybrid-vertex-edge-shell",
    "deep-central-void-hollow-truncated-octahedron-4-fold-4x4-shell",
    "wide-void-hollow-t-d-chamfered-tetrahedron-2-fold-triple-edge-shell",
    "wide-void-hollow-t-d-chamfered-tetrahedron-hybrid-vertex-edge-shell",
    "catalan-triakis-tetrahedron-2-fold-face-axis-triple-cut",
    "fco-d-2h-voronoi-14-face-ratio-1-0-0-84-1-34-4x4x4-face-axis-cut",
    "fco-d-2h-voronoi-14-face-ratio-1-0-1-42-1-12-4x4x4-face-axis-cut",
    "laves-phase-friauf-z16-16-face-voronoi-a-deep-3-fold-vertex-cut",
    "wide-void-hollow-t-d-truncated-tetrahedron-hybrid-vertex-edge-shell",
    "laves-phase-friauf-z16-16-face-voronoi-a-shallow-3-fold-vertex-cut",
    "central-void-hollow-t-d-chamfered-tetrahedron-hybrid-vertex-edge-shell",
    "laves-phase-friauf-z16-16-face-voronoi-b-deep-3-fold-vertex-cut",
    "laves-phase-friauf-z16-16-face-voronoi-b-shallow-3-fold-vertex-cut",
  ]),
);
export const V32_NEW_DISJOINT_EXPANSION_IDS = V32_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V32_DISJOINT_EXPANSION_IDS = V32_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V32_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V31_ALL_COSET_GROUPOID_IDS, ...V32_DISJOINT_EXPANSION_IDS]));

export const V33_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "3-axis-cross-tunnel-t-d-chamfered-tetrahedron-2-fold-quad-edge-shell",
    "3-axis-cross-tunnel-t-d-truncated-tetrahedron-2-fold-quad-edge-shell",
    "half-fisher-2x2x2",
    "twister-2x2x2",
    "twistyskewb",
    "sphere-tratritrix-2",
    "4d8",
    "doubly-chamfered-tetrahedron-c-c-t-balanced-3x3x3-ortho",
    "mirror-illusion-2x2-inside-3x3",
    "one-direction",
    "sphere-tratritrix-1",
    "half-truncated-scramble-cube-plus-8",
    "unequal-cantitruncated-tetrahedron-balanced-a-0-16-t-0-22-3x3x3",
    "sg-cube-4-colors",
    "rubik-s-icon",
    "masterball-cube-3-layers",
    "hexagemoid",
    "polar-cube",
    "montana",
    "timur-ball",
  ]),
);
export const V33_NEW_DISJOINT_EXPANSION_IDS = V33_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V33_DISJOINT_EXPANSION_IDS = V33_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V33_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V32_ALL_COSET_GROUPOID_IDS, ...V33_DISJOINT_EXPANSION_IDS]));

export const V34_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "beach-ball",
    "sg-cube-ii",
    "dayan-gem-8",
    "void-ball-3x3x3",
    "pentominoe",
    "corbata-metalica-3x3x3",
    "rebel-cube",
    "conway-propellor-pt-16-face-hybrid-origin-2-fold-shallow-3-fold",
    "dino-sphere",
    "entramado-3x3x3",
    "braille-cube-ii",
    "dayan-gem-3",
    "sphere-3x3x3",
    "ambo-kis-cube-square-only-shallow",
    "entrelazado-3x3x3",
    "troll-cube",
    "hiper-4",
    "sphere-in-cube",
    "ambo-kis-cube-square-only-steep",
    "fisher-tetrakis-hexahedron-3x3x3",
  ]),
);
export const V34_NEW_DISJOINT_EXPANSION_IDS = V34_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V34_DISJOINT_EXPANSION_IDS = V34_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V34_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V33_ALL_COSET_GROUPOID_IDS, ...V34_DISJOINT_EXPANSION_IDS]));

export const V35_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "central-void-hollow-cuboctahedron-4-fold-3x3-shell",
    "gerardo-s-cube",
    "ambo-kis-cube-dual-height-alpha",
    "tricylinder-3x3x3-ac-2",
    "x-cube-brandt",
    "central-void-hollow-truncated-octahedron-4-fold-3x3-shell",
    "reuleaux-mastermorphix",
    "irreversible-3x3x3",
    "ambo-kis-cube-triangle-only-shallow",
    "crazy-windmill",
    "kepler-cube-junior",
    "pyramoid",
    "mirror-illusion-3x3x3-siamese",
    "beveled-rhombicube-3x3-face-turn",
    "geometry-cube-b",
    "mosiac-cube",
    "ambo-kis-cube-vertex-spiked",
    "oliloy-cube",
    "catmull-clark-cube-creased",
    "geometry-cube-c",
  ]),
);
export const V35_NEW_DISJOINT_EXPANSION_IDS = V35_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V35_DISJOINT_EXPANSION_IDS = V35_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V35_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V34_ALL_COSET_GROUPOID_IDS, ...V35_DISJOINT_EXPANSION_IDS]));

export const V36_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "ambo-kis-cuboctahedron-face-spiked",
    "ambo-kis-cuboctahedron-prolate",
    "pyros-26",
    "catmull-clark-cube-smooth",
    "tricylinder-3x3x3",
    "catmull-clark-cube-edge-swollen",
    "catmull-clark-octahedron-creased",
    "sharp-corners-145000",
    "chamfered-cube-deep-bevel-3x3",
    "3-hull-cubic-cross-compound-twist-solid-4x4x4-coupled-tri-bar-jack",
    "catmull-clark-octahedron-smooth",
    "chamfered-octahedron-vertex-3-shallow",
    "sharp-corners-40000040010",
    "chamfered-cube-shallow-bevel-3x3",
    "3-hull-cubic-cross-compound-twist-solid-4x4x4-deep-core-tri-bar-jack",
    "cuboctahedron-cubic-3-layer-deep",
    "cuboctahedron-cubic-3-layer-shallow",
    "sharp-corners-44000",
    "half-truncated-fisher-cube",
    "3-hull-oblate-cross-compound-twist-solid-4x4x4-coupled-tri-bar-jack",
  ]),
);
export const V36_NEW_DISJOINT_EXPANSION_IDS = V36_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V36_DISJOINT_EXPANSION_IDS = V36_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V36_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V35_ALL_COSET_GROUPOID_IDS, ...V36_DISJOINT_EXPANSION_IDS]));

export const V37_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "conway-join-ortho-jo-36-face-3x3x3-face-axis-cut",
    "meta-truncated-cube-balanced",
    "masterball-tetrahedron",
    "conway-join-ortho-jo-36-face-deep-3x3x3-face-axis-cut",
    "truncated-cube-cubic-3-layer-deep",
    "3-hull-oblate-cross-compound-twist-solid-4x4x4-deep-core-tri-bar-jack",
    "xenomorphix",
    "conway-propellor-pc-30-face-3x3x3-face-axis-cut",
    "truncated-cube-cubic-3-layer-shallow",
    "3-hull-prolate-cross-compound-twist-solid-4x4x4-coupled-tri-bar-jack",
    "hexic",
    "conway-propellor-pc-30-face-deep-3x3x3-face-axis-cut",
    "truncated-cube-deep-3x3",
    "3-hull-prolate-cross-compound-twist-solid-4x4x4-deep-core-tri-bar-jack",
    "lolo-s-octahedron",
    "axis-of-insanity",
    "conway-propellor-po-32-face-3x3x3-face-axis-cut",
    "truncated-cube-shallow-3x3",
    "marusenko-sphere",
    "t-d-tetrahedron-master-dual-vertex",
  ]),
);
export const V37_NEW_DISJOINT_EXPANSION_IDS = V37_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V37_DISJOINT_EXPANSION_IDS = V37_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V37_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V36_ALL_COSET_GROUPOID_IDS, ...V37_DISJOINT_EXPANSION_IDS]));

export const V38_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "dual-barycentric-cube-edge-heavy",
    "quasi-cantellated-cube-a-a-c-0-32-0-36-4-axis",
    "dual-barycentric-cube-vertex-heavy",
    "brams-brick",
    "ambo-truncated-cube-t-a-c-canonical-tau-0-29-3x3x3",
    "dual-barycentric-cube-flag-beveled",
    "ambo-truncated-cube-t-a-c-deep-tau-0-40-3x3x3",
    "meta-truncated-cube-face-dominant",
    "dual-barycentric-octahedron-edge-heavy",
    "ambo-truncated-cube-t-a-c-shallow-tau-0-18-3x3x3",
    "dual-barycentric-octahedron-vertex-heavy",
    "ambo-truncated-octahedron-t-a-o-mid-tau-0-35-3x3x3",
    "ambo-truncated-tetrahedron-t-a-t-deep-tau-0-40-3x3x3",
    "cubosfera-3x3x3",
    "dual-orbit-unequal-kis-rhombicuboctahedron-h4-0-07-h3-0-15",
    "ambo-truncated-tetrakis-hexahedron-t-a-kc-tau-0-22-3x3x3",
    "lorente-s-sphere",
    "dual-orbit-unequal-kis-rhombicuboctahedron-h4-0-16-h3-0-06",
    "copter-tower",
    "2-hull-arm-tip-beveled-cross-compound-twist-solid-5x5x5-slim-arm-cross",
  ]),
);
export const V38_NEW_DISJOINT_EXPANSION_IDS = V38_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V38_DISJOINT_EXPANSION_IDS = V38_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V38_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V37_ALL_COSET_GROUPOID_IDS, ...V38_DISJOINT_EXPANSION_IDS]));

export const V39_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "dual-orbit-unequal-kis-cuboctahedron-h4-0-09-h3-0-20-3x3x3",
    "dual-orbit-unequal-kis-truncated-octahedron-h6-0-08-h4-0-22",
    "dual-orbit-unequal-kis-cuboctahedron-h4-0-26-h3-0-09-3x3x3",
    "dual-orbit-unequal-kis-truncated-octahedron-h6-0-22-h4-0-08",
    "dual-orbit-unequal-kis-truncated-cube-h8-0-12-h3-0-14-3x3x3",
    "meta-truncated-cube-edge-dominant",
    "dual-orbit-unequal-kis-truncated-cube-h8-0-26-h3-0-06-3x3x3",
    "quasi-cantellated-cube-a-a-c-0-36-0-50-3x3x3",
    "2-hull-cubic-cross-compound-twist-solid-5x5x5-slim-arm-cross",
    "meta-truncated-cuboctahedron-face-dominant",
    "quasi-cantellated-cube-a-a-c-0-50-0-34-3x3x3",
    "trapentrix",
    "circle-skewb",
    "meta-truncated-octahedron-balanced",
    "quasi-cantellated-octahedron-a-a-o-0-50-0-32-3x3x3",
    "triangulator",
    "2-hull-arm-tip-beveled-cross-compound-twist-solid-4x4x4-coupled-cross",
    "quasi-cantellated-tetrahedron-a-a-t-0-34-0-34-3x3x3",
    "babyface-junior",
    "2-hull-cubic-cross-compound-twist-solid-4x4x4-coupled-cross",
  ]),
);
export const V39_NEW_DISJOINT_EXPANSION_IDS = V39_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V39_DISJOINT_EXPANSION_IDS = V39_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V39_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V38_ALL_COSET_GROUPOID_IDS, ...V39_DISJOINT_EXPANSION_IDS]));

export const V40_PRESERVED_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "selective-k3-kis-cuboctahedron-triangle-capped-3x3x3",
    "t-d-truncated-tetrahedron-master-dual-vertex",
    "2x2x2-tetrakis-hexahedron-hidden-cuts",
    "2-hull-prolate-cross-compound-twist-solid-4x4x4-coupled-cross",
    "cubemorph-vertex-1",
    "latch-fto-i",
    "yeet-ball-ac",
    "vulcano",
    "rex-barrel-ultimate-ii",
    "tetrakis-hexahedron-vertex-150",
    "megamorphix-in-a-cube",
    "ambo-truncated-cube-t-a-c-canonical-4-axis-tetra",
    "split-color-cube-v2",
    "unequal-chamfered-truncated-cube-oct-oct-heavy-4-axis",
    "cane-ball",
    "dual-orbit-unequal-kis-cuboctahedron-h4-0-24-h3-0-12-4-axis",
    "super-2x2x2",
    "fourcylinder-4x4x4",
    "vertex-turning-cuboctahedron-mid-corner-cut",
    "38-face-doubly-beveled-o-h-hull-3x3x3-face-axis-cut",
  ]),
);
export const V40_NEW_DISJOINT_EXPANSION_IDS = V40_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V40_DISJOINT_EXPANSION_IDS = V40_PRESERVED_NEW_DISJOINT_EXPANSION_IDS;
export const V40_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V39_ALL_COSET_GROUPOID_IDS, ...V40_DISJOINT_EXPANSION_IDS]));

export const V41_NEW_DISJOINT_EXPANSION_IDS = Object.freeze(
  new Set([
    "selective-k4-kis-cuboctahedron-square-capped-shallow-3x3x3",
    "t-d-triakis-tetrahedron-master-dual-vertex",
    "magic-tower-4",
    "mental-block-master",
    "3-hull-cubic-cross-compound-twist-solid-6x6x6-multi-tier-tri-bar-jack",
    "ambo-truncated-octahedron-t-a-o-shallow-tau-0-16-4-axis",
    "vertex-cut-180-120-trajber-s-4x4x4-wo-centers",
    "dual-orbit-unequal-kis-truncated-cube-h8-0-24-h3-0-08-4-axis",
    "raptor-cube",
    "teselico-3x3x3",
    "vertex-turning-deltoidal-icositetrahedron-mid-corner-cut",
    "3x3x3-bump-9",
    "hexagem-2",
    "50-face-doubly-beveled-o-h-shell-4-fold-mid-cut",
    "ambo-kis-cube-dual-height-beta",
    "c-2v-polar-orthorhombic-stereohedron-12-face-3x3x3-face-axis-cut",
    "half-truncated-cube-extended",
    "catalan-deltoidal-icositetrahedron-3x3x3-face-axis-cut",
    "raptor-ball",
    "chiral-24-face-pentagonal-icositetrahedron-3x3x3-4-fold-face-cut",
  ]),
);
export const V41_DISJOINT_EXPANSION_IDS = V41_NEW_DISJOINT_EXPANSION_IDS;
export const V41_ALL_COSET_GROUPOID_IDS = Object.freeze(new Set([...V40_ALL_COSET_GROUPOID_IDS, ...V41_DISJOINT_EXPANSION_IDS]));
export const V41_SHAPE_GROUPOID_COSET_IDS = Object.freeze(
  new Set([
    "square-1-ii-bandaged",
    "evil-umbrella",
  ]),
);

export {
  V6_PURE_JUMBLING_EXCLUDED_IDS,
  V7_PURE_JUMBLING_EXCLUDED_IDS,
  V8_PURE_JUMBLING_EXCLUDED_IDS,
  V9_PURE_JUMBLING_EXCLUDED_IDS,
  V10_PURE_JUMBLING_EXCLUDED_IDS,
  V11_PURE_JUMBLING_EXCLUDED_IDS,
  V12_PURE_JUMBLING_EXCLUDED_IDS,
  V13_PURE_JUMBLING_EXCLUDED_IDS,
  V14_PURE_JUMBLING_EXCLUDED_IDS,
  V15_PURE_JUMBLING_EXCLUDED_IDS,
  V16_PURE_JUMBLING_EXCLUDED_IDS,
  V17_PURE_JUMBLING_EXCLUDED_IDS,
  V18_PURE_JUMBLING_EXCLUDED_IDS,
  V19_PURE_JUMBLING_EXCLUDED_IDS,
  V20_PURE_JUMBLING_EXCLUDED_IDS,
  V21_PURE_JUMBLING_EXCLUDED_IDS,
  V22_PURE_JUMBLING_EXCLUDED_IDS,
  V23_PURE_JUMBLING_EXCLUDED_IDS,
  V24_PURE_JUMBLING_EXCLUDED_IDS,
  V25_PURE_JUMBLING_EXCLUDED_IDS,
  V26_PURE_JUMBLING_EXCLUDED_IDS,
  V27_PURE_JUMBLING_EXCLUDED_IDS,
  V28_PURE_JUMBLING_EXCLUDED_IDS,
  V29_PURE_JUMBLING_EXCLUDED_IDS,
  V30_PURE_JUMBLING_EXCLUDED_IDS,
  V31_PURE_JUMBLING_EXCLUDED_IDS,
  V32_PURE_JUMBLING_EXCLUDED_IDS,
  V33_PURE_JUMBLING_EXCLUDED_IDS,
  V34_PURE_JUMBLING_EXCLUDED_IDS,
  V35_PURE_JUMBLING_EXCLUDED_IDS,
  V36_PURE_JUMBLING_EXCLUDED_IDS,
  V37_PURE_JUMBLING_EXCLUDED_IDS,
  V38_PURE_JUMBLING_EXCLUDED_IDS,
  V39_PURE_JUMBLING_EXCLUDED_IDS,
  V40_PURE_JUMBLING_EXCLUDED_IDS,
  V41_PURE_JUMBLING_EXCLUDED_IDS,
  RHOMDO_RC70_JUMBLING_AUDIT,
  V41_DECLINED_CANDIDATES,
};

export const ALLOWED_WORKER_ENVELOPE_KEYS = Object.freeze(new Set(['id', 'snapshot', 'rawSpec']));
export const ALLOWED_WORKER_SNAPSHOT_KEYS = Object.freeze(new Set(['framePose', 'partPoses', 'worldStickers']));
export const ALLOWED_WORLD_STICKER_KEYS = Object.freeze(new Set(['color', 'polygon']));

export function getV41SolverScopeMode(id, legacyBandagedIds = null) {
  if (typeof id !== "string" || !id) return null;
  if (V41_PURE_JUMBLING_EXCLUDED_IDS.has(id) || (V41_DECLINED_ID_SET.has(id) && !V41_DISJOINT_EXPANSION_IDS.has(id))) return null;
  if (legacyBandagedIds && legacyBandagedIds.has(id)) return "legacy-bandaged3";
  if (V3_VERIFIED_FINITE_POSE_IDS.has(id)) return "v3-finite-pose";
  if (V6_HOME_BLOCKED_COSET_IDS.has(id)) return "v6-home-blocked-coset";
  if (V6_FINITE_POSE_COSET_IDS.has(id)) return "v6-finite-pose-coset";
  if (V7_CORNER_EDGE_POLYHEDRAL_IDS.has(id)) return "v7-corner-edge-polyhedral";
  if (V8_OTHER_SHAPES_POLYHEDRAL_IDS.has(id)) return "v8-other-shapes-polyhedral";
  if (V9_GEARS_CIRCLES_IDS.has(id)) return "v9-gears-circles";
  if (V10_EXTRAS_IDS.has(id)) return "v10-extras";
  if (V11_CUBE_VARIANTS_IDS.has(id)) return "v11-cube-variants";
  if (V12_BLOCKED_SHIFTING_IDS.has(id)) return "v12-blocked-shifting";
  if (V13_CORNER_EDGE_TURNING_IDS.has(id)) return "v13-corner-edge-turning";
  if (V14_CUBIC_BLOCKED_SHIFTING_IDS.has(id)) return "v14-cubic-blocked-shifting";
  if (V15_CUBIC_CORNER_EDGE_IDS.has(id)) return "v15-cubic-corner-edge";
  if (V16_ISOTROPIC_CUBIC_IDS.has(id)) return "v16-isotropic-cubic";
  if (V17_ISOTROPIC_CUBIC_IDS.has(id)) return "v17-isotropic-cubic";
  if (V18_DISJOINT_EXPANSION_IDS.has(id)) return "v18-disjoint-expansion";
  if (V19_DISJOINT_EXPANSION_IDS.has(id)) return "v19-disjoint-expansion";
  if (V20_DISJOINT_EXPANSION_IDS.has(id)) return "v20-disjoint-expansion";
  if (V21_DISJOINT_EXPANSION_IDS.has(id)) return "v21-disjoint-expansion";
  if (V22_DISJOINT_EXPANSION_IDS.has(id)) return "v22-disjoint-expansion";
  if (V23_DISJOINT_EXPANSION_IDS.has(id)) return "v23-disjoint-expansion";
  if (V24_DISJOINT_EXPANSION_IDS.has(id)) return "v24-disjoint-expansion";
  if (V25_DISJOINT_EXPANSION_IDS.has(id)) return "v25-disjoint-expansion";
  if (V26_DISJOINT_EXPANSION_IDS.has(id)) return "v26-disjoint-expansion";
  if (V27_DISJOINT_EXPANSION_IDS.has(id)) return "v27-disjoint-expansion";
  if (V28_DISJOINT_EXPANSION_IDS.has(id)) return "v28-disjoint-expansion";
  if (V29_DISJOINT_EXPANSION_IDS.has(id)) return "v29-disjoint-expansion";
  if (V30_DISJOINT_EXPANSION_IDS.has(id)) return "v30-disjoint-expansion";
  if (V31_DISJOINT_EXPANSION_IDS.has(id)) return "v31-disjoint-expansion";
  if (V32_DISJOINT_EXPANSION_IDS.has(id)) return "v32-disjoint-expansion";
  if (V33_DISJOINT_EXPANSION_IDS.has(id)) return "v33-disjoint-expansion";
  if (V34_DISJOINT_EXPANSION_IDS.has(id)) return "v34-disjoint-expansion";
  if (V35_DISJOINT_EXPANSION_IDS.has(id)) return "v35-disjoint-expansion";
  if (V36_DISJOINT_EXPANSION_IDS.has(id)) return "v36-disjoint-expansion";
  if (V37_DISJOINT_EXPANSION_IDS.has(id)) return "v37-disjoint-expansion";
  if (V38_DISJOINT_EXPANSION_IDS.has(id)) return "v38-disjoint-expansion";
  if (V39_DISJOINT_EXPANSION_IDS.has(id)) return "v39-disjoint-expansion";
  if (V40_DISJOINT_EXPANSION_IDS.has(id)) return "v40-disjoint-expansion";
  if (V41_DISJOINT_EXPANSION_IDS.has(id)) return "v41-disjoint-expansion";
  return null;
}

export function assertRawUnnormalizedSpec(rawSpec) {
  if (!isPlainObject(rawSpec)) throw new TypeError("Missing or non-object rawSpec.");
  assertNoHistoryPayload(rawSpec, "v41.rawSpec");
  if (!Array.isArray(rawSpec.axes) || rawSpec.axes.length === 0) throw new TypeError("rawSpec missing non-empty axes array.");
  if (!Array.isArray(rawSpec.parts) || rawSpec.parts.length === 0) throw new TypeError("rawSpec missing non-empty parts array.");
  for (let i = 0; i < rawSpec.axes.length; i++) {
    const ax = rawSpec.axes[i];
    const hasRawAngles = Array.isArray(ax?.turningAngles) || typeof ax?.turningAngle === "number";
    if (!hasRawAngles || (!Array.isArray(ax?.turningAngles) && Array.isArray(ax?.layers))) {
      throw new TypeError("Normalized sim.spec rejected on axis " + i + ": V41 solver requires original raw puzzle spec.");
    }
  }
}

export function parseStrictWorkerEnvelope(data) {
  if (!isPlainObject(data)) throw new TypeError("Worker message data must be a plain object.");
  assertNoHistoryPayload(data, "v41.worker.envelope");
  for (const key of Object.keys(data)) if (!ALLOWED_WORKER_ENVELOPE_KEYS.has(key)) throw new Error("Forbidden worker envelope key: " + key);
  const { id, snapshot, rawSpec } = data;
  if (typeof id !== "string" || !id) throw new TypeError("Worker requires non-empty string id.");
  if (!isPlainObject(snapshot)) throw new TypeError("Worker requires plain snapshot object.");
  assertNoHistoryPayload(snapshot, "v41.worker.snapshot");
  for (const key of Object.keys(snapshot)) if (!ALLOWED_WORKER_SNAPSHOT_KEYS.has(key)) throw new Error("Forbidden snapshot key: " + key);
  const hasWS = Object.prototype.hasOwnProperty.call(snapshot, "worldStickers");
  const hasFrame = Object.prototype.hasOwnProperty.call(snapshot, "framePose");
  const hasParts = Object.prototype.hasOwnProperty.call(snapshot, "partPoses");
  if (hasWS) {
    if (hasFrame || hasParts) throw new Error("Ambiguous snapshot: provide { framePose, partPoses } XOR { worldStickers }.");
    if (!Array.isArray(snapshot.worldStickers) || snapshot.worldStickers.length === 0) throw new TypeError("Invalid or empty worldStickers array.");
    const cleanStickers = snapshot.worldStickers.map((st, idx) => {
      if (!isPlainObject(st)) throw new TypeError("worldStickers[" + idx + "] must be a plain object.");
      for (const k of Object.keys(st)) if (!ALLOWED_WORLD_STICKER_KEYS.has(k)) throw new Error("Forbidden worldStickers[" + idx + "] key: " + k);
      if (!Number.isInteger(st.color) || !Array.isArray(st.polygon) || st.polygon.length < 3) throw new TypeError("Invalid worldStickers[" + idx + "] color or polygon.");
      const poly = st.polygon.map(pt => {
        if (!Array.isArray(pt) || pt.length !== 3 || !pt.every(Number.isFinite)) throw new TypeError("Invalid worldStickers[" + idx + "] vertex.");
        return [pt[0], pt[1], pt[2]];
      });
      return { color: st.color, polygon: poly };
    });
    return { id, rawSpec, cleanSnapshot: { worldStickers: cleanStickers } };
  }
  if (!hasFrame || !hasParts || !Array.isArray(snapshot.framePose) || snapshot.framePose.length !== 16 || !snapshot.framePose.every(Number.isFinite) || !Array.isArray(snapshot.partPoses) || snapshot.partPoses.length === 0) {
    throw new TypeError("Invalid framePose/partPoses shape.");
  }
  return {
    id, rawSpec,
    cleanSnapshot: {
      framePose: Array.from(snapshot.framePose),
      partPoses: snapshot.partPoses.map(pose => {
        if (!Array.isArray(pose) || pose.length !== 16 || !pose.every(Number.isFinite)) throw new TypeError("Invalid partPose matrix shape in worker snapshot.");
        return Array.from(pose);
      }),
    },
  };
}
