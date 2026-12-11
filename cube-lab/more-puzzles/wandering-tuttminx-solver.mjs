import { inTurn, spatialPuzzle } from './model.mjs?v=10';
import { wanderingTuttminx } from './wandering-tuttminx.mjs?v=solid-pointers-1';
import { solveTutt } from './tutt-solver.mjs?v=2';

const FACE_COUNT = 32;
const STICKER_COUNT = 392;
const DIRS = [1, -1];
const SAFETY_MARGIN_MS = 180;
const STAGE2_MAX_MS = 1400;
const STAGE2_LB_CAP = 14;

const mod = (x, n) => ((x % n) + n) % n;
const pack64 = (lo, hi) => (BigInt(hi) << 32n) | BigInt(lo);
const nowMs = () => Date.now();

let cachedContext = null;

function snapshotCopy(snapshot) {
  if (
    !snapshot?.shell ||
    !snapshot?.gear ||
    snapshot.shell.length !== STICKER_COUNT ||
    snapshot.gear.length !== FACE_COUNT
  ) {
    throw new TypeError('Expected an imported Wandering Tuttminx {shell, gear} state.');
  }
  const shell = Uint8Array.from(snapshot.shell);
  const gear = Uint8Array.from(snapshot.gear);
  for (let f = 0; f < FACE_COUNT; f++) {
    if (gear[f] % 2 !== 0) {
      throw new Error('Imported state has an unreachable odd gear phase.');
    }
  }
  return { shell, gear };
}

export function replayWanderingSolution(puzzle, snapshot, ids) {
  puzzle.restore({ shell: snapshot.shell.slice(), gear: snapshot.gear.slice() });
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const moveIdx = id >> 1;
    if (moveIdx < 0 || moveIdx >= puzzle.moves.length) return false;
    puzzle.turn(puzzle.moves[moveIdx], (id & 1) ? -1 : 1);
  }
  return puzzle.isSolved();
}

function idsToMoves(ids) {
  const out = new Array(ids.length);
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    out[i] = { index: id >> 1, direction: (id & 1) ? -1 : 1 };
  }
  return out;
}

function buildBaseTables() {
  const t0 = nowMs();
  const puzzle = wanderingTuttminx();
  const shellModel = spatialPuzzle('tuttminx', 2);
  const home = shellModel.home.slice();
  const shellOrders = Uint8Array.from({ length: FACE_COUNT }, (_, f) => shellModel.moves[f].order);
  const gearTeeth = Uint8Array.from(puzzle.gearTeeth);
  const neighbors = puzzle.neighbors;

  for (let f = 0; f < FACE_COUNT; f++) {
    if (gearTeeth[f] !== 10 && gearTeeth[f] !== 12) {
      throw new Error(`Unexpected gear tooth count ${gearTeeth[f]} on face ${f}.`);
    }
  }

  // Dual face-graph shortest paths for Phi_1 potential
  const faceDist = Array.from({ length: FACE_COUNT }, (_, i) =>
    Uint8Array.from({ length: FACE_COUNT }, (_, j) => (i === j ? 0 : 99)),
  );
  for (let i = 0; i < FACE_COUNT; i++) {
    for (const j of neighbors[i]) faceDist[i][j] = 1;
  }
  for (let k = 0; k < FACE_COUNT; k++) {
    for (let i = 0; i < FACE_COUNT; i++) {
      for (let j = 0; j < FACE_COUNT; j++) {
        if (faceDist[i][k] + faceDist[k][j] < faceDist[i][j]) {
          faceDist[i][j] = faceDist[i][k] + faceDist[k][j];
        }
      }
    }
  }

  // Split-byte (lo, hi) 16-bit sticker permutation recovery without Uint8 aliasing
  const shellActions = [];
  const shellDest = [];
  for (let f = 0; f < FACE_COUNT; f++) {
    shellModel.state.forEach((_, id) => { shellModel.state[id] = id & 255; });
    shellModel.turn(shellModel.moves[f], 1);
    const lo = shellModel.state.slice();
    shellModel.state.forEach((_, id) => { shellModel.state[id] = id >> 8; });
    shellModel.turn(shellModel.moves[f], 1);
    const hi = shellModel.state.slice();
    const to = [];
    const src = [];
    const fDest = new Uint16Array(STICKER_COUNT);
    const bDest = new Uint16Array(STICKER_COUNT);
    for (let dest = 0; dest < STICKER_COUNT; dest++) {
      const from = lo[dest] | (hi[dest] << 8);
      fDest[from] = dest;
      bDest[dest] = from;
      if (from !== dest) {
        to.push(dest);
        src.push(from);
      }
    }
    shellActions.push(
      { face: f, dir: 1, id: f * 2, to: Uint16Array.from(to), src: Uint16Array.from(src) },
      { face: f, dir: -1, id: f * 2 + 1, to: Uint16Array.from(src), src: Uint16Array.from(to) },
    );
    shellDest.push(fDest, bDest);
  }
  shellModel.state.set(home);

  // Admissible maxPhiDrop per shell turn
  let maxPhiDrop = 0;
  const changedShell = Math.max(1, ...shellActions.map(a => a.to.length));
  for (let a = 0; a < 64; a++) {
    const { to, src } = shellActions[a];
    let bound = 0;
    for (let i = 0; i < to.length; i++) {
      let mx = 0;
      const hf = home[src[i]];
      const ht = home[to[i]];
      for (let c = 0; c < FACE_COUNT; c++) {
        const diff = Math.abs(faceDist[c][hf] - faceDist[c][ht]);
        if (diff > mx) mx = diff;
      }
      bound += mx;
    }
    if (bound > maxPhiDrop) maxPhiDrop = bound;
  }

  // Probe all 64 generators and assert exact model-vs-table replay on shell and gear
  const gearDelta = [];
  const gearActive = [];
  puzzle.reset();
  const solvedSnap = puzzle.snapshot();
  for (let m = 0; m < puzzle.moves.length; m++) {
    puzzle.restore(solvedSnap);
    puzzle.turn(puzzle.moves[m], 1);
    const posSnap = puzzle.snapshot();
    const pos = Int8Array.from(posSnap.gear, (g, f) => (g > gearTeeth[f] / 2 ? g - gearTeeth[f] : g));
    const neg = Int8Array.from(pos, x => -x);
    const actFaces = Uint8Array.from([...pos.keys()].filter(f => pos[f] !== 0));
    gearDelta.push(pos, neg);
    gearActive.push(actFaces, actFaces);

    if (m >= FACE_COUNT) {
      // Verify pure-gear move acts trivially on shell and touches only its own gear by +2
      for (let s = 0; s < STICKER_COUNT; s++) {
        if (posSnap.shell[s] !== home[s]) {
          throw new Error(`Center-gear move ${m} unexpectedly modified shell sticker ${s}.`);
        }
      }
      const gFace = m - FACE_COUNT;
      if (actFaces.length !== 1 || actFaces[0] !== gFace || pos[gFace] !== 2) {
        throw new Error(`Center-gear move ${m} does not match independent +2 tooth action.`);
      }
    }

    for (const dir of DIRS) {
      puzzle.restore(solvedSnap);
      puzzle.turn(puzzle.moves[m], dir);
      const expected = puzzle.snapshot();
      const aIdx = m * 2 + (dir < 0 ? 1 : 0);
      const testShell = solvedSnap.shell.slice();
      if (m < FACE_COUNT) {
        const act = shellActions[aIdx];
        for (let i = 0; i < act.to.length; i++) testShell[act.to[i]] = solvedSnap.shell[act.src[i]];
      }
      const testGear = solvedSnap.gear.slice();
      const gd = gearDelta[aIdx];
      for (let f = 0; f < FACE_COUNT; f++) {
        testGear[f] = mod(testGear[f] + gd[f], gearTeeth[f]);
      }
      for (let s = 0; s < STICKER_COUNT; s++) {
        if (testShell[s] !== expected.shell[s]) {
          throw new Error(`Indexed shell transition mismatch on move ${m} dir ${dir}.`);
        }
      }
      for (let f = 0; f < FACE_COUNT; f++) {
        if (testGear[f] !== expected.gear[f]) {
          throw new Error(`Indexed gear transition mismatch on move ${m} dir ${dir}.`);
        }
      }
    }
  }
  puzzle.reset();

  const gearCommutesGlobally = true;

  // Optimal cyclic single-gear cleanup sequences and per-gear move costs
  const gearCostTable = Array.from({ length: FACE_COUNT }, (_, f) => {
    const n = gearTeeth[f];
    const period = n / 2;
    const cost = new Uint8Array(n);
    for (let ph = 0; ph < n; ph += 2) {
      const steps = ph / 2;
      cost[ph] = Math.min(steps, period - steps);
    }
    return cost;
  });

  const gearBestSeq = Array.from({ length: FACE_COUNT }, (_, f) => {
    const n = gearTeeth[f];
    const period = n / 2;
    return Array.from({ length: n }, (_, ph) => {
      if (ph % 2 !== 0 || ph === 0) return [];
      let forward = mod(-ph / 2, period);
      if (forward > period / 2) forward -= period;
      const id = (FACE_COUNT + f) * 2 + (forward < 0 ? 1 : 0);
      return Array.from({ length: Math.abs(forward) }, () => id);
    });
  });

  // Maximum reduction K_max in total gear cleanup cost from a single shell turn
  let K_max = 0;
  for (let a = 0; a < 64; a++) {
    const d = gearDelta[a];
    let drop = 0;
    for (let f = 0; f < FACE_COUNT; f++) {
      if (!d[f]) continue;
      const n = gearTeeth[f];
      const ct = gearCostTable[f];
      let mx = 0;
      for (let ph = 0; ph < n; ph += 2) {
        const diff = ct[ph] - ct[mod(ph + d[f], n)];
        if (diff > mx) mx = diff;
      }
      drop += mx;
    }
    if (drop > K_max) K_max = drop;
  }

  // 150 movable shell pieces partitioned into 3 orbits (30 hex-hex, 60 pent-hex, 60 corners)
  const bySig = new Map();
  for (const [sticker, tile] of shellModel.stickers.entries()) {
    const sig = shellModel.moves.map(m => Number(inTurn(tile.center, m))).join('');
    if (!bySig.has(sig)) bySig.set(sig, []);
    bySig.get(sig).push(sticker);
  }
  const orbitGroups = [[], [], []];
  for (const slots of bySig.values()) {
    if (slots.length === 1) continue;
    const hasPent = slots.some(s => shellOrders[home[s]] === 5);
    const type = slots.length === 3 ? 2 : hasPent ? 1 : 0;
    orbitGroups[type].push(slots);
  }
  if (orbitGroups.map(g => g.length).join(',') !== '30,60,60') {
    throw new Error('Unexpected Wandering Tuttminx shell piece orbits.');
  }

  const pieceSlots = [...orbitGroups[0], ...orbitGroups[1], ...orbitGroups[2]];
  const P = pieceSlots.length;
  const PS = P * 3;
  const pieceType = new Uint8Array(P);
  for (let p = 0; p < P; p++) pieceType[p] = p < 30 ? 0 : p < 90 ? 1 : 2;

  const slotOfSticker = new Int16Array(STICKER_COUNT).fill(-1);
  const orientOfSticker = new Int8Array(STICKER_COUNT).fill(-1);
  const pieceColorMap = new Map();
  const piecePrimaryColor = new Uint8Array(P);
  const pieceOrientCount = new Uint8Array(P);

  for (let p = 0; p < P; p++) {
    const slots = pieceSlots[p];
    const colors = slots.map(s => home[s]);
    pieceOrientCount[p] = slots.length;
    const minC = Math.min(...colors);
    piecePrimaryColor[p] = minC;
    const idx0 = colors.indexOf(minC);
    if (idx0 > 0) pieceSlots[p] = [...slots.slice(idx0), ...slots.slice(0, idx0)];
    pieceSlots[p].forEach((s, o) => {
      slotOfSticker[s] = p;
      orientOfSticker[s] = o;
    });
    const key = colors.slice().sort((a, b) => a - b).join(',');
    if (pieceColorMap.has(key)) throw new Error('Indistinguishable shell pieces detected.');
    pieceColorMap.set(key, p);
  }

  const movePieceState = Array.from({ length: 64 }, () => new Uint16Array(PS));
  const movedPositions = Array.from({ length: 64 }, () => []);
  const maxOrbitDrop = [0, 0, 0];
  let maxPieceDrop = 0;
  for (let a = 0; a < 64; a++) {
    const dest = shellDest[a];
    const counts = [0, 0, 0];
    for (let pos = 0; pos < P; pos++) {
      const oc = pieceOrientCount[pos];
      const t0s = dest[pieceSlots[pos][0]];
      if (slotOfSticker[t0s] !== pos || orientOfSticker[t0s] !== 0) {
        movedPositions[a].push(pos);
        counts[pieceType[pos]]++;
      }
      for (let o = 0; o < 3; o++) {
        if (o >= oc) {
          movePieceState[a][pos * 3 + o] = pos * 3 + o;
          continue;
        }
        const ts = dest[pieceSlots[pos][o]];
        movePieceState[a][pos * 3 + o] = slotOfSticker[ts] * 3 + orientOfSticker[ts];
      }
    }
    for (let t = 0; t < 3; t++) {
      if (counts[t] > maxOrbitDrop[t]) maxOrbitDrop[t] = counts[t];
    }
    if (movedPositions[a].length > maxPieceDrop) maxPieceDrop = movedPositions[a].length;
  }

  // Single-piece exact turn distances and exact per-piece Phi_1 face distances
  const singleDist = new Uint8Array(P * PS).fill(255);
  const piecePhi1 = new Uint8Array(P * PS);
  const stickerPermForState = new Int16Array(P * PS * 3).fill(-1);
  for (let pid = 0; pid < P; pid++) {
    const base = pid * PS;
    const root = pid * 3;
    const oc = pieceOrientCount[pid];
    singleDist[base + root] = 0;
    for (let k = 0; k < oc; k++) stickerPermForState[(base + root) * 3 + k] = pieceSlots[pid][k];
    const q = [root];
    for (let h = 0; h < q.length; h++) {
      const cur = q[h];
      const curPos = (cur / 3) | 0;
      const d = singleDist[base + cur] + 1;
      let p1 = 0;
      for (let k = 0; k < oc; k++) {
        const origS = stickerPermForState[(base + cur) * 3 + k];
        p1 += faceDist[home[origS]][home[pieceSlots[curPos][k]]];
      }
      piecePhi1[base + cur] = p1;
      for (let a = 0; a < 64; a++) {
        const nxt = movePieceState[a][cur];
        if (singleDist[base + nxt] === 255) {
          singleDist[base + nxt] = d;
          const dest = shellDest[a];
          for (let k = 0; k < oc; k++) {
            const movedS = dest[pieceSlots[curPos][k]];
            const nxtK = orientOfSticker[movedS];
            stickerPermForState[(base + nxt) * 3 + nxtK] = stickerPermForState[(base + cur) * 3 + k];
          }
          q.push(nxt);
        }
      }
    }
  }

  // Fuse Luna's 6 admissible piece-pair pattern databases
  const pairPDBs = [];
  const orbitOffsets = [0, 30, 90];
  const orbitSizes = [30, 60, 60];
  const orbitOrients = [2, 2, 3];
  for (let type = 0; type < 3; type++) {
    const off = orbitOffsets[type];
    const sz = orbitSizes[type];
    const oc = orbitOrients[type];
    const encode = (a, b, oa, ob) => (((a * sz + b) * oc + oa) * oc + ob);
    const decode = id => {
      const ob = id % oc;
      id = (id - ob) / oc;
      const oa = id % oc;
      id = (id - oa) / oc;
      const b = id % sz;
      const a = (id - b) / sz;
      return [a, b, oa, ob];
    };
    for (const [first, second] of [[0, sz >> 1], [sz >> 2, (3 * sz) >> 2]]) {
      const count = sz * sz * oc * oc;
      const distance = new Uint8Array(count).fill(255);
      const queue = new Uint32Array(count);
      const root = encode(first, second, 0, 0);
      distance[root] = 0;
      queue[0] = root;
      let head = 0;
      let tail = 1;
      while (head < tail) {
        const at = queue[head++];
        const [a, b, oa, ob] = decode(at);
        const nd = distance[at] + 1;
        for (let act = 0; act < 64; act++) {
          const sA = movePieceState[act][(off + a) * 3 + oa];
          const sB = movePieceState[act][(off + b) * 3 + ob];
          const nxt = encode(((sA / 3) | 0) - off, ((sB / 3) | 0) - off, sA % 3, sB % 3);
          if (distance[nxt] !== 255) continue;
          distance[nxt] = nd;
          queue[tail++] = nxt;
        }
      }
      pairPDBs.push({ off, firstGlobal: off + first, secondGlobal: off + second, encode, distance });
    }
  }

  // Exact commutation matrix on 32 shell faces (verified on both shell and gear)
  const commutes = Array.from({ length: FACE_COUNT }, () => new Uint8Array(FACE_COUNT));
  for (let a = 0; a < FACE_COUNT; a++) {
    commutes[a][a] = 1;
    for (let b = a + 1; b < FACE_COUNT; b++) {
      const setA = new Set(movedPositions[a * 2]);
      const disjointShell = !movedPositions[b * 2].some(x => setA.has(x));
      if (disjointShell) {
        // Gear phases form an abelian group Z_10^12 x Z_12^20, so gear deltas always commute
        commutes[a][b] = 1;
        commutes[b][a] = 1;
      }
    }
  }

  // 64-bit Zobrist table over (pos, pid, orient)
  const zobLo = new Uint32Array(P * P * 3);
  const zobHi = new Uint32Array(P * P * 3);
  let zs = 0x9e3779b9;
  const nextU32 = () => {
    zs ^= zs << 13;
    zs ^= zs >>> 17;
    zs ^= zs << 5;
    return zs >>> 0;
  };
  for (let i = 0; i < zobLo.length; i++) {
    zobLo[i] = nextU32();
    zobHi[i] = nextU32();
  }
  const zIdx = (pos, pid, o) => (pos * P + pid) * 3 + o;

  const homePidAt = Uint8Array.from({ length: P }, (_, i) => i);
  const homeOrientAt = new Uint8Array(P);
  let hLo0 = 0;
  let hHi0 = 0;
  for (let pos = 0; pos < P; pos++) {
    const idx = zIdx(pos, pos, 0);
    hLo0 = (hLo0 ^ zobLo[idx]) >>> 0;
    hHi0 = (hHi0 ^ zobHi[idx]) >>> 0;
  }

  function stepPieceFast(pidAt, orientAt, lo, hi, actionId) {
    const nextPid = pidAt.slice();
    const nextOrient = orientAt.slice();
    const moved = movedPositions[actionId];
    const map = movePieceState[actionId];
    for (let i = 0; i < moved.length; i++) {
      const pos = moved[i];
      const pid = pidAt[pos];
      const o = orientAt[pos];
      const oldIdx = zIdx(pos, pid, o);
      const nxt = map[pos * 3 + o];
      const tPos = (nxt / 3) | 0;
      const tO = nxt % 3;
      const newIdx = zIdx(tPos, pid, tO);
      lo = (lo ^ zobLo[oldIdx] ^ zobLo[newIdx]) >>> 0;
      hi = (hi ^ zobHi[oldIdx] ^ zobHi[newIdx]) >>> 0;
      nextPid[tPos] = pid;
      nextOrient[tPos] = tO;
    }
    return { pidAt: nextPid, orientAt: nextOrient, lo, hi };
  }

  const baseInitMs = nowMs() - t0;
  return {
    puzzle,
    shellModel,
    home,
    shellOrders,
    gearTeeth,
    neighbors,
    faceDist,
    changedShell,
    maxPhiDrop,
    shellActions,
    shellDest,
    gearDelta,
    gearActive,
    gearCommutesGlobally,
    gearCostTable,
    gearBestSeq,
    K_max,
    P,
    PS,
    pieceSlots,
    pieceType,
    pieceColorMap,
    piecePrimaryColor,
    pieceOrientCount,
    stickerPermForState,
    movePieceState,
    movedPositions,
    maxOrbitDrop,
    maxPieceDrop,
    singleDist,
    piecePhi1,
    pairPDBs,
    commutes,
    zobLo,
    zobHi,
    zIdx,
    hLo0,
    hHi0,
    homePidAt,
    homeOrientAt,
    stepPieceFast,
    baseInitMs,
    mitmByRadius: new Map(),
  };
}

function ensureMitm(ctx, targetRadius) {
  if (ctx.mitmByRadius.has(targetRadius)) return ctx.mitmByRadius.get(targetRadius);
  const { shellOrders, commutes, homePidAt, homeOrientAt, hLo0, hHi0, stepPieceFast } = ctx;
  const mitm = new Map([[pack64(hLo0, hHi0), []]]);
  let frontier = [{ pidAt: homePidAt, orientAt: homeOrientAt, lo: hLo0, hi: hHi0, word: [], lastFace: -1 }];
  for (let d = 1; d <= targetRadius; d++) {
    const next = [];
    for (let nIdx = 0; nIdx < frontier.length; nIdx++) {
      const node = frontier[nIdx];
      for (let f = 0; f < FACE_COUNT; f++) {
        if (node.lastFace >= 0 && f !== node.lastFace && commutes[node.lastFace][f] && f < node.lastFace) {
          continue;
        }
        for (const dir of DIRS) {
          const a = f * 2 + (dir < 0 ? 1 : 0);
          if (f === node.lastFace) {
            if (node.word[node.word.length - 1] !== a) continue;
            if (shellOrders[f] === 3) continue;
            if (node.word.length >= 2 && node.word[node.word.length - 2] === a) continue;
          }
          const s = stepPieceFast(node.pidAt, node.orientAt, node.lo, node.hi, a);
          const k = pack64(s.lo, s.hi);
          if (mitm.has(k)) continue;
          const word = [...node.word, a];
          mitm.set(k, word);
          if (d < targetRadius) next.push({ ...s, word, lastFace: f });
        }
      }
    }
    frontier = next;
  }
  const built = { mitm, radius: targetRadius };
  ctx.mitmByRadius.set(targetRadius, built);
  return built;
}

function getContext(deviceMemory, remainingBudgetMs) {
  if (!cachedContext) cachedContext = buildBaseTables();
  const lowMemory = Number.isFinite(deviceMemory) && deviceMemory <= 2;
  const slowInit = cachedContext.baseInitMs > 450;
  const tightBudget = remainingBudgetMs < 2400;
  const desiredRadius = (lowMemory || slowInit || tightBudget) ? 2 : 3;
  const { mitm, radius } = ensureMitm(cachedContext, desiredRadius);
  return { ...cachedContext, mitm, mitmRadius: radius };
}

function extractPieces(ctx, shell) {
  const {
    P, PS, home, pieceSlots, pieceColorMap, piecePrimaryColor,
    pieceOrientCount, stickerPermForState, singleDist, piecePhi1, zIdx, zobLo, zobHi,
  } = ctx;
  // Verify immovable center stickers match home
  for (let f = 0; f < STICKER_COUNT; f++) {
    if (ctx.pieceSlots.every(slots => !slots.includes(f)) && shell[f] !== home[f]) {
      throw new Error('Imported shell state has displaced fixed center sticker.');
    }
  }
  const pidAt = new Uint8Array(P);
  const orientAt = new Uint8Array(P);
  const posOfPid = new Uint8Array(P).fill(255);
  const orientOfPid = new Uint8Array(P);
  let lo = 0;
  let hi = 0;
  let o0 = 0;
  let o1 = 0;
  let o2 = 0;
  let phi1 = 0;
  for (let pos = 0; pos < P; pos++) {
    const slots = pieceSlots[pos];
    const colors = slots.map(s => shell[s]);
    const pid = pieceColorMap.get(colors.slice().sort((a, b) => a - b).join(','));
    if (pid === undefined || posOfPid[pid] !== 255) {
      throw new Error('Imported shell state has illegal or duplicate piece colors.');
    }
    const o = colors.indexOf(piecePrimaryColor[pid]);
    const stIdx = pid * PS + pos * 3 + o;
    if (o < 0 || singleDist[stIdx] === 255) {
      throw new Error('Imported shell state has an unreachable piece orientation.');
    }
    const oc = pieceOrientCount[pid];
    for (let k = 0; k < oc; k++) {
      const expectedOrigS = stickerPermForState[stIdx * 3 + k];
      if (expectedOrigS < 0 || home[expectedOrigS] !== colors[k]) {
        throw new Error('Imported shell state has a mirrored corner or edge.');
      }
    }
    pidAt[pos] = pid;
    orientAt[pos] = o;
    posOfPid[pid] = pos;
    orientOfPid[pid] = o;
    const idx = zIdx(pos, pid, o);
    lo = (lo ^ zobLo[idx]) >>> 0;
    hi = (hi ^ zobHi[idx]) >>> 0;
    const d = singleDist[stIdx];
    if (pos < 30) o0 += d;
    else if (pos < 90) o1 += d;
    else o2 += d;
    phi1 += piecePhi1[stIdx];
  }
  return { pidAt, orientAt, posOfPid, orientOfPid, lo, hi, o0, o1, o2, phi1 };
}

export function foataNormalizeShell(ctx, shellWord) {
  const { shellOrders, commutes } = ctx;
  const runs = [];
  for (let idx = 0; idx < shellWord.length; idx++) {
    const id = shellWord[idx];
    if (id >= 64) continue; // Strip any central pure-gear moves (Class R1)
    const face = id >> 1;
    const delta = (id & 1) ? -1 : 1;
    const order = shellOrders[face];
    let i = runs.length - 1;
    while (i >= 0 && runs[i].face !== face && commutes[face][runs[i].face]) i--;
    if (i >= 0 && runs[i].face === face) {
      runs[i].exp = mod(runs[i].exp + delta, order);
      if (runs[i].exp === 0) runs.splice(i, 1);
    } else {
      runs.push({ face, exp: mod(delta, order) });
    }
  }
  return runs;
}

function totalGearCleanupCost(ctx, phases) {
  let c = 0;
  for (let f = 0; f < FACE_COUNT; f++) c += ctx.gearCostTable[f][phases[f]];
  return c;
}

// Class R1 + R2 Holonomy-Compensated Joint Shell & Gear Optimizer
export function optimizeShellAndGear(rawIds, startGear, ctxArg = null) {
  const ctx = ctxArg ?? getContext(undefined, 9000);
  const { shellOrders, gearDelta, gearTeeth, gearCostTable, gearBestSeq } = ctx;

  // Account for any stripped pure-gear moves in rawIds if caller passed mixed ids
  const baseGear = Uint8Array.from(startGear);
  const shellOnly = [];
  for (let i = 0; i < rawIds.length; i++) {
    const id = rawIds[i];
    const moveIdx = id >> 1;
    if (moveIdx < FACE_COUNT) {
      shellOnly.push(id);
    } else {
      const gf = moveIdx - FACE_COUNT;
      const dir = (id & 1) ? -1 : 1;
      baseGear[gf] = mod(baseGear[gf] + dir * 2, gearTeeth[gf]);
    }
  }

  const baseRuns = foataNormalizeShell(ctx, shellOnly);
  const k = Int8Array.from(baseRuns, ({ face, exp }) => {
    const ord = shellOrders[face];
    return exp > (ord >> 1) ? exp - ord : exp;
  });
  const holonomy = new Int8Array(FACE_COUNT);
  const phases = Uint8Array.from(baseGear);
  for (let i = 0; i < baseRuns.length; i++) {
    const f = baseRuns[i].face;
    const amt = k[i];
    const d = gearDelta[f * 2];
    for (let t = 0; t < FACE_COUNT; t++) {
      if (d[t]) phases[t] = mod(phases[t] + amt * d[t], gearTeeth[t]);
    }
  }

  let improved = true;
  while (improved) {
    improved = false;
    // 1. Flip / wrap existing shell runs by +/- shellOrder
    for (let i = 0; i < baseRuns.length; i++) {
      const f = baseRuns[i].face;
      const ord = shellOrders[f];
      const curK = k[i];
      const d = gearDelta[f * 2];
      for (const step of [-ord, ord]) {
        const nextK = curK + step;
        if (Math.abs(nextK) > ord + 2) continue;
        const dShell = Math.abs(nextK) - Math.abs(curK);
        let dGear = 0;
        for (let t = 0; t < FACE_COUNT; t++) {
          if (d[t]) {
            dGear += gearCostTable[t][mod(phases[t] + step * d[t], gearTeeth[t])] - gearCostTable[t][phases[t]];
          }
        }
        if (dShell + dGear < 0) {
          k[i] = nextK;
          for (let t = 0; t < FACE_COUNT; t++) {
            if (d[t]) phases[t] = mod(phases[t] + step * d[t], gearTeeth[t]);
          }
          improved = true;
          break;
        }
      }
    }
    // 2. Test standalone 360-deg face holonomy loops (+/- shellOrder turns = identity on shell)
    for (let f = 0; f < FACE_COUNT; f++) {
      const ord = shellOrders[f];
      const curH = holonomy[f];
      const d = gearDelta[f * 2];
      for (const dir of DIRS) {
        const nextH = curH + dir;
        if (Math.abs(nextH) > 2) continue;
        const dShell = (Math.abs(nextH) - Math.abs(curH)) * ord;
        const shift = dir * ord;
        let dGear = 0;
        for (let t = 0; t < FACE_COUNT; t++) {
          if (d[t]) {
            dGear += gearCostTable[t][mod(phases[t] + shift * d[t], gearTeeth[t])] - gearCostTable[t][phases[t]];
          }
        }
        if (dShell + dGear < 0) {
          holonomy[f] = nextH;
          for (let t = 0; t < FACE_COUNT; t++) {
            if (d[t]) phases[t] = mod(phases[t] + shift * d[t], gearTeeth[t]);
          }
          improved = true;
          break;
        }
      }
    }
  }

  const outShell = [];
  for (let i = 0; i < baseRuns.length; i++) {
    const f = baseRuns[i].face;
    const amt = k[i];
    if (!amt) continue;
    const id = f * 2 + (amt < 0 ? 1 : 0);
    for (let c = 0; c < Math.abs(amt); c++) outShell.push(id);
  }
  for (let f = 0; f < FACE_COUNT; f++) {
    if (holonomy[f] !== 0) {
      const amt = holonomy[f] * shellOrders[f];
      const id = f * 2 + (amt < 0 ? 1 : 0);
      for (let c = 0; c < Math.abs(amt); c++) outShell.push(id);
    }
  }
  const outGear = [];
  for (let f = 0; f < FACE_COUNT; f++) outGear.push(...gearBestSeq[f][phases[f]]);
  return { shellIds: outShell, gearIds: outGear, totalIds: [...outShell, ...outGear] };
}

function computeShellLowerBound(ctx, o0, o1, o2, phi1, lo, hi, posOfPid, orientOfPid) {
  const tot = o0 + o1 + o2;
  if (tot === 0) return 0;
  const { maxOrbitDrop, maxPieceDrop, maxPhiDrop, mitm, mitmRadius, pairPDBs } = ctx;
  let h = Math.max(
    1,
    Math.ceil(o0 / maxOrbitDrop[0]),
    Math.ceil(o1 / maxOrbitDrop[1]),
    Math.ceil(o2 / maxOrbitDrop[2]),
    Math.ceil(tot / maxPieceDrop),
    Math.ceil(phi1 / maxPhiDrop),
  );
  if (!mitm.has(pack64(lo, hi)) && mitmRadius + 1 > h) {
    h = mitmRadius + 1;
  }
  for (let i = 0; i < pairPDBs.length; i++) {
    const pdb = pairPDBs[i];
    const d = pdb.distance[
      pdb.encode(
        posOfPid[pdb.firstGlobal] - pdb.off,
        posOfPid[pdb.secondGlobal] - pdb.off,
        orientOfPid[pdb.firstGlobal],
        orientOfPid[pdb.secondGlobal],
      )
    ];
    if (d > h) h = d;
  }
  return h;
}

function computeJointLowerBound(ctx, hS, cGear) {
  const K = ctx.K_max;
  if (hS === 0) {
    if (cGear === 0) return 0;
    const r1 = Math.max(3, Math.floor(cGear / K));
    const r2 = Math.max(3, Math.ceil(cGear / K));
    return Math.min(cGear, r1 + Math.max(0, cGear - K * r1), r2 + Math.max(0, cGear - K * r2));
  }
  const r1 = Math.max(hS, Math.floor(cGear / K));
  const r2 = Math.max(hS, Math.ceil(cGear / K));
  return Math.min(r1 + Math.max(0, cGear - K * r1), r2 + Math.max(0, cGear - K * r2));
}

function verifyPieceEquality(ctx, word, targetPidAt, targetOrientAt) {
  let cPid = ctx.homePidAt;
  let cOr = ctx.homeOrientAt;
  let cLo = ctx.hLo0;
  let cHi = ctx.hHi0;
  for (let i = 0; i < word.length; i++) {
    const s = ctx.stepPieceFast(cPid, cOr, cLo, cHi, word[i]);
    cPid = s.pidAt;
    cOr = s.orientAt;
    cLo = s.lo;
    cHi = s.hi;
  }
  for (let p = 0; p < ctx.P; p++) {
    if (cPid[p] !== targetPidAt[p] || cOr[p] !== targetOrientAt[p]) return false;
  }
  return true;
}

// Stage 2: Shell-projected IDA* with convex admissible h_joint and MitM upper-bound harvesting
function runStage2IDA(ctx, snap, initInfo, incumbentIds, stageDeadline, acceptCandidate) {
  const {
    PS, gearDelta, gearActive, gearTeeth, gearBestSeq, commutes,
    movedPositions, movePieceState, singleDist, piecePhi1, zIdx, zobLo, zobHi, mitm,
  } = ctx;
  const pidAt = initInfo.pidAt.slice();
  const orientAt = initInfo.orientAt.slice();
  const posOfPid = initInfo.posOfPid.slice();
  const orientOfPid = initInfo.orientOfPid.slice();
  const gear = snap.gear.slice();
  let lo = initInfo.lo;
  let hi = initInfo.hi;
  let o0 = initInfo.o0;
  let o1 = initInfo.o1;
  let o2 = initInfo.o2;
  let phi1 = initInfo.phi1;

  const rootHS = computeShellLowerBound(ctx, o0, o1, o2, phi1, lo, hi, posOfPid, orientOfPid);
  const rootCG = totalGearCleanupCost(ctx, gear);
  const rootLB = computeJointLowerBound(ctx, rootHS, rootCG);
  let best = incumbentIds;
  let nodes = 0;

  if (rootLB > STAGE2_LB_CAP || rootLB >= best.length || nowMs() >= stageDeadline) {
    return { best, lowerBound: Math.min(best.length, rootLB), nodes };
  }

  const path = [];
  let completedLimit = rootLB - 1;
  const savedPids = Array.from({ length: STAGE2_LB_CAP + 4 }, () => new Uint8Array(12));
  const savedOrs = Array.from({ length: STAGE2_LB_CAP + 4 }, () => new Uint8Array(12));
  const savedGears = Array.from({ length: STAGE2_LB_CAP + 4 }, () => new Uint8Array(8));

  function dfs(depth, contour, prevFace, prevDir) {
    if ((++nodes & 1023) === 0 && nowMs() >= stageDeadline) return 'timeout';
    const hS = computeShellLowerBound(ctx, o0, o1, o2, phi1, lo, hi, posOfPid, orientOfPid);
    const cG = totalGearCleanupCost(ctx, gear);
    if (hS === 0) {
      if (depth + cG < best.length) {
        const gIds = [];
        for (let f = 0; f < FACE_COUNT; f++) gIds.push(...gearBestSeq[f][gear[f]]);
        const cand = [...path, ...gIds];
        if (acceptCandidate(cand, Math.max(rootLB, completedLimit + 1))) best = cand;
      }
      if (depth + cG <= contour) return true;
    }
    const hJ = computeJointLowerBound(ctx, hS, cG);
    if (depth + hJ > contour || depth + hJ >= best.length) return false;

    const rep = mitm.get(pack64(lo, hi));
    if (rep && depth + rep.length < best.length) {
      const suffix = rep.slice().reverse().map(x => x ^ 1);
      const opt = optimizeShellAndGear([...path, ...suffix], snap.gear, ctx);
      if (opt.totalIds.length < best.length && acceptCandidate(opt.totalIds, Math.max(rootLB, completedLimit + 1))) {
        best = opt.totalIds;
        if (best.length <= contour) return true;
      }
    }
    if (depth === contour) return false;

    const sp = savedPids[depth];
    const so = savedOrs[depth];
    const sg = savedGears[depth];
    const sLo = lo;
    const sHi = hi;
    const sO0 = o0;
    const sO1 = o1;
    const sO2 = o2;
    const sPhi1 = phi1;

    for (let f = 0; f < FACE_COUNT; f++) {
      if (prevFace >= 0 && f !== prevFace && commutes[prevFace][f] && f < prevFace) continue;
      for (const dir of DIRS) {
        if (f === prevFace && dir !== prevDir) continue;
        const a = f * 2 + (dir < 0 ? 1 : 0);
        const moved = movedPositions[a];
        const map = movePieceState[a];
        const gd = gearDelta[a];
        const ga = gearActive[a];
        for (let i = 0; i < moved.length; i++) {
          const pos = moved[i];
          const pid = pidAt[pos];
          const o = orientAt[pos];
          sp[i] = pid;
          so[i] = o;
          const oldIdx = zIdx(pos, pid, o);
          const stIdx = pid * PS + pos * 3 + o;
          lo = (lo ^ zobLo[oldIdx]) >>> 0;
          hi = (hi ^ zobHi[oldIdx]) >>> 0;
          const d = singleDist[stIdx];
          if (pos < 30) o0 -= d;
          else if (pos < 90) o1 -= d;
          else o2 -= d;
          phi1 -= piecePhi1[stIdx];
        }
        for (let i = 0; i < moved.length; i++) {
          const pos = moved[i];
          const pid = sp[i];
          const o = so[i];
          const nxt = map[pos * 3 + o];
          const tPos = (nxt / 3) | 0;
          const tO = nxt % 3;
          pidAt[tPos] = pid;
          orientAt[tPos] = tO;
          posOfPid[pid] = tPos;
          orientOfPid[pid] = tO;
          const newIdx = zIdx(tPos, pid, tO);
          const stIdx = pid * PS + nxt;
          lo = (lo ^ zobLo[newIdx]) >>> 0;
          hi = (hi ^ zobHi[newIdx]) >>> 0;
          const d = singleDist[stIdx];
          if (tPos < 30) o0 += d;
          else if (tPos < 90) o1 += d;
          else o2 += d;
          phi1 += piecePhi1[stIdx];
        }
        for (let i = 0; i < ga.length; i++) {
          const gf = ga[i];
          sg[i] = gear[gf];
          gear[gf] = mod(gear[gf] + gd[gf], gearTeeth[gf]);
        }
        path.push(a);
        const res = dfs(depth + 1, contour, f, dir);
        path.pop();
        for (let i = 0; i < ga.length; i++) gear[ga[i]] = sg[i];
        for (let i = 0; i < moved.length; i++) {
          const pos = moved[i];
          const pid = sp[i];
          const o = so[i];
          pidAt[pos] = pid;
          orientAt[pos] = o;
          posOfPid[pid] = pos;
          orientOfPid[pid] = o;
        }
        lo = sLo;
        hi = sHi;
        o0 = sO0;
        o1 = sO1;
        o2 = sO2;
        phi1 = sPhi1;
        if (res === 'timeout') return 'timeout';
        if (best.length <= contour) return true;
      }
    }
    return false;
  }

  let limit = rootLB;
  while (limit < best.length && limit <= STAGE2_LB_CAP && nowMs() < stageDeadline) {
    const res = dfs(0, limit, -1, 0);
    if (res === 'timeout') break;
    if (best.length <= limit) {
      completedLimit = best.length - 1;
      break;
    }
    completedLimit = limit;
    limit++;
  }
  const lb = Math.min(best.length, Math.max(rootLB, completedLimit + 1));
  return { best, lowerBound: lb, nodes };
}

// Stage 3: Geodesic shell beam search with MitM lookahead and portfolio solveTutt completion
function runStage3BeamPass(ctx, initInfo, width, maxDepth, diversifyCap, noiseSeed, stageDeadline) {
  const { PS, commutes, movedPositions, movePieceState, singleDist, piecePhi1, zIdx, zobLo, zobHi, mitm } = ctx;
  let rngState = noiseSeed >>> 0;
  const nextNoise = () => {
    if (!rngState) return 0;
    rngState ^= rngState << 13;
    rngState ^= rngState >>> 17;
    rngState ^= rngState << 5;
    return (rngState >>> 0) % 5;
  };
  const phi0 = initInfo.o0 + initInfo.o1 + initInfo.o2;
  let beam = [{
    pidAt: initInfo.pidAt.slice(),
    orientAt: initInfo.orientAt.slice(),
    lo: initInfo.lo,
    hi: initInfo.hi,
    phiPiece: phi0,
    phi1: initInfo.phi1,
    word: [],
    lastFace: -1,
  }];
  const seen = new Set([pack64(initInfo.lo, initInfo.hi)]);
  const prefixes = [beam[0]];
  let nodes = 0;

  for (let depth = 1; depth <= maxDepth && nowMs() < stageDeadline; depth++) {
    for (let b = 0; b < beam.length; b++) {
      const node = beam[b];
      const hit = mitm.get(pack64(node.lo, node.hi));
      if (hit) {
        return {
          exactWord: [...node.word, ...hit.slice().reverse().map(x => x ^ 1)],
          prefixes,
          nodes,
        };
      }
    }
    const cands = [];
    for (let bIdx = 0; bIdx < beam.length; bIdx++) {
      if ((bIdx & 15) === 0 && nowMs() >= stageDeadline) break;
      const node = beam[bIdx];
      const local = [];
      for (let f = 0; f < FACE_COUNT; f++) {
        if (f === node.lastFace) continue;
        if (node.lastFace >= 0 && commutes[node.lastFace][f] && f < node.lastFace) continue;
        for (const dir of DIRS) {
          nodes++;
          const a = f * 2 + (dir < 0 ? 1 : 0);
          const moved = movedPositions[a];
          const map = movePieceState[a];
          let lo = node.lo;
          let hi = node.hi;
          let dPiece = 0;
          let dPhi1 = 0;
          let solvedGain = 0;
          for (let i = 0; i < moved.length; i++) {
            const pos = moved[i];
            const pid = node.pidAt[pos];
            const o = node.orientAt[pos];
            const curSt = pid * PS + pos * 3 + o;
            const nxt = map[pos * 3 + o];
            const tPos = (nxt / 3) | 0;
            const tO = nxt % 3;
            const nxtSt = pid * PS + nxt;
            lo = (lo ^ zobLo[zIdx(pos, pid, o)] ^ zobLo[zIdx(tPos, pid, tO)]) >>> 0;
            hi = (hi ^ zobHi[zIdx(pos, pid, o)] ^ zobHi[zIdx(tPos, pid, tO)]) >>> 0;
            const oldD = singleDist[curSt];
            const newD = singleDist[nxtSt];
            dPiece += newD - oldD;
            dPhi1 += piecePhi1[nxtSt] - piecePhi1[curSt];
            if (newD === 0) solvedGain++;
            if (oldD === 0) solvedGain--;
          }
          const key = pack64(lo, hi);
          if (seen.has(key)) continue;
          const phiPiece = node.phiPiece + dPiece;
          const phi1 = node.phi1 + dPhi1;
          const score = phiPiece * 16 - solvedGain * 2 + nextNoise();
          local.push({ bIdx, a, f, lo, hi, key, phiPiece, phi1, score });
        }
      }
      local.sort((x, y) => x.score - y.score);
      const limit = Math.min(diversifyCap, local.length);
      for (let k = 0; k < limit; k++) cands.push(local[k]);
    }
    if (!cands.length) break;
    cands.sort((x, y) => x.score - y.score);
    const nextBeam = [];
    for (let i = 0; i < cands.length && nextBeam.length < width; i++) {
      const c = cands[i];
      if (seen.has(c.key)) continue;
      seen.add(c.key);
      const parent = beam[c.bIdx];
      const s = ctx.stepPieceFast(parent.pidAt, parent.orientAt, parent.lo, parent.hi, c.a);
      nextBeam.push({
        ...s,
        phiPiece: c.phiPiece,
        phi1: c.phi1,
        word: [...parent.word, c.a],
        lastFace: c.f,
      });
    }
    if (!nextBeam.length) break;
    beam = nextBeam;
    for (let k = 0; k < Math.min(4, beam.length); k++) prefixes.push(beam[k]);
    prefixes.sort((x, y) => (x.phiPiece * 6 + x.word.length * 2) - (y.phiPiece * 6 + y.word.length * 2));
    if (prefixes.length > 20) prefixes.length = 20;
  }
  return { exactWord: null, prefixes, nodes };
}

function applyShellIds(ctx, startShell, shellIds) {
  const st = startShell.slice();
  const buf = new Uint8Array(40);
  for (let w = 0; w < shellIds.length; w++) {
    const act = ctx.shellActions[shellIds[w]];
    for (let i = 0; i < act.to.length; i++) buf[i] = st[act.src[i]];
    for (let i = 0; i < act.to.length; i++) st[act.to[i]] = buf[i];
  }
  return st;
}

function solveTuttIds(ctx, shellState) {
  ctx.shellModel.state.set(shellState);
  const turns = solveTutt(ctx.shellModel, ctx.shellModel.state);
  return turns.map(({ turn, direction }) => {
    const idx = ctx.shellModel.moves.indexOf(turn);
    if (idx < 0) throw new Error('Shell solver returned an unknown move.');
    return idx * 2 + (direction < 0 ? 1 : 0);
  });
}

// Stage 4: Commuting-localized + MitM (direct <= R and 1-step <= R+1) sliding-window shortcutter
function localizeByPatch(ctx, shellIds, centerFace) {
  const { neighbors, commutes } = ctx;
  const patch = new Uint8Array(FACE_COUNT);
  patch[centerFace] = 1;
  for (const nb of neighbors[centerFace]) patch[nb] = 1;
  const arr = shellIds.slice();
  for (let pass = 0; pass < 4; pass++) {
    let swapped = false;
    for (let i = 0; i < arr.length - 1; i++) {
      const fa = arr[i] >> 1;
      const fb = arr[i + 1] >> 1;
      if (fa !== fb && commutes[fa][fb] && patch[fa] && !patch[fb]) {
        const tmp = arr[i];
        arr[i] = arr[i + 1];
        arr[i + 1] = tmp;
        swapped = true;
      }
    }
    if (!swapped) break;
  }
  return arr;
}

function findShortShellEquivalent(ctx, sub) {
  let pidAt = ctx.homePidAt;
  let orientAt = ctx.homeOrientAt;
  let lo = ctx.hLo0;
  let hi = ctx.hHi0;
  for (let k = 0; k < sub.length; k++) {
    const s = ctx.stepPieceFast(pidAt, orientAt, lo, hi, sub[k]);
    pidAt = s.pidAt;
    orientAt = s.orientAt;
    lo = s.lo;
    hi = s.hi;
  }
  const direct = ctx.mitm.get(pack64(lo, hi));
  if (direct !== undefined && direct.length < sub.length && verifyPieceEquality(ctx, direct, pidAt, orientAt)) {
    return direct;
  }
  if (sub.length <= ctx.mitmRadius + 1) return null;
  let best = null;
  for (let f = 0; f < FACE_COUNT; f++) {
    for (const dir of DIRS) {
      const mLast = f * 2 + (dir < 0 ? 1 : 0);
      const s = ctx.stepPieceFast(pidAt, orientAt, lo, hi, mLast ^ 1);
      const prefix = ctx.mitm.get(pack64(s.lo, s.hi));
      if (prefix && prefix.length + 1 < sub.length && (!best || prefix.length + 1 < best.length)) {
        const cand = [...prefix, mLast];
        if (verifyPieceEquality(ctx, cand, pidAt, orientAt)) {
          best = cand;
          if (best.length <= ctx.mitmRadius) return best;
        }
      }
    }
  }
  return best;
}

function runStage4Shortcutter(ctx, initialShellIds, startGear, stageDeadline, acceptCandidate, currentLB) {
  let bestOpt = optimizeShellAndGear(initialShellIds, startGear, ctx);
  let curShell = bestOpt.shellIds.slice();
  let round = 0;
  let nodes = 0;
  while (nowMs() < stageDeadline && round < FACE_COUNT + 4 && bestOpt.totalIds.length > currentLB) {
    let improvedInRound = false;
    if (round > 0) curShell = localizeByPatch(ctx, curShell, (round - 1) % FACE_COUNT);
    for (const win of [7, 6, 5, 4]) {
      if (curShell.length < win || nowMs() >= stageDeadline) continue;
      for (let i = 0; i <= curShell.length - win; i++) {
        if ((i & 7) === 0 && nowMs() >= stageDeadline) break;
        nodes++;
        const sub = curShell.slice(i, i + win);
        const rep = findShortShellEquivalent(ctx, sub);
        if (!rep || rep.length >= win) continue;
        const candShell = [...curShell.slice(0, i), ...rep, ...curShell.slice(i + win)];
        const candOpt = optimizeShellAndGear(candShell, startGear, ctx);
        if (candOpt.totalIds.length < bestOpt.totalIds.length && acceptCandidate(candOpt.totalIds, currentLB)) {
          bestOpt = candOpt;
          curShell = candOpt.shellIds.slice();
          improvedInRound = true;
          i = Math.max(-1, i - win);
        }
      }
    }
    round++;
    if (!improvedInRound && round > FACE_COUNT) break;
  }
  return { nodes };
}

export function solveWanderingTuttminx(
  input,
  { deadline = nowMs() + 9400, onIncumbent, deviceMemory } = {},
) {
  const callStarted = nowMs();
  if (callStarted >= deadline) return { status: 'no-solution-within-budget' };

  const snapshot = snapshotCopy(input);
  const ctx = getContext(deviceMemory, deadline - callStarted);
  const { puzzle } = ctx;

  puzzle.restore({ shell: snapshot.shell.slice(), gear: snapshot.gear.slice() });
  if (puzzle.isSolved()) {
    return { status: 'solved', moves: [], nodes: 0, optimal: true, lowerBound: 0, gap: 0 };
  }
  if (nowMs() >= deadline) return { status: 'no-solution-within-budget' };

  const initInfo = extractPieces(ctx, snapshot.shell);
  const rootHS = computeShellLowerBound(
    ctx,
    initInfo.o0,
    initInfo.o1,
    initInfo.o2,
    initInfo.phi1,
    initInfo.lo,
    initInfo.hi,
    initInfo.posOfPid,
    initInfo.orientOfPid,
  );
  const rootCG = totalGearCleanupCost(ctx, snapshot.gear);
  let lowerBound = computeJointLowerBound(ctx, rootHS, rootCG);
  let bestIds = null;
  let bestShellIds = null;
  let totalNodes = 0;

  const acceptCandidate = (candIds, lbNow = lowerBound) => {
    if (bestIds && candIds.length >= bestIds.length) return false;
    if (!replayWanderingSolution(puzzle, snapshot, candIds)) return false;
    bestIds = candIds.slice();
    bestShellIds = bestIds.filter(id => id < 64);
    const effectiveLB = Math.min(bestIds.length, Math.max(lowerBound, lbNow));
    lowerBound = effectiveLB;
    onIncumbent?.(idsToMoves(bestIds), {
      nodes: totalNodes,
      lowerBound: effectiveLB,
      provedOptimal: bestIds.length === effectiveLB,
    });
    return true;
  };

  // Stage 1: Fast constructive verified incumbent (< 250 ms warm)
  const directMitm = ctx.mitm.get(pack64(initInfo.lo, initInfo.hi));
  if (directMitm !== undefined) {
    const shellFromMitm = directMitm.slice().reverse().map(x => x ^ 1);
    const optMitm = optimizeShellAndGear(shellFromMitm, snapshot.gear, ctx);
    acceptCandidate(optMitm.totalIds, lowerBound);
  }
  if (!bestIds && nowMs() < deadline) {
    const rawShell = solveTuttIds(ctx, snapshot.shell);
    const optS1 = optimizeShellAndGear(rawShell, snapshot.gear, ctx);
    if (!acceptCandidate(optS1.totalIds, lowerBound)) {
      throw new Error('Stage 1 constructive solution failed preview replay.');
    }
  }
  if (!bestIds) return { status: 'no-solution-within-budget' };

  // Exhaustive 1-move check if bestIds has length <= 2
  if (bestIds.length <= 2) {
    if (bestIds.length === 1) {
      lowerBound = 1;
    } else {
      let solvedInOne = null;
      for (let m = 0; m < puzzle.moves.length; m++) {
        for (const dir of DIRS) {
          totalNodes++;
          const id = m * 2 + (dir < 0 ? 1 : 0);
          if (replayWanderingSolution(puzzle, snapshot, [id])) {
            solvedInOne = [id];
            break;
          }
        }
        if (solvedInOne) break;
      }
      if (solvedInOne) {
        acceptCandidate(solvedInOne, 1);
        lowerBound = 1;
      } else {
        lowerBound = 2;
      }
    }
    return {
      status: 'solved',
      moves: idsToMoves(bestIds),
      nodes: totalNodes,
      optimal: true,
      lowerBound: bestIds.length,
      gap: 0,
    };
  }

  const safeEnd = deadline - SAFETY_MARGIN_MS;
  if (bestIds.length === lowerBound || nowMs() >= safeEnd) {
    const opt = bestIds.length === lowerBound;
    return {
      status: 'solved',
      moves: idsToMoves(bestIds),
      nodes: totalNodes,
      optimal: opt,
      lowerBound,
      gap: Math.max(0, bestIds.length - lowerBound),
    };
  }

  // Stage 2: Shell-projected IDA* with convex h_joint (<= 1400 ms cap, skip if LB > 14)
  const stage2Deadline = Math.min(safeEnd, nowMs() + STAGE2_MAX_MS);
  const s2 = runStage2IDA(ctx, snapshot, initInfo, bestIds, stage2Deadline, acceptCandidate);
  totalNodes += s2.nodes;
  lowerBound = Math.min(bestIds.length, Math.max(lowerBound, s2.lowerBound));
  if (bestIds.length === lowerBound || nowMs() >= safeEnd) {
    const opt = bestIds.length === lowerBound;
    return {
      status: 'solved',
      moves: idsToMoves(bestIds),
      nodes: totalNodes,
      optimal: opt,
      lowerBound,
      gap: Math.max(0, bestIds.length - lowerBound),
    };
  }

  // Stage 3: Width-96 primary geodesic shell beam search + anytime widening passes (~55% of remaining budget)
  const remainingBeforeS3 = Math.max(0, safeEnd - nowMs());
  const stage3Deadline = nowMs() + Math.floor(remainingBeforeS3 * 0.55);
  const beamSchedule = [
    [96, 190, 6, 0],
    [288, 220, 8, 0],
    [576, 240, 8, 1337],
    [640, 250, 10, 7919],
  ];
  for (let passIdx = 0; passIdx < beamSchedule.length; passIdx++) {
    if (nowMs() >= stage3Deadline || bestIds.length === lowerBound) break;
    const [width, maxDepth, divCap, seed] = beamSchedule[passIdx];
    const beamRes = runStage3BeamPass(ctx, initInfo, width, maxDepth, divCap, seed, stage3Deadline);
    totalNodes += beamRes.nodes;
    if (beamRes.exactWord) {
      const opt = optimizeShellAndGear(beamRes.exactWord, snapshot.gear, ctx);
      acceptCandidate(opt.totalIds, lowerBound);
      if (passIdx >= 1 && opt.shellIds.length <= 24) break;
    } else {
      const picked = [];
      for (let i = 0; i < beamRes.prefixes.length && picked.length < 4; i++) {
        const pfx = beamRes.prefixes[i];
        if (picked.some(o => Math.abs(o.word.length - pfx.word.length) < 3 && o.phiPiece === pfx.phiPiece)) {
          continue;
        }
        picked.push(pfx);
      }
      for (let i = 0; i < picked.length; i++) {
        if (nowMs() >= stage3Deadline) break;
        const pfx = picked[i];
        const midShell = applyShellIds(ctx, snapshot.shell, pfx.word);
        const tailIds = solveTuttIds(ctx, midShell);
        const opt = optimizeShellAndGear([...pfx.word, ...tailIds], snapshot.gear, ctx);
        acceptCandidate(opt.totalIds, lowerBound);
      }
    }
  }

  // Stage 4: Sliding-window subpath shortcutter (windows 7, 6, 5, 4) until deadline - 180 ms
  if (nowMs() < safeEnd && bestIds.length > lowerBound && bestShellIds?.length) {
    const s4 = runStage4Shortcutter(ctx, bestShellIds, snapshot.gear, safeEnd, acceptCandidate, lowerBound);
    totalNodes += s4.nodes;
  }

  // Final strict replay assertion before return
  if (!replayWanderingSolution(puzzle, snapshot, bestIds)) {
    throw new Error('Final Wandering Tuttminx solution failed replay verification.');
  }
  const optimal = bestIds.length === lowerBound;
  return {
    status: 'solved',
    moves: idsToMoves(bestIds),
    nodes: totalNodes,
    optimal,
    lowerBound,
    gap: Math.max(0, bestIds.length - lowerBound),
  };
}
