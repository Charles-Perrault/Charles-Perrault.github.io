// Exact discrete Center-Cross-Frame model for Fixed Bandaged 3x3x3 puzzles
// Compatible with Cube Lab's dynamic-simulator.mjs (including fused wide turns and middle slices).

export const GRID = [0, 1, 2];

export const idxOf = (x, y, z) => x * 9 + y * 3 + z;
export const coordOf = idx => [Math.floor(idx / 9), Math.floor(idx / 3) % 3, idx % 3];

function rotDirOnce([x, y, z], axis) {
  if (axis === 0) return [x, -z, y];
  if (axis === 1) return [z, y, -x];
  return [-y, x, z];
}

function mul3(a, b) {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

function axisRotMat3(axis, q) {
  let ex = [1, 0, 0], ey = [0, 1, 0], ez = [0, 0, 1];
  const steps = ((q % 4) + 4) % 4;
  for (let i = 0; i < steps; i++) {
    ex = rotDirOnce(ex, axis);
    ey = rotDirOnce(ey, axis);
    ez = rotDirOnce(ez, axis);
  }
  return [
    ex[0], ey[0], ez[0],
    ex[1], ey[1], ez[1],
    ex[2], ey[2], ez[2],
  ];
}

// Build the 24-element cube rotation group SO(3)
export const ROTS = [];
const ROT_INDEX_BY_KEY = new Map();
{
  const id = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  ROTS.push(id);
  ROT_INDEX_BY_KEY.set(id.join(','), 0);
  for (let head = 0; head < ROTS.length; head++) {
    const cur = ROTS[head];
    for (let a = 0; a < 3; a++) {
      const nxt = mul3(axisRotMat3(a, 1), cur);
      const k = nxt.join(',');
      if (!ROT_INDEX_BY_KEY.has(k)) {
        ROT_INDEX_BY_KEY.set(k, ROTS.length);
        ROTS.push(nxt);
      }
    }
  }
}

export const MUL_ROT = new Uint8Array(24 * 24);
export const INV_ROT = new Uint8Array(24);
for (let i = 0; i < 24; i++) {
  for (let j = 0; j < 24; j++) {
    const p = ROT_INDEX_BY_KEY.get(mul3(ROTS[i], ROTS[j]).join(','));
    MUL_ROT[i * 24 + j] = p;
    if (p === 0) INV_ROT[i] = j;
  }
}

// AXIS_ROT[axis * 4 + q] -> rotation index in 0..23 for world rotation around axis by q*90deg
export const AXIS_ROT = new Uint8Array(12);
for (let a = 0; a < 3; a++) {
  for (let q = 0; q < 4; q++) {
    AXIS_ROT[a * 4 + q] = ROT_INDEX_BY_KEY.get(axisRotMat3(a, q).join(','));
  }
}

// Action of each r in 0..23 on the 27 grid voxels 0..26
export const ROT_VOXEL = new Uint8Array(24 * 27);
for (let r = 0; r < 24; r++) {
  const m = ROTS[r];
  for (let v = 0; v < 27; v++) {
    const [gx, gy, gz] = coordOf(v);
    const x = gx - 1, y = gy - 1, z = gz - 1;
    const nx = m[0] * x + m[1] * y + m[2] * z + 1;
    const ny = m[3] * x + m[4] * y + m[5] * z + 1;
    const nz = m[6] * x + m[7] * y + m[8] * z + 1;
    ROT_VOXEL[r * 27 + v] = idxOf(nx, ny, nz);
  }
}

// Canonical 8 corners, 12 edges, 6 face-centers
export const CORNER_VOXELS = [];
export const EDGE_VOXELS = [];
export const CENTER_VOXELS = [
  idxOf(0, 1, 1), // -X
  idxOf(2, 1, 1), // +X
  idxOf(1, 0, 1), // -Y
  idxOf(1, 2, 1), // +Y
  idxOf(1, 1, 0), // -Z
  idxOf(1, 1, 2), // +Z
];

export const VOXEL_TO_CORNER = new Int8Array(27).fill(-1);
export const VOXEL_TO_EDGE = new Int8Array(27).fill(-1);
for (let v = 0; v < 27; v++) {
  const [x, y, z] = coordOf(v);
  const ext = (x !== 1 ? 1 : 0) + (y !== 1 ? 1 : 0) + (z !== 1 ? 1 : 0);
  if (ext === 3) {
    VOXEL_TO_CORNER[v] = CORNER_VOXELS.length;
    CORNER_VOXELS.push(v);
  } else if (ext === 2) {
    VOXEL_TO_EDGE[v] = EDGE_VOXELS.length;
    EDGE_VOXELS.push(v);
  }
}

// Standard cubie orientation conventions:
// Corner orientation (0..2): which axis of the corner cubie's home Y-sticker (+Y/-Y, axis 1) currently points along:
//   0 -> world Y (axis 1), 1 -> world Z/X cyclic, 2 -> other.
// Edge orientation (0..1): for each (homeEdge, rot) pair, we define a canonical reference sticker axis
//   (Y-axis sticker if the edge has y!=1, else Z-axis sticker for equatorial y==1 edges) so that:
//   - U/D (axis 1) and L/R (axis 0) quarter turns preserve eo or flip cleanly (specifically, let's compute
//     exact transition tables directly from ROTS so orientation is 100% group-theoretically exact!).
export const CORNER_SLOT_FROM_HOME_ROT = new Uint8Array(8 * 24);
export const CORNER_ORI_FROM_HOME_ROT = new Uint8Array(8 * 24);
export const HOME_ROT_FROM_CORNER = new Uint8Array(8 * 8 * 3);

for (let homeC = 0; homeC < 8; homeC++) {
  const hv = CORNER_VOXELS[homeC];
  for (let r = 0; r < 24; r++) {
    const slotV = ROT_VOXEL[r * 27 + hv];
    const slotC = VOXEL_TO_CORNER[slotV];
    const m = ROTS[r];
    // Home Y-axis unit vector is [0,1,0], transformed to [m[1], m[4], m[7]]
    // Let's assign ori based on where home Y-axis lands relative to slot chirality:
    let ori;
    if (m[4] !== 0) ori = 0;
    else {
      const [sx, sy, sz] = coordOf(slotV).map(c => (c === 2 ? 1 : -1));
      const slotSign = sx * sy * sz;
      if (m[1] !== 0) ori = slotSign === 1 ? 2 : 1; // home Y landed on X
      else ori = slotSign === 1 ? 1 : 2;            // home Y landed on Z
    }
    CORNER_SLOT_FROM_HOME_ROT[homeC * 24 + r] = slotC;
    CORNER_ORI_FROM_HOME_ROT[homeC * 24 + r] = ori;
    HOME_ROT_FROM_CORNER[(homeC * 8 + slotC) * 3 + ori] = r;
  }
}

export const EDGE_SLOT_FROM_HOME_ROT = new Uint8Array(12 * 24);
export const EDGE_ORI_FROM_HOME_ROT = new Uint8Array(12 * 24);
export const HOME_ROT_FROM_EDGE = new Uint8Array(12 * 12 * 2);

function edgePrimaryAxis(v) {
  const [, y] = coordOf(v);
  return y !== 1 ? 1 : 2; // U/D edges use Y sticker; E-slice edges use Z sticker
}

for (let homeE = 0; homeE < 12; homeE++) {
  const hv = EDGE_VOXELS[homeE];
  const pAxis = edgePrimaryAxis(hv);
  for (let r = 0; r < 24; r++) {
    const slotV = ROT_VOXEL[r * 27 + hv];
    const slotE = VOXEL_TO_EDGE[slotV];
    const sAxis = edgePrimaryAxis(slotV);
    const m = ROTS[r];
    // Where did home primary axis vector land? Column pAxis of m is [m[pAxis], m[3+pAxis], m[6+pAxis]]
    const landedOnSlotPrimary = m[sAxis * 3 + pAxis] !== 0;
    const ori = landedOnSlotPrimary ? 0 : 1;
    EDGE_SLOT_FROM_HOME_ROT[homeE * 24 + r] = slotE;
    EDGE_ORI_FROM_HOME_ROT[homeE * 24 + r] = ori;
    HOME_ROT_FROM_EDGE[(homeE * 12 + slotE) * 2 + ori] = r;
  }
}

// Precompute the 15 relative slice transitions in the Center-Cross Frame:
// On each axis a in {0,1,2}:
//   relType 0: mask=1 (layer 0, '100') by q in {1,2,3} -> centers fixed (dCenterRot = 0)
//   relType 1: mask=4 (layer 2, '001') by q in {1,2,3} -> centers fixed (dCenterRot = 0)
//   relType 2: mask=5 (layers 0&2, '101', i.e. middle slice '010' by -q in world!) ->
//              in world, layer 1 turns by wq = (4 - q)%4, so dCenterRot = AXIS_ROT[a*4 + wq]
export const REL_MOVES = [];
for (let axis = 0; axis < 3; axis++) {
  for (const [relType, layerMask] of [[0, 1], [1, 4], [2, 5]]) {
    for (const q of [1, 2, 3]) {
      const rotIdx = AXIS_ROT[axis * 4 + q];
      // Precompute effect on corners (slot -> newSlot, oriDelta) and edges (slot -> newSlot, oriFlip)
      const cPerm = new Uint8Array(8);
      const cTwist = new Uint8Array(8);
      for (let slot = 0; slot < 8; slot++) {
        const v = CORNER_VOXELS[slot];
        const c = coordOf(v)[axis];
        if (layerMask & (1 << c)) {
          // Take a home corner at slot with ori=0 (its rot is 0 if home=slot), apply rotIdx:
          const rNew = rotIdx; // since homeC == slot has identity r=0
          cPerm[slot] = CORNER_SLOT_FROM_HOME_ROT[slot * 24 + rNew];
          cTwist[slot] = CORNER_ORI_FROM_HOME_ROT[slot * 24 + rNew];
        } else {
          cPerm[slot] = slot;
          cTwist[slot] = 0;
        }
      }
      const ePerm = new Uint8Array(12);
      const eFlip = new Uint8Array(12);
      for (let slot = 0; slot < 12; slot++) {
        const v = EDGE_VOXELS[slot];
        const c = coordOf(v)[axis];
        if (layerMask & (1 << c)) {
          const rNew = rotIdx;
          ePerm[slot] = EDGE_SLOT_FROM_HOME_ROT[slot * 24 + rNew];
          eFlip[slot] = EDGE_ORI_FROM_HOME_ROT[slot * 24 + rNew];
        } else {
          ePerm[slot] = slot;
          eFlip[slot] = 0;
        }
      }
      REL_MOVES.push({
        id: REL_MOVES.length,
        axis,
        relType,   // 0 -> L0 ('100'), 1 -> L2 ('001'), 2 -> Middle ('101' rel / '010' world)
        layerMask, // 3-bit mask of layers moving in Center-Cross Frame
        q,         // quarter turns 1 (+90), 2 (180), 3 (-90) in Center-Cross Frame
        rotIdx,
        cPerm,
        cTwist,
        ePerm,
        eFlip,
      });
    }
  }
}

export const NUM_REL_MOVES = REL_MOVES.length;

// Inverse of each REL_MOVE
export const REL_MOVE_INV = Uint8Array.from(REL_MOVES, m =>
  REL_MOVES.findIndex(o => o.axis === m.axis && o.relType === m.relType && o.q === (4 - m.q) % 4)
);

// For each blocked6 in 0..63, which REL_MOVES ids are legal?
// On axis a, bits are b0 = (blocked6 >> (2*a)) & 1, b1 = (blocked6 >> (2*a+1)) & 1:
//   !b0 && !b1 -> relType 0, 1, 2 all legal! (9 moves)
//    b0 && !b1 -> plane 0 blocked, plane 1 free -> in Center-Cross Frame, ONLY relType 1 (layer 2, '001') is free!
//                 (Remember: world '110' wide turn IS relType 1 in Center-Cross Frame!)
//   !b0 &&  b1 -> plane 0 free, plane 1 blocked -> in Center-Cross Frame, ONLY relType 0 (layer 0, '100') is free!
//                 (Remember: world '011' wide turn IS relType 0 in Center-Cross Frame!)
//    b0 &&  b1 -> axis completely blocked! (0 moves)
export const LEGAL_REL_MOVES_BY_BLOCKED6 = Array.from({ length: 64 }, (_, blocked6) => {
  const list = [];
  for (let a = 0; a < 3; a++) {
    const b0 = (blocked6 >> (2 * a)) & 1;
    const b1 = (blocked6 >> (2 * a + 1)) & 1;
    if (b0 && b1) continue;
    for (const m of REL_MOVES) {
      if (m.axis !== a) continue;
      if (!b0 && !b1) list.push(m.id);
      else if (b0 && !b1 && m.relType === 1) list.push(m.id);
      else if (!b0 && b1 && m.relType === 0) list.push(m.id);
    }
  }
  return Uint8Array.from(list);
});

// Convert a 4x4 row-major simulator pose matrix (around origin) to rotation index 0..23
export function mat4ToRotIdx(mat4) {
  const r = [
    Math.round(mat4[0]), Math.round(mat4[1]), Math.round(mat4[2]),
    Math.round(mat4[4]), Math.round(mat4[5]), Math.round(mat4[6]),
    Math.round(mat4[8]), Math.round(mat4[9]), Math.round(mat4[10]),
  ];
  const idx = ROT_INDEX_BY_KEY.get(r.join(','));
  if (idx === undefined) {
    throw new Error(`Pose matrix is not a valid cubic rotation: ${r.join(',')}`);
  }
  return idx;
}

export function mulMat4RowMajor(a, b) {
  const out = new Array(16);
  for (let r = 0; r < 4; r++) {
    const r4 = r * 4;
    for (let c = 0; c < 4; c++) {
      out[r4 + c] =
        a[r4] * b[c] +
        a[r4 + 1] * b[c + 4] +
        a[r4 + 2] * b[c + 8] +
        a[r4 + 3] * b[c + 12];
    }
  }
  return out;
}

/**
 * Compile a declarative Bandaged-3 puzzle spec into a fast Center-Cross-Frame model.
 */
export function compileBandagedModel(rawSpec) {
  const spec = rawSpec.spec ?? rawSpec;
  const parts = spec.parts;

  const partBoxes = parts.map((p, idx) => {
    const xs = p.vertices.map(v => Math.round(v[0] * 3 + 1.5));
    const ys = p.vertices.map(v => Math.round(v[1] * 3 + 1.5));
    const zs = p.vertices.map(v => Math.round(v[2] * 3 + 1.5));
    const ox = Math.min(...xs), oy = Math.min(...ys), oz = Math.min(...zs);
    const wx = Math.max(...xs) - ox, wy = Math.max(...ys) - oy, wz = Math.max(...zs) - oz;
    const voxels = [];
    for (let dx = 0; dx < wx; dx++)
      for (let dy = 0; dy < wy; dy++)
        for (let dz = 0; dz < wz; dz++)
          voxels.push(idxOf(ox + dx, oy + dy, oz + dz));
    voxels.sort((a, b) => a - b);
    return { idx, size: [wx, wy, wz], origin: [ox, oy, oz], vol: wx * wy * wz, voxels };
  });

  // Map every voxel 0..26 (except possibly uncovered core 13) to its owning part index
  const voxelOwner = new Int16Array(27).fill(-1);
  for (const b of partBoxes) {
    for (const v of b.voxels) voxelOwner[v] = b.idx;
  }

  // Multi-voxel blocks
  const blocks = partBoxes.filter(b => b.vol > 1);
  const numBlocks = blocks.length;

  // Precompute BLOCK_PLANES[b * 24 + r] (6-bit plane blocking mask) and BLOCK_ANCHOR_VOXEL[b * 24 + r]
  // Also precompute internal adjacency bond bitmask (54 bits -> two 27-bit ints lo, hi) for unlabeled shape hashing!
  // Adjacencies: 54 directed/undirected internal face bonds:
  //   X-bonds: (x in 0..1, y in 0..2, z in 0..2) -> 18 bonds (indices 0..17)
  //   Y-bonds: (x in 0..2, y in 0..1, z in 0..2) -> 18 bonds (indices 18..35)
  //   Z-bonds: (x in 0..2, y in 0..2, z in 0..1) -> 18 bonds (indices 36..53)
  const BLOCK_PLANES = new Uint8Array(numBlocks * 24);
  const BLOCK_ANCHOR = new Uint8Array(numBlocks * 24);
  const BLOCK_BOND_LO = new Uint32Array(numBlocks * 24); // bonds 0..26
  const BLOCK_BOND_HI = new Uint32Array(numBlocks * 24); // bonds 27..53

  const setBond = (bIdx, r, bondId) => {
    if (bondId < 27) BLOCK_BOND_LO[bIdx * 24 + r] |= (1 << bondId);
    else BLOCK_BOND_HI[bIdx * 24 + r] |= (1 << (bondId - 27));
  };

  for (let b = 0; b < numBlocks; b++) {
    const homeVox = blocks[b].voxels;
    for (let r = 0; r < 24; r++) {
      let planes = 0;
      const vSet = new Uint8Array(27);
      const curVox = homeVox.map(hv => {
        const v = ROT_VOXEL[r * 27 + hv];
        vSet[v] = 1;
        return v;
      });
      BLOCK_ANCHOR[b * 24 + r] = curVox[0];
      for (let a = 0; a < 3; a++) {
        let m = 0;
        for (const v of curVox) m |= (1 << coordOf(v)[a]);
        if ((m & 3) === 3) planes |= (1 << (2 * a));
        if ((m & 6) === 6) planes |= (1 << (2 * a + 1));
      }
      BLOCK_PLANES[b * 24 + r] = planes;

      // Internal bonds within this rigid block
      for (let x = 0; x < 3; x++) {
        for (let y = 0; y < 3; y++) {
          for (let z = 0; z < 3; z++) {
            const v = idxOf(x, y, z);
            if (!vSet[v]) continue;
            if (x < 2 && vSet[idxOf(x + 1, y, z)]) setBond(b, r, x * 9 + y * 3 + z);
            if (y < 2 && vSet[idxOf(x, y + 1, z)]) setBond(b, r, 18 + y * 9 + x * 3 + z);
            if (z < 2 && vSet[idxOf(x, y, z + 1)]) setBond(b, r, 36 + z * 9 + x * 3 + y);
          }
        }
      }
    }
  }

  // Precompute BLOCK_NEXT_ROT[(b * 24 + r) * NUM_REL_MOVES + relMoveId]
  const BLOCK_NEXT_ROT = new Uint8Array(numBlocks * 24 * NUM_REL_MOVES);
  for (let b = 0; b < numBlocks; b++) {
    for (let r = 0; r < 24; r++) {
      const anchorV = BLOCK_ANCHOR[b * 24 + r];
      const coords = coordOf(anchorV);
      for (let mId = 0; mId < NUM_REL_MOVES; mId++) {
        const m = REL_MOVES[mId];
        if (m.layerMask & (1 << coords[m.axis])) {
          BLOCK_NEXT_ROT[(b * 24 + r) * NUM_REL_MOVES + mId] = MUL_ROT[m.rotIdx * 24 + r];
        } else {
          BLOCK_NEXT_ROT[(b * 24 + r) * NUM_REL_MOVES + mId] = r;
        }
      }
    }
  }

  // Extract world part rotations [0..23] from either a simulator instance or a { framePose, partPoses } snapshot
  function extractWorldPartRots(simOrSnap) {
    let framePose, partPoses;
    if (typeof simOrSnap.getFramePose === 'function') {
      framePose = simOrSnap.getFramePose();
      partPoses = simOrSnap.getPartPoses();
    } else if (simOrSnap.framePose && simOrSnap.partPoses) {
      framePose = simOrSnap.framePose;
      partPoses = simOrSnap.partPoses;
    } else {
      throw new TypeError('Expected simulator instance or { framePose, partPoses } state snapshot.');
    }
    if (partPoses.length !== parts.length) {
      throw new RangeError(`Snapshot part count ${partPoses.length} !== spec part count ${parts.length}.`);
    }
    const fRot = mat4ToRotIdx(framePose);
    const out = new Uint8Array(parts.length);
    for (let p = 0; p < parts.length; p++) {
      out[p] = MUL_ROT[fRot * 24 + mat4ToRotIdx(partPoses[p])];
    }
    return out;
  }

  // Determine Center-Cross global rotation C_centers in 0..23 from world part rotations
  // Where did the -X center (voxel 0,1,1) and -Y center (voxel 1,0,1) land in world space?
  const negXPart = voxelOwner[CENTER_VOXELS[0]];
  const negYPart = voxelOwner[CENTER_VOXELS[2]];
  const CENTER_CROSS_LOOKUP = new Int8Array(27 * 27).fill(-1);
  for (let r = 0; r < 24; r++) {
    const vx = ROT_VOXEL[r * 27 + CENTER_VOXELS[0]];
    const vy = ROT_VOXEL[r * 27 + CENTER_VOXELS[2]];
    CENTER_CROSS_LOOKUP[vx * 27 + vy] = r;
  }

  function extractState(simOrSnap) {
    const worldPartRots = extractWorldPartRots(simOrSnap);
    const vx = ROT_VOXEL[worldPartRots[negXPart] * 27 + CENTER_VOXELS[0]];
    const vy = ROT_VOXEL[worldPartRots[negYPart] * 27 + CENTER_VOXELS[2]];
    const centerRot = CENTER_CROSS_LOOKUP[vx * 27 + vy];
    if (centerRot < 0) throw new Error('Invalid center-cross geometry in state.');
    const invCenter = INV_ROT[centerRot];

    const blockRot = new Uint8Array(numBlocks);
    for (let b = 0; b < numBlocks; b++) {
      blockRot[b] = MUL_ROT[invCenter * 24 + worldPartRots[blocks[b].idx]];
    }

    // cp[slot] = homeCorner sitting at slot; co[slot] = its orientation at slot
    const cp = new Uint8Array(8);
    const co = new Uint8Array(8);
    for (let homeC = 0; homeC < 8; homeC++) {
      const owner = voxelOwner[CORNER_VOXELS[homeC]];
      const relR = MUL_ROT[invCenter * 24 + worldPartRots[owner]];
      const slot = CORNER_SLOT_FROM_HOME_ROT[homeC * 24 + relR];
      cp[slot] = homeC;
      co[slot] = CORNER_ORI_FROM_HOME_ROT[homeC * 24 + relR];
    }

    const ep = new Uint8Array(12);
    const eo = new Uint8Array(12);
    for (let homeE = 0; homeE < 12; homeE++) {
      const owner = voxelOwner[EDGE_VOXELS[homeE]];
      const relR = MUL_ROT[invCenter * 24 + worldPartRots[owner]];
      const slot = EDGE_SLOT_FROM_HOME_ROT[homeE * 24 + relR];
      ep[slot] = homeE;
      eo[slot] = EDGE_ORI_FROM_HOME_ROT[homeE * 24 + relR];
    }

    return { centerRot, blockRot, cp, co, ep, eo };
  }

  function createSolvedState() {
    return {
      centerRot: 0,
      blockRot: new Uint8Array(numBlocks),
      cp: Uint8Array.from({ length: 8 }, (_, i) => i),
      co: new Uint8Array(8),
      ep: Uint8Array.from({ length: 12 }, (_, i) => i),
      eo: new Uint8Array(12),
    };
  }

  function isStateSolved(st) {
    for (let i = 0; i < 8; i++) if (st.cp[i] !== i || st.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (st.ep[i] !== i || st.eo[i] !== 0) return false;
    return true;
  }

  function blocked6Of(blockRot) {
    let b6 = 0;
    for (let b = 0; b < numBlocks; b++) {
      b6 |= BLOCK_PLANES[b * 24 + blockRot[b]];
    }
    return b6;
  }

  function bondKeyOf(blockRot) {
    let lo = 0, hi = 0;
    for (let b = 0; b < numBlocks; b++) {
      const idx = b * 24 + blockRot[b];
      lo |= BLOCK_BOND_LO[idx];
      hi |= BLOCK_BOND_HI[idx];
    }
    return (BigInt(hi >>> 0) << 27n) | BigInt(lo >>> 0);
  }

  function applyRelMove(st, relMoveId) {
    const m = REL_MOVES[relMoveId];
    const blockRot = new Uint8Array(numBlocks);
    for (let b = 0; b < numBlocks; b++) {
      blockRot[b] = BLOCK_NEXT_ROT[(b * 24 + st.blockRot[b]) * NUM_REL_MOVES + relMoveId];
    }
    const cp = st.cp.slice();
    const co = st.co.slice();
    for (let s = 0; s < 8; s++) {
      const ns = m.cPerm[s];
      if (ns !== s || m.cTwist[s] !== 0) {
        cp[ns] = st.cp[s];
        co[ns] = (st.co[s] + m.cTwist[s]) % 3;
      }
    }
    const ep = st.ep.slice();
    const eo = st.eo.slice();
    for (let s = 0; s < 12; s++) {
      const ns = m.ePerm[s];
      if (ns !== s || m.eFlip[s] !== 0) {
        ep[ns] = st.ep[s];
        eo[ns] = st.eo[s] ^ m.eFlip[s];
      }
    }
    return { centerRot: st.centerRot, blockRot, cp, co, ep, eo };
  }

  /**
   * Convert a sequence of Center-Cross relative move IDs into exact legal world moves
   * for dynamic-simulator.mjs starting from initial centerRot.
   *
   * Optionally prefers wide vs single turns on half-blocked axes if steerToHomeOrientation is true.
   */
  function relMovesToSimulatorMoves(initialCenterRot, relMoveIds, initialBlockRot = null) {
    let cRot = initialCenterRot;
    let curBlockRot = initialBlockRot ? initialBlockRot.slice() : null;
    const out = [];

    for (const mId of relMoveIds) {
      const m = REL_MOVES[mId];
      // Map Center-Cross axis m.axis through current cRot:
      // Column m.axis of ROTS[cRot] is [mat[m.axis], mat[3+m.axis], mat[6+m.axis]]
      const mat = ROTS[cRot];
      let wAxis = 0, sign = 1;
      for (let a = 0; a < 3; a++) {
        const v = mat[a * 3 + m.axis];
        if (v !== 0) { wAxis = a; sign = v; break; }
      }

      // Determine world seed layer (0, 1, or 2) and world quarter-turns wq in {1, 2, 3}
      // Note: if m.relType === 0 (rel layer 0 moves by +q, centers fixed):
      //   In world frame, outer layer (0 if sign=+1 else 2) moves by sign*q (centers don't move -> cRot unchanged).
      //   (Or if the OTHER plane is blocked, wide turn on the opposite side is also legal, which rotates cRot.)
      //   Wait: the outer layer corresponding to m.relType is ALWAYS legal whenever mId is legal!
      let wLayer, wq, cRotUpdates = false;
      if (m.relType === 0) {
        wLayer = sign === 1 ? 0 : 2;
        wq = sign === 1 ? m.q : (4 - m.q) % 4;
      } else if (m.relType === 1) {
        wLayer = sign === 1 ? 2 : 0;
        wq = sign === 1 ? m.q : (4 - m.q) % 4;
      } else {
        // m.relType === 2: rel layers 0 & 2 move by +q <=> world middle layer 1 moves by -q in rel frame!
        wLayer = 1;
        const relSliceQ = (4 - m.q) % 4;
        wq = sign === 1 ? relSliceQ : (4 - relSliceQ) % 4;
        cRotUpdates = true;
      }

      if (cRotUpdates) {
        cRot = MUL_ROT[AXIS_ROT[wAxis * 4 + wq] * 24 + cRot];
      }
      if (curBlockRot) {
        const nxt = new Uint8Array(numBlocks);
        for (let b = 0; b < numBlocks; b++) {
          nxt[b] = BLOCK_NEXT_ROT[(b * 24 + curBlockRot[b]) * NUM_REL_MOVES + mId];
        }
        curBlockRot = nxt;
      }

      const angle = wq === 1 ? Math.PI / 2 : wq === 2 ? Math.PI : -Math.PI / 2;
      const layers = [wLayer === 0, wLayer === 1, wLayer === 2];
      out.push({
        axisNo: wAxis,
        layer: wLayer,
        layers,
        angle,
        moveIndex: wAxis * 3 + wLayer,
        name: `Axis ${wAxis + 1} · L${wLayer + 1}`,
      });
    }
    return out;
  }

  return {
    id: spec.id,
    name: spec.name,
    spec,
    parts,
    partBoxes,
    blocks,
    numBlocks,
    voxelOwner,
    BLOCK_PLANES,
    BLOCK_ANCHOR,
    BLOCK_BOND_LO,
    BLOCK_BOND_HI,
    BLOCK_NEXT_ROT,
    extractState,
    createSolvedState,
    isStateSolved,
    blocked6Of,
    bondKeyOf,
    applyRelMove,
    relMovesToSimulatorMoves,
  };
}
