// Hand-Transcribed Declarative Planar Polyhedral Puzzles — Shard 7/10 Batch 3 (k = 6, [3507, 4091))
// Pure runtime definitions: zero Script/DSL interpretation, zero includes/macros, zero curved
// shape approximations, zero redistributed assets, and zero solver code.

import { compilePolyhedralPuzzle, vAdd, vSub, vCross, vScale, vNorm, vUnit, vDot } from './polyhedral-engine.mjs';

const GEM_PALETTE = '7700CD 1D9F00 EDFF11 FF0000 FF5C00 FFFFFF 0000FF 45575E'.split(' ');
const SNUB_PALETTE = 'FFFF00 F0F0F0 FF0000 008000 0000FF 00FF00 808080 00FFFF 000080 DDBB20 800080 FF69B4'.split(' ');
const BILUNA_PALETTE = 'FF0000 F0F0F0 00FF00 800080 0000FF 404040 DDBB20 00FFFF 000080 008000 FF69B4 808080 FFFF00 FF800A'.split(' ');

// Canonical convex shell from supporting planes. The only puzzle-specific
// paint data is the palette ordered by outward unit normal (lexicographic).
function shell(vertices, palette) {
  const planes = new Map();
  for (let a=0; a<vertices.length-2; a++) for (let b=a+1; b<vertices.length-1; b++) for (let c=b+1; c<vertices.length; c++) {
    const p=vertices[a], q=vertices[b], r=vertices[c];
    let normal=vCross(vSub(q,p),vSub(r,p));
    if (vNorm(normal)<1e-10) continue;
    normal=vUnit(normal);
    let distance=vDot(normal,p);
    const signed=vertices.map(v=>vDot(normal,v)-distance);
    if (signed.some(x=>x>1e-8) && signed.some(x=>x<-1e-8)) continue;
    if (signed.some(x=>x>1e-8)) { normal=vScale(normal,-1); distance=-distance; }
    const indices=vertices.flatMap((v,i)=>Math.abs(vDot(normal,v)-distance)<1e-8?[i]:[]);
    const key=normal.map(v=>Math.round(v*1e8)).join(',');
    if (planes.has(key)) continue;
    const center=indices.reduce((sum,i)=>vAdd(sum,vScale(vertices[i],1/indices.length)),[0,0,0]);
    const u=vUnit(vSub(vertices[indices[0]],center)), w=vCross(normal,u);
    const angle=i=>{ const d=vSub(vertices[i],center); return Math.atan2(vDot(d,w),vDot(d,u)); };
    indices.sort((a,b)=>angle(a)-angle(b));
    planes.set(key,{normal:normal.map(v=>Math.round(v*1e8)),indices});
  }
  const sorted=[...planes.values()].sort((a,b)=>a.normal[0]-b.normal[0]||a.normal[1]-b.normal[1]||a.normal[2]-b.normal[2]);
  if (sorted.length !== palette.length) throw Error('Shell and palette mismatch');
  return {op:'part',vertices,faces:sorted.map(({indices},i)=>({indices,color:palette[i]}))};
}

// 1. [3567] DaYan Gem 5 — Daqing Bao (14-Face Truncated Octahedron, |G| = 12)
// ---------------------------------------------------------------------------
function buildDayanGem5Def() {
  const scale = 1.2;
  const r = 0.75 * scale;           // 0.9
  const dCut = 0.45 * scale;        // 0.54
  const d1 = dCut / Math.sqrt(3);   // +0.54 / sqrt(3)
  const d2 = -(2 * dCut - r) / Math.sqrt(3); // -0.18 / sqrt(3)
  const turn = (2 * Math.PI) / 3;

  return {
    id: 'dayan-gem-5',
    name: 'DaYan Gem 5',
    family: 'Truncated Octahedron · 14-Face Tetrahedral Cut',
    description:
      'Fourteen-face truncated octahedron (8 octahedral faces + 6 Cartesian square cuts across 14 distinct hex color IDs) split by 4 asymmetric two-plane tetrahedral axes into 39 exact convex polyhedra (32 exterior + 7 interior, exact volume 0.785376, |G| = 12).',
    source: {
      index: 3567,
      path: 'Puzzles/Other forms/DaYan/DaYan Gem 5.xml',
      bytes: 3567,
      sha256: '0c43120bf535cf1b98267b8b93599f2e70b00f9fac74372ac769e42d477cadca',
      inventor: 'Daqing Bao',
      programmer: 'Boris',
      added: '2016-04-05',
      museum: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=4369',
      geometryClass: 'pure-planar-polyhedron',
      solvedSemantics: 'DEFAULT_NATIVE (single-plane-per-color-ID == whole-body A4 surface congruence)',
    },
    axes: [
      { label: 'T1', normal: [ 1,  1,  1], planeDistances: [d2, d1], turningAngles: [turn] },
      { label: 'T2', normal: [ 1, -1, -1], planeDistances: [d2, d1], turningAngles: [turn] },
      { label: 'T3', normal: [-1, -1,  1], planeDistances: [d2, d1], turningAngles: [turn] },
      { label: 'T4', normal: [-1,  1, -1], planeDistances: [d2, d1], turningAngles: [turn] },
    ],
    figureOps: [
      shell([0,1,2].flatMap(axis=>[-1,1].map(sign=>[0,1,2].map(i=>i===axis?sign*r:0))), GEM_PALETTE),
      { op: 'cut', normal: [ 1,  0,  0], distance: -dCut, color: 'FFFFF0' },
      { op: 'cut', normal: [-1,  0,  0], distance: -dCut, color: 'EDFF15' },
      { op: 'cut', normal: [ 0,  1,  0], distance: -dCut, color: '0000FD' },
      { op: 'cut', normal: [ 0, -1,  0], distance: -dCut, color: '1D9F05' },
      { op: 'cut', normal: [ 0,  0,  1], distance: -dCut, color: 'FF0005' },
      { op: 'cut', normal: [ 0,  0, -1], distance: -dCut, color: 'FF5C05' },
      { op: 'splitByAxes' },
    ],
  };
}

// ---------------------------------------------------------------------------
// 2. [3852] Snub Disphenoid 2x2x3 — Casey Mihaloew (Johnson Solid J84, |G| = 8)
// ---------------------------------------------------------------------------
function buildSnubDisphenoid2x2x3Def() {
  const k = 0.5;
  // Positive root of 2*q^3 + 11*q^2 + 4*q - 1 = 0 defining Johnson solid J84
  const q = 0.169022229424176;
  const r = k * Math.sqrt(q);
  const s = k * Math.sqrt((1 - q) / q / 2);
  const t = k * Math.sqrt((1 - q) * 2);

  return {
    id: 'snub-disphenoid-2x2x3',
    name: 'Snub Disphenoid 2x2x3',
    family: 'Johnson Solid J84 · 2×2×3 Cuboid Mechanism',
    description:
      'Twelve-face Johnson solid J84 (Snub Disphenoid / Siamese Dodecahedron) divided by two diagonal vertical half-turn planes and two horizontal quarter-turn planes into 12 exact convex polyhedra (44 stickers across 12 colors, retaining 8 pentagonal faces, dihedral group |G| = 8).',
    source: {
      index: 3852,
      path: 'Puzzles/Other forms/Johnson Solids/(J84) Snub Disphenoid/Snub Disphenoid 2x2x3.xml',
      bytes: 2768,
      sha256: '2d61d5b555471d57235248a80966831628fb74dfa08544f7b52ae28e0b7a9be1',
      inventor: 'Casey Mihaloew',
      programmer: 'Ginanjar Syahfia',
      added: '2020-02-07',
      museum: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=7857',
      geometryClass: 'pure-planar-polyhedron',
      solvedSemantics: 'DEFAULT_NATIVE (single-plane-per-color-ID == whole-body D4 surface congruence)',
    },
    axes: [
      { label: 'D1', normal: [1, 0, -1], planeDistances: [0],     turningAngles: [Math.PI] },
      { label: 'D2', normal: [1, 0,  1], planeDistances: [0],     turningAngles: [Math.PI] },
      { label: 'Y',  normal: [0, 1,  0], planeDistances: [-r, r], turningAngles: [Math.PI / 2] },
    ],
    figureOps: [
      shell([-1,1].flatMap(sign=>[[sign*t,r,0],[0,-r,sign*t],[sign*k,-s,0],[0,s,sign*k]]), SNUB_PALETTE),
      { op: 'splitByAxes' },
    ],
  };
}

// ---------------------------------------------------------------------------
// 3. [3858] Bilunabirotunda 2x2x2 I — Johnson Solid J91 (|G| = 24)
// ---------------------------------------------------------------------------
function buildBilunabirotunda2x2x2Def() {
  const r = 0.5;
  const c0 = (r * (1 + Math.sqrt(5))) / 4;
  const c1 = (r * (3 + Math.sqrt(5))) / 4;
  const c2 = r / 2;

  return {
    id: 'bilunabirotunda-2x2x2-i',
    name: 'Bilunabirotunda 2x2x2 I',
    family: 'Johnson Solid J91 · Shape-Shifting 2×2×2',
    description:
      'Fourteen-face golden-ratio Johnson solid J91 (Bilunabirotunda: 4 pentagons, 2 squares, and 8 equilateral triangles across 14 colors) cut through the origin by 3 orthogonal planes into 8 shape-shifting octant polyhedra (32 stickers, chiral octahedral group |G| = 24).',
    source: {
      index: 3858,
      path: 'Puzzles/Other forms/Johnson Solids/(J91) Bilunabirotunda/Bilunabirotunda 2x2x2 I.xml',
      bytes: 3110,
      sha256: 'b7065d2d70dc43475fc3604f77793b62a5cb099b10b1a97d77d42212d81d13f4',
      inventor: 'not invented',
      programmer: 'Skallos',
      added: '2021-04-30',
      museum: '',
      geometryClass: 'pure-planar-polyhedron',
      solvedSemantics: 'DEFAULT_NATIVE (single-plane-per-color-ID == whole-body S4 surface congruence)',
    },
    axes: [
      { label: 'U', normal: [1, 0, -1], planeDistances: [0], turningAngles: [Math.PI / 2] },
      { label: 'W', normal: [1, 0,  1], planeDistances: [0], turningAngles: [Math.PI / 2] },
      { label: 'Y', normal: [0, 1,  0], planeDistances: [0], turningAngles: [Math.PI / 2] },
    ],
    figureOps: [
      shell([
        ...[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>[x*c2,y*c0,z*c2]))),
        ...[-1,1].flatMap(x=>[-1,1].map(y=>[x*c1,y*c2,0])),
        ...[-1,1].map(z=>[0,0,z*c0]),
      ], BILUNA_PALETTE),
      { op: 'splitByAxes' },
    ],
  };
}

export const PUZZLE_DEFINITIONS = Object.freeze([
  buildDayanGem5Def(),
  buildSnubDisphenoid2x2x3Def(),
  buildBilunabirotunda2x2x2Def(),
]);

const compiledCache = new Map();

export function getCompiledPuzzle(id) {
  const def = PUZZLE_DEFINITIONS.find(d => d.id === id) || PUZZLE_DEFINITIONS[0];
  if (!compiledCache.has(def.id)) {
    compiledCache.set(def.id, compilePolyhedralPuzzle(def));
  }
  return compiledCache.get(def.id);
}

export function getAllCompiledPuzzles() {
  return PUZZLE_DEFINITIONS.map(d => getCompiledPuzzle(d.id));
}
