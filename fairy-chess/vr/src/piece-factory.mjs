import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Heirloom Staunton-inspired PBR materials tuned for stereo VR & studio sprite clarity:
// warm satin ivory + burnished antique gold vs. lustrous gunmetal-obsidian + champagne gold.
export const PIECE_MATERIALS = {
  white: new THREE.MeshStandardMaterial({
    color: 0xfdf6e7,
    emissive: 0x151109,
    roughness: 0.24,
    metalness: 0.05
  }),
  whiteSecondary: new THREE.MeshStandardMaterial({
    color: 0xe7d2a8,
    emissive: 0x0e0a05,
    roughness: 0.30,
    metalness: 0.10
  }),
  whiteAccent: new THREE.MeshStandardMaterial({
    color: 0xc99638,
    emissive: 0x1c1203,
    roughness: 0.22,
    metalness: 0.78
  }),
  black: new THREE.MeshStandardMaterial({
    color: 0x26303d,
    emissive: 0x0b121c,
    roughness: 0.22,
    metalness: 0.36
  }),
  blackSecondary: new THREE.MeshStandardMaterial({
    color: 0x45566c,
    emissive: 0x101926,
    roughness: 0.26,
    metalness: 0.40
  }),
  blackAccent: new THREE.MeshStandardMaterial({
    color: 0xf5d482,
    emissive: 0x291d06,
    roughness: 0.18,
    metalness: 0.82
  }),
  felt: new THREE.MeshStandardMaterial({
    color: 0x174532,
    roughness: 0.94,
    metalness: 0.0
  })
};

export const BUILTIN_PIECE_TYPES = [
  "king", "queen", "rook", "bishop", "knight", "pawn",
  "megaKnight", "vanguard", "camel", "marshal", "archbishop", "amazon", "maharaja", "twin",
  "wazir", "ferz", "dabbaba", "alfil", "zebra", "commoner",
  "nightrider", "grasshopper", "wizard", "champion", "buffalo", "rose"
];

const BUILTIN_SET = new Set(BUILTIN_PIECE_TYPES);
const geometryCache = new Map();
const sigilTextureCache = new Map();
const sigilMaterialCache = new Map();
const mergedTemplateCache = new Map();
const SLOT_PRIMARY = "primary";
const SLOT_SECONDARY = "secondary";
const SLOT_ACCENT = "accent";
const SLOT_FELT = "felt";
const _bakePos = new THREE.Vector3();
const _bakeEuler = new THREE.Euler();
const _bakeQuat = new THREE.Quaternion();
const _bakeScale = new THREE.Vector3();
const _bakeMat = new THREE.Matrix4();

function getCached(key, builder) {
  if (!geometryCache.has(key)) geometryCache.set(key, builder());
  return geometryCache.get(key);
}

function lathe(key, pairs, segments = 20) {
  const seg = Math.min(segments, 22);
  return getCached(`lathe:${key}:${seg}`, () => {
    const pts = pairs.map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, seg);
    g.computeVertexNormals();
    return g;
  });
}

function extrudeShape(key, shapeBuilder, depth = 0.16, bevel = 0.025) {
  return getCached(`ext:${key}:${depth}:${bevel}`, () => {
    const shape = shapeBuilder(new THREE.Shape());
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel * 0.85,
      bevelSegments: 2,
      curveSegments: 12
    });
    g.translate(0, 0, -depth / 2);
    g.computeVertexNormals();
    return g;
  });
}

function getCustomSigilTexture(mark, side) {
  const key = `${mark}/${side}`;
  if (sigilTextureCache.has(key)) return sigilTextureCache.get(key);
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const isWhite = side === "white";
  ctx.fillStyle = isWhite ? "#f7eed8" : "#1d242c";
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = isWhite ? "#b88c3e" : "#e4c175";
  ctx.stroke();
  ctx.fillStyle = isWhite ? "#2a2216" : "#f7eed8";
  ctx.font = `700 ${mark.length > 1 ? 44 : 56}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText((mark || "?").slice(0, 2).toUpperCase(), 64, 67);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sigilTextureCache.set(key, tex);
  return tex;
}

function makeAdder(group, mat) {
  return (geom, material = mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const m = new THREE.Mesh(geom, material);
    m.position.set(...pos);
    m.rotation.set(...rot);
    if (typeof scale === "number") m.scale.setScalar(scale);
    else m.scale.set(...scale);
    m.castShadow = material !== PIECE_MATERIALS.felt;
    m.receiveShadow = false;
    group.add(m);
    return m;
  };
}

function makeSlotCollector(buckets, defaultSlot) {
  return (geom, slot = defaultSlot, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const key = slot === PIECE_MATERIALS.felt ? SLOT_FELT : slot;
    const g = geom.index ? geom.toNonIndexed() : geom.clone();
    if (g.attributes.uv) g.deleteAttribute("uv");
    if (!g.attributes.normal) g.computeVertexNormals();
    _bakePos.set(...pos);
    _bakeEuler.set(...rot);
    _bakeQuat.setFromEuler(_bakeEuler);
    if (typeof scale === "number") _bakeScale.setScalar(scale);
    else _bakeScale.set(...scale);
    _bakeMat.compose(_bakePos, _bakeQuat, _bakeScale);
    g.applyMatrix4(_bakeMat);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(g);
  };
}

function addStauntonBase(add, mat, accent, { radius = 0.37, height = 0.25, collarY = null } = {}) {
  add(getCached("felt-v2", () => new THREE.CylinderGeometry(0.36, 0.37, 0.022, 18)), PIECE_MATERIALS.felt, [0, 0.011, 0]);
  // Multi-stepped heirloom Staunton pedestal: chamfered foot, torus bead, concave cove, waist ledge
  const base = lathe(`base2-${radius}-${height}`, [
    [radius, 0.020], [radius * 1.01, 0.055], [radius * 0.96, 0.088],
    [radius * 0.98, 0.115], [radius * 0.88, 0.145], [radius * 0.78, height * 0.74],
    [radius * 0.82, height * 0.88], [radius * 0.70, height], [0.0, height]
  ]);
  add(base, mat);
  // Burnished metallic plinth rim for crisp dark/light square separation at every board size
  add(getCached(`plinth-rim2-${radius}`, () => new THREE.TorusGeometry(radius * 0.98, 0.019, 8, 20)), accent, [0, 0.056, 0], [Math.PI / 2, 0, 0]);
  if (collarY !== null) {
    add(getCached(`ring2-${radius}`, () => new THREE.TorusGeometry(radius * 0.64, 0.024, 8, 20)), accent, [0, collarY, 0], [Math.PI / 2, 0, 0]);
  }
}

function addHorseHead(add, mat, sec, accent, { y = 0.44, scale = 1.0, sweep = 0, armored = false } = {}) {
  // Sculpted tournament Staunton equine silhouette with arched crest, jaw taper, and pointed ear
  const head = extrudeShape("horse-head-v2", s => {
    s.moveTo(-0.19, 0);
    s.quadraticCurveTo(-0.26, 0.18, -0.23, 0.40);
    s.quadraticCurveTo(-0.20, 0.60, -0.04, 0.73);
    s.lineTo(0.03, 0.86);   // alert ear tip
    s.lineTo(0.11, 0.71);
    s.quadraticCurveTo(0.22, 0.62, 0.32, 0.49); // brow & bridge
    s.lineTo(0.30, 0.38);   // muzzle
    s.lineTo(0.22, 0.35);   // chin tuck
    s.lineTo(0.11, 0.41);   // jaw throatlatch
    s.quadraticCurveTo(0.14, 0.22, 0.20, 0);
    s.closePath();
    return s;
  }, 0.17, 0.028);
  add(head, mat, [0, y, 0], [0, 0, sweep], scale);
  // Sculpted flowing mane ridge along the back of the neck
  const mane = extrudeShape("horse-mane-v2", s => {
    s.moveTo(-0.19, 0.06);
    s.quadraticCurveTo(-0.33, 0.36, -0.11, 0.71);
    s.lineTo(-0.04, 0.67);
    s.quadraticCurveTo(-0.20, 0.37, -0.11, 0.08);
    s.closePath();
    return s;
  }, 0.08, 0.016);
  add(mane, sec, [0, y, 0], [0, 0, sweep], scale);
  // Sculpted bridle / cheek strap accent for unmistakable VR silhouette readability
  add(getCached("horse-bridle", () => new THREE.TorusGeometry(0.115, 0.018, 8, 16)), accent, [0.16 * scale, y + 0.47 * scale, 0], [0, Math.PI / 2, 0.45 + sweep], scale);
  if (armored) {
    add(getCached("horse-brow-plate", () => new THREE.BoxGeometry(0.16, 0.055, 0.15)), accent, [0.19 * scale, y + 0.56 * scale, 0], [0, 0, -0.68 + sweep], scale);
  }
}

/**
 * Builds a bespoke, unit-scale 3D chess sculpture sitting at y = 0 on a 1x1 square.
 * Every single one of the 26 built-in pieces has its own dedicated 3D sculpture
 * with zero filler lettered pawns.
 */
function buildPieceGeometryInto(type, side, definition, add, mat, sec, accent) {
  let isBespoke = true;
  let usesLetterBadge = false;
  let usesCustomRelic = false;

  switch (type) {
    // --- 6 ORTHODOX STAUNTON PIECES ---
    case "pawn": {
      addStauntonBase(add, mat, accent, { radius: 0.34, height: 0.21 });
      add(lathe("pawn-shaft-v2", [
        [0.25, 0.19], [0.21, 0.30], [0.14, 0.54], [0.21, 0.60],
        [0.18, 0.64], [0.12, 0.67], [0.14, 0.74], [0.0, 0.74]
      ]));
      add(getCached("pawn-collar-v2", () => new THREE.TorusGeometry(0.165, 0.020, 8, 18)), accent, [0, 0.60, 0], [Math.PI / 2, 0, 0]);
      add(getCached("pawn-orb-v2", () => new THREE.SphereGeometry(0.172, 20, 16)), mat, [0, 0.87, 0]);
      break;
    }
    case "rook": {
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.24 });
      add(lathe("rook-tower-v2", [
        [0.27, 0.22], [0.23, 0.52], [0.21, 0.70], [0.30, 0.77],
        [0.30, 0.94], [0.21, 0.94], [0.21, 0.83], [0.0, 0.83]
      ]));
      const merlon = getCached("rook-merlon-v2", () => new THREE.BoxGeometry(0.125, 0.155, 0.105));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        add(merlon, mat, [Math.cos(a) * 0.24, 1.00, Math.sin(a) * 0.24], [0, -a, 0]);
      }
      add(getCached("rook-band-v2", () => new THREE.TorusGeometry(0.245, 0.024, 8, 20)), accent, [0, 0.74, 0], [Math.PI / 2, 0, 0]);
      add(getCached("rook-waist", () => new THREE.TorusGeometry(0.235, 0.018, 8, 20)), sec, [0, 0.44, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case "knight": {
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.25, collarY: 0.26 });
      add(lathe("knight-ped-v2", [[0.27, 0.23], [0.23, 0.42], [0.20, 0.50], [0.0, 0.50]]));
      addHorseHead(add, mat, sec, accent, { y: 0.44, scale: 1.0 });
      break;
    }
    case "bishop": {
      addStauntonBase(add, mat, accent, { radius: 0.36, height: 0.24 });
      add(lathe("bishop-body-v2", [
        [0.26, 0.22], [0.19, 0.52], [0.16, 0.68], [0.25, 0.74],
        [0.16, 0.80], [0.24, 0.98], [0.16, 1.18], [0.0, 1.28]
      ]));
      add(getCached("bishop-slash-v2", () => new THREE.BoxGeometry(0.26, 0.036, 0.19)), accent, [0.04, 1.02, 0], [0, 0, 0.60]);
      add(getCached("bishop-finial-v2", () => new THREE.SphereGeometry(0.072, 16, 14)), accent, [0, 1.32, 0]);
      add(getCached("bishop-ring-v2", () => new THREE.TorusGeometry(0.205, 0.025, 8, 20)), accent, [0, 0.74, 0], [Math.PI / 2, 0, 0]);
      add(getCached("bishop-ring-lo", () => new THREE.TorusGeometry(0.18, 0.018, 8, 20)), sec, [0, 0.64, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case "queen": {
      addStauntonBase(add, mat, accent, { radius: 0.38, height: 0.25, collarY: 0.26 });
      add(lathe("queen-body-v2", [
        [0.28, 0.23], [0.20, 0.58], [0.17, 0.84], [0.27, 0.92],
        [0.18, 1.00], [0.29, 1.22], [0.21, 1.24], [0.0, 1.18]
      ]));
      const spike = getCached("queen-spike-v2", () => new THREE.ConeGeometry(0.046, 0.19, 8));
      const pearl = getCached("queen-pearl", () => new THREE.SphereGeometry(0.032, 10, 8));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x = Math.cos(a) * 0.23, z = Math.sin(a) * 0.23;
        add(spike, accent, [x, 1.28, z]);
        add(pearl, mat, [x, 1.38, z]);
      }
      add(getCached("queen-ring-v2", () => new THREE.TorusGeometry(0.24, 0.024, 8, 22)), accent, [0, 0.92, 0], [Math.PI / 2, 0, 0]);
      add(getCached("queen-orb-v2", () => new THREE.SphereGeometry(0.092, 16, 14)), accent, [0, 1.36, 0]);
      break;
    }
    case "king": {
      addStauntonBase(add, mat, accent, { radius: 0.39, height: 0.26, collarY: 0.27 });
      add(lathe("king-body-v2", [
        [0.29, 0.24], [0.22, 0.62], [0.19, 0.92], [0.29, 1.00],
        [0.21, 1.08], [0.30, 1.28], [0.21, 1.36], [0.0, 1.37]
      ]));
      add(getCached("king-ring-v2", () => new THREE.TorusGeometry(0.26, 0.028, 8, 22)), accent, [0, 1.00, 0], [Math.PI / 2, 0, 0]);
      add(getCached("king-crown-band", () => new THREE.TorusGeometry(0.28, 0.022, 8, 22)), accent, [0, 1.26, 0], [Math.PI / 2, 0, 0]);
      add(getCached("king-cross-v2", () => new THREE.BoxGeometry(0.078, 0.32, 0.078)), accent, [0, 1.52, 0]);
      add(getCached("king-cross-h2", () => new THREE.BoxGeometry(0.25, 0.072, 0.078)), accent, [0, 1.56, 0]);
      break;
    }

    // --- 20 BESPOKE FAIRY PIECES ---
    case "megaKnight": {
      // Mega Knight (2x2 Titan War-Steed): tiered fortress plinth, heavy pauldrons,
      // colossal barded war-charger head, curved war-horn, and twin flank shield gems
      add(getCached("mk-felt-v2", () => new THREE.BoxGeometry(0.86, 0.024, 0.86)), PIECE_MATERIALS.felt, [0, 0.012, 0]);
      add(getCached("mk-plinth-base-v2", () => new THREE.BoxGeometry(0.84, 0.14, 0.84)), mat, [0, 0.092, 0]);
      add(getCached("mk-plinth-step", () => new THREE.BoxGeometry(0.74, 0.08, 0.74)), sec, [0, 0.19, 0]);
      add(getCached("mk-plinth-trim-v2", () => new THREE.BoxGeometry(0.88, 0.045, 0.88)), accent, [0, 0.16, 0]);
      add(lathe("mk-pedestal-v2", [[0.38, 0.22], [0.34, 0.38], [0.30, 0.58], [0.34, 0.64], [0.0, 0.64]], 16), mat);
      add(getCached("mk-pauldron-v2", () => new THREE.BoxGeometry(0.34, 0.24, 0.60)), sec, [0.0, 0.56, 0]);
      add(getCached("mk-collar-v2", () => new THREE.TorusGeometry(0.32, 0.040, 10, 22)), accent, [0, 0.62, 0], [Math.PI / 2, 0, 0]);
      addHorseHead(add, mat, sec, accent, { y: 0.54, scale: 1.24, sweep: -0.05, armored: true });
      add(getCached("mk-chamfron-v2", () => new THREE.ConeGeometry(0.075, 0.44, 10)), accent, [0.20, 1.34, 0], [0, 0, -0.46]);
      add(getCached("mk-crest-v2", () => new THREE.BoxGeometry(0.10, 0.32, 0.18)), accent, [-0.14, 1.28, 0], [0, 0, 0.32]);
      add(getCached("mk-gem-v2", () => new THREE.OctahedronGeometry(0.09, 0)), accent, [0.04, 0.56, 0.33]);
      add(getCached("mk-gem-v2", () => new THREE.OctahedronGeometry(0.09, 0)), accent, [0.04, 0.56, -0.33]);
      break;
    }
    case "vanguard": {
      // Vanguard: forward-storming spearhead warden with angled chevron prow shield (forward 7x8),
      // twin swept lateral halberd fins (unlimited sideways slide), and armored lance finial
      addStauntonBase(add, mat, accent, { radius: 0.39, height: 0.26, collarY: 0.27 });
      add(lathe("vg-column-v2", [
        [0.28, 0.24], [0.22, 0.56], [0.29, 0.68], [0.21, 0.80], [0.26, 1.04], [0.15, 1.20], [0.0, 1.26]
      ], 12), mat);
      const prow = extrudeShape("vg-prow-v2", s => {
        s.moveTo(0.0, 0.0);
        s.lineTo(0.26, 0.14);
        s.lineTo(0.30, 0.54);
        s.lineTo(0.15, 0.76);
        s.lineTo(0.0, 0.64);
        s.closePath();
        return s;
      }, 0.28, 0.024);
      add(prow, sec, [0.06, 0.34, 0]);
      add(getCached("vg-ridge-v2", () => new THREE.BoxGeometry(0.10, 0.70, 0.075)), accent, [0.30, 0.72, 0], [0, 0, -0.08]);
      const fin = extrudeShape("vg-fin-v2", s => {
        s.moveTo(-0.08, 0.0);
        s.lineTo(0.13, 0.06);
        s.lineTo(0.09, 0.36);
        s.lineTo(-0.11, 0.26);
        s.closePath();
        return s;
      }, 0.058, 0.014);
      add(fin, accent, [0.0, 0.72, 0.25], [0.22, 0, 0]);
      add(fin, accent, [0.0, 0.72, -0.25], [-0.22, 0, 0]);
      add(getCached("vg-collar", () => new THREE.TorusGeometry(0.24, 0.024, 8, 20)), accent, [0, 1.04, 0], [Math.PI / 2, 0, 0]);
      add(getCached("vg-lance-v2", () => new THREE.ConeGeometry(0.105, 0.42, 4)), accent, [0.06, 1.42, 0], [0, Math.PI / 4, -0.14]);
      break;
    }
    case "camel": {
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.24, collarY: 0.25 });
      const camelBody = extrudeShape("camel-silhouette-v2", s => {
        s.moveTo(-0.24, 0);
        s.lineTo(-0.27, 0.24);
        s.quadraticCurveTo(-0.18, 0.52, -0.04, 0.52);
        s.quadraticCurveTo(0.05, 0.52, 0.08, 0.36);
        s.quadraticCurveTo(0.12, 0.60, 0.14, 0.86);
        s.lineTo(0.34, 0.88);
        s.lineTo(0.32, 0.75);
        s.lineTo(0.20, 0.73);
        s.quadraticCurveTo(0.21, 0.42, 0.17, 0);
        s.closePath();
        return s;
      }, 0.17, 0.028);
      add(camelBody, mat, [0, 0.23, 0]);
      add(getCached("camel-saddle-v2", () => new THREE.BoxGeometry(0.22, 0.08, 0.22)), accent, [-0.11, 0.71, 0], [0, 0, 0.12]);
      add(getCached("camel-blanket", () => new THREE.BoxGeometry(0.24, 0.16, 0.21)), sec, [-0.10, 0.58, 0]);
      break;
    }
    case "marshal": {
      addStauntonBase(add, mat, accent, { radius: 0.38, height: 0.25, collarY: 0.26 });
      add(lathe("marshal-tower-v2", [
        [0.28, 0.23], [0.23, 0.68], [0.31, 0.75], [0.31, 0.90], [0.22, 0.90], [0.0, 0.90]
      ]));
      const merlon = getCached("marshal-merlon-v2", () => new THREE.BoxGeometry(0.11, 0.12, 0.10));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        add(merlon, accent, [Math.cos(a) * 0.25, 0.94, Math.sin(a) * 0.25], [0, -a, 0]);
      }
      addHorseHead(add, mat, sec, accent, { y: 0.85, scale: 0.78, armored: true });
      break;
    }
    case "archbishop": {
      addStauntonBase(add, mat, accent, { radius: 0.38, height: 0.25, collarY: 0.26 });
      add(lathe("arch-mitre-v2", [
        [0.27, 0.23], [0.18, 0.68], [0.27, 0.76], [0.18, 0.84], [0.24, 0.94], [0.0, 0.94]
      ]));
      add(getCached("arch-ring1-v2", () => new THREE.TorusGeometry(0.25, 0.026, 8, 22)), accent, [0, 0.76, 0], [Math.PI / 2, 0, 0]);
      addHorseHead(add, mat, sec, accent, { y: 0.88, scale: 0.74 });
      add(getCached("arch-mitre-cap-v2", () => new THREE.ConeGeometry(0.09, 0.24, 14)), accent, [-0.02, 1.48, 0]);
      break;
    }
    case "amazon": {
      addStauntonBase(add, mat, accent, { radius: 0.39, height: 0.26, collarY: 0.27 });
      add(lathe("amazon-body-v2", [
        [0.29, 0.24], [0.19, 0.84], [0.29, 0.92], [0.19, 1.00], [0.30, 1.20], [0.19, 1.25], [0.0, 1.20]
      ]));
      const wing = extrudeShape("amazon-wing-v2", s => {
        s.moveTo(0, 0); s.lineTo(0.28, 0.30); s.lineTo(0.19, 0.40); s.lineTo(0.0, 0.16); s.closePath(); return s;
      }, 0.055, 0.012);
      add(wing, accent, [0.12, 0.88, 0], [0, 0, 0.1]);
      add(wing, accent, [-0.12, 0.88, 0], [0, Math.PI, 0.1]);
      add(getCached("amazon-star-v2", () => new THREE.OctahedronGeometry(0.14, 0)), accent, [0, 1.42, 0]);
      add(getCached("amazon-crown-v2", () => new THREE.TorusGeometry(0.26, 0.030, 10, 22)), accent, [0, 1.18, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case "maharaja": {
      addStauntonBase(add, mat, accent, { radius: 0.40, height: 0.26, collarY: 0.27 });
      add(lathe("maharaja-body-v2", [
        [0.30, 0.24], [0.21, 0.78], [0.31, 0.88], [0.22, 0.98],
        [0.33, 1.12], [0.29, 1.26], [0.14, 1.38], [0.0, 1.42]
      ]));
      add(getCached("maha-lotus-v2", () => new THREE.TorusGeometry(0.29, 0.036, 10, 22)), accent, [0, 0.90, 0], [Math.PI / 2, 0, 0]);
      add(getCached("maha-spire-v2", () => new THREE.ConeGeometry(0.065, 0.26, 14)), accent, [0, 1.54, 0]);
      add(getCached("maha-jewel-v2", () => new THREE.SphereGeometry(0.082, 16, 14)), accent, [0, 1.41, 0]);
      break;
    }
    case "twin": {
      addStauntonBase(add, mat, accent, { radius: 0.41, height: 0.26, collarY: 0.27 });
      add(lathe("twin-body-v2", [
        [0.31, 0.24], [0.22, 0.70], [0.33, 0.82], [0.22, 0.92],
        [0.32, 1.08], [0.21, 1.18], [0.27, 1.34], [0.12, 1.46], [0.0, 1.50]
      ]));
      add(getCached("twin-r1-v2", () => new THREE.TorusGeometry(0.31, 0.034, 10, 22)), accent, [0, 0.82, 0], [Math.PI / 2, 0, 0]);
      add(getCached("twin-r2-v2", () => new THREE.TorusGeometry(0.27, 0.030, 10, 22)), accent, [0, 1.14, 0], [Math.PI / 2, 0, 0]);
      const miniSpire = getCached("twin-mini-v2", () => new THREE.ConeGeometry(0.042, 0.18, 10));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        add(miniSpire, accent, [Math.cos(a) * 0.25, 1.26, Math.sin(a) * 0.25]);
      }
      add(getCached("twin-apex-v2", () => new THREE.OctahedronGeometry(0.12, 0)), accent, [0, 1.60, 0]);
      break;
    }
    case "wazir": {
      addStauntonBase(add, mat, accent, { radius: 0.36, height: 0.23, collarY: 0.24 });
      add(lathe("wazir-shaft-v2", [[0.25, 0.21], [0.19, 0.64], [0.25, 0.70], [0.16, 0.74], [0.0, 0.74]], 10));
      add(getCached("wazir-bar-x2", () => new THREE.BoxGeometry(0.48, 0.145, 0.145)), mat, [0, 0.86, 0]);
      add(getCached("wazir-bar-z2", () => new THREE.BoxGeometry(0.145, 0.145, 0.48)), mat, [0, 0.86, 0]);
      add(getCached("wazir-cap-v2", () => new THREE.OctahedronGeometry(0.13, 0)), accent, [0, 1.00, 0]);
      break;
    }
    case "ferz": {
      addStauntonBase(add, mat, accent, { radius: 0.35, height: 0.23, collarY: 0.24 });
      add(lathe("ferz-shaft-v2", [[0.25, 0.21], [0.16, 0.66], [0.23, 0.72], [0.14, 0.78], [0.0, 0.78]]));
      add(getCached("ferz-diamond-v2", () => new THREE.OctahedronGeometry(0.25, 0)), mat, [0, 0.98, 0], [0, Math.PI / 4, 0]);
      add(getCached("ferz-collar-v2", () => new THREE.TorusGeometry(0.19, 0.028, 8, 4)), accent, [0, 0.72, 0], [Math.PI / 2, 0, Math.PI / 4]);
      break;
    }
    case "dabbaba": {
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.22 });
      add(getCached("dab-hull-v2", () => new THREE.BoxGeometry(0.45, 0.50, 0.45)), mat, [0, 0.47, 0]);
      add(getCached("dab-roof-v2", () => new THREE.ConeGeometry(0.37, 0.28, 4)), sec, [0, 0.86, 0], [0, Math.PI / 4, 0]);
      add(getCached("dab-ram-v2", () => new THREE.CylinderGeometry(0.048, 0.048, 0.58, 12)), accent, [0, 0.45, 0], [0, 0, Math.PI / 2]);
      add(getCached("dab-ram-v2", () => new THREE.CylinderGeometry(0.048, 0.048, 0.58, 12)), accent, [0, 0.45, 0], [Math.PI / 2, 0, 0]);
      add(getCached("dab-finial", () => new THREE.SphereGeometry(0.06, 12, 10)), accent, [0, 1.02, 0]);
      break;
    }
    case "alfil": {
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.23, collarY: 0.24 });
      add(lathe("alfil-ped-v2", [[0.27, 0.21], [0.22, 0.56], [0.0, 0.56]]));
      add(getCached("alfil-head-v2", () => new THREE.SphereGeometry(0.23, 20, 16)), mat, [0.02, 0.76, 0]);
      add(getCached("alfil-ear-v2", () => new THREE.CylinderGeometry(0.17, 0.15, 0.048, 16)), sec, [-0.04, 0.78, 0.22], [Math.PI / 2, 0.25, 0]);
      add(getCached("alfil-ear-v2", () => new THREE.CylinderGeometry(0.17, 0.15, 0.048, 16)), sec, [-0.04, 0.78, -0.22], [Math.PI / 2, -0.25, 0]);
      add(getCached("alfil-trunk-v2", () => new THREE.CylinderGeometry(0.058, 0.088, 0.36, 12)), mat, [0.23, 0.65, 0], [0, 0, 0.52]);
      const tusk = getCached("alfil-tusk-v2", () => new THREE.ConeGeometry(0.038, 0.28, 10));
      add(tusk, accent, [0.23, 0.69, 0.11], [0.2, 0, -1.15]);
      add(tusk, accent, [0.23, 0.69, -0.11], [-0.2, 0, -1.15]);
      break;
    }
    case "zebra": {
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.23 });
      add(lathe("zebra-ped-v2", [[0.26, 0.21], [0.21, 0.50], [0.0, 0.50]]));
      add(getCached("zebra-s1-v2", () => new THREE.CylinderGeometry(0.25, 0.26, 0.058, 20)), accent, [0, 0.29, 0]);
      add(getCached("zebra-s2-v2", () => new THREE.CylinderGeometry(0.22, 0.23, 0.058, 20)), accent, [0, 0.41, 0]);
      addHorseHead(add, mat, accent, accent, { y: 0.46, scale: 0.98, sweep: -0.06 });
      break;
    }
    case "commoner": {
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.24, collarY: 0.25 });
      add(lathe("commoner-body-v2", [
        [0.27, 0.22], [0.19, 0.80], [0.27, 0.88], [0.19, 0.96], [0.26, 1.10], [0.16, 1.18], [0.0, 1.20]
      ]));
      add(getCached("commoner-laurel-v2", () => new THREE.TorusGeometry(0.24, 0.034, 10, 22)), accent, [0, 0.98, 0], [Math.PI / 2, 0, 0]);
      add(getCached("commoner-cap-v2", () => new THREE.SphereGeometry(0.12, 16, 12)), sec, [0, 1.21, 0]);
      break;
    }
    case "nightrider": {
      addStauntonBase(add, mat, accent, { radius: 0.38, height: 0.25 });
      add(lathe("nr-ped-v2", [[0.28, 0.23], [0.20, 0.56], [0.0, 0.56]]));
      add(getCached("nr-ring1-v2", () => new THREE.TorusGeometry(0.25, 0.026, 8, 20)), accent, [0, 0.37, 0], [Math.PI / 2, 0.18, 0]);
      add(getCached("nr-ring2-v2", () => new THREE.TorusGeometry(0.23, 0.024, 8, 20)), accent, [0, 0.49, 0], [Math.PI / 2, -0.18, 0]);
      addHorseHead(add, mat, sec, accent, { y: 0.49, scale: 1.04, sweep: -0.16, armored: true });
      add(getCached("nr-plume-v2", () => new THREE.ConeGeometry(0.068, 0.36, 10)), accent, [-0.15, 1.12, 0], [0, 0, 0.72]);
      break;
    }
    case "grasshopper": {
      addStauntonBase(add, mat, accent, { radius: 0.36, height: 0.23, collarY: 0.24 });
      add(lathe("gh-stem-v2", [[0.25, 0.21], [0.16, 0.48], [0.0, 0.48]]));
      add(getCached("gh-body-v2", () => new THREE.CapsuleGeometry(0.115, 0.34, 8, 16)), mat, [0.04, 0.70, 0], [0, 0, -0.68]);
      const leg = getCached("gh-leg-v2", () => new THREE.BoxGeometry(0.065, 0.36, 0.058));
      add(leg, accent, [-0.10, 0.80, 0.13], [0, 0, -0.42]);
      add(leg, accent, [-0.10, 0.80, -0.13], [0, 0, -0.42]);
      add(leg, sec, [-0.16, 0.57, 0.13], [0, 0, 0.48]);
      add(leg, sec, [-0.16, 0.57, -0.13], [0, 0, 0.48]);
      const ant = getCached("gh-ant-v2", () => new THREE.CylinderGeometry(0.016, 0.022, 0.30, 8));
      add(ant, accent, [0.23, 0.96, 0.06], [0.25, 0, -0.6]);
      add(ant, accent, [0.23, 0.96, -0.06], [-0.25, 0, -0.6]);
      break;
    }
    case "wizard": {
      addStauntonBase(add, mat, accent, { radius: 0.36, height: 0.23, collarY: 0.24 });
      add(lathe("wiz-robe-v2", [[0.26, 0.21], [0.18, 0.70], [0.36, 0.74], [0.22, 0.80], [0.0, 0.80]]));
      add(getCached("wiz-hat-v2", () => new THREE.ConeGeometry(0.22, 0.66, 20)), mat, [-0.03, 1.11, 0], [0, 0, 0.14]);
      add(getCached("wiz-band-v2", () => new THREE.TorusGeometry(0.22, 0.030, 8, 22)), accent, [0, 0.79, 0], [Math.PI / 2, 0, 0]);
      add(getCached("wiz-star-v2", () => new THREE.OctahedronGeometry(0.082, 0)), accent, [-0.08, 1.44, 0]);
      break;
    }
    case "champion": {
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.23, collarY: 0.24 });
      add(lathe("champ-torso-v2", [[0.27, 0.21], [0.21, 0.72], [0.25, 0.80], [0.0, 0.80]]));
      add(getCached("champ-helm-v2", () => new THREE.SphereGeometry(0.21, 20, 14)), mat, [0, 0.92, 0]);
      const plume = extrudeShape("champ-plume-v2", s => {
        s.moveTo(-0.23, 0.05); s.quadraticCurveTo(0, 0.34, 0.23, 0.08); s.lineTo(0.17, 0.0); s.quadraticCurveTo(0, 0.19, -0.17, -0.02); s.closePath(); return s;
      }, 0.058, 0.014);
      add(plume, accent, [0, 1.00, 0]);
      add(getCached("champ-shield-v2", () => new THREE.BoxGeometry(0.065, 0.34, 0.25)), accent, [0.22, 0.58, 0]);
      break;
    }
    case "buffalo": {
      addStauntonBase(add, mat, accent, { radius: 0.39, height: 0.25, collarY: 0.26 });
      add(lathe("buf-ped-v2", [[0.29, 0.23], [0.25, 0.60], [0.0, 0.60]]));
      add(getCached("buf-shoulders-v2", () => new THREE.SphereGeometry(0.25, 20, 14)), mat, [-0.03, 0.72, 0], [0, 0, 0], [1.12, 0.96, 1.06]);
      add(getCached("buf-head-v2", () => new THREE.BoxGeometry(0.29, 0.27, 0.25)), sec, [0.15, 0.74, 0], [0, 0, -0.18]);
      const horn = getCached("buf-horn-v2", () => new THREE.ConeGeometry(0.054, 0.36, 12));
      add(horn, accent, [0.15, 0.92, 0.23], [0.85, 0, -0.25]);
      add(horn, accent, [0.15, 0.92, -0.23], [-0.85, 0, -0.25]);
      break;
    }
    case "rose": {
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.23, collarY: 0.24 });
      add(lathe("rose-stem-v2", [[0.26, 0.21], [0.15, 0.70], [0.23, 0.80], [0.0, 0.80]]));
      const outerPetal = getCached("rose-petal-o2", () => new THREE.SphereGeometry(0.12, 14, 10));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add(outerPetal, mat, [Math.cos(a) * 0.175, 0.96, Math.sin(a) * 0.175], [0, -a, 0], [1.0, 1.25, 0.66]);
      }
      const innerPetal = getCached("rose-petal-i2", () => new THREE.SphereGeometry(0.09, 14, 10));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.3;
        add(innerPetal, accent, [Math.cos(a) * 0.095, 1.08, Math.sin(a) * 0.095], [0, -a, 0], [1.0, 1.2, 0.7]);
      }
      add(getCached("rose-core-v2", () => new THREE.SphereGeometry(0.07, 14, 10)), accent, [0, 1.15, 0]);
      break;
    }

    // --- INTENTIONAL ARTISAN SCULPTURE FOR USER-DEFINED CUSTOM PIECES ---
    default: {
      isBespoke = false;
      usesCustomRelic = true;
      usesLetterBadge = true;
      const rules = definition?.rules || [];
      const hasSlide = rules.some(r => r.type === "slide");
      const hasLeap = rules.some(r => r.type === "leap");
      const hasHop = rules.some(r => r.type === "hop");
      const tier = Math.min(1.28, 0.92 + ((definition?.value || 300) / 1500) * 0.36);

      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.24 });
      add(lathe("custom-obelisk-v2", [
        [0.27, 0.22], [0.21, 0.62], [0.25, 0.70], [0.19, 0.98], [0.10, 1.12], [0.0, 1.16]
      ], 8), mat, [0, 0, 0], [0, 0, 0], [1, tier, 1]);

      if (hasSlide) {
        add(getCached("cust-blade", () => new THREE.ConeGeometry(0.06, 0.34, 4)), accent, [0, 1.18 * tier, 0]);
      }
      if (hasLeap) {
        add(getCached("cust-wing", () => new THREE.BoxGeometry(0.06, 0.24, 0.10)), accent, [0, 0.92 * tier, 0.22], [0.45, 0, 0]);
        add(getCached("cust-wing", () => new THREE.BoxGeometry(0.06, 0.24, 0.10)), accent, [0, 0.92 * tier, -0.22], [-0.45, 0, 0]);
      }
      if (hasHop) {
        add(getCached("cust-halo", () => new THREE.TorusGeometry(0.20, 0.025, 8, 20)), accent, [0, 1.14 * tier, 0], [Math.PI / 2, 0, 0]);
      }
      const markKey = `${definition?.mark || type.slice(0, 2)}/${side}`;
      let discMat = sigilMaterialCache.get(markKey);
      if (!discMat) {
        const tex = getCustomSigilTexture(definition?.mark || type.slice(0, 2), side);
        discMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.30, metalness: 0.14 });
        sigilMaterialCache.set(markKey, discMat);
      }
      const disc = getCached("cust-sigil", () => new THREE.CylinderGeometry(0.15, 0.15, 0.032, 16));
      add(disc, discMat, [0.18, 0.72 * tier, 0], [0, 0, -Math.PI / 2]);
      add(disc, discMat, [-0.18, 0.72 * tier, 0], [0, 0, Math.PI / 2]);
      break;
    }
  }
  return { isBespoke, usesLetterBadge, usesCustomRelic };
}

export function isBuiltinPieceType(type) {
  return BUILTIN_SET.has(type);
}

export function getPieceMaterialMap(side) {
  return side === "white"
    ? { [SLOT_PRIMARY]: PIECE_MATERIALS.white, [SLOT_SECONDARY]: PIECE_MATERIALS.whiteSecondary, [SLOT_ACCENT]: PIECE_MATERIALS.whiteAccent, [SLOT_FELT]: PIECE_MATERIALS.felt }
    : { [SLOT_PRIMARY]: PIECE_MATERIALS.black, [SLOT_SECONDARY]: PIECE_MATERIALS.blackSecondary, [SLOT_ACCENT]: PIECE_MATERIALS.blackAccent, [SLOT_FELT]: PIECE_MATERIALS.felt };
}

export function getBuiltinPieceTemplate(type) {
  if (mergedTemplateCache.has(type)) return mergedTemplateCache.get(type);
  const buckets = new Map();
  const add = makeSlotCollector(buckets, SLOT_PRIMARY);
  const meta = buildPieceGeometryInto(type, "white", { mark: "?", name: type, value: 300, rules: [] }, add, SLOT_PRIMARY, SLOT_SECONDARY, SLOT_ACCENT);
  const slots = [];
  for (const [slot, geoms] of buckets.entries()) {
    const merged = mergeGeometries(geoms, false);
    for (const g of geoms) g.dispose();
    slots.push({ slot, geom: merged });
  }
  const template = { slots, meta };
  mergedTemplateCache.set(type, template);
  return template;
}

/**
 * Builds a bespoke, unit-scale 3D chess sculpture sitting at y = 0 on a 1x1 square.
 * Built-in pieces reuse cached per-material merged BufferGeometries (2-4 draw calls per piece).
 */
export function createPieceMesh(type, side, definition = { mark: "?", name: type, value: 300, rules: [] }) {
  const group = new THREE.Group();
  group.name = `piece-${side}-${type}`;
  const matMap = getPieceMaterialMap(side);

  let meta;
  if (BUILTIN_SET.has(type)) {
    const tpl = getBuiltinPieceTemplate(type);
    meta = tpl.meta;
    for (const { slot, geom } of tpl.slots) {
      const m = new THREE.Mesh(geom, matMap[slot]);
      m.castShadow = slot !== SLOT_FELT;
      m.receiveShadow = false;
      group.add(m);
    }
  } else {
    const add = makeAdder(group, matMap[SLOT_PRIMARY]);
    meta = buildPieceGeometryInto(type, side, definition, add, matMap[SLOT_PRIMARY], matMap[SLOT_SECONDARY], matMap[SLOT_ACCENT]);
  }

  // Orient +X sculpted prows/muzzles/lances to face opponent along Z (White -> -Z, Black -> +Z)
  group.rotation.y = side === "white" ? Math.PI / 2 : -Math.PI / 2;
  group.userData = {
    pieceType: type,
    pieceSide: side,
    sculptureId: meta.isBespoke ? type : "custom-relic",
    isBespoke: meta.isBespoke,
    usesLetterBadge: meta.usesLetterBadge,
    usesCustomRelic: meta.usesCustomRelic
  };
  return group;
}
