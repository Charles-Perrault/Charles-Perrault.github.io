// High-Quality State-Only Solver for Fixed Bandaged-3 Puzzles (Cube Lab) - v3
// Architecture:
//  1. Center-Cross-Frame quotient representation (exact fused wide-turn & middle-slice support)
//  2. Exact Unlabeled Bond-Shape Graph + Labeled Block-Pose PDB + O(1)-Unranked 4-Corner / 4-Edge Orbit PDBs
//  3. Zero-Allocation Exact Bidirectional Goal-Ball IDA* (provably shortest within search horizon)
//  4. Parity- & Bond-Shape-Coupled Polar-Axis Domino Two-Phase Reduction:
//     - Exact (bIdx, cpP, e8P, e4P) Phase-2 coset/distance PDB + 53-bit Number Phase-2 Goal Ball
//     - Phase-1 corner-parity coupling (shapeSliceParityPDB)
//     - Two-tier fast/deferred Phase-2 probing + lazy secondary Domino axis fallback
//  5. Bucket-Sorted Parent-Pointer Stratified Beam Fallback + Bidirectional Window Path Compression

import {
  compileBandagedModel,
  CORNER_VOXELS,
  EDGE_VOXELS,
  HOME_ROT_FROM_CORNER,
  HOME_ROT_FROM_EDGE,
  LEGAL_REL_MOVES_BY_BLOCKED6,
  NUM_REL_MOVES,
  REL_MOVES,
  REL_MOVE_INV,
  ROTS,
  coordOf,
} from './bandaged3-model.mjs';
import {
  stripToStateOnlySnapshot,
  verifySolutionOnCleanSimulator,
} from './independent-verifier.mjs';

const FACT4 = [1, 1, 2, 6];
const FACT8 = [1, 1, 2, 6, 24, 120, 720, 5040];
const COMB12 = Array.from({ length: 13 }, (_, n) =>
  Array.from({ length: 5 }, (__, k) => {
    if (k === 0 || k === n) return k <= n ? 1 : 0;
    if (k > n) return 0;
    let num = 1, den = 1;
    for (let i = 0; i < k; i++) { num *= (n - i); den *= (i + 1); }
    return Math.round(num / den);
  })
);

// Deterministic 64-bit Zobrist tables
const ZOBRIST_CORNER = new BigUint64Array(8 * 8 * 3);
const ZOBRIST_EDGE = new BigUint64Array(12 * 12 * 2);
const ZOBRIST_BLOCK = new BigUint64Array(32 * 24);
{
  let zSeed = 0x9e3779b97f4a7c15n;
  const next64 = () => {
    zSeed ^= zSeed >> 30n;
    zSeed = (zSeed * 0xbf58476d1ce4e5b9n) & 0xffffffffffffffffn;
    zSeed ^= zSeed >> 27n;
    zSeed = (zSeed * 0x94d049bb133111ebn) & 0xffffffffffffffffn;
    zSeed ^= zSeed >> 31n;
    return zSeed;
  };
  for (let i = 0; i < ZOBRIST_CORNER.length; i++) ZOBRIST_CORNER[i] = next64();
  for (let i = 0; i < ZOBRIST_EDGE.length; i++) ZOBRIST_EDGE[i] = next64();
  for (let i = 0; i < ZOBRIST_BLOCK.length; i++) ZOBRIST_BLOCK[i] = next64();
}

// O(1) lookup for nth unused element in 0..11 given 12-bit usedMask (4096 * 12 = 49 KB)
const NTH_UNUSED_12 = new Uint8Array(4096 * 12);
{
  for (let mask = 0; mask < 4096; mask++) {
    let cnt = 0;
    const base = mask * 12;
    for (let k = 0; k < 12; k++) {
      if (!(mask & (1 << k))) NTH_UNUSED_12[base + cnt++] = k;
    }
  }
}

// Shared static unranking & parity tables for S_8 and S_4
const PERM8_UNRANK = new Uint8Array(40320 * 8);
const PERM8_PARITY = new Uint8Array(40320);
{
  for (let code = 0; code < 40320; code++) {
    let rem = code, used = 0;
    const base = code * 8;
    for (let i = 0; i < 8; i++) {
      const f = FACT8[7 - i];
      const q = (rem / f) | 0;
      rem -= q * f;
      const k = NTH_UNUSED_12[used * 12 + q];
      PERM8_UNRANK[base + i] = k;
      used |= (1 << k);
    }
    let p = 0;
    for (let i = 0; i < 8; i++) {
      const vi = PERM8_UNRANK[base + i];
      for (let j = i + 1; j < 8; j++) if (PERM8_UNRANK[base + j] < vi) p ^= 1;
    }
    PERM8_PARITY[code] = p;
  }
}

const PERM4_UNRANK = new Uint8Array(24 * 4);
const PERM4_PARITY = new Uint8Array(24);
{
  for (let code = 0; code < 24; code++) {
    let rem = code, used = 0;
    const base = code * 4;
    for (let i = 0; i < 4; i++) {
      const f = FACT4[3 - i];
      const q = (rem / f) | 0;
      rem -= q * f;
      const k = NTH_UNUSED_12[used * 12 + q];
      PERM4_UNRANK[base + i] = k;
      used |= (1 << k);
    }
    let p = 0;
    for (let i = 0; i < 4; i++) {
      const vi = PERM4_UNRANK[base + i];
      for (let j = i + 1; j < 4; j++) if (PERM4_UNRANK[base + j] < vi) p ^= 1;
    }
    PERM4_PARITY[code] = p;
  }
}

// Corner permutation parity delta per REL_MOVE: outer quarter turns flip parity (1), half turns & slices preserve (0)
const MOVE_CP_PARITY = Uint8Array.from(REL_MOVES, m => (m.relType !== 2 && m.q !== 2 ? 1 : 0));

export function rankPerm8(a) {
  const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7];
  const d0 = (a1 < a0) + (a2 < a0) + (a3 < a0) + (a4 < a0) + (a5 < a0) + (a6 < a0) + (a7 < a0);
  const d1 = (a2 < a1) + (a3 < a1) + (a4 < a1) + (a5 < a1) + (a6 < a1) + (a7 < a1);
  const d2 = (a3 < a2) + (a4 < a2) + (a5 < a2) + (a6 < a2) + (a7 < a2);
  const d3 = (a4 < a3) + (a5 < a3) + (a6 < a3) + (a7 < a3);
  const d4 = (a5 < a4) + (a6 < a4) + (a7 < a4);
  const d5 = (a6 < a5) + (a7 < a5);
  const d6 = (a7 < a6) ? 1 : 0;
  return (((((d0 * 7 + d1) * 6 + d2) * 5 + d3) * 4 + d4) * 3 + d5) * 2 + d6;
}

export function rankPerm4(a) {
  const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3];
  const s0 = (a1 < a0) + (a2 < a0) + (a3 < a0);
  const s1 = (a2 < a1) + (a3 < a1);
  const s2 = a3 < a2 ? 1 : 0;
  return s0 * 6 + s1 * 2 + s2;
}

function rankCorner4Direct(p0, p1, p2, p3, o0, o1, o2, o3) {
  const q1 = p1 - (p1 > p0 ? 1 : 0);
  const q2 = p2 - (p2 > p0 ? 1 : 0) - (p2 > p1 ? 1 : 0);
  const q3 = p3 - (p3 > p0 ? 1 : 0) - (p3 > p1 ? 1 : 0) - (p3 > p2 ? 1 : 0);
  return (((p0 * 7 + q1) * 6 + q2) * 5 + q3) * 81 + (((o0 * 3 + o1) * 3 + o2) * 3 + o3);
}

function rankCorner4(cPos, cOri, offset) {
  return rankCorner4Direct(
    cPos[offset], cPos[offset + 1], cPos[offset + 2], cPos[offset + 3],
    cOri[offset], cOri[offset + 1], cOri[offset + 2], cOri[offset + 3]
  );
}

function rankEdge4Direct(p0, p1, p2, p3, o0, o1, o2, o3) {
  const q1 = p1 - (p1 > p0 ? 1 : 0);
  const q2 = p2 - (p2 > p0 ? 1 : 0) - (p2 > p1 ? 1 : 0);
  const q3 = p3 - (p3 > p0 ? 1 : 0) - (p3 > p1 ? 1 : 0) - (p3 > p2 ? 1 : 0);
  return ((((p0 * 11 + q1) * 10 + q2) * 9 + q3) << 4) | (o0 << 3) | (o1 << 2) | (o2 << 1) | o3;
}

function rankEdge4(ePos, eOri, offset) {
  return rankEdge4Direct(
    ePos[offset], ePos[offset + 1], ePos[offset + 2], ePos[offset + 3],
    eOri[offset], eOri[offset + 1], eOri[offset + 2], eOri[offset + 3]
  );
}

// Cache relaxed 4-corner & 4-edge PDBs by allowedMovesMask across solver instances in same process
const CORNER4_PDB_CACHE = new Map();
const EDGE4_PDB_CACHE = new Map();

function buildCorner4PDB(allowedMoveIds, allowedMask, offset) {
  const cacheKey = (allowedMask << 3) | offset;
  const cached = CORNER4_PDB_CACHE.get(cacheKey);
  if (cached) return cached;

  const SIZE = 136080;
  const dist = new Uint8Array(SIZE).fill(255);
  const queue = new Uint32Array(SIZE);
  const sIdx = rankCorner4Direct(offset, offset + 1, offset + 2, offset + 3, 0, 0, 0, 0);
  dist[sIdx] = 0;
  queue[0] = sIdx;
  let head = 0, tail = 1;
  const nMoves = allowedMoveIds.length;

  while (head < tail) {
    const code = queue[head++];
    const nd = dist[code] + 1;
    let ori = code % 81;
    let perm = (code - ori) / 81;
    const o3 = ori % 3; ori = (ori - o3) / 3;
    const o2 = ori % 3; ori = (ori - o2) / 3;
    const o1 = ori % 3; const o0 = (ori - o1) / 3;
    const q3 = perm % 5; perm = (perm - q3) / 5;
    const q2 = perm % 6; perm = (perm - q2) / 6;
    const q1 = perm % 7; const p0 = (perm - q1) / 7;
    let used = 1 << p0;
    const p1 = NTH_UNUSED_12[used * 12 + q1]; used |= (1 << p1);
    const p2 = NTH_UNUSED_12[used * 12 + q2]; used |= (1 << p2);
    const p3 = NTH_UNUSED_12[used * 12 + q3];

    for (let mi = 0; mi < nMoves; mi++) {
      const m = REL_MOVES[allowedMoveIds[mi]];
      const cp = m.cPerm, ct = m.cTwist;
      const nCode = rankCorner4Direct(
        cp[p0], cp[p1], cp[p2], cp[p3],
        (o0 + ct[p0]) % 3, (o1 + ct[p1]) % 3, (o2 + ct[p2]) % 3, (o3 + ct[p3]) % 3
      );
      if (dist[nCode] === 255) {
        dist[nCode] = nd;
        queue[tail++] = nCode;
      }
    }
  }
  if (CORNER4_PDB_CACHE.size < 32) CORNER4_PDB_CACHE.set(cacheKey, dist);
  return dist;
}

function buildEdge4PDB(allowedMoveIds, allowedMask, offset) {
  const cacheKey = (allowedMask << 4) | offset;
  const cached = EDGE4_PDB_CACHE.get(cacheKey);
  if (cached) return cached;

  const SIZE = 190080;
  const dist = new Uint8Array(SIZE).fill(255);
  const queue = new Uint32Array(SIZE);
  const sIdx = rankEdge4Direct(offset, offset + 1, offset + 2, offset + 3, 0, 0, 0, 0);
  dist[sIdx] = 0;
  queue[0] = sIdx;
  let head = 0, tail = 1;
  const nMoves = allowedMoveIds.length;

  while (head < tail) {
    const code = queue[head++];
    const nd = dist[code] + 1;
    const ori = code & 15;
    let perm = code >>> 4;
    const q3 = perm % 9; perm = (perm - q3) / 9;
    const q2 = perm % 10; perm = (perm - q2) / 10;
    const q1 = perm % 11; const p0 = (perm - q1) / 11;
    let used = 1 << p0;
    const p1 = NTH_UNUSED_12[used * 12 + q1]; used |= (1 << p1);
    const p2 = NTH_UNUSED_12[used * 12 + q2]; used |= (1 << p2);
    const p3 = NTH_UNUSED_12[used * 12 + q3];
    const o0 = (ori >>> 3) & 1, o1 = (ori >>> 2) & 1, o2 = (ori >>> 1) & 1, o3 = ori & 1;

    for (let mi = 0; mi < nMoves; mi++) {
      const m = REL_MOVES[allowedMoveIds[mi]];
      const ep = m.ePerm, ef = m.eFlip;
      const nCode = rankEdge4Direct(
        ep[p0], ep[p1], ep[p2], ep[p3],
        o0 ^ ef[p0], o1 ^ ef[p1], o2 ^ ef[p2], o3 ^ ef[p3]
      );
      if (dist[nCode] === 255) {
        dist[nCode] = nd;
        queue[tail++] = nCode;
      }
    }
  }
  if (EDGE4_PDB_CACHE.size < 48) EDGE4_PDB_CACHE.set(cacheKey, dist);
  return dist;
}

// Shared per-axis static Domino coordinate move tables
const STATIC_AXIS_TABLES = [null, null, null];

export function resetBandaged3SolverCaches() {
  CORNER4_PDB_CACHE.clear();
  EDGE4_PDB_CACHE.clear();
  STATIC_AXIS_TABLES[0] = null;
  STATIC_AXIS_TABLES[1] = null;
  STATIC_AXIS_TABLES[2] = null;
}
function getStaticAxisTables(axis) {
  if (STATIC_AXIS_TABLES[axis]) return STATIC_AXIS_TABLES[axis];
  const bAxis = (axis + 1) % 3;

  const cornerOriForRot = new Uint8Array(8 * 24);
  for (let hc = 0; hc < 8; hc++) {
    for (let r = 0; r < 24; r++) {
      const m = ROTS[r];
      let s = 0;
      for (let cand = 0; cand < 8; cand++) {
        const base = (hc * 8 + cand) * 3;
        if (HOME_ROT_FROM_CORNER[base] === r || HOME_ROT_FROM_CORNER[base + 1] === r || HOME_ROT_FROM_CORNER[base + 2] === r) {
          s = cand; break;
        }
      }
      const [sx, sy, sz] = coordOf(CORNER_VOXELS[s]).map(v => (v === 2 ? 1 : -1));
      const slotSign = sx * sy * sz;
      let ori;
      if (m[axis * 3 + axis] !== 0) ori = 0;
      else if (m[bAxis * 3 + axis] !== 0) ori = slotSign === 1 ? 1 : 2;
      else ori = slotSign === 1 ? 2 : 1;
      cornerOriForRot[hc * 24 + r] = ori;
    }
  }

  const isSliceEdge = Uint8Array.from({ length: 12 }, (_, e) => (coordOf(EDGE_VOXELS[e])[axis] === 1 ? 1 : 0));
  const sliceEdges = [];
  const nonSliceEdges = [];
  for (let e = 0; e < 12; e++) {
    if (isSliceEdge[e]) sliceEdges.push(e);
    else nonSliceEdges.push(e);
  }
  const nonSliceRankOf = new Int8Array(12).fill(-1);
  nonSliceEdges.forEach((e, idx) => { nonSliceRankOf[e] = idx; });
  const sliceRankOf = new Int8Array(12).fill(-1);
  sliceEdges.forEach((e, idx) => { sliceRankOf[e] = idx; });

  const edgePrimaryAxis = v => (coordOf(v)[axis] !== 1 ? axis : bAxis);
  const edgeOriForRot = new Uint8Array(12 * 24);
  for (let he = 0; he < 12; he++) {
    const pAx = edgePrimaryAxis(EDGE_VOXELS[he]);
    for (let r = 0; r < 24; r++) {
      let s = 0;
      for (let cand = 0; cand < 12; cand++) {
        const base = (he * 12 + cand) * 2;
        if (HOME_ROT_FROM_EDGE[base] === r || HOME_ROT_FROM_EDGE[base + 1] === r) { s = cand; break; }
      }
      const sAx = edgePrimaryAxis(EDGE_VOXELS[s]);
      edgeOriForRot[he * 24 + r] = ROTS[r][sAx * 3 + pAx] !== 0 ? 0 : 1;
    }
  }

  const cTwistA = Array.from({ length: NUM_REL_MOVES }, (_, mId) => {
    const m = REL_MOVES[mId];
    const arr = new Uint8Array(8);
    for (let s = 0; s < 8; s++) {
      const r = HOME_ROT_FROM_CORNER[(s * 8 + m.cPerm[s]) * 3 + m.cTwist[s]];
      arr[s] = cornerOriForRot[s * 24 + r];
    }
    return arr;
  });
  const eFlipA = Array.from({ length: NUM_REL_MOVES }, (_, mId) => {
    const m = REL_MOVES[mId];
    const arr = new Uint8Array(12);
    for (let s = 0; s < 12; s++) {
      const r = HOME_ROT_FROM_EDGE[(s * 12 + m.ePerm[s]) * 2 + m.eFlip[s]];
      arr[s] = edgeOriForRot[s * 24 + r];
    }
    return arr;
  });

  const CO_MOVE = new Uint16Array(2187 * NUM_REL_MOVES);
  {
    const co = new Uint8Array(8);
    const nco = new Uint8Array(8);
    for (let code = 0; code < 2187; code++) {
      let tmp = code, sum = 0;
      for (let i = 6; i >= 0; i--) { co[i] = tmp % 3; sum += co[i]; tmp = (tmp - co[i]) / 3; }
      co[7] = (3 - (sum % 3)) % 3;
      for (let mId = 0; mId < NUM_REL_MOVES; mId++) {
        const cp = REL_MOVES[mId].cPerm;
        const tw = cTwistA[mId];
        for (let s = 0; s < 8; s++) nco[cp[s]] = (co[s] + tw[s]) % 3;
        let nCode = 0;
        for (let i = 0; i < 7; i++) nCode = nCode * 3 + nco[i];
        CO_MOVE[code * NUM_REL_MOVES + mId] = nCode;
      }
    }
  }

  const EO_MOVE = new Uint16Array(2048 * NUM_REL_MOVES);
  {
    const eo = new Uint8Array(12);
    const neo = new Uint8Array(12);
    for (let code = 0; code < 2048; code++) {
      let parity = 0;
      for (let i = 0; i < 11; i++) { eo[i] = (code >>> (10 - i)) & 1; parity ^= eo[i]; }
      eo[11] = parity;
      for (let mId = 0; mId < NUM_REL_MOVES; mId++) {
        const ep = REL_MOVES[mId].ePerm;
        const fl = eFlipA[mId];
        for (let s = 0; s < 12; s++) neo[ep[s]] = eo[s] ^ fl[s];
        let nCode = 0;
        for (let i = 0; i < 11; i++) nCode = (nCode << 1) | neo[i];
        EO_MOVE[code * NUM_REL_MOVES + mId] = nCode;
      }
    }
  }

  const SLICE_MOVE = new Uint16Array(495 * NUM_REL_MOVES);
  let homeSliceCode = 0;
  {
    const occ = new Uint8Array(12);
    const nocc = new Uint8Array(12);
    const encodeOcc = arr => {
      let idx = 0, k = 4;
      for (let s = 11; s >= 0 && k > 0; s--) {
        if (arr[s]) { idx += COMB12[s][k]; k--; }
      }
      return idx;
    };
    homeSliceCode = encodeOcc(isSliceEdge);
    for (let code = 0; code < 495; code++) {
      occ.fill(0);
      let rem = code, k = 4;
      for (let s = 11; s >= 0 && k > 0; s--) {
        if (rem >= COMB12[s][k]) { occ[s] = 1; rem -= COMB12[s][k]; k--; }
      }
      for (let mId = 0; mId < NUM_REL_MOVES; mId++) {
        const ep = REL_MOVES[mId].ePerm;
        for (let s = 0; s < 12; s++) nocc[ep[s]] = occ[s];
        SLICE_MOVE[code * NUM_REL_MOVES + mId] = encodeOcc(nocc);
      }
    }
  }

  // Precompute all 15 Domino moves for this axis and their S_8 / S_8 / S_4 transition tables
  const axisDominoMoves = [];
  for (let mId = 0; mId < NUM_REL_MOVES; mId++) {
    if (REL_MOVES[mId].axis === axis || REL_MOVES[mId].q === 2) axisDominoMoves.push(mId);
  }
  const nAxisDom = axisDominoMoves.length; // 15
  const axisDomIdxByMoveId = new Int8Array(NUM_REL_MOVES).fill(-1);
  axisDominoMoves.forEach((mId, idx) => { axisDomIdxByMoveId[mId] = idx; });

  const P2_CORNER_MOVE = new Uint16Array(40320 * nAxisDom);
  const P2_EDGE8_MOVE = new Uint16Array(40320 * nAxisDom);
  {
    // Compute directly for the 9 generator moves (q===1 on axis, or q===2 on != axis)
    const genDis = [];
    const derivedTriples = []; // [dIdxQ1, dIdxQ2, dIdxQ3]
    for (let mi = 0; mi < nAxisDom; mi++) {
      const m = REL_MOVES[axisDominoMoves[mi]];
      if (m.axis !== axis || m.q === 1) genDis.push(mi);
      if (m.axis === axis && m.q === 1) {
        const m2 = axisDominoMoves.findIndex(id => REL_MOVES[id].axis === axis && REL_MOVES[id].relType === m.relType && REL_MOVES[id].q === 2);
        const m3 = axisDominoMoves.findIndex(id => REL_MOVES[id].axis === axis && REL_MOVES[id].relType === m.relType && REL_MOVES[id].q === 3);
        derivedTriples.push([mi, m2, m3]);
      }
    }
    const nperm = new Uint8Array(8);
    const s0 = nonSliceEdges[0], s1 = nonSliceEdges[1], s2 = nonSliceEdges[2], s3 = nonSliceEdges[3];
    const s4 = nonSliceEdges[4], s5 = nonSliceEdges[5], s6 = nonSliceEdges[6], s7 = nonSliceEdges[7];
    for (let gi = 0; gi < genDis.length; gi++) {
      const mi = genDis[gi];
      const m = REL_MOVES[axisDominoMoves[mi]];
      const cp = m.cPerm, ep = m.ePerm;
      const r0 = nonSliceRankOf[ep[s0]], r1 = nonSliceRankOf[ep[s1]], r2 = nonSliceRankOf[ep[s2]], r3 = nonSliceRankOf[ep[s3]];
      const r4 = nonSliceRankOf[ep[s4]], r5 = nonSliceRankOf[ep[s5]], r6 = nonSliceRankOf[ep[s6]], r7 = nonSliceRankOf[ep[s7]];
      for (let code = 0; code < 40320; code++) {
        const base = code * 8;
        const outIdx = code * nAxisDom + mi;
        nperm[cp[0]] = PERM8_UNRANK[base];
        nperm[cp[1]] = PERM8_UNRANK[base + 1];
        nperm[cp[2]] = PERM8_UNRANK[base + 2];
        nperm[cp[3]] = PERM8_UNRANK[base + 3];
        nperm[cp[4]] = PERM8_UNRANK[base + 4];
        nperm[cp[5]] = PERM8_UNRANK[base + 5];
        nperm[cp[6]] = PERM8_UNRANK[base + 6];
        nperm[cp[7]] = PERM8_UNRANK[base + 7];
        P2_CORNER_MOVE[outIdx] = rankPerm8(nperm);

        nperm[r0] = PERM8_UNRANK[base];
        nperm[r1] = PERM8_UNRANK[base + 1];
        nperm[r2] = PERM8_UNRANK[base + 2];
        nperm[r3] = PERM8_UNRANK[base + 3];
        nperm[r4] = PERM8_UNRANK[base + 4];
        nperm[r5] = PERM8_UNRANK[base + 5];
        nperm[r6] = PERM8_UNRANK[base + 6];
        nperm[r7] = PERM8_UNRANK[base + 7];
        P2_EDGE8_MOVE[outIdx] = rankPerm8(nperm);
      }
    }
    // Compose q=2 and q=3 on axis in O(1) per state
    for (const [d1, d2, d3] of derivedTriples) {
      for (let code = 0; code < 40320; code++) {
        const c1 = P2_CORNER_MOVE[code * nAxisDom + d1];
        const c2 = P2_CORNER_MOVE[c1 * nAxisDom + d1];
        P2_CORNER_MOVE[code * nAxisDom + d2] = c2;
        P2_CORNER_MOVE[code * nAxisDom + d3] = P2_CORNER_MOVE[c2 * nAxisDom + d1];

        const e1 = P2_EDGE8_MOVE[code * nAxisDom + d1];
        const e2 = P2_EDGE8_MOVE[e1 * nAxisDom + d1];
        P2_EDGE8_MOVE[code * nAxisDom + d2] = e2;
        P2_EDGE8_MOVE[code * nAxisDom + d3] = P2_EDGE8_MOVE[e2 * nAxisDom + d1];
      }
    }
  }

  const P2_SLICE4_MOVE = new Uint8Array(24 * nAxisDom);
  {
    const nperm = new Uint8Array(4);
    for (let code = 0; code < 24; code++) {
      const base = code * 4;
      for (let mi = 0; mi < nAxisDom; mi++) {
        const ep = REL_MOVES[axisDominoMoves[mi]].ePerm;
        for (let idx = 0; idx < 4; idx++) {
          nperm[sliceRankOf[ep[sliceEdges[idx]]]] = PERM4_UNRANK[base + idx];
        }
        P2_SLICE4_MOVE[code * nAxisDom + mi] = rankPerm4(nperm);
      }
    }
  }

  const DOM_CP_PARITY = Uint8Array.from({ length: nAxisDom }, (_, dIdx) => PERM8_PARITY[P2_CORNER_MOVE[dIdx]]);
  const DOM_E8_PARITY = Uint8Array.from({ length: nAxisDom }, (_, dIdx) => PERM8_PARITY[P2_EDGE8_MOVE[dIdx]]);
  const DOM_E4_PARITY = Uint8Array.from({ length: nAxisDom }, (_, dIdx) => PERM4_PARITY[P2_SLICE4_MOVE[dIdx]]);

  STATIC_AXIS_TABLES[axis] = {
    axis,
    cornerOriForRot,
    edgeOriForRot,
    isSliceEdge,
    sliceEdges,
    nonSliceEdges,
    nonSliceRankOf,
    sliceRankOf,
    homeSliceCode,
    CO_MOVE,
    EO_MOVE,
    SLICE_MOVE,
    axisDominoMoves,
    nAxisDom,
    axisDomIdxByMoveId,
    P2_CORNER_MOVE,
    P2_EDGE8_MOVE,
    P2_SLICE4_MOVE,
    DOM_CP_PARITY,
    DOM_E8_PARITY,
    DOM_E4_PARITY,
  };
  return STATIC_AXIS_TABLES[axis];
}

function buildPuzzleDominoEngine(model, axis, shapeGraph) {
  const stTab = getStaticAxisTables(axis);
  const {
    nAxisDom, axisDominoMoves, axisDomIdxByMoveId,
    CO_MOVE, EO_MOVE, SLICE_MOVE, homeSliceCode,
    DOM_CP_PARITY, DOM_E8_PARITY, DOM_E4_PARITY,
  } = stTab;
  const isDominoMove = mId => axisDomIdxByMoveId[mId] >= 0;

  // 1. Enumerate exact labeled Domino blockRot states reachable from home (0,...,0)
  const packBlockRot = br => {
    let k = 0n;
    for (let b = 0; b < model.numBlocks; b++) k = (k << 5n) | BigInt(br[b]);
    return k;
  };
  const dominoBlockIndex = new Map();
  const dominoBlockList = [];
  let activeDomMask = 0;
  {
    const b0 = new Uint8Array(model.numBlocks);
    dominoBlockIndex.set(packBlockRot(b0), 0);
    dominoBlockList.push(b0);
    for (let h = 0; h < dominoBlockList.length && dominoBlockList.length < 16384; h++) {
      const cur = dominoBlockList[h];
      const moves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(cur)];
      for (let i = 0; i < moves.length; i++) {
        const mId = moves[i];
        const dIdx = axisDomIdxByMoveId[mId];
        if (dIdx < 0) continue;
        activeDomMask |= (1 << dIdx);
        const nxt = new Uint8Array(model.numBlocks);
        for (let b = 0; b < model.numBlocks; b++) {
          nxt[b] = model.BLOCK_NEXT_ROT[(b * 24 + cur[b]) * NUM_REL_MOVES + mId];
        }
        const nk = packBlockRot(nxt);
        if (!dominoBlockIndex.has(nk)) {
          dominoBlockIndex.set(nk, dominoBlockList.length);
          dominoBlockList.push(nxt);
        }
      }
    }
  }

  const numDomBlocks = dominoBlockList.length;
  const DOM_BLOCK_MOVE = new Int16Array(numDomBlocks * nAxisDom).fill(-1);
  const DOM_BLOCK_LEGAL_DIS = [];
  for (let bIdx = 0; bIdx < numDomBlocks; bIdx++) {
    const cur = dominoBlockList[bIdx];
    const moves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(cur)];
    const dis = [];
    for (let i = 0; i < moves.length; i++) {
      const mId = moves[i];
      const dIdx = axisDomIdxByMoveId[mId];
      if (dIdx < 0) continue;
      const nxt = new Uint8Array(model.numBlocks);
      for (let b = 0; b < model.numBlocks; b++) {
        nxt[b] = model.BLOCK_NEXT_ROT[(b * 24 + cur[b]) * NUM_REL_MOVES + mId];
      }
      const nb = dominoBlockIndex.get(packBlockRot(nxt));
      if (nb !== undefined) {
        DOM_BLOCK_MOVE[bIdx * nAxisDom + dIdx] = nb;
        dis.push(dIdx);
      }
    }
    DOM_BLOCK_LEGAL_DIS.push(Uint8Array.from(dis));
  }

  const activeDomIndices = [];
  for (let dIdx = 0; dIdx < nAxisDom; dIdx++) if (activeDomMask & (1 << dIdx)) activeDomIndices.push(dIdx);

  // 2. Phase 2 Relaxed 8-Corner & 8-NonSlice-Edge PDBs + Exact (bIdx, slice4) + Exact (bIdx, cpP, e8P, e4P) PDBs
  const p2CornerPDB = new Uint8Array(40320).fill(255);
  {
    const q = new Uint16Array(40320);
    p2CornerPDB[0] = 0;
    q[0] = 0;
    let head = 0, tail = 1;
    while (head < tail) {
      const cur = q[head++];
      const nd = p2CornerPDB[cur] + 1;
      const base = cur * nAxisDom;
      for (let i = 0; i < activeDomIndices.length; i++) {
        const nxt = stTab.P2_CORNER_MOVE[base + activeDomIndices[i]];
        if (p2CornerPDB[nxt] === 255) { p2CornerPDB[nxt] = nd; q[tail++] = nxt; }
      }
    }
  }

  const p2Edge8PDB = new Uint8Array(40320).fill(255);
  {
    const q = new Uint16Array(40320);
    p2Edge8PDB[0] = 0;
    q[0] = 0;
    let head = 0, tail = 1;
    while (head < tail) {
      const cur = q[head++];
      const nd = p2Edge8PDB[cur] + 1;
      const base = cur * nAxisDom;
      for (let i = 0; i < activeDomIndices.length; i++) {
        const nxt = stTab.P2_EDGE8_MOVE[base + activeDomIndices[i]];
        if (p2Edge8PDB[nxt] === 255) { p2Edge8PDB[nxt] = nd; q[tail++] = nxt; }
      }
    }
  }

  const p2BlockSlice4PDB = new Uint8Array(numDomBlocks * 24).fill(255);
  {
    const q = new Uint32Array(numDomBlocks * 24);
    p2BlockSlice4PDB[0] = 0;
    q[0] = 0;
    let head = 0, tail = 1;
    while (head < tail) {
      const cur = q[head++];
      const nd = p2BlockSlice4PDB[cur] + 1;
      const e4 = cur % 24;
      const bIdx = (cur - e4) / 24;
      const dis = DOM_BLOCK_LEGAL_DIS[bIdx];
      for (let i = 0; i < dis.length; i++) {
        const dIdx = dis[i];
        const nb = DOM_BLOCK_MOVE[bIdx * nAxisDom + dIdx];
        const ne4 = stTab.P2_SLICE4_MOVE[e4 * nAxisDom + dIdx];
        const nCode = nb * 24 + ne4;
        if (p2BlockSlice4PDB[nCode] === 255) { p2BlockSlice4PDB[nCode] = nd; q[tail++] = nCode; }
      }
    }
  }

  // Exact coupled (bIdx, cpParity, e8Parity, e4Parity) PDB for instant coset rejection & lower bound
  const p2BlockParityPDB = new Uint8Array(numDomBlocks * 8).fill(255);
  {
    const q = new Uint32Array(numDomBlocks * 8);
    p2BlockParityPDB[0] = 0;
    q[0] = 0;
    let head = 0, tail = 1;
    while (head < tail) {
      const cur = q[head++];
      const nd = p2BlockParityPDB[cur] + 1;
      const par = cur & 7;
      const bIdx = cur >>> 3;
      const cpP = (par >>> 2) & 1, e8P = (par >>> 1) & 1, e4P = par & 1;
      const dis = DOM_BLOCK_LEGAL_DIS[bIdx];
      for (let i = 0; i < dis.length; i++) {
        const dIdx = dis[i];
        const nb = DOM_BLOCK_MOVE[bIdx * nAxisDom + dIdx];
        const nPar = ((cpP ^ DOM_CP_PARITY[dIdx]) << 2) | ((e8P ^ DOM_E8_PARITY[dIdx]) << 1) | (e4P ^ DOM_E4_PARITY[dIdx]);
        const nCode = (nb << 3) | nPar;
        if (p2BlockParityPDB[nCode] === 255) { p2BlockParityPDB[nCode] = nd; q[tail++] = nCode; }
      }
    }
  }

  // 3. Exact 53-bit Number Phase-2 Bidirectional Goal Ball (zero BigInt allocations!)
  const packP2 = (bIdx, cCode, e8Code, e4Code) =>
    (((bIdx * 40320 + cCode) * 40320 + e8Code) * 24) + e4Code;

  const p2GoalBall = (() => {
    const MAX_P2_BALL = numDomBlocks <= 128 ? 42000 : 20000;
    const table = new Map(); // Number -> (depth << 8) | invMoveId
    table.set(0, 0);
    let frontier = [0, 0, 0, 0]; // flat quadruples
    let completeRadius = 0;
    let isComplete = false;
    for (let depth = 1; depth <= 24; depth++) {
      const nextF = [];
      let aborted = false;
      for (let fi = 0; fi < frontier.length; fi += 4) {
        const bIdx = frontier[fi], cCode = frontier[fi + 1], e8Code = frontier[fi + 2], e4Code = frontier[fi + 3];
        const dis = DOM_BLOCK_LEGAL_DIS[bIdx];
        for (let i = 0; i < dis.length; i++) {
          const dIdx = dis[i];
          const mId = axisDominoMoves[dIdx];
          const nb = DOM_BLOCK_MOVE[bIdx * nAxisDom + dIdx];
          const nc = stTab.P2_CORNER_MOVE[cCode * nAxisDom + dIdx];
          const ne8 = stTab.P2_EDGE8_MOVE[e8Code * nAxisDom + dIdx];
          const ne4 = stTab.P2_SLICE4_MOVE[e4Code * nAxisDom + dIdx];
          const key = packP2(nb, nc, ne8, ne4);
          if (!table.has(key)) {
            if (table.size >= MAX_P2_BALL) { aborted = true; break; }
            table.set(key, (depth << 8) | REL_MOVE_INV[mId]);
            nextF.push(nb, nc, ne8, ne4);
          }
        }
        if (aborted) break;
      }
      if (aborted) break;
      completeRadius = depth;
      frontier = nextF;
      if (!frontier.length) { isComplete = true; break; }
    }

    function extractSuffix(bIdx, cCode, e8Code, e4Code) {
      const out = [];
      let b = bIdx, c = cCode, e8 = e8Code, e4 = e4Code;
      for (let guard = 0; guard < 24; guard++) {
        const key = packP2(b, c, e8, e4);
        if (key === 0) return out;
        const val = table.get(key);
        if (val === undefined) return null;
        const invMoveId = val & 255;
        out.push(invMoveId);
        const dIdx = axisDomIdxByMoveId[invMoveId];
        b = DOM_BLOCK_MOVE[b * nAxisDom + dIdx];
        c = stTab.P2_CORNER_MOVE[c * nAxisDom + dIdx];
        e8 = stTab.P2_EDGE8_MOVE[e8 * nAxisDom + dIdx];
        e4 = stTab.P2_SLICE4_MOVE[e4 * nAxisDom + dIdx];
      }
      return null;
    }
    return { table, completeRadius, isComplete, extractSuffix };
  })();

  // 4. Reverse graph of shapeGraph & Parity-Aware Domino Shape markings for Phase 1 PDBs
  const numShapes = shapeGraph.numShapes;
  const isDominoShape = new Uint8Array(numShapes);
  const isDominoShapeParity = new Uint8Array(numShapes * 2);
  for (let bIdx = 0; bIdx < numDomBlocks; bIdx++) {
    const sIdx = shapeGraph.indexByBondKey.get(model.bondKeyOf(dominoBlockList[bIdx]));
    if (sIdx === undefined) continue;
    isDominoShape[sIdx] = 1;
    for (let par = 0; par < 8; par++) {
      if (p2BlockParityPDB[(bIdx << 3) | par] !== 255) {
        const cpP = (par >>> 2) & 1;
        isDominoShapeParity[sIdx * 2 + cpP] = 1;
      }
    }
  }

  const revCounts = new Uint32Array(numShapes);
  for (let s = 0; s < numShapes; s++) {
    const moves = LEGAL_REL_MOVES_BY_BLOCKED6[shapeGraph.blocked6[s]];
    for (let i = 0; i < moves.length; i++) {
      const ns = shapeGraph.next[s * NUM_REL_MOVES + moves[i]];
      if (ns >= 0) revCounts[ns]++;
    }
  }
  const revOffsets = new Uint32Array(numShapes + 1);
  for (let s = 0; s < numShapes; s++) revOffsets[s + 1] = revOffsets[s] + revCounts[s];
  const totalRev = revOffsets[numShapes];
  const revPrevS = new Int32Array(totalRev);
  const revMoveId = new Uint8Array(totalRev);
  const revInvMove = new Uint8Array(totalRev);
  {
    const curPos = revOffsets.slice(0, numShapes);
    for (let s = 0; s < numShapes; s++) {
      const moves = LEGAL_REL_MOVES_BY_BLOCKED6[shapeGraph.blocked6[s]];
      for (let i = 0; i < moves.length; i++) {
        const mId = moves[i];
        const ns = shapeGraph.next[s * NUM_REL_MOVES + mId];
        if (ns >= 0) {
          const idx = curPos[ns]++;
          revPrevS[idx] = s;
          revMoveId[idx] = mId;
          revInvMove[idx] = REL_MOVE_INV[mId];
        }
      }
    }
  }

  const shapeParityDist = new Uint8Array(numShapes * 2).fill(255);
  {
    const q = new Uint32Array(numShapes * 2);
    let head = 0, tail = 0;
    for (let sp = 0; sp < numShapes * 2; sp++) {
      if (isDominoShapeParity[sp]) { shapeParityDist[sp] = 0; q[tail++] = sp; }
    }
    while (head < tail) {
      const cur = q[head++];
      const nd = shapeParityDist[cur] + 1;
      const cpP = cur & 1;
      const s = cur >>> 1;
      const start = revOffsets[s], end = revOffsets[s + 1];
      for (let i = start; i < end; i++) {
        const pIdx = (revPrevS[i] << 1) | (cpP ^ MOVE_CP_PARITY[revMoveId[i]]);
        if (shapeParityDist[pIdx] === 255) { shapeParityDist[pIdx] = nd; q[tail++] = pIdx; }
      }
    }
  }

  let shapeCoPDB = null;
  let shapeEoPDB = null;
  let shapeSliceParityPDB = null;
  if (numShapes <= 4096) {
    shapeCoPDB = new Uint8Array(numShapes * 2187).fill(255);
    {
      const q = new Uint32Array(numShapes * 2187);
      let head = 0, tail = 0;
      for (let s = 0; s < numShapes; s++) {
        if (isDominoShape[s]) { const idx = s * 2187; shapeCoPDB[idx] = 0; q[tail++] = idx; }
      }
      while (head < tail) {
        const cur = q[head++];
        const nd = shapeCoPDB[cur] + 1;
        const co = cur % 2187;
        const s = (cur - co) / 2187;
        const start = revOffsets[s], end = revOffsets[s + 1];
        const coBase = co * NUM_REL_MOVES;
        for (let i = start; i < end; i++) {
          const pIdx = revPrevS[i] * 2187 + CO_MOVE[coBase + revInvMove[i]];
          if (shapeCoPDB[pIdx] === 255) { shapeCoPDB[pIdx] = nd; q[tail++] = pIdx; }
        }
      }
    }

    shapeEoPDB = new Uint8Array(numShapes * 2048).fill(255);
    {
      const q = new Uint32Array(numShapes * 2048);
      let head = 0, tail = 0;
      for (let s = 0; s < numShapes; s++) {
        if (isDominoShape[s]) { const idx = s << 11; shapeEoPDB[idx] = 0; q[tail++] = idx; }
      }
      while (head < tail) {
        const cur = q[head++];
        const nd = shapeEoPDB[cur] + 1;
        const eo = cur & 2047;
        const s = cur >>> 11;
        const start = revOffsets[s], end = revOffsets[s + 1];
        const eoBase = eo * NUM_REL_MOVES;
        for (let i = start; i < end; i++) {
          const pIdx = (revPrevS[i] << 11) | EO_MOVE[eoBase + revInvMove[i]];
          if (shapeEoPDB[pIdx] === 255) { shapeEoPDB[pIdx] = nd; q[tail++] = pIdx; }
        }
      }
    }

    // Parity-coupled (shape, slice, cpParity) PDB (numShapes * 990 bytes)
    shapeSliceParityPDB = new Uint8Array(numShapes * 990).fill(255);
    {
      const q = new Uint32Array(numShapes * 990);
      let head = 0, tail = 0;
      for (let s = 0; s < numShapes; s++) {
        for (let cpP = 0; cpP < 2; cpP++) {
          if (isDominoShapeParity[(s << 1) | cpP]) {
            const idx = (s * 495 + homeSliceCode) * 2 + cpP;
            shapeSliceParityPDB[idx] = 0;
            q[tail++] = idx;
          }
        }
      }
      while (head < tail) {
        const cur = q[head++];
        const nd = shapeSliceParityPDB[cur] + 1;
        const cpP = cur & 1;
        const tmp = cur >>> 1;
        const sl = tmp % 495;
        const s = (tmp - sl) / 495;
        const start = revOffsets[s], end = revOffsets[s + 1];
        const slBase = sl * NUM_REL_MOVES;
        for (let i = start; i < end; i++) {
          const prevSl = SLICE_MOVE[slBase + revInvMove[i]];
          const prevP = cpP ^ MOVE_CP_PARITY[revMoveId[i]];
          const pIdx = (revPrevS[i] * 495 + prevSl) * 2 + prevP;
          if (shapeSliceParityPDB[pIdx] === 255) { shapeSliceParityPDB[pIdx] = nd; q[tail++] = pIdx; }
        }
      }
    }
  }

  let coSlicePDB = null;
  let eoSlicePDB = null;
  if (numShapes <= 64 || numShapes > 4096) {
    const allowed = shapeGraph.allowedMoveIds;
    coSlicePDB = new Uint8Array(2187 * 495).fill(255);
    {
      const q = new Uint32Array(2187 * 495);
      coSlicePDB[homeSliceCode] = 0;
      q[0] = homeSliceCode;
      let head = 0, tail = 1;
      while (head < tail) {
        const cur = q[head++];
        const nd = coSlicePDB[cur] + 1;
        const sl = cur % 495;
        const co = (cur - sl) / 495;
        for (let i = 0; i < allowed.length; i++) {
          const invM = REL_MOVE_INV[allowed[i]];
          const nIdx = CO_MOVE[co * NUM_REL_MOVES + invM] * 495 + SLICE_MOVE[sl * NUM_REL_MOVES + invM];
          if (coSlicePDB[nIdx] === 255) { coSlicePDB[nIdx] = nd; q[tail++] = nIdx; }
        }
      }
    }
    eoSlicePDB = new Uint8Array(2048 * 495).fill(255);
    {
      const q = new Uint32Array(2048 * 495);
      eoSlicePDB[homeSliceCode] = 0;
      q[0] = homeSliceCode;
      let head = 0, tail = 1;
      while (head < tail) {
        const cur = q[head++];
        const nd = eoSlicePDB[cur] + 1;
        const sl = cur % 495;
        const eo = (cur - sl) / 495;
        for (let i = 0; i < allowed.length; i++) {
          const invM = REL_MOVE_INV[allowed[i]];
          const nIdx = EO_MOVE[eo * NUM_REL_MOVES + invM] * 495 + SLICE_MOVE[sl * NUM_REL_MOVES + invM];
          if (eoSlicePDB[nIdx] === 255) { eoSlicePDB[nIdx] = nd; q[tail++] = nIdx; }
        }
      }
    }
  }

  function phase1Heuristic(shapeIdx, co, eo, sl, cpP) {
    let h = shapeParityDist[(shapeIdx << 1) | cpP];
    if (h === 255) return 255;
    if (shapeCoPDB) {
      const hc = shapeCoPDB[shapeIdx * 2187 + co];
      const he = shapeEoPDB[(shapeIdx << 11) | eo];
      const hsp = shapeSliceParityPDB[(shapeIdx * 495 + sl) * 2 + cpP];
      if (hc > h) h = hc;
      if (he > h) h = he;
      if (hsp > h) h = hsp;
    }
    if (coSlicePDB) {
      const hcs = coSlicePDB[co * 495 + sl];
      const hes = eoSlicePDB[eo * 495 + sl];
      if (hcs > h) h = hcs;
      if (hes > h) h = hes;
    }
    return h;
  }

  function encodePhase1(st) {
    let coCode = 0;
    for (let s = 0; s < 7; s++) {
      const r = HOME_ROT_FROM_CORNER[(st.cp[s] * 8 + s) * 3 + st.co[s]];
      coCode = coCode * 3 + stTab.cornerOriForRot[st.cp[s] * 24 + r];
    }
    let eoCode = 0;
    for (let s = 0; s < 11; s++) {
      const r = HOME_ROT_FROM_EDGE[(st.ep[s] * 12 + s) * 2 + st.eo[s]];
      eoCode = (eoCode << 1) | stTab.edgeOriForRot[st.ep[s] * 24 + r];
    }
    let sliceCode = 0, k = 4;
    for (let s = 11; s >= 0 && k > 0; s--) {
      if (stTab.isSliceEdge[st.ep[s]]) { sliceCode += COMB12[s][k]; k--; }
    }
    const cpP = PERM8_PARITY[rankPerm8(st.cp)];
    return { coCode, eoCode, sliceCode, cpP };
  }

  const tmpE8 = new Uint8Array(8);
  const tmpE4 = new Uint8Array(4);
  function encodePhase2(st) {
    const bIdx = dominoBlockIndex.get(packBlockRot(st.blockRot));
    if (bIdx === undefined) return null;
    const cCode = rankPerm8(st.cp);
    const hc = p2CornerPDB[cCode];
    if (hc === 255) return null;
    for (let i = 0; i < 8; i++) {
      const r = stTab.nonSliceRankOf[st.ep[stTab.nonSliceEdges[i]]];
      if (r < 0) return null;
      tmpE8[i] = r;
    }
    const e8Code = rankPerm8(tmpE8);
    const he8 = p2Edge8PDB[e8Code];
    if (he8 === 255) return null;
    for (let i = 0; i < 4; i++) {
      const r = stTab.sliceRankOf[st.ep[stTab.sliceEdges[i]]];
      if (r < 0) return null;
      tmpE4[i] = r;
    }
    const e4Code = rankPerm4(tmpE4);
    const hbs = p2BlockSlice4PDB[bIdx * 24 + e4Code];
    if (hbs === 255) return null;
    if (p2GoalBall.isComplete) {
      const ballVal = p2GoalBall.table.get(packP2(bIdx, cCode, e8Code, e4Code));
      if (ballVal === undefined) return null;
      return { bIdx, cCode, e8Code, e4Code, par: 0, h2: ballVal >>> 8 };
    }
    const par = (PERM8_PARITY[cCode] << 2) | (PERM8_PARITY[e8Code] << 1) | PERM4_PARITY[e4Code];
    const hbp = p2BlockParityPDB[(bIdx << 3) | par];
    if (hbp === 255) return null;
    const h2 = Math.max(hc, he8, hbs, hbp);
    return { bIdx, cCode, e8Code, e4Code, par, h2 };
  }

  return {
    axis,
    stTab,
    isDominoMove,
    isDominoShape,
    isDominoShapeParity,
    numDomBlocks,
    DOM_BLOCK_MOVE,
    DOM_BLOCK_LEGAL_DIS,
    p2CornerPDB,
    p2Edge8PDB,
    p2BlockSlice4PDB,
    p2BlockParityPDB,
    p2GoalBall,
    packP2,
    phase1Heuristic,
    encodePhase1,
    encodePhase2,
  };
}

/**
 * Build a reusable state-only solver instance for a Bandaged-3 puzzle spec.
 */
export function createBandaged3Solver(rawSpec, options = {}) {
  const tBuildStart = performance.now();
  const model = compileBandagedModel(rawSpec);

  function applyRelMoveInto(src, dst, relMoveId) {
    const m = REL_MOVES[relMoveId];
    const nb = model.numBlocks;
    for (let b = 0; b < nb; b++) {
      dst.blockRot[b] = model.BLOCK_NEXT_ROT[(b * 24 + src.blockRot[b]) * NUM_REL_MOVES + relMoveId];
    }
    const cp = m.cPerm, ct = m.cTwist;
    for (let s = 0; s < 8; s++) {
      const ns = cp[s];
      dst.cp[ns] = src.cp[s];
      dst.co[ns] = (src.co[s] + ct[s]) % 3;
    }
    const ep = m.ePerm, ef = m.eFlip;
    for (let s = 0; s < 12; s++) {
      const ns = ep[s];
      dst.ep[ns] = src.ep[s];
      dst.eo[ns] = src.eo[s] ^ ef[s];
    }
  }

  function cloneState(st) {
    return {
      centerRot: st.centerRot,
      blockRot: st.blockRot.slice(),
      cp: st.cp.slice(),
      co: st.co.slice(),
      ep: st.ep.slice(),
      eo: st.eo.slice(),
    };
  }

  // 1. Build Exact Unlabeled Bond-Shape Graph
  const shapeGraph = (() => {
    const startBr = new Uint8Array(model.numBlocks);
    const indexByBondKey = new Map([[model.bondKeyOf(startBr), 0]]);
    const repBlockRots = [startBr];
    const dist = [0];
    const blocked6 = [];
    let allowedMovesMask = 0;

    for (let head = 0; head < repBlockRots.length; head++) {
      const br = repBlockRots[head];
      const d = dist[head];
      const b6 = model.blocked6Of(br);
      blocked6.push(b6);
      const moves = LEGAL_REL_MOVES_BY_BLOCKED6[b6];
      for (let i = 0; i < moves.length; i++) {
        const mId = moves[i];
        allowedMovesMask |= (1 << mId);
        const nxt = new Uint8Array(model.numBlocks);
        for (let b = 0; b < model.numBlocks; b++) {
          nxt[b] = model.BLOCK_NEXT_ROT[(b * 24 + br[b]) * NUM_REL_MOVES + mId];
        }
        const nbk = model.bondKeyOf(nxt);
        if (!indexByBondKey.has(nbk)) {
          indexByBondKey.set(nbk, repBlockRots.length);
          repBlockRots.push(nxt);
          dist.push(d + 1);
        }
      }
    }

    const numShapes = repBlockRots.length;
    const next = new Int32Array(numShapes * NUM_REL_MOVES).fill(-1);
    for (let s = 0; s < numShapes; s++) {
      const br = repBlockRots[s];
      const b6 = blocked6[s];
      const moves = LEGAL_REL_MOVES_BY_BLOCKED6[b6];
      for (let i = 0; i < moves.length; i++) {
        const mId = moves[i];
        const nxt = new Uint8Array(model.numBlocks);
        for (let b = 0; b < model.numBlocks; b++) {
          nxt[b] = model.BLOCK_NEXT_ROT[(b * 24 + br[b]) * NUM_REL_MOVES + mId];
        }
        next[s * NUM_REL_MOVES + mId] = indexByBondKey.get(model.bondKeyOf(nxt));
      }
    }

    const allowedMoveIds = [];
    for (let mId = 0; mId < NUM_REL_MOVES; mId++) {
      if (allowedMovesMask & (1 << mId)) allowedMoveIds.push(mId);
    }

    return {
      numShapes,
      indexByBondKey,
      dist: Uint8Array.from(dist),
      blocked6: Uint8Array.from(blocked6),
      next,
      allowedMoveIds,
      allowedMovesMask,
    };
  })();

  // 2. Build Exact Labeled Block-Pose PDB (capped at 32768 states)
  const labeledBlockPDB = (() => {
    const CAP = 32768;
    const pack = br => {
      let k = 0n;
      for (let b = 0; b < model.numBlocks; b++) k = (k << 5n) | BigInt(br[b]);
      return k;
    };
    const map = new Map();
    const b0 = new Uint8Array(model.numBlocks);
    map.set(pack(b0), 0);
    const q = [b0];
    let head = 0, complete = true;
    while (head < q.length) {
      const cur = q[head++];
      const d = map.get(pack(cur));
      const moves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(cur)];
      for (let i = 0; i < moves.length; i++) {
        const mId = moves[i];
        const nxt = new Uint8Array(model.numBlocks);
        for (let b = 0; b < model.numBlocks; b++) {
          nxt[b] = model.BLOCK_NEXT_ROT[(b * 24 + cur[b]) * NUM_REL_MOVES + mId];
        }
        const nk = pack(nxt);
        if (!map.has(nk)) {
          if (map.size >= CAP) { complete = false; break; }
          map.set(nk, d + 1);
          q.push(nxt);
        }
      }
      if (!complete) break;
    }
    return { map, pack, complete };
  })();

  // 3. Build 5 Admissible Orbit PDBs (2x 4-Corner + 3x 4-Edge)
  const c4A_PDB = buildCorner4PDB(shapeGraph.allowedMoveIds, shapeGraph.allowedMovesMask, 0);
  const c4B_PDB = buildCorner4PDB(shapeGraph.allowedMoveIds, shapeGraph.allowedMovesMask, 4);
  const e4A_PDB = buildEdge4PDB(shapeGraph.allowedMoveIds, shapeGraph.allowedMovesMask, 0);
  const e4B_PDB = buildEdge4PDB(shapeGraph.allowedMoveIds, shapeGraph.allowedMovesMask, 4);
  const e4C_PDB = buildEdge4PDB(shapeGraph.allowedMoveIds, shapeGraph.allowedMovesMask, 8);

  // 4. Build Exact Zero-Allocation Bidirectional Goal Neighborhood Ball
  function hashState(st) {
    let h = 0n;
    for (let s = 0; s < 8; s++) h ^= ZOBRIST_CORNER[(st.cp[s] * 8 + s) * 3 + st.co[s]];
    for (let s = 0; s < 12; s++) h ^= ZOBRIST_EDGE[(st.ep[s] * 12 + s) * 2 + st.eo[s]];
    for (let b = 0; b < model.numBlocks && b < 32; b++) h ^= ZOBRIST_BLOCK[b * 24 + st.blockRot[b]];
    return h;
  }

  // 4. Rank Polar-Axis Domino Subgroups by avgDomBranch & homeDomMoves
  const rankedDominoAxes = (() => {
    if (options.forceDominoAxis !== undefined) return [options.forceDominoAxis];
    const candidates = [];
    const packBr = br => {
      let k = 0n;
      for (let b = 0; b < model.numBlocks; b++) k = (k << 5n) | BigInt(br[b]);
      return k;
    };
    const b0 = new Uint8Array(model.numBlocks);
    const homeMoves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(b0)];

    for (let axis = 0; axis < 3; axis++) {
      const seenBr = new Set([packBr(b0)]);
      const q = [b0];
      let domMask = 0;
      let sumLegalDom = 0;
      for (let h = 0; h < q.length && seenBr.size < 4096; h++) {
        const cur = q[h];
        const moves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(cur)];
        for (let i = 0; i < moves.length; i++) {
          const mId = moves[i];
          if (REL_MOVES[mId].axis !== axis && REL_MOVES[mId].q !== 2) continue;
          domMask |= (1 << mId);
          sumLegalDom++;
          const nxt = new Uint8Array(model.numBlocks);
          for (let b = 0; b < model.numBlocks; b++) {
            nxt[b] = model.BLOCK_NEXT_ROT[(b * 24 + cur[b]) * NUM_REL_MOVES + mId];
          }
          const k = packBr(nxt);
          if (!seenBr.has(k)) { seenBr.add(k); q.push(nxt); }
        }
      }
      let axisQTurns = 0, eqHalfTurns = 0, homeDomMoves = 0;
      for (let i = 0; i < homeMoves.length; i++) {
        const mId = homeMoves[i];
        if (REL_MOVES[mId].axis === axis || REL_MOVES[mId].q === 2) homeDomMoves++;
      }
      for (let mId = 0; mId < NUM_REL_MOVES; mId++) {
        if (!(domMask & (1 << mId))) continue;
        if (REL_MOVES[mId].axis === axis && REL_MOVES[mId].q !== 2) axisQTurns++;
        if (REL_MOVES[mId].axis !== axis && REL_MOVES[mId].q === 2) eqHalfTurns++;
      }
      const avgDomBranch = sumLegalDom / seenBr.size;
      if (axisQTurns >= 2 && eqHalfTurns >= 1 && avgDomBranch >= 3.8 && homeDomMoves >= 4) {
        const score = Math.round(avgDomBranch * 1000) + homeDomMoves * 120 + Math.min(seenBr.size, 400);
        candidates.push({ axis, score, avgDomBranch });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    return candidates.map(c => c.axis);
  })();

  // 5. Build Exact Zero-Allocation Bidirectional Goal Neighborhood Ball
  const goalBall = (() => {
    const MAX_GOAL_STATES = options.goalBallStates ?? (rankedDominoAxes.length === 0 ? 55000 : 24000);
    const s0 = model.createSolvedState();
    const scratch = model.createSolvedState();
    const table = new Map(); // BigInt -> (depth << 8) | toGoalMoveId
    table.set(hashState(s0), 0);
    let frontier = [s0];
    let completeRadius = 0;
    let isComplete = false;

    for (let depth = 1; depth <= 22; depth++) {
      const nextFrontier = [];
      let aborted = false;
      for (let i = 0; i < frontier.length; i++) {
        const cur = frontier[i];
        const moves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(cur.blockRot)];
        for (let mi = 0; mi < moves.length; mi++) {
          const mId = moves[mi];
          applyRelMoveInto(cur, scratch, mId);
          const h = hashState(scratch);
          if (!table.has(h)) {
            if (table.size >= MAX_GOAL_STATES) { aborted = true; break; }
            table.set(h, (depth << 8) | REL_MOVE_INV[mId]);
            nextFrontier.push(cloneState(scratch));
          }
        }
        if (aborted) break;
      }
      if (aborted) break;
      completeRadius = depth;
      frontier = nextFrontier;
      if (!frontier.length) { isComplete = true; break; }
    }

    function extractSuffix(st) {
      const out = [];
      let cur = cloneState(st);
      const nxt = model.createSolvedState();
      for (let guard = 0; guard < 32; guard++) {
        const val = table.get(hashState(cur));
        if (val === undefined) return null;
        const depth = val >>> 8;
        if (depth === 0) break;
        const moveId = val & 255;
        out.push(moveId);
        applyRelMoveInto(cur, nxt, moveId);
        const tmp = cur; cur = nxt; nxt.blockRot = tmp.blockRot; nxt.cp = tmp.cp; nxt.co = tmp.co; nxt.ep = tmp.ep; nxt.eo = tmp.eo;
      }
      return model.isStateSolved(cur) ? out : null;
    }

    return { table, completeRadius, isComplete, extractSuffix };
  })();

  // Eagerly build primary Domino engine ONLY if goalBall radius <= 5
  const dominoEngines = new Array(rankedDominoAxes.length).fill(null);
  if (rankedDominoAxes.length > 0 && goalBall.completeRadius <= 5) {
    dominoEngines[0] = buildPuzzleDominoEngine(model, rankedDominoAxes[0], shapeGraph);
  }

  function getDominoEngineAt(idx) {
    if (!dominoEngines[idx]) {
      dominoEngines[idx] = buildPuzzleDominoEngine(model, rankedDominoAxes[idx], shapeGraph);
    }
    return dominoEngines[idx];
  }

  const coldStartupMs = performance.now() - tBuildStart;

  const tmpCPos = new Uint8Array(8);
  const tmpCOri = new Uint8Array(8);
  const tmpEPos = new Uint8Array(12);
  const tmpEOri = new Uint8Array(12);

  function evalHeuristics(st, shapeIdx) {
    for (let s = 0; s < 8; s++) { const c = st.cp[s]; tmpCPos[c] = s; tmpCOri[c] = st.co[s]; }
    for (let s = 0; s < 12; s++) { const e = st.ep[s]; tmpEPos[e] = s; tmpEOri[e] = st.eo[s]; }
    const dShape = shapeGraph.dist[shapeIdx];
    const dBlock = labeledBlockPDB.map.get(labeledBlockPDB.pack(st.blockRot)) ?? dShape;
    const cA = c4A_PDB[rankCorner4(tmpCPos, tmpCOri, 0)];
    const cB = c4B_PDB[rankCorner4(tmpCPos, tmpCOri, 4)];
    const eA = e4A_PDB[rankEdge4(tmpEPos, tmpEOri, 0)];
    const eB = e4B_PDB[rankEdge4(tmpEPos, tmpEOri, 4)];
    const eC = e4C_PDB[rankEdge4(tmpEPos, tmpEOri, 8)];
    const hAdm = Math.max(dShape, dBlock, cA, cB, eA, eB, eC);
    const phi = 4 * dBlock + 2 * (cA + cB + eA + eB + eC);
    return { hAdm, phi, dBlock };
  }

  function simplifyRelMoves(startSt, relIds) {
    let seq = relIds.slice();
    let changed = true;
    while (changed) {
      changed = false;
      const nextSeq = [];
      let cur = startSt;
      for (let i = 0; i < seq.length; i++) {
        const m1 = REL_MOVES[seq[i]];
        if (i + 1 < seq.length) {
          const m2 = REL_MOVES[seq[i + 1]];
          if (m1.axis === m2.axis && m1.relType === m2.relType) {
            const qSum = (m1.q + m2.q) % 4;
            changed = true;
            if (qSum !== 0) {
              const merged = REL_MOVES.findIndex(o => o.axis === m1.axis && o.relType === m1.relType && o.q === qSum);
              nextSeq.push(merged);
              cur = model.applyRelMove(cur, merged);
            }
            i++;
            continue;
          }
          if (m1.axis === m2.axis && m1.q === m2.q && ((m1.relType === 0 && m2.relType === 1) || (m1.relType === 1 && m2.relType === 0))) {
            const legalHere = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(cur.blockRot)];
            const midId = REL_MOVES.findIndex(o => o.axis === m1.axis && o.relType === 2 && o.q === m1.q);
            if (legalHere.includes(midId)) {
              nextSeq.push(midId);
              cur = model.applyRelMove(cur, midId);
              changed = true;
              i++;
              continue;
            }
          }
        }
        nextSeq.push(seq[i]);
        cur = model.applyRelMove(cur, seq[i]);
      }
      seq = nextSeq;
    }
    return seq;
  }

  const MAX_IDA_DEPTH = 56;
  const stStack = Array.from({ length: MAX_IDA_DEPTH + 1 }, () => model.createSolvedState());

  // Stage A: Zero-Allocation Exact Bidirectional IDA* meeting goalBall
  function runExactIDA(startSt, startShape, maxDepth, nodeBudget) {
    if (model.isStateSolved(startSt)) return [];
    const direct = goalBall.extractSuffix(startSt);
    if (direct) return direct;

    stStack[0].blockRot.set(startSt.blockRot);
    stStack[0].cp.set(startSt.cp);
    stStack[0].co.set(startSt.co);
    stStack[0].ep.set(startSt.ep);
    stStack[0].eo.set(startSt.eo);

    let nodes = 0;
    let budgetExceeded = false;
    const path = [];

    function dfs(g, shapeIdx, bound, lastAxis, lastRelType) {
      if (++nodes > nodeBudget) { budgetExceeded = true; return -1; }
      const st = stStack[g];
      const hVal = goalBall.table.get(hashState(st));
      if (hVal !== undefined) {
        const remDepth = hVal >>> 8;
        if (g + remDepth <= bound) {
          const suf = goalBall.extractSuffix(st);
          if (suf) {
            for (let i = 0; i < suf.length; i++) path.push(suf[i]);
            return -2;
          }
        }
      } else if (g + goalBall.completeRadius + 1 > bound) {
        return g + goalBall.completeRadius + 1;
      }

      const { hAdm } = evalHeuristics(st, shapeIdx);
      const f = g + hAdm;
      if (f > bound) return f;

      let minNext = 999;
      const moves = LEGAL_REL_MOVES_BY_BLOCKED6[shapeGraph.blocked6[shapeIdx]];
      const nxtSt = stStack[g + 1];
      for (let i = 0; i < moves.length; i++) {
        const mId = moves[i];
        const m = REL_MOVES[mId];
        if (m.axis === lastAxis && m.relType <= lastRelType) continue;
        const nShape = shapeGraph.next[shapeIdx * NUM_REL_MOVES + mId];
        applyRelMoveInto(st, nxtSt, mId);
        path.push(mId);
        const res = dfs(g + 1, nShape, bound, m.axis, m.relType);
        if (res === -2) return -2;
        path.pop();
        if (budgetExceeded) return -1;
        if (res < minNext) minNext = res;
      }
      return minNext;
    }

    const { hAdm: h0 } = evalHeuristics(stStack[0], startShape);
    let bound = Math.max(h0, goalBall.completeRadius + 1);
    const capDepth = Math.min(maxDepth, MAX_IDA_DEPTH - 1);
    while (bound <= capDepth && !budgetExceeded) {
      const res = dfs(0, startShape, bound, -1, -1);
      if (res === -2) return path;
      if (budgetExceeded || res >= 999) break;
      bound = res;
    }
    return null;
  }

  // Stage B: Two-Tier Fast + Deferred Polar-Axis Domino Two-Phase Search
  function runDominoWithEngine(de, startSt, startShape, maxTotalMs = 320) {
    if (!de) return null;
    const t0 = performance.now();
    const stTab = de.stTab;
    const nAxisDom = stTab.nAxisDom;
    const { DOM_CP_PARITY, DOM_E8_PARITY, DOM_E4_PARITY } = stTab;
    const { coCode: co0, eoCode: eo0, sliceCode: sl0, cpP: cpP0 } = de.encodePhase1(startSt);

    let bestSolution = null;
    let bestLen = 999;
    let fastProbes = 0;
    let solvedProbes = 0;
    let firstSolveTime = -1;
    const MAX_FAST_PROBES = options.maxDominoProbes ?? 320;
    const MAX_SOLVED_PROBES = options.maxSolvedProbes ?? 5;
    const P2_FAST_NODES = options.p2FastNodes ?? 8000;
    const P2_DEEP_NODES = options.p2DeepNodes ?? 200000;
    const REFINEMENT_WINDOW_MS = options.refinementMs ?? 22;
    const deferredProbes = [];
    const p1Path = [];

    function solvePhase2Coords(bIdx0, cCode0, e8Code0, e4Code0, par0, maxP2Depth, p2NodeBudget) {
      if (bIdx0 === 0 && cCode0 === 0 && e8Code0 === 0 && e4Code0 === 0) return { sol: [], exceeded: false };
      const direct = de.p2GoalBall.extractSuffix(bIdx0, cCode0, e8Code0, e4Code0);
      if (direct && direct.length <= maxP2Depth) return { sol: direct, exceeded: false };

      let nodes = 0;
      let exceeded = false;
      const p2Path = [];

      function dfs2(bIdx, cCode, e8Code, e4Code, par, g, bound, lastAxis, lastRelType) {
        if (++nodes > p2NodeBudget) { exceeded = true; return -1; }
        const key = de.packP2(bIdx, cCode, e8Code, e4Code);
        const ballHit = de.p2GoalBall.table.get(key);
        if (ballHit !== undefined) {
          const rem = ballHit >>> 8;
          if (g + rem <= bound) {
            const suf = de.p2GoalBall.extractSuffix(bIdx, cCode, e8Code, e4Code);
            if (suf) {
              for (let i = 0; i < suf.length; i++) p2Path.push(suf[i]);
              return -2;
            }
          }
        } else if (g + de.p2GoalBall.completeRadius + 1 > bound) {
          return g + de.p2GoalBall.completeRadius + 1;
        }

        let h = de.p2CornerPDB[cCode];
        const he8 = de.p2Edge8PDB[e8Code];
        const hbs = de.p2BlockSlice4PDB[bIdx * 24 + e4Code];
        const hbp = de.p2BlockParityPDB[(bIdx << 3) | par];
        if (he8 > h) h = he8;
        if (hbs > h) h = hbs;
        if (hbp > h) h = hbp;
        if (g + h > bound) return g + h;
        if (h === 0 && bIdx === 0 && e4Code === 0) return -2;

        let minNext = 999;
        const dis = de.DOM_BLOCK_LEGAL_DIS[bIdx];
        for (let i = 0; i < dis.length; i++) {
          const dIdx = dis[i];
          const mId = stTab.axisDominoMoves[dIdx];
          const m = REL_MOVES[mId];
          if (m.axis === lastAxis && m.relType <= lastRelType) continue;

          const nb = de.DOM_BLOCK_MOVE[bIdx * nAxisDom + dIdx];
          const nc = stTab.P2_CORNER_MOVE[cCode * nAxisDom + dIdx];
          const ne8 = stTab.P2_EDGE8_MOVE[e8Code * nAxisDom + dIdx];
          const ne4 = stTab.P2_SLICE4_MOVE[e4Code * nAxisDom + dIdx];
          const cpP = ((par >>> 2) & 1) ^ DOM_CP_PARITY[dIdx];
          const e8P = ((par >>> 1) & 1) ^ DOM_E8_PARITY[dIdx];
          const e4P = (par & 1) ^ DOM_E4_PARITY[dIdx];
          const nPar = (cpP << 2) | (e8P << 1) | e4P;

          p2Path.push(mId);
          const res = dfs2(nb, nc, ne8, ne4, nPar, g + 1, bound, m.axis, m.relType);
          if (res === -2) return -2;
          p2Path.pop();
          if (exceeded) return -1;
          if (res < minNext) minNext = res;
        }
        return minNext;
      }

      let bound = Math.max(
        de.p2CornerPDB[cCode0],
        de.p2Edge8PDB[e8Code0],
        de.p2BlockSlice4PDB[bIdx0 * 24 + e4Code0],
        de.p2BlockParityPDB[(bIdx0 << 3) | par0],
        de.p2GoalBall.completeRadius + 1
      );
      while (bound <= maxP2Depth && !exceeded) {
        const res = dfs2(bIdx0, cCode0, e8Code0, e4Code0, par0, 0, bound, -1, -1);
        if (res === -2) return { sol: p2Path, exceeded: false };
        if (exceeded || res >= 999) break;
        bound = res;
      }
      return { sol: null, exceeded };
    }

    let p1Nodes = 0;
    const P1_BUDGET = 1400000;
    const candBuf = model.createSolvedState();
    const tmpBuf = model.createSolvedState();

    function dfs1(shapeIdx, co, eo, sl, cpP, g, bound, lastAxis, lastRelType) {
      if ((++p1Nodes & 2047) === 0) {
        const now = performance.now();
        if (p1Nodes > P1_BUDGET || now - t0 > maxTotalMs) return -1;
        if (bestSolution && now - firstSolveTime > REFINEMENT_WINDOW_MS) return -2;
      }
      const h = de.phase1Heuristic(shapeIdx, co, eo, sl, cpP);
      if (g + h > bound || g + h >= bestLen) return g + h;

      if (co === 0 && eo === 0 && sl === stTab.homeSliceCode && de.isDominoShapeParity[(shapeIdx << 1) | cpP]) {
        let cur = startSt, nxt = candBuf;
        for (let i = 0; i < p1Path.length; i++) {
          applyRelMoveInto(cur, nxt, p1Path[i]);
          cur = nxt;
          nxt = cur === candBuf ? tmpBuf : candBuf;
        }
        const enc = de.encodePhase2(cur);
        if (enc !== null) {
          fastProbes++;
          const maxP2 = Math.min(34, bestLen - g - 1);
          if (maxP2 >= enc.h2) {
            const { sol: p2Sol, exceeded } = solvePhase2Coords(
              enc.bIdx, enc.cCode, enc.e8Code, enc.e4Code, enc.par, maxP2, P2_FAST_NODES
            );
            if (p2Sol) {
              solvedProbes++;
              if (firstSolveTime < 0) firstSolveTime = performance.now();
              const combined = simplifyRelMoves(startSt, [...p1Path, ...p2Sol]);
              if (combined.length < bestLen) {
                bestLen = combined.length;
                bestSolution = combined;
              }
              if (solvedProbes >= MAX_SOLVED_PROBES || fastProbes >= MAX_FAST_PROBES || bestLen <= g + 2) {
                return -2;
              }
            } else if (exceeded && !bestSolution) {
              const rootMove = p1Path.length > 0 ? p1Path[0] : -1;
              const fEst = g + enc.h2;
              let sameRootCnt = 0, worstSameIdx = -1, worstSameF = -1;
              for (let di = 0; di < deferredProbes.length; di++) {
                if (deferredProbes[di].rootMove === rootMove) {
                  sameRootCnt++;
                  if (deferredProbes[di].fEst > worstSameF) {
                    worstSameF = deferredProbes[di].fEst;
                    worstSameIdx = di;
                  }
                }
              }
              if (sameRootCnt < 2 && deferredProbes.length < 12) {
                deferredProbes.push({ g, p1Moves: p1Path.slice(), enc, fEst, rootMove });
              } else if (sameRootCnt >= 2 && worstSameIdx >= 0 && fEst < worstSameF) {
                deferredProbes[worstSameIdx] = { g, p1Moves: p1Path.slice(), enc, fEst, rootMove };
              }
            }
          }
          if (fastProbes >= MAX_FAST_PROBES) return -2;
        }
      }
      if (g === bound) return g + 1;

      let minNext = 999;
      const moves = LEGAL_REL_MOVES_BY_BLOCKED6[shapeGraph.blocked6[shapeIdx]];
      for (let i = 0; i < moves.length; i++) {
        const mId = moves[i];
        const m = REL_MOVES[mId];
        if (m.axis === lastAxis && m.relType <= lastRelType) continue;
        if (g + 1 === bound && de.isDominoMove(mId) && co === 0 && eo === 0 && sl === stTab.homeSliceCode && de.isDominoShape[shapeIdx]) {
          continue;
        }
        const nShape = shapeGraph.next[shapeIdx * NUM_REL_MOVES + mId];
        const nCo = stTab.CO_MOVE[co * NUM_REL_MOVES + mId];
        const nEo = stTab.EO_MOVE[eo * NUM_REL_MOVES + mId];
        const nSl = stTab.SLICE_MOVE[sl * NUM_REL_MOVES + mId];
        const nCpP = cpP ^ MOVE_CP_PARITY[mId];
        p1Path.push(mId);
        const res = dfs1(nShape, nCo, nEo, nSl, nCpP, g + 1, bound, m.axis, m.relType);
        p1Path.pop();
        if (res === -2 || res === -1) return res;
        if (res < minNext) minNext = res;
      }
      return minNext;
    }

    const hInit = de.phase1Heuristic(startShape, co0, eo0, sl0, cpP0);
    if (hInit === 255) return null;
    const p1Deadline = maxTotalMs * 0.72;
    for (let bound = hInit; bound <= Math.min(24, bestLen - 1); bound++) {
      const res = dfs1(startShape, co0, eo0, sl0, cpP0, 0, bound, -1, -1);
      if (res === -2 || res === -1) break;
      const now = performance.now();
      if (now - t0 > p1Deadline) break;
      if (bestSolution && (now - firstSolveTime > REFINEMENT_WINDOW_MS || bound >= hInit + 2)) break;
    }

    // Deep Probe Tier: if fast tier deferred promising probes without solving yet
    if (!bestSolution && deferredProbes.length > 0) {
      deferredProbes.sort((a, b) => a.fEst - b.fEst);
      const maxDeep = Math.min(5, deferredProbes.length);
      for (let i = 0; i < maxDeep; i++) {
        if (performance.now() - t0 > maxTotalMs + 120) break;
        const dp = deferredProbes[i];
        const { sol: p2Sol } = solvePhase2Coords(
          dp.enc.bIdx, dp.enc.cCode, dp.enc.e8Code, dp.enc.e4Code, dp.enc.par, 36, P2_DEEP_NODES
        );
        if (p2Sol) {
          bestSolution = simplifyRelMoves(startSt, [...dp.p1Moves, ...p2Sol]);
          break;
        }
      }
    }

    return bestSolution;
  }

  // Stage C: Bucket-Sorted Parent-Pointer Stratified Beam Search meeting goalBall
  function runStratifiedBeam(startSt, startShape, beamWidth = 900, maxSteps = 130) {
    const visited = new Set([hashState(startSt)]);
    const initEval = evalHeuristics(startSt, startShape);
    const scratch = model.createSolvedState();

    function reconstructBeamPath(leafNode, finalMoveId, suffix) {
      const rev = [];
      if (finalMoveId >= 0) rev.push(finalMoveId);
      let cur = leafNode;
      while (cur && cur.moveId >= 0) {
        rev.push(cur.moveId);
        cur = cur.parent;
      }
      rev.reverse();
      if (suffix) for (let i = 0; i < suffix.length; i++) rev.push(suffix[i]);
      return simplifyRelMoves(startSt, rev);
    }

    let beam = [{
      st: cloneState(startSt),
      shapeIdx: startShape,
      parent: null,
      moveId: -1,
      phi: initEval.phi,
      lastAxis: -1,
      lastRelType: -1,
    }];

    const MAX_PHI_BUCKET = 512;
    const buckets = Array.from({ length: MAX_PHI_BUCKET }, () => []);

    for (let depth = 1; depth <= maxSteps && beam.length > 0; depth++) {
      for (let b = 0; b < MAX_PHI_BUCKET; b++) buckets[b].length = 0;
      let totalCand = 0;

      for (let bi = 0; bi < beam.length; bi++) {
        const node = beam[bi];
        const moves = LEGAL_REL_MOVES_BY_BLOCKED6[shapeGraph.blocked6[node.shapeIdx]];
        for (let mi = 0; mi < moves.length; mi++) {
          const mId = moves[mi];
          const m = REL_MOVES[mId];
          if (m.axis === node.lastAxis && m.relType === node.lastRelType) continue;
          applyRelMoveInto(node.st, scratch, mId);
          const h = hashState(scratch);
          if (goalBall.table.has(h)) {
            const suf = goalBall.extractSuffix(scratch);
            if (suf) return reconstructBeamPath(node, mId, suf);
          }
          if (model.isStateSolved(scratch)) {
            return reconstructBeamPath(node, mId, null);
          }
          if (visited.has(h)) continue;
          visited.add(h);
          const nShape = shapeGraph.next[node.shapeIdx * NUM_REL_MOVES + mId];
          const ev = evalHeuristics(scratch, nShape);
          const pBucket = ev.phi < MAX_PHI_BUCKET ? ev.phi : MAX_PHI_BUCKET - 1;
          buckets[pBucket].push({
            st: cloneState(scratch),
            shapeIdx: nShape,
            parent: node,
            moveId: mId,
            phi: ev.phi,
            lastAxis: m.axis,
            lastRelType: m.relType,
          });
          totalCand++;
        }
      }
      if (totalCand === 0) break;

      const nextBeam = [];
      const eliteTarget = Math.ceil(beamWidth * 0.65);
      const perShapeCount = new Map();
      const capPerShape = Math.max(4, Math.ceil((beamWidth - eliteTarget) / Math.min(32, shapeGraph.numShapes)));
      const overflow = [];

      for (let b = 0; b < MAX_PHI_BUCKET && nextBeam.length < beamWidth; b++) {
        const bucket = buckets[b];
        for (let i = 0; i < bucket.length; i++) {
          const cand = bucket[i];
          if (nextBeam.length < eliteTarget) {
            nextBeam.push(cand);
          } else if (nextBeam.length < beamWidth) {
            const sc = perShapeCount.get(cand.shapeIdx) ?? 0;
            if (sc < capPerShape) {
              perShapeCount.set(cand.shapeIdx, sc + 1);
              nextBeam.push(cand);
            } else if (overflow.length < beamWidth) {
              overflow.push(cand);
            }
          } else {
            break;
          }
        }
      }
      for (let i = 0; i < overflow.length && nextBeam.length < beamWidth; i++) {
        nextBeam.push(overflow[i]);
      }
      beam = nextBeam;
    }
    return null;
  }

  // Post-Optimization: Fast Bounded Local Bidirectional Window Replacement
  function optimizeWindowedPath(startSt, initRelMoves, windowLen = 7) {
    let seq = simplifyRelMoves(startSt, initRelMoves);
    if (seq.length <= 4) return seq;
    const scratch = model.createSolvedState();
    const MAX_FRONTIER = 1200;

    let improved = true;
    let passes = 0;
    while (improved && passes < 2) {
      improved = false;
      passes++;
      const states = [startSt];
      for (let i = 0; i < seq.length; i++) states.push(model.applyRelMove(states[i], seq[i]));

      for (let i = 0; i + 4 <= seq.length; i++) {
        const j = Math.min(seq.length, i + windowLen);
        const curLen = j - i;
        if (curLen <= 2) continue;
        const sA = states[i];
        const sB = states[j];
        const maxRep = curLen - 1;
        const fwdSteps = Math.floor(maxRep / 2);
        const bwdSteps = maxRep - fwdSteps;

        const fwdMap = new Map([[hashState(sA), []]]);
        let fFront = [{ st: sA, path: [] }];
        for (let d = 1; d <= fwdSteps && fFront.length <= MAX_FRONTIER; d++) {
          const nxtF = [];
          for (let fi = 0; fi < fFront.length; fi++) {
            const node = fFront[fi];
            const moves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(node.st.blockRot)];
            for (let mi = 0; mi < moves.length; mi++) {
              const mId = moves[mi];
              applyRelMoveInto(node.st, scratch, mId);
              const h = hashState(scratch);
              if (!fwdMap.has(h)) {
                const p = [...node.path, mId];
                fwdMap.set(h, p);
                if (d < fwdSteps && nxtF.length < MAX_FRONTIER) nxtF.push({ st: cloneState(scratch), path: p });
              }
            }
          }
          fFront = nxtF;
        }

        let replacement = null;
        const hSB = hashState(sB);
        if (fwdMap.has(hSB)) {
          replacement = fwdMap.get(hSB);
        } else {
          const bwdSeen = new Set([hSB]);
          let bFront = [{ st: sB, revMoves: [] }];
          for (let d = 1; d <= bwdSteps && !replacement && bFront.length <= MAX_FRONTIER; d++) {
            const nxtB = [];
            for (let bi = 0; bi < bFront.length; bi++) {
              const node = bFront[bi];
              const moves = LEGAL_REL_MOVES_BY_BLOCKED6[model.blocked6Of(node.st.blockRot)];
              for (let mi = 0; mi < moves.length; mi++) {
                const mId = moves[mi];
                applyRelMoveInto(node.st, scratch, mId);
                const h = hashState(scratch);
                const fwdMove = REL_MOVE_INV[mId];
                if (fwdMap.has(h)) {
                  replacement = [...fwdMap.get(h), fwdMove, ...node.revMoves];
                  break;
                }
                if (d < bwdSteps && !bwdSeen.has(h) && nxtB.length < MAX_FRONTIER) {
                  bwdSeen.add(h);
                  nxtB.push({ st: cloneState(scratch), revMoves: [fwdMove, ...node.revMoves] });
                }
              }
              if (replacement) break;
            }
            bFront = nxtB;
          }
        }

        if (replacement && replacement.length < curLen) {
          seq = simplifyRelMoves(startSt, [...seq.slice(0, i), ...replacement, ...seq.slice(j)]);
          improved = true;
          break;
        }
      }
    }
    return seq;
  }

  /**
   * Solve a state-only snapshot (or simulator pose interface) and return canonical legal world moves.
   */
  function solve(stateOnlyInput, solveOpts = {}) {
    const tStart = performance.now();
    const strippedInput = stripToStateOnlySnapshot(stateOnlyInput);
    const st = model.extractState(strippedInput);
    if (model.isStateSolved(st)) {
      const trivialCheck = verifySolutionOnCleanSimulator(model.spec, strippedInput, []);
      if (!trivialCheck.valid) {
        return { solved: false, moves: null, moveCount: -1, method: `clean-replay-rejected:${trivialCheck.reason}`, elapsedMs: performance.now() - tStart };
      }
      return { solved: true, moves: [], moveCount: 0, method: 'trivial', elapsedMs: performance.now() - tStart };
    }

    const startShape = shapeGraph.indexByBondKey.get(model.bondKeyOf(st.blockRot));
    if (startShape === undefined) {
      return { solved: false, moves: null, moveCount: -1, method: 'unreachable-bond-shape', elapsedMs: performance.now() - tStart };
    }

    let bestRel = null;
    let method = 'none';
    const hasDomino = rankedDominoAxes.length > 0;

    // 1. Exact Optimal Bidirectional IDA*
    const exactMaxDepth = solveOpts.exactMaxDepth ?? (hasDomino && goalBall.completeRadius <= 5 ? 14 : 52);
    const exactBudget = solveOpts.exactNodeBudget ?? (!hasDomino ? 2500000 : (goalBall.completeRadius <= 5 ? 18000 : 850000));
    const exactSol = runExactIDA(st, startShape, exactMaxDepth, exactBudget);
    if (exactSol) {
      bestRel = simplifyRelMoves(st, exactSol);
      method = 'exact-ida-mitm';
    }

    // 2. Polar-Axis Domino Two-Phase Search across ranked qualifying axes (lazy secondary/tertiary)
    for (let ai = 0; !bestRel && ai < rankedDominoAxes.length; ai++) {
      const de = getDominoEngineAt(ai);
      const defaultMs = rankedDominoAxes.length === 1 ? 580 : (ai === 0 ? 420 : 320);
      const budgetMs = solveOpts.maxDominoMs ?? defaultMs;
      const domSol = runDominoWithEngine(de, st, startShape, budgetMs);
      if (domSol) {
        bestRel = optimizeWindowedPath(st, domSol, 7);
        method = `domino-2phase-axis${de.axis}`;
      }
    }

    // 4. Bucket-Sorted Stratified Multi-Orbit Beam Fallback
    if (!bestRel) {
      const beamTiers = solveOpts.beamTiers ?? [[1000, 125], [3200, 175]];
      for (const [w, steps] of beamTiers) {
        const beamSol = runStratifiedBeam(st, startShape, w, steps);
        if (beamSol) {
          bestRel = optimizeWindowedPath(st, beamSol, 8);
          method = `stratified-beam-w${w}`;
          break;
        }
      }
    }

    if (!bestRel) {
      return { solved: false, moves: null, moveCount: -1, method: 'exhausted', elapsedMs: performance.now() - tStart };
    }

    let checkSt = st;
    for (const mId of bestRel) checkSt = model.applyRelMove(checkSt, mId);
    if (!model.isStateSolved(checkSt)) {
      return { solved: false, moves: null, moveCount: -1, method: 'internal-check-failed', elapsedMs: performance.now() - tStart };
    }

    const worldMoves = model.relMovesToSimulatorMoves(st.centerRot, bestRel, st.blockRot);
    if (solveOpts.verifyCleanReplay !== false) {
      const cleanCheck = verifySolutionOnCleanSimulator(model.spec, strippedInput, worldMoves);
      if (!cleanCheck.valid) {
        return {
          solved: false,
          moves: null,
          moveCount: -1,
          method: `clean-replay-rejected:${cleanCheck.reason}`,
          elapsedMs: performance.now() - tStart,
        };
      }
    }
    return {
      solved: true,
      moves: worldMoves,
      moveCount: worldMoves.length,
      method,
      elapsedMs: performance.now() - tStart,
    };
  }

  let maxBondShapeDist = 0;
  for (let i = 0; i < shapeGraph.dist.length; i++) {
    if (shapeGraph.dist[i] > maxBondShapeDist) maxBondShapeDist = shapeGraph.dist[i];
  }
  const recommendedScramble = (() => {
    if (goalBall.isComplete) {
      if (goalBall.completeRadius === 0) return { light: 0, normal: 0, tier: 'locked' };
      if (goalBall.completeRadius <= 6) {
        return { light: Math.max(4, goalBall.completeRadius), normal: Math.max(8, goalBall.completeRadius * 2), tier: 'micro-orbit' };
      }
      return { light: 10, normal: Math.max(18, Math.min(30, goalBall.completeRadius * 2)), tier: 'bounded-complete' };
    }
    if ((shapeGraph.numShapes >= 1000 && rankedDominoAxes.length === 0) || maxBondShapeDist >= 14) {
      return { light: 20, normal: 45, tier: 'corridor' };
    }
    if (rankedDominoAxes.length > 0 && goalBall.completeRadius <= 5) {
      return { light: 14, normal: 30, tier: 'high-entropy' };
    }
    if (rankedDominoAxes.length > 0 && goalBall.completeRadius === 6 && shapeGraph.numShapes >= 20) {
      return { light: 12, normal: 25, tier: 'medium-entropy' };
    }
    return { light: 10, normal: 20, tier: 'compact-bandaged' };
  })();

  return {
    id: model.id,
    name: model.name,
    coldStartupMs,
    numBondShapes: shapeGraph.numShapes,
    maxBondShapeDist,
    goalBallSize: goalBall.table.size,
    goalBallRadius: goalBall.completeRadius,
    goalBallIsComplete: goalBall.isComplete,
    hasDominoEngine: rankedDominoAxes.length > 0,
    dominoAxis: rankedDominoAxes[0] ?? -1,
    rankedDominoAxes,
    dominoBlockStates: dominoEngines[0] ? dominoEngines[0].numDomBlocks : 0,
    p2GoalBallSize: dominoEngines[0] ? dominoEngines[0].p2GoalBall.table.size : 0,
    p2GoalBallRadius: dominoEngines[0] ? dominoEngines[0].p2GoalBall.completeRadius : 0,
    p2GoalBallIsComplete: dominoEngines[0] ? dominoEngines[0].p2GoalBall.isComplete : false,
    recommendedScramble,
    solve,
  };
}
