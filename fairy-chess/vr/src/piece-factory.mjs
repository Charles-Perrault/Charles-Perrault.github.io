import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Coherent high-legibility luxury chess set materials:
// warm bright ivory with antique bronze-gold accents vs. cool slate-ebony with luminous champagne-gold accents.
export const PIECE_MATERIALS = {
  white: new THREE.MeshStandardMaterial({
    color: 0xfbf3e0,
    emissive: 0x16120a,
    roughness: 0.30,
    metalness: 0.04
  }),
  whiteSecondary: new THREE.MeshStandardMaterial({
    color: 0xe8d5ae,
    emissive: 0x0e0b06,
    roughness: 0.36,
    metalness: 0.08
  }),
  whiteAccent: new THREE.MeshStandardMaterial({
    color: 0xb3822e,
    emissive: 0x181004,
    roughness: 0.28,
    metalness: 0.58
  }),
  black: new THREE.MeshStandardMaterial({
    color: 0x2f3a48,
    emissive: 0x0d141f,
    roughness: 0.26,
    metalness: 0.30
  }),
  blackSecondary: new THREE.MeshStandardMaterial({
    color: 0x48586d,
    emissive: 0x111a28,
    roughness: 0.32,
    metalness: 0.32
  }),
  blackAccent: new THREE.MeshStandardMaterial({
    color: 0xf2cf7c,
    emissive: 0x261c07,
    roughness: 0.22,
    metalness: 0.65
  }),
  felt: new THREE.MeshStandardMaterial({
    color: 0x194734,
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

function lathe(key, pairs, segments = 14) {
  const seg = Math.min(segments, 16);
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
      bevelSegments: 1,
      curveSegments: 8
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

function addStauntonBase(add, mat, accent, { radius = 0.37, height = 0.24, collarY = null } = {}) {
  add(getCached("felt", () => new THREE.CylinderGeometry(0.36, 0.37, 0.024, 14)), PIECE_MATERIALS.felt, [0, 0.012, 0]);
  const base = lathe(`base-${radius}-${height}`, [
    [radius, 0.02], [radius, 0.09], [radius * 0.92, 0.13],
    [radius * 0.78, height * 0.72], [radius * 0.70, height], [0.0, height]
  ]);
  add(base, mat);
  // High-contrast metallic plinth rim for crisp dark/light square separation even at 24x24
  add(getCached(`plinth-rim-${radius}`, () => new THREE.TorusGeometry(radius * 0.985, 0.018, 6, 14)), accent, [0, 0.048, 0], [Math.PI / 2, 0, 0]);
  if (collarY !== null) {
    add(getCached(`ring-${radius}`, () => new THREE.TorusGeometry(radius * 0.62, 0.024, 7, 16)), accent, [0, collarY, 0], [Math.PI / 2, 0, 0]);
  }
}

function addHorseHead(add, mat, sec, accent, { y = 0.44, scale = 1.0, sweep = 0 } = {}) {
  const head = extrudeShape("horse-head", s => {
    s.moveTo(-0.18, 0);
    s.lineTo(-0.23, 0.22);
    s.quadraticCurveTo(-0.22, 0.50, -0.04, 0.66);
    s.lineTo(0.03, 0.78);
    s.lineTo(0.10, 0.63);
    s.lineTo(0.28, 0.46);
    s.lineTo(0.24, 0.33);
    s.lineTo(0.10, 0.35);
    s.quadraticCurveTo(0.13, 0.17, 0.18, 0);
    s.closePath();
    return s;
  }, 0.17, 0.026);
  add(head, mat, [0, y, 0], [0, 0, sweep], scale);
  // Sculpted mane crest along the back of the neck
  const mane = extrudeShape("horse-mane", s => {
    s.moveTo(-0.19, 0.08);
    s.quadraticCurveTo(-0.30, 0.34, -0.11, 0.64);
    s.lineTo(-0.04, 0.60);
    s.quadraticCurveTo(-0.19, 0.34, -0.12, 0.08);
    s.closePath();
    return s;
  }, 0.07, 0.015);
  add(mane, sec, [0, y, 0], [0, 0, sweep], scale);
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
    // --- 6 ORTHODOX PIECES ---
    case "pawn": {
      addStauntonBase(add, mat, accent, { radius: 0.34, height: 0.20 });
      add(lathe("pawn-shaft", [
        [0.24, 0.18], [0.19, 0.34], [0.13, 0.56], [0.20, 0.61], [0.13, 0.66], [0.14, 0.74], [0.0, 0.74]
      ]));
      add(getCached("pawn-orb", () => new THREE.SphereGeometry(0.165, 20, 16)), mat, [0, 0.85, 0]);
      break;
    }
    case "rook": {
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.22 });
      add(lathe("rook-tower", [
        [0.26, 0.20], [0.22, 0.70], [0.29, 0.76], [0.29, 0.92], [0.20, 0.92], [0.20, 0.82], [0.0, 0.82]
      ]));
      const merlon = getCached("rook-merlon", () => new THREE.BoxGeometry(0.12, 0.14, 0.10));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        add(merlon, mat, [Math.cos(a) * 0.23, 0.98, Math.sin(a) * 0.23], [0, -a, 0]);
      }
      add(getCached("rook-band", () => new THREE.TorusGeometry(0.24, 0.02, 8, 20)), accent, [0, 0.72, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case "knight": {
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.24 });
      add(lathe("knight-ped", [[0.26, 0.22], [0.22, 0.44], [0.19, 0.50], [0.0, 0.50]]));
      addHorseHead(add, mat, sec, accent, { y: 0.44, scale: 0.98 });
      break;
    }
    case "bishop": {
      addStauntonBase(add, mat, accent, { radius: 0.36, height: 0.22 });
      add(lathe("bishop-body", [
        [0.25, 0.20], [0.17, 0.64], [0.24, 0.70], [0.15, 0.76], [0.22, 0.93], [0.14, 1.12], [0.0, 1.22]
      ]));
      // Mitre diagonal slash accent
      add(getCached("bishop-slash", () => new THREE.BoxGeometry(0.24, 0.032, 0.18)), accent, [0.04, 0.96, 0], [0, 0, 0.62]);
      add(getCached("bishop-finial", () => new THREE.SphereGeometry(0.068, 14, 12)), accent, [0, 1.26, 0]);
      add(getCached("bishop-ring", () => new THREE.TorusGeometry(0.19, 0.024, 8, 20)), accent, [0, 0.70, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case "queen": {
      addStauntonBase(add, mat, accent, { radius: 0.38, height: 0.24 });
      add(lathe("queen-body", [
        [0.27, 0.22], [0.18, 0.80], [0.26, 0.88], [0.18, 0.95], [0.28, 1.18], [0.20, 1.20], [0.0, 1.14]
      ]));
      const spike = getCached("queen-spike", () => new THREE.ConeGeometry(0.044, 0.17, 8));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add(spike, accent, [Math.cos(a) * 0.22, 1.24, Math.sin(a) * 0.22]);
      }
      add(getCached("queen-orb", () => new THREE.SphereGeometry(0.085, 16, 14)), accent, [0, 1.32, 0]);
      break;
    }
    case "king": {
      addStauntonBase(add, mat, accent, { radius: 0.39, height: 0.25 });
      add(lathe("king-body", [
        [0.28, 0.23], [0.20, 0.88], [0.28, 0.96], [0.20, 1.04], [0.28, 1.24], [0.18, 1.30], [0.0, 1.30]
      ]));
      add(getCached("king-ring", () => new THREE.TorusGeometry(0.24, 0.025, 8, 22)), accent, [0, 0.96, 0], [Math.PI / 2, 0, 0]);
      add(getCached("king-cross-v", () => new THREE.BoxGeometry(0.072, 0.30, 0.072)), accent, [0, 1.45, 0]);
      add(getCached("king-cross-h", () => new THREE.BoxGeometry(0.23, 0.068, 0.072)), accent, [0, 1.49, 0]);
      break;
    }

    // --- 20 BESPOKE FAIRY PIECES ---
    case "megaKnight": {
      // Mega Knight (2x2 Titan War-Steed): monumental armored fortress plinth, heavy pauldrons,
      // colossal battle-barded charger head, war-crest horn, and twin gilded HP shield-gems
      add(getCached("mk-felt", () => new THREE.BoxGeometry(0.84, 0.026, 0.84)), PIECE_MATERIALS.felt, [0, 0.013, 0]);
      add(getCached("mk-plinth-base", () => new THREE.BoxGeometry(0.82, 0.14, 0.82)), mat, [0, 0.095, 0]);
      add(getCached("mk-plinth-trim", () => new THREE.BoxGeometry(0.86, 0.045, 0.86)), accent, [0, 0.16, 0]);
      add(lathe("mk-pedestal", [[0.38, 0.16], [0.34, 0.32], [0.30, 0.56], [0.34, 0.62], [0.0, 0.62]], 12), mat);
      // Heavy armored shoulder pauldrons & breastplate
      add(getCached("mk-pauldron", () => new THREE.BoxGeometry(0.32, 0.24, 0.58)), sec, [0.0, 0.54, 0]);
      add(getCached("mk-collar", () => new THREE.TorusGeometry(0.31, 0.038, 10, 20)), accent, [0, 0.60, 0], [Math.PI / 2, 0, 0]);
      // Colossal sculpted charger head + armored brow chamfron
      addHorseHead(add, mat, sec, accent, { y: 0.54, scale: 1.24, sweep: -0.06 });
      add(getCached("mk-chamfron", () => new THREE.ConeGeometry(0.075, 0.42, 8)), accent, [0.18, 1.30, 0], [0, 0, -0.45]);
      // Sweeping twin war-plume crest
      add(getCached("mk-crest", () => new THREE.BoxGeometry(0.10, 0.30, 0.18)), accent, [-0.14, 1.24, 0], [0, 0, 0.32]);
      // Twin armored HP shield medallions on flanks
      add(getCached("mk-gem", () => new THREE.OctahedronGeometry(0.085, 0)), accent, [0.04, 0.54, 0.32]);
      add(getCached("mk-gem", () => new THREE.OctahedronGeometry(0.085, 0)), accent, [0.04, 0.54, -0.32]);
      break;
    }
    case "vanguard": {
      // Vanguard: forward-storming spearhead warden with angled chevron prow shield (forward 7x8),
      // twin swept lateral halberd fins (unlimited sideways slide), and armored spire finial
      addStauntonBase(add, mat, accent, { radius: 0.39, height: 0.25, collarY: 0.26 });
      add(lathe("vg-column", [
        [0.27, 0.23], [0.22, 0.56], [0.28, 0.66], [0.21, 0.78], [0.25, 1.02], [0.14, 1.18], [0.0, 1.24]
      ], 8), mat);
      // Forward-facing angled chevron prow shield (+X faces opponent)
      const prow = extrudeShape("vg-prow", s => {
        s.moveTo(0.0, 0.0);
        s.lineTo(0.24, 0.14);
        s.lineTo(0.28, 0.52);
        s.lineTo(0.14, 0.72);
        s.lineTo(0.0, 0.62);
        s.closePath();
        return s;
      }, 0.26, 0.022);
      add(prow, sec, [0.06, 0.34, 0]);
      // Gilded forward spearhead ridge along prow center
      add(getCached("vg-ridge", () => new THREE.BoxGeometry(0.10, 0.66, 0.07)), accent, [0.29, 0.70, 0], [0, 0, -0.08]);
      // Twin lateral swept halberd fins (+/-Z) signifying unlimited sideways slide
      const fin = extrudeShape("vg-fin", s => {
        s.moveTo(-0.08, 0.0);
        s.lineTo(0.12, 0.06);
        s.lineTo(0.08, 0.34);
        s.lineTo(-0.10, 0.24);
        s.closePath();
        return s;
      }, 0.055, 0.012);
      add(fin, accent, [0.0, 0.70, 0.24], [0.22, 0, 0]);
      add(fin, accent, [0.0, 0.70, -0.24], [-0.22, 0, 0]);
      // Forward-swept lance apex finial
      add(getCached("vg-lance", () => new THREE.ConeGeometry(0.10, 0.38, 4)), accent, [0.05, 1.38, 0], [0, Math.PI / 4, -0.14]);
      break;
    }
    case "camel": {
      // Dromedary silhouette: distinct arched camel hump + long S-curved neck + desert head
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.22 });
      const camelBody = extrudeShape("camel-silhouette", s => {
        s.moveTo(-0.24, 0);
        s.lineTo(-0.26, 0.22);
        s.quadraticCurveTo(-0.18, 0.48, -0.05, 0.48); // proud hump
        s.quadraticCurveTo(0.04, 0.48, 0.07, 0.34);
        s.quadraticCurveTo(0.11, 0.56, 0.14, 0.82);   // elongated S-neck
        s.lineTo(0.32, 0.84);                         // muzzle
        s.lineTo(0.30, 0.72);
        s.lineTo(0.19, 0.70);
        s.quadraticCurveTo(0.20, 0.40, 0.16, 0);
        s.closePath();
        return s;
      }, 0.17, 0.026);
      add(camelBody, mat, [0, 0.22, 0]);
      // Saddle cloth accent over the hump
      add(getCached("camel-saddle", () => new THREE.BoxGeometry(0.20, 0.07, 0.21)), accent, [-0.11, 0.66, 0], [0, 0, 0.12]);
      break;
    }
    case "marshal": {
      // Chancellor (Rook + Knight): crenellated fortress tower topped by a charging knight crest
      addStauntonBase(add, mat, accent, { radius: 0.38, height: 0.24 });
      add(lathe("marshal-tower", [
        [0.27, 0.22], [0.23, 0.68], [0.30, 0.74], [0.30, 0.88], [0.22, 0.88], [0.0, 0.88]
      ]));
      const merlon = getCached("marshal-merlon", () => new THREE.BoxGeometry(0.10, 0.11, 0.09));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        add(merlon, accent, [Math.cos(a) * 0.24, 0.92, Math.sin(a) * 0.24], [0, -a, 0]);
      }
      addHorseHead(add, mat, sec, accent, { y: 0.84, scale: 0.76 });
      break;
    }
    case "archbishop": {
      // Archbishop (Bishop + Knight): tall liturgical mitre pedestal + knight crest + dual rings
      addStauntonBase(add, mat, accent, { radius: 0.38, height: 0.24 });
      add(lathe("arch-mitre", [
        [0.26, 0.22], [0.18, 0.68], [0.26, 0.75], [0.18, 0.82], [0.23, 0.92], [0.0, 0.92]
      ]));
      add(getCached("arch-ring1", () => new THREE.TorusGeometry(0.24, 0.025, 8, 20)), accent, [0, 0.75, 0], [Math.PI / 2, 0, 0]);
      addHorseHead(add, mat, sec, accent, { y: 0.86, scale: 0.72 });
      add(getCached("arch-mitre-cap", () => new THREE.ConeGeometry(0.085, 0.22, 12)), accent, [-0.02, 1.44, 0]);
      break;
    }
    case "amazon": {
      // Amazon (Queen + Knight): regal queen spire with twin swept equestrian wings & star finial
      addStauntonBase(add, mat, accent, { radius: 0.39, height: 0.25 });
      add(lathe("amazon-body", [
        [0.28, 0.23], [0.19, 0.82], [0.28, 0.90], [0.19, 0.98], [0.29, 1.18], [0.18, 1.22], [0.0, 1.18]
      ]));
      const wing = extrudeShape("amazon-wing", s => {
        s.moveTo(0, 0); s.lineTo(0.26, 0.28); s.lineTo(0.18, 0.36); s.lineTo(0.0, 0.14); s.closePath(); return s;
      }, 0.05, 0.01);
      add(wing, accent, [0.12, 0.86, 0], [0, 0, 0.1]);
      add(wing, accent, [-0.12, 0.86, 0], [0, Math.PI, 0.1]);
      add(getCached("amazon-star", () => new THREE.OctahedronGeometry(0.13, 0)), accent, [0, 1.38, 0]);
      add(getCached("amazon-crown", () => new THREE.TorusGeometry(0.25, 0.028, 10, 24)), accent, [0, 1.16, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case "maharaja": {
      // Maharaja (Royal Amazon): onion-domed palace turban crown, lotus collar, and royal spire
      addStauntonBase(add, mat, accent, { radius: 0.40, height: 0.26 });
      add(lathe("maharaja-body", [
        [0.29, 0.24], [0.21, 0.78], [0.30, 0.88], [0.22, 0.96],
        [0.32, 1.10], [0.28, 1.24], [0.14, 1.34], [0.0, 1.38]
      ]));
      add(getCached("maha-lotus", () => new THREE.TorusGeometry(0.28, 0.036, 10, 24)), accent, [0, 0.90, 0], [Math.PI / 2, 0, 0]);
      add(getCached("maha-spire", () => new THREE.ConeGeometry(0.06, 0.24, 12)), accent, [0, 1.50, 0]);
      add(getCached("maha-jewel", () => new THREE.SphereGeometry(0.075, 14, 12)), accent, [0, 1.38, 0]);
      break;
    }
    case "twin": {
      // Grand Maharaja: double-tiered imperial dome, twin gold collars, 4 cardinal finials
      addStauntonBase(add, mat, accent, { radius: 0.41, height: 0.26 });
      add(lathe("twin-body", [
        [0.30, 0.24], [0.22, 0.70], [0.32, 0.82], [0.22, 0.92],
        [0.31, 1.08], [0.20, 1.18], [0.26, 1.32], [0.12, 1.44], [0.0, 1.48]
      ]));
      add(getCached("twin-r1", () => new THREE.TorusGeometry(0.30, 0.032, 10, 24)), accent, [0, 0.82, 0], [Math.PI / 2, 0, 0]);
      add(getCached("twin-r2", () => new THREE.TorusGeometry(0.26, 0.028, 10, 24)), accent, [0, 1.14, 0], [Math.PI / 2, 0, 0]);
      const miniSpire = getCached("twin-mini", () => new THREE.ConeGeometry(0.038, 0.16, 8));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        add(miniSpire, accent, [Math.cos(a) * 0.24, 1.24, Math.sin(a) * 0.24]);
      }
      add(getCached("twin-apex", () => new THREE.OctahedronGeometry(0.11, 0)), accent, [0, 1.56, 0]);
      break;
    }
    case "wazir": {
      // Wazir (1-step orthogonal): sturdy pedestal topped with a bold 4-way cardinal compass cross
      addStauntonBase(add, mat, accent, { radius: 0.36, height: 0.22 });
      add(lathe("wazir-shaft", [[0.24, 0.20], [0.19, 0.62], [0.24, 0.68], [0.16, 0.72], [0.0, 0.72]], 8));
      add(getCached("wazir-bar-x", () => new THREE.BoxGeometry(0.46, 0.14, 0.14)), mat, [0, 0.84, 0]);
      add(getCached("wazir-bar-z", () => new THREE.BoxGeometry(0.14, 0.14, 0.46)), mat, [0, 0.84, 0]);
      add(getCached("wazir-cap", () => new THREE.BoxGeometry(0.16, 0.16, 0.16)), accent, [0, 0.96, 0]);
      break;
    }
    case "ferz": {
      // Ferz (1-step diagonal): graceful fluted column crowned by a 45-degree faceted diamond crystal
      addStauntonBase(add, mat, accent, { radius: 0.35, height: 0.22 });
      add(lathe("ferz-shaft", [[0.24, 0.20], [0.16, 0.64], [0.22, 0.70], [0.14, 0.76], [0.0, 0.76]]));
      add(getCached("ferz-diamond", () => new THREE.OctahedronGeometry(0.24, 0)), mat, [0, 0.96, 0], [0, Math.PI / 4, 0]);
      add(getCached("ferz-collar", () => new THREE.TorusGeometry(0.18, 0.026, 8, 4)), accent, [0, 0.71, 0], [Math.PI / 2, 0, Math.PI / 4]);
      break;
    }
    case "dabbaba": {
      // Dabbaba (2-square orthogonal siege tower): armored rectangular war-pavilion with twin rams
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.20 });
      add(getCached("dab-hull", () => new THREE.BoxGeometry(0.44, 0.48, 0.44)), mat, [0, 0.46, 0]);
      add(getCached("dab-roof", () => new THREE.ConeGeometry(0.36, 0.26, 4)), sec, [0, 0.83, 0], [0, Math.PI / 4, 0]);
      // Twin orthogonal ram beams
      add(getCached("dab-ram", () => new THREE.CylinderGeometry(0.045, 0.045, 0.56, 10)), accent, [0, 0.44, 0], [0, 0, Math.PI / 2]);
      add(getCached("dab-ram", () => new THREE.CylinderGeometry(0.045, 0.045, 0.56, 10)), accent, [0, 0.44, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case "alfil": {
      // Alfil (Persian War Elephant): sculpted elephant head, sweeping tusks, flared ears & howdah
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.22 });
      add(lathe("alfil-ped", [[0.26, 0.20], [0.22, 0.54], [0.0, 0.54]]));
      add(getCached("alfil-head", () => new THREE.SphereGeometry(0.22, 18, 16)), mat, [0.02, 0.74, 0]);
      // Flared ears
      add(getCached("alfil-ear", () => new THREE.CylinderGeometry(0.16, 0.14, 0.045, 16)), sec, [-0.04, 0.76, 0.21], [Math.PI / 2, 0.25, 0]);
      add(getCached("alfil-ear", () => new THREE.CylinderGeometry(0.16, 0.14, 0.045, 16)), sec, [-0.04, 0.76, -0.21], [Math.PI / 2, -0.25, 0]);
      // Raised trunk
      add(getCached("alfil-trunk", () => new THREE.CylinderGeometry(0.055, 0.085, 0.34, 12)), mat, [0.22, 0.64, 0], [0, 0, 0.52]);
      // Sweeping ivory/gold tusks
      const tusk = getCached("alfil-tusk", () => new THREE.ConeGeometry(0.036, 0.26, 10));
      add(tusk, accent, [0.22, 0.68, 0.11], [0.2, 0, -1.15]);
      add(tusk, accent, [0.22, 0.68, -0.11], [-0.2, 0, -1.15]);
      break;
    }
    case "zebra": {
      // Zebra (3x2 leaper): arched equine head with carved alternating stripe collars & ridged mane
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.22 });
      add(lathe("zebra-ped", [[0.25, 0.20], [0.21, 0.48], [0.0, 0.48]]));
      add(getCached("zebra-s1", () => new THREE.CylinderGeometry(0.24, 0.25, 0.055, 20)), accent, [0, 0.28, 0]);
      add(getCached("zebra-s2", () => new THREE.CylinderGeometry(0.21, 0.22, 0.055, 20)), accent, [0, 0.40, 0]);
      addHorseHead(add, mat, accent, accent, { y: 0.45, scale: 0.96, sweep: -0.06 });
      break;
    }
    case "commoner": {
      // Commoner (non-royal King): kingly stature with domed civic laurel cap (no royal cross)
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.23 });
      add(lathe("commoner-body", [
        [0.26, 0.21], [0.19, 0.78], [0.26, 0.86], [0.19, 0.94], [0.25, 1.08], [0.16, 1.16], [0.0, 1.18]
      ]));
      add(getCached("commoner-laurel", () => new THREE.TorusGeometry(0.23, 0.032, 10, 22)), accent, [0, 0.96, 0], [Math.PI / 2, 0, 0]);
      add(getCached("commoner-cap", () => new THREE.SphereGeometry(0.11, 16, 12)), sec, [0, 1.18, 0]);
      break;
    }
    case "nightrider": {
      // Nightrider (sliding knight): swept-forward comet-winged steed with twin speed-rings
      addStauntonBase(add, mat, accent, { radius: 0.38, height: 0.24 });
      add(lathe("nr-ped", [[0.27, 0.22], [0.20, 0.54], [0.0, 0.54]]));
      add(getCached("nr-ring1", () => new THREE.TorusGeometry(0.24, 0.025, 8, 20)), accent, [0, 0.36, 0], [Math.PI / 2, 0.18, 0]);
      add(getCached("nr-ring2", () => new THREE.TorusGeometry(0.22, 0.022, 8, 20)), accent, [0, 0.48, 0], [Math.PI / 2, -0.18, 0]);
      addHorseHead(add, mat, sec, accent, { y: 0.48, scale: 1.02, sweep: -0.16 });
      // Swept-back comet plume
      add(getCached("nr-plume", () => new THREE.ConeGeometry(0.065, 0.34, 10)), accent, [-0.14, 1.08, 0], [0, 0, 0.72]);
      break;
    }
    case "grasshopper": {
      // Grasshopper (hopper): coiled spring-legged insectoid silhouette with poised curved antennae
      addStauntonBase(add, mat, accent, { radius: 0.36, height: 0.22 });
      add(lathe("gh-stem", [[0.24, 0.20], [0.16, 0.46], [0.0, 0.46]]));
      // Poised angled thorax
      add(getCached("gh-body", () => new THREE.CapsuleGeometry(0.11, 0.32, 8, 14)), mat, [0.04, 0.68, 0], [0, 0, -0.68]);
      // Twin bent leaping hind legs
      const leg = getCached("gh-leg", () => new THREE.BoxGeometry(0.06, 0.34, 0.055));
      add(leg, accent, [-0.10, 0.78, 0.13], [0, 0, -0.42]);
      add(leg, accent, [-0.10, 0.78, -0.13], [0, 0, -0.42]);
      add(leg, sec, [-0.16, 0.56, 0.13], [0, 0, 0.48]);
      add(leg, sec, [-0.16, 0.56, -0.13], [0, 0, 0.48]);
      // Delicate antennae
      const ant = getCached("gh-ant", () => new THREE.CylinderGeometry(0.015, 0.02, 0.28, 8));
      add(ant, accent, [0.22, 0.94, 0.06], [0.25, 0, -0.6]);
      add(ant, accent, [0.22, 0.94, -0.06], [-0.25, 0, -0.6]);
      break;
    }
    case "wizard": {
      // Wizard: tall conical pointed wizard hat with curved wide brim & arcane ring
      addStauntonBase(add, mat, accent, { radius: 0.36, height: 0.22 });
      add(lathe("wiz-robe", [[0.25, 0.20], [0.18, 0.68], [0.35, 0.72], [0.22, 0.78], [0.0, 0.78]]));
      // Slightly tilted conical hat spire
      add(getCached("wiz-hat", () => new THREE.ConeGeometry(0.21, 0.64, 20)), mat, [-0.03, 1.08, 0], [0, 0, 0.14]);
      add(getCached("wiz-band", () => new THREE.TorusGeometry(0.21, 0.028, 8, 22)), accent, [0, 0.77, 0], [Math.PI / 2, 0, 0]);
      add(getCached("wiz-star", () => new THREE.OctahedronGeometry(0.075, 0)), accent, [-0.08, 1.40, 0]);
      break;
    }
    case "champion": {
      // Champion: crested Spartan plumed helm + embossed heraldic kite shield
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.22 });
      add(lathe("champ-torso", [[0.26, 0.20], [0.21, 0.70], [0.24, 0.78], [0.0, 0.78]]));
      // Helm dome + sweeping plume crest
      add(getCached("champ-helm", () => new THREE.SphereGeometry(0.20, 18, 14)), mat, [0, 0.90, 0]);
      const plume = extrudeShape("champ-plume", s => {
        s.moveTo(-0.22, 0.05); s.quadraticCurveTo(0, 0.32, 0.22, 0.08); s.lineTo(0.16, 0.0); s.quadraticCurveTo(0, 0.18, -0.16, -0.02); s.closePath(); return s;
      }, 0.055, 0.012);
      add(plume, accent, [0, 0.98, 0]);
      // Front kite shield
      add(getCached("champ-shield", () => new THREE.BoxGeometry(0.06, 0.32, 0.24)), accent, [0.21, 0.56, 0]);
      break;
    }
    case "buffalo": {
      // Buffalo (Knight + Camel + Zebra mega-leaper): heavy broad-shouldered bull with sweeping horns
      addStauntonBase(add, mat, accent, { radius: 0.39, height: 0.24 });
      add(lathe("buf-ped", [[0.28, 0.22], [0.25, 0.58], [0.0, 0.58]]));
      // Massive bull shoulders & broad head
      add(getCached("buf-shoulders", () => new THREE.SphereGeometry(0.24, 18, 14)), mat, [-0.03, 0.70, 0], [0, 0, 0], [1.1, 0.95, 1.05]);
      add(getCached("buf-head", () => new THREE.BoxGeometry(0.28, 0.26, 0.24)), sec, [0.14, 0.72, 0], [0, 0, -0.18]);
      // Wide sweeping curved horns
      const horn = getCached("buf-horn", () => new THREE.ConeGeometry(0.05, 0.34, 10));
      add(horn, accent, [0.14, 0.90, 0.22], [0.85, 0, -0.25]);
      add(horn, accent, [0.14, 0.90, -0.22], [-0.85, 0, -0.25]);
      break;
    }
    case "rose": {
      // Rose (circular 8-step knight spiral): multi-layered sculpted blooming rosette
      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.22 });
      add(lathe("rose-stem", [[0.25, 0.20], [0.15, 0.68], [0.22, 0.78], [0.0, 0.78]]));
      const outerPetal = getCached("rose-petal-o", () => new THREE.SphereGeometry(0.115, 12, 10));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add(outerPetal, mat, [Math.cos(a) * 0.17, 0.94, Math.sin(a) * 0.17], [0, -a, 0], [1.0, 1.25, 0.65]);
      }
      const innerPetal = getCached("rose-petal-i", () => new THREE.SphereGeometry(0.085, 12, 10));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.3;
        add(innerPetal, accent, [Math.cos(a) * 0.09, 1.06, Math.sin(a) * 0.09], [0, -a, 0], [1.0, 1.2, 0.7]);
      }
      add(getCached("rose-core", () => new THREE.SphereGeometry(0.065, 12, 10)), accent, [0, 1.12, 0]);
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

      addStauntonBase(add, mat, accent, { radius: 0.37, height: 0.23 });
      add(lathe("custom-obelisk", [
        [0.26, 0.21], [0.21, 0.62], [0.25, 0.70], [0.19, 0.98], [0.10, 1.12], [0.0, 1.16]
      ], 8), mat, [0, 0, 0], [0, 0, 0], [1, tier, 1]);

      if (hasSlide) {
        // Vertical crystalline blades symbolizing sliding range
        add(getCached("cust-blade", () => new THREE.ConeGeometry(0.06, 0.34, 4)), accent, [0, 1.18 * tier, 0]);
      }
      if (hasLeap) {
        // Swept side crescents symbolizing leaping ability
        add(getCached("cust-wing", () => new THREE.BoxGeometry(0.06, 0.24, 0.10)), accent, [0, 0.92 * tier, 0.22], [0.45, 0, 0]);
        add(getCached("cust-wing", () => new THREE.BoxGeometry(0.06, 0.24, 0.10)), accent, [0, 0.92 * tier, -0.22], [-0.45, 0, 0]);
      }
      if (hasHop) {
        // Floating halo ring symbolizing hurdle-hopping
        add(getCached("cust-halo", () => new THREE.TorusGeometry(0.20, 0.025, 8, 20)), accent, [0, 1.14 * tier, 0], [Math.PI / 2, 0, 0]);
      }
      // Tasteful inlaid heraldic sigil medallion on the obelisk chest
      const markKey = `${definition?.mark || type.slice(0, 2)}/${side}`;
      let discMat = sigilMaterialCache.get(markKey);
      if (!discMat) {
        const tex = getCustomSigilTexture(definition?.mark || type.slice(0, 2), side);
        discMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.12 });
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
