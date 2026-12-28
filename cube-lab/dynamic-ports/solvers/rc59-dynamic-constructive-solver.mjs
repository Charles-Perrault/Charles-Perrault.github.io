// RC59 Constructive State-Only Dynamic-Port Solver
// Prioritizes arbitrary imported states ({ framePose, partPoses } without layerAngles,
// rotated framePose, swapped indistinguishable pieces, and { worldStickers } clouds),
// constructive pure-orbit commutator synthesis, and exact legal inverses.

import { createDynamicSimulator } from '../sim/dynamic-simulator.mjs';
import {
  IDENTITY_MAT4,
  LAYER_DELTA,
  TAU,
  dot3,
  mulMat4,
  rotationMat4,
  sub3,
  transformDirMat4,
  transformPointMat4,
  unit3,
  wrapPi,
} from '../sim/math3d.mjs';
import {
  assertNoHistoryPayload,
  closeFinitePoseGroup,
  normalizeDynamicImportedState,
  quantVec,
  restoreNormalizedState,
  snapRationalAngle,
  verifyDynamicSolutionAndExactInverses,
  worldPolygonKey,
} from './rc59-imported-state-codec.mjs';
import {
  applyPermToTokens,
  composePerm,
  createConstructiveGroupSolver,
  createOnlineSubgroupFilter32,
  invertPerm,
  isIdentityPerm,
} from './rc59-group-commutator-core.mjs';

function gcd(a, b) {
  while (b) { const t = a % b; a = b; b = t; }
  return a;
}
function lcm(a, b) {
  return (a / gcd(a, b)) * b;
}

export function canonicalPrincipalMoves(sim) {
  const byKey = new Map();
  for (const bm of sim.moves) {
    const opts = sim.options(bm);
    for (const o of opts) {
      if (Math.abs(o.angle) > Math.PI + 1e-4) continue;
      const w = wrapPi(o.angle);
      if (Math.abs(w) < 1e-3) continue;
      const isPi = Math.abs(Math.abs(w) - Math.PI) < 1e-3;
      // Prefer +pi over -pi so inverse is identical +pi
      if (isPi && o.angle < 0 && opts.some(x => Math.abs(x.angle - Math.PI) < 1e-4)) continue;
      const angKey = isPi ? 31416 : Math.round(w * 10000);
      const maskStr = o.movingLayers.map(Number).join('');
      const k = `${o.axisNo}:${maskStr}:${angKey}`;
      if (!byKey.has(k) || Math.abs(o.angle) < Math.abs(byKey.get(k).angle)) {
        byKey.set(k, {
          axisNo: o.axisNo,
          layer: bm.layer,
          layers: bm.layers.slice(),
          angle: o.angle,
          movingMaskStr: maskStr,
          key: k,
        });
      }
    }
  }
  return [...byKey.values()];
}

export function invertSingleMove(m, invMap = null) {
  if (invMap) {
    const k = genericMoveKey(m);
    if (invMap.has(k)) return invMap.get(k);
  }
  if (m && typeof m === 'object') {
    if (typeof m.__macroGi === 'number') {
      return { __macroGi: m.__macroGi, dir: -m.dir };
    }
    if (typeof m.axisNo === 'number' && typeof m.angle === 'number') {
      const isPi = Math.abs(Math.abs(m.angle) - Math.PI) < 1e-4;
      return { axisNo: m.axisNo, layer: m.layer, angle: isPi ? m.angle : -m.angle };
    }
    if (typeof m.rotorId === 'number' && typeof m.direction === 'number') {
      return { ...m, direction: -m.direction };
    }
    if (typeof m.axis === 'number' && typeof m.dir === 'number') {
      return { axis: m.axis, layer: m.layer, dir: -m.dir };
    }
  }
  return m;
}

function genericMoveKey(m) {
  if (typeof m === 'number' || typeof m === 'string') return `id:${m}`;
  if (!m || typeof m !== 'object') return String(m);
  if (typeof m.__macroGi === 'number') return `mac:${m.__macroGi}:${m.dir}`;
  if (typeof m.axisNo === 'number' && typeof m.angle === 'number') {
    const w = wrapPi(m.angle);
    const ak = Math.abs(Math.abs(w) - Math.PI) < 1e-3 ? 31416 : Math.round(w * 10000);
    return `dyn:${m.axisNo}:${m.layer}:${ak}`;
  }
  if (typeof m.rotorId === 'number') return `rot:${m.rotorId}:${m.direction}`;
  if (typeof m.axis === 'number' && typeof m.dir === 'number') return `b2:${m.axis}:${m.layer}:${m.dir}`;
  return JSON.stringify(m);
}

export function invertMoveList(ms, invMap = null) {
  const out = new Array(ms.length);
  for (let i = 0; i < ms.length; i++) out[ms.length - 1 - i] = invertSingleMove(ms[i], invMap);
  return out;
}

export function compactAxisLayerMoves(moves, invMap = null) {
  if (!Array.isArray(moves) || moves.length <= 1) return moves;
  const stack = [];
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (stack.length > 0) {
      const prev = stack[stack.length - 1];
      if (prev && m && typeof prev === 'object' && typeof m === 'object' && typeof prev.axisNo === 'number' && typeof m.axisNo === 'number') {
        if (prev.axisNo === m.axisNo && prev.layer === m.layer) {
          const sum = wrapPi(prev.angle + m.angle);
          if (Math.abs(sum) < 1e-4) {
            stack.pop();
            continue;
          }
          const canonAng = Math.abs(Math.abs(sum) - Math.PI) < 1e-4 ? Math.PI : sum;
          stack[stack.length - 1] = { axisNo: m.axisNo, layer: m.layer, angle: canonAng };
          continue;
        }
      } else {
        if (typeof prev === 'number' || typeof prev === 'string') {
          if (!invMap || !invMap.has(genericMoveKey(prev))) {
            stack.push(m);
            continue;
          }
        }
        const invPrev = invertSingleMove(prev, invMap);
        if (genericMoveKey(invPrev) === genericMoveKey(m)) {
          stack.pop();
          continue;
        }
      }
    }
    stack.push(m);
  }
  return stack;
}

function unsignedAxisKey(v, scale = 200) {
  const u = unit3(v);
  let x = u[0], y = u[1], z = u[2];
  if (Math.abs(x) > 1e-4 ? x < 0 : (Math.abs(y) > 1e-4 ? y < 0 : z < 0)) {
    x = -x; y = -y; z = -z;
  }
  return quantVec([x, y, z], scale);
}

// Scalable Constructive Multi-Orbit Cascade + Pure-Commutator Solver
// Handles both small puzzles (R <= 240) and massive multi-orbit puzzles (e.g. 3,594-sticker 13x13x13,
// 2,845-part edge-cut icosahedra, 2,002-part Petaminx) via equivariant orbit deduplication +
// pure single-orbit 3-cycle commutator synthesis!
function appendMoves(dst, src) {
  for (let i = 0; i < src.length; i++) dst.push(src[i]);
}

function computeBlockOrderedOrbitBase(len, lAtoms, locHome) {
  const pts = Array.from({ length: len }, (_, i) => i);
  const mult = new Int32Array(len).fill(1);
  if (locHome && locHome.length === len) {
    const cnt = new Map();
    for (let i = 0; i < len; i++) cnt.set(locHome[i], (cnt.get(locHome[i]) ?? 0) + 1);
    for (let i = 0; i < len; i++) mult[i] = locHome[i] === 0 ? 100000 + cnt.get(0) : cnt.get(locHome[i]);
  }
  if (len >= 4 && len <= 240 && lAtoms.length > 0) {
    let bestBlockOf = null, bestBlockSize = len;
    for (let cand = 1; cand < len; cand++) {
      const parent = Int32Array.from({ length: len }, (_, k) => k);
      const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
      const pairQ = [[0, cand]];
      parent[cand] = 0;
      let sz0 = 2;
      for (let pq = 0; pq < pairQ.length && sz0 < bestBlockSize; pq++) {
        const [u, v] = pairQ[pq];
        for (let gi = 0; gi < lAtoms.length; gi++) {
          const gu = lAtoms[gi].perm[u], gv = lAtoms[gi].perm[v];
          const ru = find(gu), rv = find(gv);
          if (ru !== rv) {
            const keep = ru === find(0) ? ru : rv;
            const drop = keep === ru ? rv : ru;
            parent[drop] = keep;
            if (keep === find(0)) {
              sz0 = 0;
              for (let z = 0; z < len; z++) if (find(z) === keep) sz0++;
              if (sz0 >= bestBlockSize) break;
            }
            pairQ.push([gu, gv]);
          }
        }
      }
      if (sz0 > 1 && sz0 < bestBlockSize && len % sz0 === 0) {
        bestBlockSize = sz0;
        bestBlockOf = Int32Array.from({ length: len }, (_, k) => find(k));
        if (bestBlockSize <= 3) break;
      }
    }
    if (bestBlockOf) {
      const buckets = new Map();
      for (let k = 0; k < len; k++) {
        const r = bestBlockOf[k];
        if (!buckets.has(r)) buckets.set(r, []);
        buckets.get(r).push(k);
      }
      const blockList = [...buckets.values()];
      if (locHome) {
        const blkMeta = new Map();
        const sigCounts = new Map();
        for (const blk of blockList) {
          blk.sort((a, b) => (mult[a] - mult[b]) || (a - b));
          const uniqInBlk = new Set(blk.map(x => locHome[x])).size;
          const selfSym = blk.length - uniqInBlk;
          const hasZero = blk.every(x => locHome[x] === 0) ? 1 : 0;
          const sig = blk.map(x => locHome[x]).slice().sort((a, b) => a - b).join(',');
          sigCounts.set(sig, (sigCounts.get(sig) ?? 0) + 1);
          blkMeta.set(blk, { selfSym, hasZero, sig });
        }
        blockList.sort((A, B) => {
          const mA = blkMeta.get(A), mB = blkMeta.get(B);
          if (mA.hasZero !== mB.hasZero) return mA.hasZero - mB.hasZero;
          if (mA.selfSym !== mB.selfSym) return mA.selfSym - mB.selfSym;
          const cA = sigCounts.get(mA.sig), cB = sigCounts.get(mB.sig);
          if (cA !== cB) return cA - cB;
          return (mult[A[0]] - mult[B[0]]) || (A[0] - B[0]);
        });
      }
      const out = [];
      for (const blk of blockList) for (const pt of blk) out.push(pt);
      return out;
    }
  }
  if (locHome) pts.sort((a, b) => (mult[a] - mult[b]) || (a - b));
  return pts;
}

export function createScalableMultiOrbitSolver(rawGens, degree, homeTokens = null, opts = {}) {
  // 1. Partition moved points into disjoint G-orbits
  const seenPt = new Uint8Array(degree);
  const orbits = [];
  for (let s = 0; s < degree; s++) {
    if (seenPt[s] || !rawGens.some(g => g.perm[s] !== s)) continue;
    const q = [s];
    seenPt[s] = 1;
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      for (let gi = 0; gi < rawGens.length; gi++) {
        const v = rawGens[gi].perm[u];
        if (!seenPt[v]) { seenPt[v] = 1; q.push(v); }
      }
    }
    let nonConstTokens = false;
    if (homeTokens) {
      const firstT = homeTokens[q[0]];
      for (let i = 1; i < q.length; i++) {
        if (homeTokens[q[i]] !== firstT) { nonConstTokens = true; break; }
      }
    } else {
      nonConstTokens = true;
    }
    orbits.push({ pts: q, nonConstTokens });
  }

  if (!orbits.length) {
    return {
      solveExact: p => ({ solved: isIdentityPerm(p), moves: [], moveCount: 0, method: 'empty-orbits' }),
      solveVisual: (curT, tgtT) => {
        for (let i = 0; i < degree; i++) if (curT[i] !== tgtT[i]) return { solved: false, moves: null };
        return { solved: true, moves: [], moveCount: 0, method: 'empty-orbits' };
      },
    };
  }

  // 2. Equivariant orbit deduplication (identifies rigidly coupled orbits like 3 stickers of the same corner)
  orbits.sort((a, b) => (Number(b.nonConstTokens) - Number(a.nonConstTokens)) || (b.pts.length - a.pts.length));
  const keptOrbits = [];
  const depMaps = [];
  for (const orbB of orbits) {
    let matched = false;
    for (const orbA of keptOrbits) {
      if (orbA.pts.length !== orbB.pts.length) continue;
      for (let bi = 0; bi < orbB.pts.length; bi++) {
        const phi = new Int32Array(degree).fill(-1);
        phi[orbA.pts[0]] = orbB.pts[bi];
        const q = [orbA.pts[0]];
        let ok = true;
        for (let h = 0; h < q.length && ok; h++) {
          const u = q[h], fu = phi[u];
          for (let gi = 0; gi < rawGens.length; gi++) {
            const nu = rawGens[gi].perm[u], nfu = rawGens[gi].perm[fu];
            if (phi[nu] === -1) { phi[nu] = nfu; q.push(nu); }
            else if (phi[nu] !== nfu) { ok = false; break; }
          }
        }
        if (ok) {
          depMaps.push({ orbA: orbA.pts, orbB: orbB.pts, phi });
          orbA.coupledChildren.push({ pts: orbB.pts, phi });
          matched = true;
          break;
        }
      }
      if (matched) break;
    }
    if (!matched) {
      keptOrbits.push({ ...orbB, coupledChildren: [] });
    }
  }

  // Build combined visual token for each point in a keptOrbit by hashing its coupled children's homeTokens!
  // Why? Because on a 3-sticker corner, each single sticker orbit has 4 red stickers, 4 blue, etc.,
  // whereas combining the 3 equivariantly coupled stickers of the corner produces a UNIQUE corner token!
  const keptPts = [];
  const idxInKept = new Int32Array(degree).fill(-1);
  const orbitRanges = [];
  const combinedHomeTokens = [];
  const tokenIntern = new Map();
  const internKey = s => {
    let id = tokenIntern.get(s);
    if (id === undefined) { id = tokenIntern.size + 1; tokenIntern.set(s, id); }
    return id;
  };

  const activeKeptOrbits = [];
  for (let oi = 0; oi < keptOrbits.length; oi++) {
    const ko = keptOrbits[oi];
    const orbToks = [];
    if (homeTokens) {
      for (const pt of ko.pts) {
        let tk = String(homeTokens[pt]);
        for (const ch of ko.coupledChildren) tk += ',' + homeTokens[ch.phi[pt]];
        orbToks.push(tk === '0' ? 0 : internKey(tk));
      }
      if (new Set(orbToks).size <= 1) continue;
    }
    const activeOi = activeKeptOrbits.length;
    activeKeptOrbits.push(ko);
    const start = keptPts.length;
    for (let k = 0; k < ko.pts.length; k++) {
      const pt = ko.pts[k];
      idxInKept[pt] = keptPts.length;
      keptPts.push(pt);
      if (homeTokens) combinedHomeTokens.push(orbToks[k]);
    }
    orbitRanges.push({ oi: activeOi, start, end: keptPts.length, len: ko.pts.length, ko });
  }

  const R = keptPts.length;
  const combHomeArr = homeTokens ? Int32Array.from(combinedHomeTokens) : null;

  function extractCombinedTokensFromFull(curFullTokens) {
    const out = new Int32Array(R);
    let pos = 0;
    for (const ko of activeKeptOrbits) {
      for (const pt of ko.pts) {
        let tk = String(curFullTokens[pt]);
        for (const ch of ko.coupledChildren) tk += ',' + curFullTokens[ch.phi[pt]];
        const id = tk === '0' ? 0 : (tokenIntern.get(tk) ?? -1);
        if (id < 0) return null; // Unreachable twisted/corrupted multi-sticker combination!
        out[pos++] = id;
      }
    }
    return out;
  }

  const hasMacroGens = rawGens.some(g => Array.isArray(g.move));
  const invSingleMap = new Map();
  if (hasMacroGens) {
    for (let gi = 0; gi < rawGens.length; gi++) {
      const fTok = { __macroGi: gi, dir: 1 };
      const iTok = { __macroGi: gi, dir: -1 };
      invSingleMap.set(genericMoveKey(fTok), iTok);
      invSingleMap.set(genericMoveKey(iTok), fTok);
    }
  } else {
    for (const g of rawGens) {
      if (!Array.isArray(g.move) && g.invMove !== undefined && !Array.isArray(g.invMove)) {
        invSingleMap.set(genericMoveKey(g.move), g.invMove);
        invSingleMap.set(genericMoveKey(g.invMove), g.move);
      }
    }
  }
  const compactMovesGen = ms => compactAxisLayerMoves(ms, invSingleMap);
  const invertMovesGen = ms => invertMoveList(ms, invSingleMap);
  const unwrapFinalMoves = ms => {
    if (!hasMacroGens) return compactAxisLayerMoves(ms, invSingleMap);
    const out = [];
    for (let i = 0; i < ms.length; i++) {
      const tok = ms[i];
      if (tok && typeof tok.__macroGi === 'number') {
        const g = rawGens[tok.__macroGi];
        const seq = tok.dir > 0 ? g.move : g.invMove;
        if (Array.isArray(seq)) appendMoves(out, seq);
        else out.push(seq);
      } else {
        out.push(tok);
      }
    }
    return compactAxisLayerMoves(out);
  };

  const projGens = rawGens.map((g, gi) => ({
    perm: Int32Array.from({ length: R }, (_, i) => idxInKept[g.perm[keptPts[i]]]),
    move: hasMacroGens ? [{ __macroGi: gi, dir: 1 }] : [g.move],
    invMove: hasMacroGens ? [{ __macroGi: gi, dir: -1 }] : [g.invMove ?? invertSingleMove(g.move, invSingleMap)],
    axisNo: hasMacroGens ? -(gi + 1) : (g.move?.axisNo ?? g.move?.axisIndex ?? g.move?.axis ?? -(gi + 1)),
    layer: hasMacroGens ? -1 : (g.move?.layer ?? -1),
  }));

  // Fast case: tiny degree (R <= 72, <= 2 orbits) -> direct Schreier-Sims closes in <25ms;
  // all larger / multi-orbit puzzles use the Normal-Closure + Quotient Cascade!
  if (R <= 72 && orbitRanges.length <= 2) {
    const directSolver = createConstructiveGroupSolver(projGens, {
      homeTokens: combHomeArr,
      minkwitzRounds: opts.minkwitzRounds ?? 1800,
      maxBuildMs: opts.maxBuildMs ?? 12000,
    });
    return {
      solveExact(fullPerm) {
        if (isIdentityPerm(fullPerm)) return { solved: true, moves: [], moveCount: 0, method: 'already-solved' };
        for (const { orbA, phi } of depMaps) {
          for (const u of orbA) if (fullPerm[phi[u]] !== phi[fullPerm[u]]) return { solved: false, moves: null, method: 'equivariance-broken' };
        }
        const proj = new Int32Array(R);
        for (let i = 0; i < R; i++) {
          const dst = idxInKept[fullPerm[keptPts[i]]];
          if (dst < 0) return { solved: false, moves: null, method: 'outside-orbit' };
          proj[i] = dst;
        }
        const res = directSolver.solvePermutationState(proj);
        if (!res.solved) return res;
        const flat = unwrapFinalMoves(res.moves);
        return { solved: true, moves: flat, moveCount: flat.length, method: 'constructive-direct-group' };
      },
      solveVisual(curFullTokens) {
        if (!combHomeArr) return { solved: false, moves: null, method: 'no-home-tokens' };
        const curComb = extractCombinedTokensFromFull(curFullTokens);
        if (!curComb) return { solved: false, moves: null, method: 'corrupted-piece-signature' };
        const res = directSolver.solveTokenState(curComb, combHomeArr);
        if (!res.solved) return res;
        const flat = unwrapFinalMoves(res.moves);
        return { solved: true, moves: flat, moveCount: flat.length, method: 'constructive-visual-coset' };
      },
    };
  }

  // Large Multi-Orbit Constructive Normal-Closure + Right-Coset Quotient Cascade Engine!
  let builtCascade = null;
  function ensureCascadeBuilt() {
    if (builtCascade) return builtCascade;
    const numOrbs = orbitRanges.length;
    const allAtoms = [];
    for (const pg of projGens) {
      allAtoms.push(pg, {
        perm: invertPerm(pg.perm),
        move: pg.invMove,
        invMove: pg.move,
        axisNo: pg.axisNo,
        layer: pg.layer,
      });
    }

    const atomMovedList = allAtoms.map(a => {
      const arr = [];
      for (let i = 0; i < R; i++) if (a.perm[i] !== i) arr.push(i);
      return Int32Array.from(arr);
    });
    const localBaseAtomsByOrb = orbitRanges.map(({ start, len }) => {
      const out = [];
      const seen = new Set();
      for (const pg of projGens) {
        const lp = Int32Array.from({ length: len }, (_, k) => pg.perm[start + k] - start);
        if (isIdentityPerm(lp)) continue;
        const k1 = lp.join(',');
        if (!seen.has(k1)) {
          seen.add(k1);
          const ip = invertPerm(lp);
          out.push({ perm: lp, invPerm: ip, move: pg.move, invMove: pg.invMove });
          const k2 = ip.join(',');
          if (!seen.has(k2)) {
            seen.add(k2);
            out.push({ perm: ip, invPerm: lp, move: pg.invMove, invMove: pg.move });
          }
        }
      }
      return out;
    });

    const seedFilterByOrb = orbitRanges.map(({ len }) => createOnlineSubgroupFilter32(len));
    const pureMacroByOrb = Array.from({ length: numOrbs }, () => []);

    const recordIfPure = (perm, mv) => {
      let touchedOrb = -1, movedCnt = 0;
      for (let oi = 0; oi < numOrbs; oi++) {
        const { start, end } = orbitRanges[oi];
        let m = 0;
        for (let i = start; i < end; i++) if (perm[i] !== i) m++;
        if (m > 0) {
          if (touchedOrb >= 0) return false;
          touchedOrb = oi;
          movedCnt = m;
        }
      }
      if (touchedOrb >= 0 && movedCnt <= 18 && pureMacroByOrb[touchedOrb].length < 8) {
        const { start, len } = orbitRanges[touchedOrb];
        const localPerm = Int32Array.from({ length: len }, (_, k) => perm[start + k] - start);
        const sf = seedFilterByOrb[touchedOrb];
        if (!sf.tryAddGenerator(localPerm)) return false;
        // Pre-sift 1-step local conjugates into seedFilter so redundant conjugates don't crowd out twists!
        const lAtoms = localBaseAtomsByOrb[touchedOrb];
        for (let b = 0; b < Math.min(lAtoms.length, 16); b++) {
          const ba = lAtoms[b];
          sf.tryAddGenerator(composePerm(composePerm(ba.perm, localPerm), ba.invPerm));
        }
        const cm = compactMovesGen(mv);
        pureMacroByOrb[touchedOrb].push({ localPerm, move: cm, invMove: invertMovesGen(cm), movedCnt });
        return true;
      }
      return false;
    };

    const sigBuckets = new Map();
    const activeOrbsOfPerm = cp => {
      const ao = [];
      for (let oi = 0; oi < numOrbs; oi++) {
        const { start, end } = orbitRanges[oi];
        for (let i = start; i < end; i++) {
          if (cp[i] !== i) { ao.push(oi); break; }
        }
      }
      return ao;
    };

    const tryCandidateMacro = (cp, cm, recordBucket = true) => {
      if (recordIfPure(cp, cm)) return;
      const activeOrbs = activeOrbsOfPerm(cp);
      if (!activeOrbs.length) return;
      if (activeOrbs.length >= 2 && activeOrbs.length <= 4) {
        for (const keepOi of activeOrbs) {
          if (pureMacroByOrb[keepOi].length >= 5) continue;
          let killOrd = 1, ok = true;
          for (const otherOi of activeOrbs) {
            if (otherOi === keepOi) continue;
            const { start, end, len } = orbitRanges[otherOi];
            const vis = new Uint8Array(len);
            for (let i = start; i < end; i++) {
              if (vis[i - start] || cp[i] === i) continue;
              let cl = 0, cur = i;
              while (!vis[cur - start]) { vis[cur - start] = 1; cur = cp[cur]; cl++; }
              killOrd = lcm(killOrd, cl);
              if (killOrd > 6) { ok = false; break; }
            }
            if (!ok) break;
          }
          if (ok && killOrd >= 2 && killOrd * cm.length <= 320) {
            let pPow = cp;
            const mPow = [...cm];
            for (let r = 1; r < killOrd; r++) { pPow = composePerm(pPow, cp); mPow.push(...cm); }
            recordIfPure(pPow, mPow);
          }
        }
      }
      if (recordBucket && activeOrbs.length >= 2 && cm.length <= 320) {
        const sig = activeOrbs.join(',');
        let b = sigBuckets.get(sig);
        if (!b) { b = []; sigBuckets.set(sig, b); }
        if (b.length < 10) {
          const supp = [];
          for (let q = 0; q < R; q++) if (cp[q] !== q) supp.push(q);
          b.push({ perm: cp, invPerm: invertPerm(cp), move: cm, invMove: invertMovesGen(cm), ao: activeOrbs, supp: Int32Array.from(supp) });
        }
      }
    };

    // Fast bitmap overlap across ALL atom pairs on distinct axes (covers outer + inner slices of 13x13x13 & deep edge-cut polyhedra!)
    const maxPairInter = allAtoms.length <= 180 ? R : Math.max(96, Math.ceil(R * 0.25));
    const inA = new Uint8Array(R);
    for (let i = 0; i < allAtoms.length; i++) {
      const a = allAtoms[i], listA = atomMovedList[i];
      for (let k = 0; k < listA.length; k++) inA[listA[k]] = 1;
      for (let j = i + 1; j < allAtoms.length; j++) {
        const b = allAtoms[j];
        if (a.axisNo === b.axisNo) continue;
        const listB = atomMovedList[j];
        let inter = 0;
        for (let k = 0; k < listB.length; k++) {
          if (inA[listB[k]]) { inter++; if (inter > maxPairInter) break; }
        }
        if (inter === 0 || inter > maxPairInter) continue;
        const cp = composePerm(composePerm(a.perm, b.perm), composePerm(invertPerm(a.perm), invertPerm(b.perm)));
        if (isIdentityPerm(cp)) continue;
        const cm = compactMovesGen([...a.move, ...b.move, ...a.invMove, ...b.invMove]);
        tryCandidateMacro(cp, cm, true);
      }
      for (let k = 0; k < listA.length; k++) inA[listA[k]] = 0;
    }

    // Niklas / thin-slice commutators [A, C B C^-1] (run BEFORE iterative shrinking so thin-slice seeds enter sigBuckets!)
    let nRng = 0x517cc1b7;
    const nRand = n => { nRng = (Math.imul(nRng, 1664525) + 1013904223) >>> 0; return nRng % n; };
    for (let trial = 0; trial < 2200 && allAtoms.length >= 3; trial++) {
      const ia = nRand(allAtoms.length), ib = nRand(allAtoms.length), ic = nRand(allAtoms.length);
      const a = allAtoms[ia], b = allAtoms[ib], c = allAtoms[ic];
      if (a.axisNo === c.axisNo && b.axisNo === c.axisNo) continue;
      const cbcP = composePerm(composePerm(c.perm, b.perm), invertPerm(c.perm));
      const listA = atomMovedList[ia];
      let ov = 0;
      for (let k = 0; k < listA.length; k++) {
        const maxNikOv = Math.max(64, numOrbs * 12);
        if (cbcP[listA[k]] !== listA[k]) { ov++; if (ov > maxNikOv) break; }
      }
      if (ov === 0 || ov > Math.max(64, numOrbs * 12)) continue;
      const cbcM = [...c.move, ...b.move, ...c.invMove];
      const cbcI = [...c.move, ...b.invMove, ...c.invMove];
      const cp = composePerm(composePerm(a.perm, cbcP), composePerm(invertPerm(a.perm), invertPerm(cbcP)));
      if (isIdentityPerm(cp)) continue;
      const cm = compactMovesGen([...a.move, ...cbcM, ...a.invMove, ...cbcI]);
      tryCandidateMacro(cp, cm, true);
    }

    // Stratified Iterative Derived-Series Shrinking: [M, C * M * C^-1] across distinct active-orbit signatures!
    for (let rd = 0; rd < 4; rd++) {
      if (orbitRanges.every((_, oi) => pureMacroByOrb[oi].length >= 2)) break;
      const candidates = [...sigBuckets.values()]
        .filter(b => b.length > 0 && b[0].ao.some(oi => pureMacroByOrb[oi].length === 0))
        .sort((a, b) => a[0].ao.length - b[0].ao.length)
        .flatMap(b => b.slice(0, 4));
      if (!candidates.length) break;
      for (let mi = 0; mi < candidates.length; mi++) {
        const m1 = candidates[mi];
        if (m1.ao.every(oi => pureMacroByOrb[oi].length >= 2)) continue;
        if (m1.move.length > 96) continue;
        for (let k = 0; k < m1.supp.length; k++) inA[m1.supp[k]] = 1;
        for (let ci = 0; ci < allAtoms.length; ci++) {
          const c = allAtoms[ci], listC = atomMovedList[ci];
          let touchesM1 = false;
          for (let k = 0; k < listC.length; k++) { if (inA[listC[k]]) { touchesM1 = true; break; } }
          if (!touchesM1) continue;
          let ov = 0;
          for (let k = 0; k < m1.supp.length; k++) {
            const maxShrOv = Math.max(36, numOrbs * 10);
            if (inA[c.perm[m1.supp[k]]]) { ov++; if (ov > maxShrOv) break; }
          }
          if (ov === 0 || ov > Math.max(36, numOrbs * 10)) continue;
          const cInv = invertPerm(c.perm);
          const conjP = composePerm(composePerm(c.perm, m1.perm), cInv);
          const conjI = composePerm(composePerm(c.perm, m1.invPerm), cInv);
          const cp2 = composePerm(composePerm(m1.perm, conjP), composePerm(m1.invPerm, conjI));
          if (isIdentityPerm(cp2)) continue;
          const cm2 = compactMovesGen([...m1.move, ...c.move, ...m1.move, ...c.invMove, ...m1.invMove, ...c.move, ...m1.invMove, ...c.invMove]);
          tryCandidateMacro(cp2, cm2, rd < 2);
        }
        for (let k = 0; k < m1.supp.length; k++) inA[m1.supp[k]] = 0;
      }
    }

    // Build Exact Normal Closure N_oi and Right-Coset Table G|_{O_oi} / N_oi for each candidate pure orbit!
    const pureInfoByOrb = new Map();
    const MAX_COSETS = 24;

    function tryRegisterPureOrbit(oi, rawSeeds, touchesLaterOrbs) {
      if (!rawSeeds || rawSeeds.length === 0) return false;
      const { start, len } = orbitRanges[oi];
      const lAtoms = localBaseAtomsByOrb[oi];
      const nFilter = createOnlineSubgroupFilter32(len);
      const closureGens = [];
      const seeds = rawSeeds.slice().sort((a, b) => (a.movedCnt - b.movedCnt) || (a.move.length - b.move.length));
      for (const sd of seeds) {
        if (nFilter.tryAddGenerator(sd.localPerm)) {
          closureGens.push({ perm: sd.localPerm, move: sd.move, invMove: sd.invMove });
        }
      }
      const isEvenPerm = p => {
        const vis = new Uint8Array(p.length);
        let odd = 0;
        for (let i = 0; i < p.length; i++) {
          if (vis[i] || p[i] === i) continue;
          let cl = 0, cur = i;
          while (!vis[cur]) { vis[cur] = 1; cur = p[cur]; cl++; }
          if ((cl & 1) === 0) odd ^= 1;
        }
        return odd === 0;
      };
      const allSeedsEven = seeds.every(sd => isEvenPerm(sd.localPerm));
      const maxClosureGens = Math.max(192, len * 3);
      closureLoop: for (let qi = 0; qi < closureGens.length && closureGens.length < maxClosureGens; qi++) {
        if (allSeedsEven && nFilter.isFullAlternating()) break;
        const g = closureGens[qi];
        for (let bi = 0; bi < lAtoms.length && closureGens.length < maxClosureGens; bi++) {
          const ba = lAtoms[bi];
          const cp = composePerm(composePerm(ba.perm, g.perm), ba.invPerm);
          if (nFilter.tryAddGenerator(cp)) {
            const cm = compactMovesGen([...ba.move, ...g.move, ...ba.invMove]);
            closureGens.push({ perm: cp, move: cm, invMove: invertMovesGen(cm) });
            if (allSeedsEven && nFilter.isFullAlternating()) break closureLoop;
          }
        }
      }
      if (!(allSeedsEven && nFilter.isFullAlternating())) {
        nFilter.closeAll(5000);
      }
      const idLoc = Int32Array.from({ length: len }, (_, k) => k);
      const cosets = [{ rep: idLoc, invRep: idLoc }];
      let cosetOverflow = false;
      const findCoset = p => {
        for (let c = 0; c < cosets.length; c++) {
          if (nFilter.contains(composePerm(p, cosets[c].invRep))) return c;
        }
        return -1;
      };
      for (let ci = 0; ci < cosets.length && !cosetOverflow; ci++) {
        for (const ba of lAtoms) {
          const nxt = composePerm(cosets[ci].rep, ba.perm);
          if (findCoset(nxt) < 0) {
            if (cosets.length >= MAX_COSETS) { cosetOverflow = true; break; }
            cosets.push({ rep: nxt, invRep: invertPerm(nxt) });
          }
        }
      }
      if (cosetOverflow) return false;
      const hasDupTokens = combHomeArr
        ? new Set(combHomeArr.subarray(start, start + len)).size < len
        : false;
      pureInfoByOrb.set(oi, { seeds: seeds.slice(0, 4), lAtoms, closureGens, nFilter, cosets, findCoset, hasDupTokens, touchesLaterOrbs, solver: null });
      return true;
    }

    let remBackbone = [];
    const pass1PureOrbs = [];
    for (let oi = 0; oi < numOrbs; oi++) {
      if (tryRegisterPureOrbit(oi, pureMacroByOrb[oi], false)) pass1PureOrbs.push(oi);
      else remBackbone.push(oi);
    }

    // Pass 2: Iterated Relative Normal-Closure Stripping on remBackbone!
    // Any macro fixing all other remBackbone orbits AND lying in N_p (coset 0) of earlier coset-bearing pure orbits
    // generates a normal subgroup whose conjugates identically fix remBackbone while later pure stages clean up side effects.
    const strippedRounds = [];
    for (let relRd = 0; relRd < 8 && remBackbone.length >= 2; relRd++) {
      const cosetGuards = [...pureInfoByOrb.entries()].filter(([, inf]) => inf.cosets.length > 1);
      const preservesGuards = cp => {
        for (const [goi, ginf] of cosetGuards) {
          const { start, len } = orbitRanges[goi];
          const loc = Int32Array.from({ length: len }, (_, k) => cp[start + k] - start);
          if (ginf.findCoset(loc) !== 0) return false;
        }
        return true;
      };
      const movesOrb = (cp, oi) => {
        const { start, end } = orbitRanges[oi];
        for (let k = start; k < end; k++) if (cp[k] !== k) return true;
        return false;
      };
      const relSeedsByOrb = new Map(remBackbone.map(oi => [oi, []]));
      const relFilterByOrb = new Map(remBackbone.map(oi => [oi, createOnlineSubgroupFilter32(orbitRanges[oi].len)]));
      const recordRelPure = (cp, mv) => {
        let touched = -1;
        for (const oi of remBackbone) {
          if (movesOrb(cp, oi)) {
            if (touched >= 0) return false;
            touched = oi;
          }
        }
        if (touched < 0) return false;
        const arr = relSeedsByOrb.get(touched);
        if (arr.length >= 5) return false;
        if (!preservesGuards(cp)) return false;
        const { start, end, len } = orbitRanges[touched];
        let movedCnt = 0;
        const localPerm = new Int32Array(len);
        for (let k = start; k < end; k++) {
          localPerm[k - start] = cp[k] - start;
          if (cp[k] !== k) movedCnt++;
        }
        if (movedCnt > Math.max(24, Math.floor(len * 0.45))) return false;
        const rf = relFilterByOrb.get(touched);
        if (!rf.tryAddGenerator(localPerm)) return false;
        const lAtoms = localBaseAtomsByOrb[touched];
        for (let b = 0; b < Math.min(lAtoms.length, 12); b++) {
          rf.tryAddGenerator(composePerm(composePerm(lAtoms[b].perm, localPerm), lAtoms[b].invPerm));
        }
        const cm = compactMovesGen(mv);
        arr.push({ localPerm, move: cm, invMove: invertMovesGen(cm), movedCnt });
        return true;
      };

      // Project onto remBackbone points for ultra-fast deduplicated commutator scanning
      const subPts = [];
      const subIdx = new Int32Array(R).fill(-1);
      const subRanges = [];
      for (const oi of remBackbone) {
        const { start, end, len } = orbitRanges[oi];
        subRanges.push({ oi, off: subPts.length, len });
        for (let k = start; k < end; k++) { subIdx[k] = subPts.length; subPts.push(k); }
      }
      const S = subPts.length;
      const projSub = fp => Int32Array.from({ length: S }, (_, k) => subIdx[fp[subPts[k]]]);
      const hashSub = sp => {
        let h1 = 2166136261 >>> 0, h2 = 0x9e3779b9 >>> 0;
        for (let k = 0; k < S; k++) {
          h1 = Math.imul(h1 ^ (sp[k] + 1), 16777619) >>> 0;
          h2 = (Math.imul(h2, 31) + sp[k]) >>> 0;
        }
        return `${h1}:${h2}`;
      };
      const seenSub = new Set();
      const fixBase = [];
      const conjPool = [];
      const tryAddPool = (fullP, mv, isBase) => {
        const sp = projSub(fullP);
        let fixesOne = false, movesCnt = 0;
        for (const sr of subRanges) {
          let mvOrb = false;
          for (let k = 0; k < sr.len; k++) if (sp[sr.off + k] !== sr.off + k) { mvOrb = true; break; }
          if (mvOrb) movesCnt++; else fixesOne = true;
        }
        if (movesCnt === 0) return;
        if (movesCnt === 1 && recordRelPure(fullP, mv)) return;
        if (movesCnt >= 2 && movesCnt <= 4 && mv.length <= 36) {
          const movedSrs = subRanges.filter(sr => {
            for (let k = 0; k < sr.len; k++) if (sp[sr.off + k] !== sr.off + k) return true;
            return false;
          });
          for (const keepSr of movedSrs) {
            if (relSeedsByOrb.get(keepSr.oi).length >= 5) continue;
            let killOrd = 1, ok = true;
            for (const otherSr of movedSrs) {
              if (otherSr === keepSr) continue;
              const vis = new Uint8Array(otherSr.len);
              for (let k = 0; k < otherSr.len; k++) {
                if (vis[k] || sp[otherSr.off + k] === otherSr.off + k) continue;
                let cl = 0, cur = k;
                while (!vis[cur]) { vis[cur] = 1; cur = sp[otherSr.off + cur] - otherSr.off; cl++; }
                killOrd = lcm(killOrd, cl);
                if (killOrd > 12) { ok = false; break; }
              }
              if (!ok) break;
            }
            if (ok && killOrd >= 2 && killOrd * mv.length <= 200) {
              let stillMovesKeep = false;
              for (let k = 0; k < keepSr.len; k++) {
                let cur = keepSr.off + k;
                for (let r = 0; r < killOrd; r++) cur = sp[cur];
                if (cur !== keepSr.off + k) { stillMovesKeep = true; break; }
              }
              if (stillMovesKeep) {
                let pPow = fullP;
                const mPow = [...mv];
                for (let r = 1; r < killOrd; r++) { pPow = composePerm(pPow, fullP); mPow.push(...mv); }
                recordRelPure(pPow, mPow);
              }
            }
          }
        }
        if (!fixesOne) return;
        const hk = hashSub(sp);
        if (seenSub.has(hk)) return;
        seenSub.add(hk);
        const item = { subP: sp, invSubP: invertPerm(sp), fullP, invFullP: invertPerm(fullP), move: mv, invMove: invertMovesGen(mv) };
        if (isBase) fixBase.push(item);
        conjPool.push(item);
      };
      for (const pg of projGens) tryAddPool(pg.perm, pg.move, true);
      for (let i = 0; i < projGens.length && fixBase.length < 96; i++) {
        for (let j = i + 1; j < projGens.length && fixBase.length < 96; j++) {
          const a = projGens[i], b = projGens[j];
          if (a.axisNo === b.axisNo) continue;
          const ia = invertPerm(a.perm), ib = invertPerm(b.perm);
          const cp = composePerm(composePerm(a.perm, b.perm), composePerm(ia, ib));
          const cm = compactMovesGen([...a.move, ...b.move, ...a.invMove, ...b.invMove]);
          tryAddPool(cp, cm, true);
        }
      }
      for (let fi = 0; fi < Math.min(fixBase.length, 24) && conjPool.length < 680; fi++) {
        const f = fixBase[fi];
        for (let gi = 0; gi < projGens.length && conjPool.length < 680; gi++) {
          const g = projGens[gi];
          const cj = composePerm(composePerm(g.perm, f.fullP), invertPerm(g.perm));
          const cm = compactMovesGen([...g.move, ...f.move, ...g.invMove]);
          tryAddPool(cj, cm, false);
        }
      }
      let rRng = (0x243f6a88 ^ (relRd * 0x9e3779b9)) >>> 0;
      const rRand = n => { rRng = (Math.imul(rRng, 1664525) + 1013904223) >>> 0; return rRng % n; };
      for (let t = 0; t < 6000 && conjPool.length >= 2; t++) {
        if (remBackbone.every(oi => relSeedsByOrb.get(oi).length >= 3)) break;
        const x = conjPool[rRand(conjPool.length)], y = conjPool[rRand(conjPool.length)];
        if (x === y || x.move.length + y.move.length > 20) continue;
        const sp = composePerm(composePerm(x.subP, y.subP), composePerm(x.invSubP, y.invSubP));
        let activeCnt = 0;
        for (const sr of subRanges) {
          for (let k = 0; k < sr.len; k++) {
            if (sp[sr.off + k] !== sr.off + k) { activeCnt++; break; }
          }
          if (activeCnt > 1) break;
        }
        if (activeCnt === 1) {
          const fp = composePerm(composePerm(x.fullP, y.fullP), composePerm(x.invFullP, y.invFullP));
          recordRelPure(fp, [...x.move, ...y.move, ...x.invMove, ...y.invMove]);
        }
      }

      const roundStripped = [];
      const nextRem = [];
      for (const oi of remBackbone) {
        if (tryRegisterPureOrbit(oi, relSeedsByOrb.get(oi), true)) roundStripped.push(oi);
        else nextRem.push(oi);
      }
      if (roundStripped.length === 0) break;
      strippedRounds.push(roundStripped);
      remBackbone = nextRem;
    }

    // Pass 2b: If a single high-degree backbone orbit remains (remBackbone.length === 1, len >= 24),
    // strip its derived normal closure N_last (e.g. A_60 inside S_60) so quotientSolver reduces purely to finite coset blocks!
    if (remBackbone.length === 1 && orbitRanges[remBackbone[0]].len >= 24) {
      const lastOi = remBackbone[0];
      const { start, end, len } = orbitRanges[lastOi];
      const cosetGuards = [...pureInfoByOrb.entries()].filter(([, inf]) => inf.cosets.length > 1);
      const preservesGuards = cp => {
        for (const [goi, ginf] of cosetGuards) {
          const { start: gs, len: gl } = orbitRanges[goi];
          const loc = Int32Array.from({ length: gl }, (_, k) => cp[gs + k] - gs);
          if (ginf.findCoset(loc) !== 0) return false;
        }
        return true;
      };
      const lastSeeds = [];
      const lastFilter = createOnlineSubgroupFilter32(len);
      const lAtoms = localBaseAtomsByOrb[lastOi];
      const tryAddLastSeed = (cp, mv) => {
        if (lastSeeds.length >= 5) return false;
        let movedCnt = 0;
        const localPerm = new Int32Array(len);
        for (let k = start; k < end; k++) {
          localPerm[k - start] = cp[k] - start;
          if (cp[k] !== k) movedCnt++;
        }
        if (movedCnt === 0 || movedCnt > Math.max(25, Math.floor(len * 0.45))) return false;
        if (!preservesGuards(cp)) return false;
        if (!lastFilter.tryAddGenerator(localPerm)) return false;
        for (let b = 0; b < Math.min(lAtoms.length, 10); b++) {
          lastFilter.tryAddGenerator(composePerm(composePerm(lAtoms[b].perm, localPerm), lAtoms[b].invPerm));
        }
        const cm = compactMovesGen(mv);
        lastSeeds.push({ localPerm, move: cm, invMove: invertMovesGen(cm), movedCnt });
        return true;
      };
      const commPairs = [];
      for (let i = 0; i < projGens.length && commPairs.length < 32; i++) {
        for (let j = i + 1; j < projGens.length && commPairs.length < 32; j++) {
          const a = projGens[i], b = projGens[j];
          if (a.axisNo === b.axisNo) continue;
          const cp = composePerm(composePerm(a.perm, b.perm), composePerm(invertPerm(a.perm), invertPerm(b.perm)));
          let mvCnt = 0;
          for (let k = start; k < end; k++) if (cp[k] !== k) mvCnt++;
          if (mvCnt > 0 && mvCnt < len) {
            const cm = compactMovesGen([...a.move, ...b.move, ...a.invMove, ...b.invMove]);
            tryAddLastSeed(cp, cm);
            commPairs.push({ perm: cp, invPerm: invertPerm(cp), move: cm, invMove: invertMovesGen(cm) });
          }
        }
      }
      for (let pi = 0; pi < commPairs.length && lastSeeds.length < 4; pi++) {
        const m1 = commPairs[pi];
        for (let gi = 0; gi < projGens.length && lastSeeds.length < 4; gi++) {
          const g = projGens[gi];
          const conjP = composePerm(composePerm(g.perm, m1.perm), invertPerm(g.perm));
          const cp2 = composePerm(composePerm(m1.perm, conjP), composePerm(m1.invPerm, invertPerm(conjP)));
          let mvCnt = 0;
          for (let k = start; k < end; k++) if (cp2[k] !== k) mvCnt++;
          if (mvCnt > 0 && mvCnt <= 18) {
            tryAddLastSeed(cp2, [...m1.move, ...g.move, ...m1.move, ...g.invMove, ...m1.invMove, ...g.move, ...m1.invMove, ...g.invMove]);
          }
        }
      }
      if (lastSeeds.length > 0 && tryRegisterPureOrbit(lastOi, lastSeeds, true)) {
        strippedRounds.push([lastOi]);
        remBackbone = [];
      }
    }

    const backboneOrbs = remBackbone;
    // Solve order: deepest stripped round first -> earlier stripped rounds -> Pass-1 pure orbits last!
    const pureOrbs = [...strippedRounds.reverse().flat(), ...pass1PureOrbs];

    function getPureOrbitSolver(oi) {
      const info = pureInfoByOrb.get(oi);
      if (!info.solver) {
        const { start, len } = orbitRanges[oi];
        const locHome = combHomeArr ? combHomeArr.subarray(start, start + len) : null;
        const orderedBase = computeBlockOrderedOrbitBase(len, info.lAtoms, locHome);
        const posInBase = new Int32Array(len);
        for (let k = 0; k < len; k++) posInBase[orderedBase[k]] = k;

        const verifyFilter = createOnlineSubgroupFilter32(len);
        const selectedGens = [];

        // Locally shrink multi-cycle seeds (e.g. [2,2,2,2] or [3,3]) into pure 3-cycles via [sd, S^-1 * sd * S]!
        const workingSeeds = info.seeds.slice(0, Math.min(4, info.seeds.length));
        if (workingSeeds.length > 0 && info.lAtoms.length > 0 && workingSeeds[0].movedCnt > 3) {
          const idLoc0 = Int32Array.from({ length: len }, (_, k) => k);
          for (let shrinkRd = 0; shrinkRd < 3 && workingSeeds[0].movedCnt > 3 && workingSeeds[0].move.length <= 200; shrinkRd++) {
            const sd = workingSeeds[0];
            const sdSupp = [];
            for (let k = 0; k < len; k++) if (sd.localPerm[k] !== k) sdSupp.push(k);
            const sSetups = [{ perm: idLoc0, invPerm: idLoc0, move: [], invMove: [] }];
            const sSeen = new Set([sdSupp.join(',')]);
            for (let qi = 0; qi < sSetups.length && sSetups.length < 640; qi++) {
              const cur = sSetups[qi];
              if (cur.move.length >= 4) continue;
              for (let bi = 0; bi < info.lAtoms.length && sSetups.length < 640; bi++) {
                const ba = info.lAtoms[bi];
                const np = composePerm(cur.perm, ba.perm);
                let key = '';
                for (let s = 0; s < sdSupp.length; s++) key += (s ? ',' : '') + np[sdSupp[s]];
                if (sSeen.has(key)) continue;
                sSeen.add(key);
                const nm = compactMovesGen([...cur.move, ...ba.move]);
                sSetups.push({ perm: np, invPerm: invertPerm(np), move: nm, invMove: invertMovesGen(nm) });
              }
            }
            let bestCand = null;
            const invSdP = invertPerm(sd.localPerm);
            for (let si = 1; si < sSetups.length; si++) {
              const st = sSetups[si];
              const conjP = composePerm(composePerm(st.invPerm, sd.localPerm), st.perm);
              let ov = 0;
              for (let s = 0; s < sdSupp.length; s++) if (conjP[sdSupp[s]] !== sdSupp[s]) ov++;
              if (ov === 0 || ov >= sd.movedCnt) continue;
              const commP = composePerm(composePerm(sd.localPerm, conjP), composePerm(invSdP, invertPerm(conjP)));
              let mc = 0;
              for (let k = 0; k < len; k++) if (commP[k] !== k) mc++;
              if (mc > 0 && mc < sd.movedCnt) {
                const conjM = [...st.invMove, ...sd.move, ...st.move];
                const commM = compactMovesGen([...sd.move, ...conjM, ...sd.invMove, ...invertMovesGen(conjM)]);
                if (!bestCand || mc < bestCand.movedCnt || (mc === bestCand.movedCnt && commM.length < bestCand.move.length)) {
                  bestCand = { localPerm: commP, move: commM, invMove: invertMovesGen(commM), movedCnt: mc };
                  if (mc === 3 && commM.length <= 240) break;
                }
              }
            }
            if (!bestCand) break;
            workingSeeds.unshift(bestCand);
          }
        }

        // Precompute short setups S in lAtoms and synthesize S^-1 * seed * S targeted to each stabilizer level!
        const topSeeds = workingSeeds.slice(0, Math.min(3, workingSeeds.length));
        if (topSeeds.length > 0 && info.lAtoms.length > 0) {
          const supp0 = [];
          for (let k = 0; k < len; k++) if (topSeeds[0].localPerm[k] !== k) supp0.push(k);
          const idLoc = Int32Array.from({ length: len }, (_, k) => k);
          const maxSetups = Math.min(1200, Math.max(240, len * 18));
          const setups = [{ perm: idLoc, invPerm: idLoc, move: [], invMove: [] }];
          const seenTuple = new Set([supp0.join(',')]);
          for (let qi = 0; qi < setups.length && setups.length < maxSetups; qi++) {
            const cur = setups[qi];
            if (cur.move.length >= 7) continue;
            for (let bi = 0; bi < info.lAtoms.length && setups.length < maxSetups; bi++) {
              const ba = info.lAtoms[bi];
              const np = composePerm(cur.perm, ba.perm);
              let key = '';
              for (let s = 0; s < supp0.length; s++) key += (s ? ',' : '') + np[supp0[s]];
              if (seenTuple.has(key)) continue;
              seenTuple.add(key);
              const nm = compactMovesGen([...cur.move, ...ba.move]);
              setups.push({ perm: np, invPerm: invertPerm(np), move: nm, invMove: invertMovesGen(nm) });
            }
          }

          const bucketsByLevel = Array.from({ length: len }, () => []);
          for (const sd of topSeeds) {
            const supp = [];
            for (let k = 0; k < len; k++) if (sd.localPerm[k] !== k) supp.push(k);
            for (let si = 0; si < setups.length; si++) {
              const st = setups[si];
              let minPos = len;
              for (let k = 0; k < supp.length; k++) {
                const p = posInBase[st.perm[supp[k]]];
                if (p < minPos) minPos = p;
              }
              if (minPos < len && bucketsByLevel[minPos].length < 5) {
                const cp = composePerm(composePerm(st.invPerm, sd.localPerm), st.perm);
                const rootPt = orderedBase[minPos];
                const imgRoot = cp[rootPt];
                if (!bucketsByLevel[minPos].some(x => x.imgRoot === imgRoot && x.len <= st.move.length * 2 + sd.move.length)) {
                  const cm = compactMovesGen([...st.invMove, ...sd.move, ...st.move]);
                  bucketsByLevel[minPos].push({ perm: cp, move: cm, invMove: invertMovesGen(cm), imgRoot, len: cm.length });
                }
              }
            }
          }
          for (let lvl = len - 1; lvl >= 0; lvl--) {
            for (const cand of bucketsByLevel[lvl]) {
              verifyFilter.tryAddGenerator(cand.perm);
              selectedGens.push({ perm: cand.perm, move: cand.move, invMove: cand.invMove });
            }
          }
        }

        // Guarantee exact equality <selectedGens> === N_oi
        const sortedClosure = [...info.closureGens].sort((a, b) => a.move.length - b.move.length);
        for (let i = 0; i < Math.min(8, sortedClosure.length); i++) {
          const cg = sortedClosure[i];
          verifyFilter.tryAddGenerator(cg.perm);
          selectedGens.push(cg);
        }
        for (const cg of sortedClosure) {
          if (verifyFilter.tryAddGenerator(cg.perm)) selectedGens.push(cg);
        }

        info.solver = createConstructiveGroupSolver(selectedGens, {
          base: orderedBase,
          homeTokens: locHome,
          minkwitzRounds: 500,
          maxBuildMs: 10000,
        });
      }
      return info.solver;
    }

    // Build Unified Quotient Solver on (backboneOrbs) U (nontrivial right-cosets of pureOrbs)!
    const bbPts = [];
    const bbIdx = new Int32Array(R).fill(-1);
    for (const oi of backboneOrbs) {
      const { start, end } = orbitRanges[oi];
      for (let i = start; i < end; i++) {
        bbIdx[i] = bbPts.length;
        bbPts.push(i);
      }
    }
    const cosetBlocks = [];
    let qDeg = bbPts.length;
    for (const oi of pureOrbs) {
      const info = pureInfoByOrb.get(oi);
      if (info.cosets.length > 1) {
        cosetBlocks.push({ oi, offset: qDeg, count: info.cosets.length, info });
        qDeg += info.cosets.length;
      }
    }

    let quotientSolver = null;
    let visualBackboneSolver = null;
    if (qDeg > 0) {
      const qGens = projGens.map(pg => {
        const qp = new Int32Array(qDeg);
        for (let k = 0; k < bbPts.length; k++) qp[k] = bbIdx[pg.perm[bbPts[k]]];
        for (const blk of cosetBlocks) {
          const { start, len } = orbitRanges[blk.oi];
          const locG = Int32Array.from({ length: len }, (_, k) => pg.perm[start + k] - start);
          for (let c = 0; c < blk.count; c++) {
            const dstC = blk.info.findCoset(composePerm(blk.info.cosets[c].rep, locG));
            qp[blk.offset + c] = blk.offset + (dstC >= 0 ? dstC : c);
          }
        }
        return { perm: qp, move: pg.move, invMove: pg.invMove };
      });
      const qHomeTokens = new Int32Array(qDeg);
      if (combHomeArr) {
        for (let k = 0; k < bbPts.length; k++) qHomeTokens[k] = combHomeArr[bbPts[k]];
      }
      for (const blk of cosetBlocks) {
        // Only coset 0 (identity coset N_oi) has unique target token!
        qHomeTokens[blk.offset] = 3000000 + blk.oi;
        for (let c = 1; c < blk.count; c++) qHomeTokens[blk.offset + c] = 4000000 + blk.oi;
      }
      quotientSolver = createConstructiveGroupSolver(qGens, {
        homeTokens: qHomeTokens,
        minkwitzRounds: qDeg <= 240 ? 1200 : 400,
        maxBuildMs: 25000,
      });
    }
    if (bbPts.length > 0 && combHomeArr) {
      const bbHome = Int32Array.from(bbPts, idx => combHomeArr[idx]);
      const bbGens = projGens.map(pg => ({
        perm: Int32Array.from({ length: bbPts.length }, (_, k) => bbIdx[pg.perm[bbPts[k]]]),
        move: pg.move,
        invMove: pg.invMove,
      }));
      visualBackboneSolver = createConstructiveGroupSolver(bbGens, {
        homeTokens: bbHome,
        minkwitzRounds: 1400,
        maxBuildMs: 8000,
      });
    }

    const moveLookup = new Map();
    for (const pg of projGens) {
      if (pg.move.length === 1) moveLookup.set(genericMoveKey(pg.move[0]), pg.perm);
      if (pg.invMove.length === 1) moveLookup.set(genericMoveKey(pg.invMove[0]), invertPerm(pg.perm));
    }
    function applyMoveListToPerm(startP, moves) {
      let cur = startP;
      for (const m of moves) {
        const mk = genericMoveKey(m);
        let stepP = moveLookup.get(mk);
        if (!stepP && m && typeof m === 'object' && typeof m.axisNo === 'number' && typeof m.angle === 'number') {
          const w = wrapPi(m.angle);
          const baseCandidates = projGens.filter(g => g.axisNo === m.axisNo && g.layer === m.layer);
          for (const bc of baseCandidates) {
            const ratio = Math.round(w / bc.move[0].angle);
            if (Math.abs(wrapPi(w - ratio * bc.move[0].angle)) < 1e-3) {
              let acc = Int32Array.from({ length: R }, (_, k) => k);
              const unitP = ratio >= 0 ? bc.perm : invertPerm(bc.perm);
              for (let r = 0; r < Math.abs(ratio); r++) acc = composePerm(acc, unitP);
              stepP = acc;
              moveLookup.set(mk, stepP);
              break;
            }
          }
        }
        if (!stepP) return null;
        cur = composePerm(cur, stepP);
      }
      return cur;
    }
    function applyMoveListToTokens(startT, moves) {
      const id = Int32Array.from({ length: R }, (_, k) => k);
      const netP = applyMoveListToPerm(id, moves);
      if (!netP) return null;
      return applyPermToTokens(startT, netP);
    }

    builtCascade = {
      backboneOrbs, pureOrbs, pureInfoByOrb, bbPts, bbIdx, cosetBlocks, qDeg,
      quotientSolver, visualBackboneSolver, getPureOrbitSolver, applyMoveListToPerm, applyMoveListToTokens,
    };
    return builtCascade;
  }

  return {
    solveExact(fullPerm) {
      if (isIdentityPerm(fullPerm)) return { solved: true, moves: [], moveCount: 0, method: 'already-solved' };
      for (const { orbA, phi } of depMaps) {
        for (const u of orbA) if (fullPerm[phi[u]] !== phi[fullPerm[u]]) return { solved: false, moves: null, method: 'equivariance-broken' };
      }
      let curProj = new Int32Array(R);
      for (let i = 0; i < R; i++) {
        const dst = idxInKept[fullPerm[keptPts[i]]];
        if (dst < 0) return { solved: false, moves: null, method: 'outside-orbit' };
        curProj[i] = dst;
      }
      const casc = ensureCascadeBuilt();
      const accMoves = [];

      // Step 1: Solve Backbone + Right-Coset Quotient so curProj lands inside prod_oi N_oi!
      if (casc.quotientSolver) {
        const qPerm = new Int32Array(casc.qDeg);
        for (let k = 0; k < casc.bbPts.length; k++) {
          const dst = casc.bbIdx[curProj[casc.bbPts[k]]];
          if (dst < 0) return { solved: false, moves: null, method: 'backbone-outside-orbit' };
          qPerm[k] = dst;
        }
        for (const blk of casc.cosetBlocks) {
          const { start, len } = orbitRanges[blk.oi];
          const locP = Int32Array.from({ length: len }, (_, k) => curProj[start + k] - start);
          for (let c = 0; c < blk.count; c++) {
            const dstC = blk.info.findCoset(composePerm(blk.info.cosets[c].rep, locP));
            if (dstC < 0) return { solved: false, moves: null, method: 'coset-outside-group' };
            qPerm[blk.offset + c] = blk.offset + dstC;
          }
        }
        if (!isIdentityPerm(qPerm)) {
          const qRes = casc.quotientSolver.solvePermutationState(qPerm);
          if (!qRes.solved) return qRes;
          const applied = casc.applyMoveListToPerm(curProj, qRes.moves);
          if (!applied) return { solved: false, moves: null, method: 'quotient-apply-failed' };
          curProj = applied;
          appendMoves(accMoves, qRes.moves);
        }
      }

      // Step 2: Solve each pure-closure orbit independently inside N_oi!
      for (const oi of casc.pureOrbs) {
        const { start, len } = orbitRanges[oi];
        const locP = Int32Array.from({ length: len }, (_, k) => curProj[start + k] - start);
        if (isIdentityPerm(locP)) continue;
        const pRes = casc.getPureOrbitSolver(oi).solvePermutationState(locP);
        if (!pRes.solved) return { solved: false, moves: null, method: `pure-orbit-${oi}-${pRes.method}` };
        if (casc.pureInfoByOrb.get(oi).touchesLaterOrbs && pRes.moves.length > 0) {
          const applied = casc.applyMoveListToPerm(curProj, pRes.moves);
          if (!applied) return { solved: false, moves: null, method: 'rel-pure-apply-failed' };
          curProj = applied;
        }
        appendMoves(accMoves, pRes.moves);
      }
      const flat = unwrapFinalMoves(accMoves);
      return { solved: true, moves: flat, moveCount: flat.length, method: 'constructive-normal-closure-cascade' };
    },

    solveVisual(curFullTokens) {
      if (!combHomeArr) return { solved: false, moves: null, method: 'no-home-tokens' };
      let curComb = extractCombinedTokensFromFull(curFullTokens);
      if (!curComb) return { solved: false, moves: null, method: 'corrupted-piece-signature' };
      let already = true;
      for (let i = 0; i < R; i++) if (curComb[i] !== combHomeArr[i]) { already = false; break; }
      if (already) return { solved: true, moves: [], moveCount: 0, method: 'already-solved' };

      const casc = ensureCascadeBuilt();
      const accMoves = [];

      // Determine exact coset constraint for every coset-bearing pure orbit (even with duplicate within-piece tokens!)
      const constrainedBlks = [];
      for (const blk of casc.cosetBlocks) {
        const { start, len } = orbitRanges[blk.oi];
        if (!blk.info.hasDupTokens) {
          const posByTok = new Map();
          for (let k = 0; k < len; k++) posByTok.set(curComb[start + k], k);
          const locP = Int32Array.from({ length: len }, (_, k) => posByTok.get(combHomeArr[start + k]) ?? -1);
          if (locP.includes(-1)) return { solved: false, moves: null, method: 'missing-unique-token' };
          const curC = blk.info.findCoset(locP);
          if (curC < 0) return { solved: false, moves: null, method: 'visual-coset-unreachable' };
          constrainedBlks.push({ blk, curC });
        } else {
          const locCur = curComb.subarray(start, start + len);
          const locTgt = combHomeArr.subarray(start, start + len);
          const validCosets = [];
          const orbSlv = casc.getPureOrbitSolver(blk.oi);
          for (let c = 0; c < blk.count; c++) {
            const pulled = c === 0 ? locCur : applyPermToTokens(locCur, blk.info.cosets[c].invRep);
            if (orbSlv.solveTokenState(pulled, locTgt, 1200, true).solved) validCosets.push(c);
          }
          if (validCosets.length === 0) return { solved: false, moves: null, method: 'visual-coset-unsolvable' };
          if (validCosets.length < blk.count) {
            constrainedBlks.push({ blk, curC: validCosets[0] });
          }
        }
      }

      if (constrainedBlks.length > 0) {
        const uDeg = casc.bbPts.length + constrainedBlks.reduce((s, x) => s + x.blk.count, 0);
        const uCur = new Int32Array(uDeg), uTgt = new Int32Array(uDeg);
        for (let k = 0; k < casc.bbPts.length; k++) { uCur[k] = curComb[casc.bbPts[k]]; uTgt[k] = combHomeArr[casc.bbPts[k]]; }
        let uOff = casc.bbPts.length;
        const uOffsets = [];
        for (const { blk, curC } of constrainedBlks) {
          uOffsets.push({ blk, off: uOff });
          for (let c = 0; c < blk.count; c++) {
            uTgt[uOff + c] = c === 0 ? (3000000 + blk.oi) : (4000000 + blk.oi);
            uCur[uOff + c] = c === curC ? (3000000 + blk.oi) : (4000000 + blk.oi);
          }
          uOff += blk.count;
        }
        const maskKey = constrainedBlks.map(x => x.blk.oi).join(',');
        if (!casc.visualQuotByMask) casc.visualQuotByMask = new Map();
        if (!casc.visualQuotByMask.has(maskKey)) {
          const uGens = projGens.map(pg => {
            const up = new Int32Array(uDeg);
            for (let k = 0; k < casc.bbPts.length; k++) up[k] = casc.bbIdx[pg.perm[casc.bbPts[k]]];
            for (const { blk, off } of uOffsets) {
              const { start, len } = orbitRanges[blk.oi];
              const locG = Int32Array.from({ length: len }, (_, k) => pg.perm[start + k] - start);
              for (let c = 0; c < blk.count; c++) {
                const dstC = blk.info.findCoset(composePerm(blk.info.cosets[c].rep, locG));
                up[off + c] = off + (dstC >= 0 ? dstC : c);
              }
            }
            return { perm: up, move: pg.move, invMove: pg.invMove };
          });
          casc.visualQuotByMask.set(maskKey, createConstructiveGroupSolver(uGens, { homeTokens: uTgt, minkwitzRounds: 1000, maxBuildMs: 8000 }));
        }
        const uRes = casc.visualQuotByMask.get(maskKey).solveTokenState(uCur, uTgt);
        if (!uRes.solved) return uRes;
        if (uRes.moves.length > 0) {
          const nextComb = casc.applyMoveListToTokens(curComb, uRes.moves);
          if (!nextComb) return { solved: false, moves: null, method: 'visual-quotient-apply-failed' };
          curComb = nextComb;
          appendMoves(accMoves, uRes.moves);
        }
      } else if (casc.visualBackboneSolver) {
        const bbCur = Int32Array.from(casc.bbPts, idx => curComb[idx]);
        const bbTgt = Int32Array.from(casc.bbPts, idx => combHomeArr[idx]);
        const bbRes = casc.visualBackboneSolver.solveTokenState(bbCur, bbTgt);
        if (!bbRes.solved) return bbRes;
        if (bbRes.moves.length > 0) {
          const nextComb = casc.applyMoveListToTokens(curComb, bbRes.moves);
          if (!nextComb) return { solved: false, moves: null, method: 'visual-backbone-apply-failed' };
          curComb = nextComb;
          appendMoves(accMoves, bbRes.moves);
        }
      }

      for (const oi of casc.pureOrbs) {
        const { start, len } = orbitRanges[oi];
        const locCur = curComb.subarray(start, start + len);
        const locTgt = combHomeArr.subarray(start, start + len);
        let same = true;
        for (let k = 0; k < len; k++) if (locCur[k] !== locTgt[k]) { same = false; break; }
        if (same) continue;
        const pRes = casc.getPureOrbitSolver(oi).solveTokenState(locCur, locTgt);
        if (!pRes.solved) return pRes;
        if (casc.pureInfoByOrb.get(oi).touchesLaterOrbs && pRes.moves.length > 0) {
          const nextComb = casc.applyMoveListToTokens(curComb, pRes.moves);
          if (!nextComb) return { solved: false, moves: null, method: 'rel-visual-apply-failed' };
          curComb = nextComb;
        } else {
          curComb.set(locTgt, start);
        }
        appendMoves(accMoves, pRes.moves);
      }

      const flat = unwrapFinalMoves(accMoves);
      return { solved: true, moves: flat, moveCount: flat.length, method: 'constructive-visual-normal-cascade' };
    },
  };
}

function buildStickerVisualTokens(probeSim, solvedRule, cScale) {
  const N = probeSim.stickers.length;
  const tokens = new Int32Array(N);
  const intern = new Map();
  const getId = k => {
    let v = intern.get(k);
    if (v === undefined) { v = intern.size + 1; intern.set(k, v); }
    return v;
  };
  if (solvedRule === 'same-or-opposite-direction-per-color') {
    // Group colors by their home unsigned normal line so antipodal color swaps are naturally recognized!
    const lineByColor = new Map();
    for (let i = 0; i < N; i++) {
      const col = probeSim.home[i];
      if (!lineByColor.has(col)) {
        lineByColor.set(col, unsignedAxisKey(probeSim.stickers[i].normal, 200));
      }
    }
    for (let i = 0; i < N; i++) tokens[i] = getId(lineByColor.get(probeSim.home[i]));
  } else if (solvedRule === 'saved-sticker-layout') {
    // Two stickers are interchangeable only if they have the same color AND congruent polygon shape
    for (let i = 0; i < N; i++) {
      const t = probeSim.stickers[i];
      const centeredPoly = t.polygon.map(p => sub3(p, t.center));
      const shapeSignature = centeredPoly
        .map(d => Math.round(Math.hypot(d[0], d[1], d[2]) * cScale))
        .sort((a, b) => a - b)
        .join(',');
      tokens[i] = getId(`${probeSim.home[i]}:${t.polygon.length}:${shapeSignature}`);
    }
  } else {
    for (let i = 0; i < N; i++) tokens[i] = probeSim.home[i] + 1;
  }
  return tokens;
}

function slotKeyForSticker(tile, pose, cScale) {
  const wc = transformPointMat4(pose, tile.center);
  const wn = unit3(transformDirMat4(pose, tile.normal));
  return `${quantVec(wc, cScale)}|${quantVec(wn, 200)}`;
}

// Tier 1: Constructive Sticker-Slot Cascade Model (supports arbitrary sticker counts, moving axes,
// rotated framePose on imported states, anonymous indistinguishable pieces, and all 4 solvedRules)
export function tryBuildSlotCascadeModel(probeSim, spec, cScale, useWorldFrame, moveSubset = null) {
  const N = probeSim.stickers.length;
  if (!N) return null;
  const hasMovingAxes = probeSim.axes.some(ax => ax.turnAxesWithLayer !== -1 || ax.turnAxesWithPartNo !== -1);
  // If solvedRule === 'saved-sticker-layout' and useWorldFrame === false, we ALSO track the 3 framePose basis vectors!
  const trackFrameBasis = !useWorldFrame && hasMovingAxes && (spec.solvedRule === 'saved-sticker-layout' || spec.requireHomePlanes);
  const BASIS_DIRS = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

  probeSim.reset();
  const slotMap = new Map();
  const homeCenters = new Array(N);
  const homeNormals = new Array(N);
  const snapTol = 1.5 / cScale;
  const homePP = probeSim.getPartPoses();
  for (let i = 0; i < N; i++) {
    const t = probeSim.stickers[i];
    const pose = useWorldFrame ? probeSim.poseFor(t) : homePP[t.part];
    homeCenters[i] = transformPointMat4(pose, t.center);
    homeNormals[i] = unit3(transformDirMat4(pose, t.normal));
    const sk = slotKeyForSticker(t, pose, cScale);
    if (slotMap.has(sk)) return null;
    slotMap.set(sk, i);
  }

  let frameBasisMap = null;
  let frameBasisEntries = null;
  let totalDegree = N;
  if (trackFrameBasis) {
    const pg = closeFinitePoseGroup(probeSim, 240, moveSubset);
    if (!pg) return null;
    frameBasisMap = new Map();
    frameBasisEntries = [];
    for (let g = 0; g < pg.G; g++) {
      for (const bd of BASIS_DIRS) {
        const exactVec = unit3(transformDirMat4(pg.grp[g], bd));
        const k = quantVec(exactVec, 200);
        if (!frameBasisMap.has(k)) {
          const slotIdx = N + frameBasisMap.size;
          frameBasisMap.set(k, slotIdx);
          frameBasisEntries.push({ vec: exactVec, slotIdx });
        }
      }
    }
    totalDegree = N + frameBasisMap.size;
  }

  function readPermFromSim(sim, forceAxisFrame = false) {
    const perm = new Int32Array(totalDegree);
    const used = new Uint8Array(totalDegree);
    const pp = (!useWorldFrame || forceAxisFrame) ? sim.getPartPoses() : null;
    for (let i = 0; i < N; i++) {
      const t = sim.stickers[i];
      const pose = (useWorldFrame && !forceAxisFrame)
        ? sim.poseFor(t)
        : pp[t.part];
      let dst = slotMap.get(slotKeyForSticker(t, pose, cScale));
      if (dst === undefined || used[dst]) {
        const wc = transformPointMat4(pose, t.center);
        const wn = unit3(transformDirMat4(pose, t.normal));
        let bestJ = -1, bestD = snapTol;
        for (let j = 0; j < N; j++) {
          if (used[j]) continue;
          const hc = homeCenters[j], hn = homeNormals[j];
          const d = Math.hypot(wc[0] - hc[0], wc[1] - hc[1], wc[2] - hc[2])
            + 0.25 * snapTol * Math.hypot(wn[0] - hn[0], wn[1] - hn[1], wn[2] - hn[2]);
          if (d < bestD) { bestD = d; bestJ = j; }
        }
        if (bestJ < 0) return null;
        dst = bestJ;
      }
      used[dst] = 1;
      perm[i] = dst;
    }
    if (trackFrameBasis) {
      const fp = sim.getFramePose();
      for (const { vec, slotIdx } of frameBasisEntries) {
        const [vx, vy, vz] = vec;
        const invDir = [
          fp[0] * vx + fp[4] * vy + fp[8] * vz,
          fp[1] * vx + fp[5] * vy + fp[9] * vz,
          fp[2] * vx + fp[6] * vy + fp[10] * vz,
        ];
        const dst = frameBasisMap.get(quantVec(unit3(invDir), 200));
        if (dst === undefined) return null;
        perm[slotIdx] = dst;
      }
    }
    return perm;
  }

  const byAxisLayer = new Map(probeSim.moves.map(bm => [`${bm.axisNo}:${bm.layer}`, bm]));
  const candMoves = moveSubset ?? canonicalPrincipalMoves(probeSim);
  const rawGens = [];
  for (const mv of candMoves) {
    probeSim.reset();
    try { probeSim.turn(mv, 1); } catch { return null; }
    const perm = readPermFromSim(probeSim);
    if (!perm) return null;
    if (!isIdentityPerm(perm)) {
      const fwd = { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle };
      rawGens.push({ perm, move: fwd, invMove: invertSingleMove(fwd) });
    }
  }
  if (!rawGens.length) return null;

  // Verify group composition law across distinct axes (catches C4 unbandaged jumbling angles!)
  const axisRepMap = new Map();
  for (const g of rawGens) {
    if (!axisRepMap.has(g.move.axisNo)) axisRepMap.set(g.move.axisNo, []);
    const arr = axisRepMap.get(g.move.axisNo);
    const ak = Math.round(Math.abs(wrapPi(g.move.angle)) * 10000);
    if (!arr.some(x => Math.round(Math.abs(wrapPi(x.move.angle)) * 10000) === ak)) arr.push(g);
  }
  const crossReps = [...axisRepMap.values()].flat();
  for (let i = 0; i < crossReps.length; i++) {
    for (let j = i + 1; j < crossReps.length; j++) {
      if (crossReps[i].move.axisNo === crossReps[j].move.axisNo) continue;
      if (i > 2 && j > i + 4) continue;
      probeSim.reset();
      const mA = crossReps[i].move, mB = crossReps[j].move;
      try {
        probeSim.turn({ ...byAxisLayer.get(`${mA.axisNo}:${mA.layer}`), angle: mA.angle }, 1);
        probeSim.turn({ ...byAxisLayer.get(`${mB.axisNo}:${mB.layer}`), angle: mB.angle }, 1);
      } catch { return null; }
      const actual = readPermFromSim(probeSim);
      if (!actual) return null;
      const expected = composePerm(crossReps[i].perm, crossReps[j].perm);
      for (let q = 0; q < totalDegree; q++) if (actual[q] !== expected[q]) return null;
    }
  }
  probeSim.reset();

  const baseStickerTokens = buildStickerVisualTokens(probeSim, spec.solvedRule, cScale);
  const homeTokens = new Int32Array(totalDegree);
  homeTokens.set(baseStickerTokens, 0);
  for (let q = N; q < totalDegree; q++) homeTokens[q] = 1000000 + q;

  const multiSolver = createScalableMultiOrbitSolver(rawGens, totalDegree, homeTokens);

  return {
    strategy: useWorldFrame ? 'constructive-world-slot-cascade' : 'constructive-frame-slot-cascade',
    solveSim(sim) {
      let curPerm = readPermFromSim(sim, false);
      // If imported state has a rotated global framePose on a static-axis puzzle under direction-based solvedRule,
      // world slots rotate off-grid while axis-frame slots remain 100% on-grid and solvedRule is rotation-invariant!
      if (!curPerm && useWorldFrame && !hasMovingAxes && (spec.solvedRule === 'same-direction-per-color' || spec.solvedRule === 'same-or-opposite-direction-per-color')) {
        curPerm = readPermFromSim(sim, true);
      }
      if (!curPerm) return { solved: false, moves: null, method: 'off-slot' };

      const exact = multiSolver.solveExact(curPerm);
      if (exact.solved) return exact;

      const curTokens = new Int32Array(totalDegree);
      for (let i = 0; i < totalDegree; i++) curTokens[curPerm[i]] = homeTokens[i];
      return multiSolver.solveVisual(curTokens);
    },
  };
}

// Build faithful directed-vector action alpha (F <= G) so each feature index f corresponds
// to an actual 3D unit direction v_f: alpha[g][f] = index of (g * v_f)!
function buildDirectedPoseAction(grp, mul) {
  const G = grp.length;
  const seedSets = [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
    [[0, 1, 1.6180339887], [1, 0, 1.6180339887], [1.6180339887, 1, 0]],
    [[1, 0.314159, 0.271828]],
  ];
  for (const seeds of seedSets) {
    const dirMap = new Map();
    const dirs = [];
    for (const s of seeds) {
      const us = unit3(s);
      for (let g = 0; g < G; g++) {
        const d = unit3(transformDirMat4(grp[g], us));
        const k = quantVec(d, 400);
        if (!dirMap.has(k)) {
          dirMap.set(k, dirs.length);
          dirs.push(d);
        }
      }
    }
    const F = dirs.length;
    if (F > 0 && F <= G) {
      const alpha = [];
      const seenPerm = new Set();
      let ok = true;
      for (let g = 0; g < G && ok; g++) {
        const p = new Int32Array(F);
        const used = new Uint8Array(F);
        for (let f = 0; f < F; f++) {
          const dst = dirMap.get(quantVec(unit3(transformDirMat4(grp[g], dirs[f])), 400));
          if (dst === undefined || used[dst]) { ok = false; break; }
          used[dst] = 1;
          p[f] = dst;
        }
        const pk = p.join(',');
        if (seenPerm.has(pk)) ok = false;
        seenPerm.add(pk);
        alpha.push(p);
      }
      for (let a = 0; a < G && ok; a++) {
        for (let b = 0; b < G && ok; b++) {
          const ab = mul[a][b];
          for (let f = 0; f < F; f++) if (alpha[ab][f] !== alpha[a][alpha[b][f]]) { ok = false; break; }
        }
      }
      if (ok) return { F, dirs, alpha };
    }
  }
  const alpha = Array.from({ length: G }, (_, g) => Int32Array.from({ length: G }, (__, h) => mul[g][h]));
  return { F: G, dirs: null, alpha };
}

export function buildCellPoseInfrastructure(probeSim, spec) {
  const pg = closeFinitePoseGroup(probeSim, 240);
  if (!pg) return null;
  const { grp, lookupPose, mul, invG, G } = pg;
  const { F, dirs, alpha } = buildDirectedPoseAction(grp, mul);
  const fixesOrigin = grp.every(m => Math.hypot(m[3], m[7], m[11]) < 1e-4);

  const visParts = [];
  for (let pi = 0; pi < probeSim.parts.length; pi++) {
    if (probeSim.parts[pi].visible || probeSim.axes.some(ax => ax.turnAxesWithPartNo === pi)) visParts.push(pi);
  }
  const P = visParts.length;
  const A = probeSim.axes.length;
  if (!P) return null;
  const visIdxOfPart = new Int32Array(probeSim.parts.length).fill(-1);
  for (let u = 0; u < P; u++) visIdxOfPart[visParts[u]] = u;

  const hasMovingAxes = probeSim.axes.some(ax => ax.turnAxesWithLayer !== -1 || ax.turnAxesWithPartNo !== -1);
  const needFrameSlot = hasMovingAxes && (spec.solvedRule === 'saved-sticker-layout' || spec.requireHomePlanes);

  const spanFull = new Uint16Array(P * G * A);
  const everStrad = [];
  let anyUncoupledStraddle = false;
  for (let u = 0; u < P; u++) {
    const verts = probeSim.parts[visParts[u]].vertices;
    let stradAny = false;
    for (let g = 0; g < G; g++) {
      const mat = grp[g];
      for (let a = 0; a < A; a++) {
        const ax = probeSim.axes[a];
        let mn = Infinity, mx = -Infinity;
        for (let vi = 0; vi < verts.length; vi++) {
          const d = dot3(sub3(transformPointMat4(mat, verts[vi]), ax.base), ax.normal);
          if (d < mn) mn = d;
          if (d > mx) mx = d;
        }
        let iFrom = 0;
        for (let i = 1; i < ax.layers.length; i++) {
          if (ax.layers[i].distanceFrom < mn + LAYER_DELTA) iFrom = i; else break;
        }
        let iTo = ax.layers.length - 1;
        for (let i = ax.layers.length - 2; i >= 0; i--) {
          if (ax.layers[i].distanceTo > mx - LAYER_DELTA) iTo = i; else break;
        }
        spanFull[(u * G + g) * A + a] = (iFrom << 8) | iTo;
        if (iFrom < iTo) {
          stradAny = true;
          for (let pl = iFrom; pl < iTo; pl++) {
            if (!ax.connectedGroups.some(cg => cg.includes(pl) && cg.includes(pl + 1))) anyUncoupledStraddle = true;
          }
        }
      }
    }
    if (stradAny || probeSim.axes.some(ax => ax.turnAxesWithPartNo === visParts[u])) everStrad.push(u);
  }

  function buildCells(useRadialTag) {
    const rKeys = useRadialTag ? visParts.map(pi => {
      if (!fixesOrigin) return '';
      const part = probeSim.parts[pi];
      let totA = 0, cx = 0, cy = 0, cz = 0;
      for (const face of part.faces) {
        const poly = face.polygon, p0 = poly[0];
        for (let i = 1; i + 1 < poly.length; i++) {
          const p1 = poly[i], p2 = poly[i + 1];
          const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
          const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
          const a2 = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
          totA += a2;
          cx += a2 * (p0[0] + p1[0] + p2[0]) / 3;
          cy += a2 * (p0[1] + p1[1] + p2[1]) / 3;
          cz += a2 * (p0[2] + p1[2] + p2[2]) / 3;
        }
      }
      const cNorm = totA > 1e-12 ? Math.round((Math.hypot(cx, cy, cz) / totA) * 400) : 0;
      return `|${cNorm}:${Math.round(totA * 200)}`;
    }) : null;
    const cMap = new Map();
    const cArr = new Int32Array(P * G);
    for (let u = 0; u < P; u++) {
      const rk = rKeys ? rKeys[u] : '';
      for (let relG = 0; relG < G; relG++) {
        let s = '';
        for (let a = 0; a < A; a++) s += (a ? ',' : '') + spanFull[(u * G + relG) * A + a];
        s += rk;
        let cid = cMap.get(s);
        if (cid === undefined) { cid = cMap.size; cMap.set(s, cid); }
        cArr[u * G + relG] = cid;
      }
    }
    const hMap = new Map();
    let uniq = true;
    for (let u = 0; u < P; u++) {
      const cid = cArr[u * G];
      if (hMap.has(cid)) uniq = false;
      else hMap.set(cid, u);
    }
    return { cellI: cArr, homeCellByI: hMap, uniqHomeCells: uniq };
  }

  let { cellI, homeCellByI, uniqHomeCells } = buildCells(false);
  if (!uniqHomeCells && fixesOrigin) {
    ({ cellI, homeCellByI, uniqHomeCells } = buildCells(true));
  }

  const units = P + (needFrameSlot ? 1 : 0);
  const degree = units * F;

  // Build directional visual tokens on cell-pose features so indistinguishable / monochrome pieces
  // solve up to true visual equivalence (even when swapped in arbitrary imported states)!
  let homeCellTokens = null;
  if (uniqHomeCells && dirs) {
    homeCellTokens = new Int32Array(degree);
    const stickersByPart = Array.from({ length: probeSim.parts.length }, () => []);
    for (const t of probeSim.stickers) if (!t.fixedLayer) stickersByPart[t.part].push(t);
    const intern = new Map();
    const getId = k => { let v = intern.get(k); if (v === undefined) { v = intern.size + 1; intern.set(k, v); } return v; };
    const lineByCol = new Map();
    if (spec.solvedRule === 'same-or-opposite-direction-per-color') {
      for (let i = 0; i < probeSim.stickers.length; i++) {
        const col = probeSim.home[i];
        if (!lineByCol.has(col)) lineByCol.set(col, unsignedAxisKey(probeSim.stickers[i].normal, 200));
      }
    }
    for (let u = 0; u < P; u++) {
      const pi = visParts[u];
      const vs = probeSim.parts[pi].vertices;
      const pStickers = stickersByPart[pi];
      if (!pStickers.length) continue;
      for (let f = 0; f < F; f++) {
        const d = dirs[f];
        // Check stickers aligned with direction d
        const aligned = [];
        for (const t of pStickers) {
          const proj = dot3(unit3(t.normal), d);
          if (Math.abs(proj) > 0.25) {
            const cTag = spec.solvedRule === 'same-or-opposite-direction-per-color'
              ? lineByCol.get(probeSim.home[t.id])
              : String(probeSim.home[t.id]);
            aligned.push(`${Math.round(proj * 200)}:${cTag}`);
          }
        }
        let shapeSpan = '';
        if (spec.solvedRule === 'saved-sticker-layout' || spec.requireHomePlanes) {
          let mn = Infinity, mx = -Infinity;
          const polyPts = pStickers.length > 0 ? pStickers.flatMap(st => st.polygon) : vs;
          for (const v of polyPts) { const p = dot3(v, d); if (p < mn) mn = p; if (p > mx) mx = p; }
          shapeSpan = `|${Math.round((mx - mn) * 400)}:${Math.round((mx + mn) * 200)}`;
        }
        if (aligned.length > 0 || shapeSpan) {
          aligned.sort();
          homeCellTokens[u * F + f] = getId(aligned.join(';') + shapeSpan);
        }
      }
    }
    if (needFrameSlot) {
      for (let f = 0; f < F; f++) homeCellTokens[P * F + f] = 2000000 + f;
    }
  }

  function extractCellPosePerm(poses, fg) {
    if (!uniqHomeCells) return null;
    const perm = new Int32Array(degree);
    const used = new Uint8Array(P);
    const invFG = invG[fg];
    for (let u = 0; u < P; u++) {
      const relG = poses[u];
      const sigma = homeCellByI.get(cellI[u * G + relG]);
      if (sigma === undefined || used[sigma]) return null;
      used[sigma] = 1;
      for (let f = 0; f < F; f++) perm[u * F + f] = sigma * F + alpha[relG][f];
    }
    if (needFrameSlot) {
      for (let f = 0; f < F; f++) perm[P * F + f] = P * F + alpha[invFG][f];
    }
    return perm;
  }

  function readSimAutoState(sim) {
    let fg = lookupPose(sim.getFramePose());
    // If imported state has an arbitrary orthogonal framePose outside G on a static-axis puzzle
    // with direction-only solvedRule, framePose never affects axis-frame turns or isSolved!
    if (fg === undefined && !hasMovingAxes && (spec.solvedRule === 'same-direction-per-color' || spec.solvedRule === 'same-or-opposite-direction-per-color')) {
      fg = 0;
    }
    if (fg === undefined) return null;
    const pp = sim.getPartPoses();
    // If static-axis saved-sticker-layout has framePose fg != 0, worldPose = framePose * partPoses[p]
    const foldStaticFrame = !hasMovingAxes && fg !== 0 && (spec.solvedRule === 'saved-sticker-layout' || spec.requireHomePlanes);
    const poses = new Uint8Array(P);
    for (let u = 0; u < P; u++) {
      const g = lookupPose(pp[visParts[u]]);
      if (g === undefined) return null;
      poses[u] = foldStaticFrame ? mul[fg][g] : g;
    }
    return { poses, fg: foldStaticFrame ? 0 : fg };
  }

  return {
    grp, lookupPose, mul, invG, G, F, alpha,
    visParts, visIdxOfPart, P, A, hasMovingAxes, needFrameSlot,
    spanFull, everStrad, anyUncoupledStraddle,
    cellI, homeCellByI, uniqHomeCells, degree, homeCellTokens,
    extractCellPosePerm, readSimAutoState,
  };
}

// Tier 2: Constructive Rigid Cell-Pose Cascade Model (handles unequal bump/step-cut parts & 2,000+ part puzzles)
export function tryBuildCellPoseCascadeModel(infra, probeSim, moveSubset = null) {
  if (!infra || !infra.uniqHomeCells || infra.anyUncoupledStraddle) return null;
  probeSim.reset();
  const byAxisLayer = new Map(probeSim.moves.map(bm => [`${bm.axisNo}:${bm.layer}`, bm]));
  const candMoves = moveSubset ?? canonicalPrincipalMoves(probeSim);
  const rawGens = [];
  for (const mv of candMoves) {
    probeSim.reset();
    try { probeSim.turn(mv, 1); } catch { return null; }
    const st = infra.readSimAutoState(probeSim);
    if (!st) return null;
    const perm = infra.extractCellPosePerm(st.poses, st.fg);
    if (!perm) return null;
    if (!isIdentityPerm(perm)) {
      const fwd = { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle };
      rawGens.push({ perm, move: fwd, invMove: invertSingleMove(fwd) });
    }
  }
  if (!rawGens.length) return null;

  const crossCheck = [];
  const seenAxAng = new Set();
  for (const g of rawGens) {
    const k = `${g.move.axisNo}:${Math.round(Math.abs(wrapPi(g.move.angle)) * 1000)}`;
    if (!seenAxAng.has(k) || crossCheck.length < 8) { seenAxAng.add(k); crossCheck.push(g); }
  }
  for (let i = 0; i < crossCheck.length; i++) {
    for (let j = i + 1; j < crossCheck.length; j++) {
      probeSim.reset();
      const mA = crossCheck[i].move, mB = crossCheck[j].move;
      try {
        probeSim.turn({ ...byAxisLayer.get(`${mA.axisNo}:${mA.layer}`), angle: mA.angle }, 1);
        probeSim.turn({ ...byAxisLayer.get(`${mB.axisNo}:${mB.layer}`), angle: mB.angle }, 1);
      } catch { return null; }
      const st = infra.readSimAutoState(probeSim);
      const actual = st ? infra.extractCellPosePerm(st.poses, st.fg) : null;
      if (!actual) return null;
      const expected = composePerm(crossCheck[i].perm, crossCheck[j].perm);
      for (let q = 0; q < infra.degree; q++) if (actual[q] !== expected[q]) return null;
    }
  }
  probeSim.reset();

  const multiSolver = createScalableMultiOrbitSolver(rawGens, infra.degree, infra.homeCellTokens);
  return {
    strategy: 'constructive-cell-pose-cascade',
    solveSim(sim) {
      const st = infra.readSimAutoState(sim);
      if (!st) return { solved: false, moves: null, method: 'pose-outside-group' };
      const curPerm = infra.extractCellPosePerm(st.poses, st.fg);
      if (!curPerm) return { solved: false, moves: null, method: 'cell-collision' };
      const exact = multiSolver.solveExact(curPerm);
      if (exact.solved) return exact;
      if (infra.homeCellTokens) {
        const curTokens = new Int32Array(infra.degree);
        for (let i = 0; i < infra.degree; i++) curTokens[curPerm[i]] = infra.homeCellTokens[i];
        return multiSolver.solveVisual(curTokens);
      }
      return exact;
    },
  };
}

// Tier 3: Constructive Bandaged Block-Graph + Return-Loop Subgroup Solver
export function tryBuildBandagedReturnModel(infra, probeSim, spec, cScale) {
  if (!infra) return null;
  const { mul, lookupPose, G, P, A, visIdxOfPart, spanFull, everStrad, uniqHomeCells, degree, homeCellTokens, extractCellPosePerm, readSimAutoState } = infra;
  const byAxisLayer = new Map(probeSim.moves.map(bm => [`${bm.axisNo}:${bm.layer}`, bm]));

  const stradCnt = everStrad.length;
  const stradMap = new Map();
  const stradTau = new Int32Array(stradCnt * G);
  for (let si = 0; si < stradCnt; si++) {
    const u = everStrad[si];
    for (let relG = 0; relG < G; relG++) {
      let s = '';
      for (let h = 0; h < G; h++) {
        const hg = mul[h][relG];
        for (let a = 0; a < A; a++) s += (s ? ',' : '') + spanFull[(u * G + hg) * A + a];
      }
      let tid = stradMap.get(s);
      if (tid === undefined) { tid = stradMap.size; stradMap.set(s, tid); }
      stradTau[si * G + relG] = tid;
    }
  }
  const numTau = Math.max(1, stradMap.size);
  const homeTauCounts = new Uint16Array(numTau);
  for (let si = 0; si < stradCnt; si++) homeTauCounts[stradTau[si * G]]++;

  const moveTemplates = [];
  for (const bm of probeSim.moves) {
    const ax = probeSim.axes[bm.axisNo];
    if (!ax.enabled) continue;
    const seedLayers = [];
    for (let li = 0; li < bm.layers.length; li++) if (bm.layers[li]) seedLayers.push(li);
    if (!seedLayers.length) continue;
    const seenW = new Set();
    for (let li = 0; li < ax.layers.length; li++) {
      if (ax.layers[li].fixed) continue;
      for (const rawAng of ax.layers[li].availableAngles) {
        for (const sgn of [1, -1]) {
          const w = wrapPi(sgn * rawAng);
          if (Math.abs(w) < 1e-3) continue;
          const isPi = Math.abs(Math.abs(w) - Math.PI) < 1e-3;
          const canonAng = isPi ? Math.PI : w;
          const wk = isPi ? 31416 : Math.round(canonAng * 10000);
          if (seenW.has(wk)) continue;
          seenW.add(wk);
          const rotMat = rotationMat4(ax.base, ax.normal, snapRationalAngle(canonAng, TAU));
          const invMat = rotationMat4(ax.base, ax.normal, -snapRationalAngle(canonAng, TAU));
          const rotIdx = lookupPose(rotMat), invIdx = lookupPose(invMat);
          if (rotIdx === undefined || invIdx === undefined) return null;
          moveTemplates.push({
            axisNo: bm.axisNo, layer: bm.layer, seedLayers, angle: canonAng, angKey: wk,
            rotIdx, invIdx, turnAxesLayer: ax.turnAxesWithLayer,
            turnAxesVisU: ax.turnAxesWithPartNo >= 0 ? visIdxOfPart[ax.turnAxesWithPartNo] : -1,
            connectedGroups: ax.connectedGroups,
          });
        }
      }
    }
  }

  // Labeled block-plane signature (exact blockage pattern of all cut planes!)
  function blockSigAuto(st) {
    let planeMask = '';
    let blockedCnt = 0;
    for (let a = 0; a < A; a++) {
      const nPl = Math.max(0, probeSim.axes[a].layers.length - 1);
      const bl = new Uint8Array(nPl);
      for (let si = 0; si < stradCnt; si++) {
        const u = everStrad[si];
        const sp = spanFull[(u * G + st.poses[u]) * A + a];
        const f = sp >> 8, t = sp & 0xff;
        for (let pl = f; pl < t; pl++) bl[pl] = 1;
      }
      for (let pl = 0; pl < nPl; pl++) {
        planeMask += bl[pl];
        if (bl[pl]) blockedCnt++;
      }
      planeMask += '|';
    }
    const cnt = new Uint16Array(numTau);
    let mismatch = 0;
    const arr = new Int32Array(stradCnt);
    for (let si = 0; si < stradCnt; si++) {
      const u = everStrad[si];
      const t = stradTau[si * G + st.poses[u]];
      arr[si] = t; cnt[t]++;
      if (cnt[t] > homeTauCounts[t]) mismatch++;
    }
    arr.sort();
    return { key: planeMask + ':' + arr.join(','), mismatch, blockedCnt };
  }

  function listLegalAutoMoves(st) {
    const planeBlocked = Array.from({ length: A }, (_, a) => new Uint8Array(Math.max(0, probeSim.axes[a].layers.length - 1)));
    for (let u = 0; u < P; u++) {
      const baseOff = (u * G + st.poses[u]) * A;
      for (let a = 0; a < A; a++) {
        const sp = spanFull[baseOff + a], f = sp >> 8, t = sp & 0xff;
        if (f < t) for (let pl = f; pl < t; pl++) planeBlocked[a][pl] = 1;
      }
    }
    const dedup = new Map();
    for (let mi = 0; mi < moveTemplates.length; mi++) {
      const mt = moveTemplates[mi], ax = probeSim.axes[mt.axisNo], L = ax.layers.length, bl = planeBlocked[mt.axisNo];
      const moving = new Uint8Array(L), q = [];
      for (let k = 0; k < mt.seedLayers.length; k++) { const l = mt.seedLayers[k]; if (!moving[l]) { moving[l] = 1; q.push(l); } }
      for (let qi = 0; qi < q.length; qi++) {
        const cur = q[qi];
        if (cur > 0 && bl[cur - 1] && !moving[cur - 1]) { moving[cur - 1] = 1; q.push(cur - 1); }
        if (cur + 1 < L && bl[cur] && !moving[cur + 1]) { moving[cur + 1] = 1; q.push(cur + 1); }
        for (let cgi = 0; cgi < mt.connectedGroups.length; cgi++) {
          const cg = mt.connectedGroups[cgi];
          if (cg.includes(cur)) for (let ci = 0; ci < cg.length; ci++) if (!moving[cg[ci]]) { moving[cg[ci]] = 1; q.push(cg[ci]); }
        }
      }
      let anyMov = false, allMov = true;
      for (let i = 0; i < L; i++) { if (moving[i]) anyMov = true; else allMov = false; }
      if (!anyMov || allMov) continue;
      let turnWithAxes = mt.turnAxesLayer !== -1 && moving[mt.turnAxesLayer] === 1;
      if (!turnWithAxes && mt.turnAxesVisU >= 0) {
        const spU = spanFull[(mt.turnAxesVisU * G + st.poses[mt.turnAxesVisU]) * A + mt.axisNo];
        for (let li = (spU >> 8); li <= (spU & 0xff); li++) if (moving[li]) { turnWithAxes = true; break; }
      }
      let ok = true, activeCnt = 0;
      for (let i = 0; i < L; i++) {
        const act = turnWithAxes ? !moving[i] : Boolean(moving[i]);
        if (act) {
          activeCnt++;
          if (ax.layers[i].fixed) { ok = false; break; }
          if (!ax.layers[i].availableAngles.some(a => Math.abs(wrapPi(mt.angle - a)) < 1e-4 || Math.abs(wrapPi(mt.angle + a)) < 1e-4)) { ok = false; break; }
        }
      }
      if (!ok || !activeCnt) continue;
      let mStr = '';
      for (let i = 0; i < L; i++) mStr += moving[i];
      const dk = `${mt.axisNo}:${mStr}:${mt.angKey}`;
      if (!dedup.has(dk)) {
        dedup.set(dk, { axisNo: mt.axisNo, layer: mt.layer, angle: mt.angle, rotIdx: mt.rotIdx, invIdx: mt.invIdx, moving, turnWithAxes });
      }
    }
    return [...dedup.values()];
  }

  function stepAuto(st, mv) {
    const nextPoses = st.poses.slice();
    const a = mv.axisNo;
    if (!mv.turnWithAxes) {
      for (let u = 0; u < P; u++) {
        if (mv.moving[spanFull[(u * G + st.poses[u]) * A + a] >> 8]) nextPoses[u] = mul[mv.rotIdx][st.poses[u]];
      }
      return { poses: nextPoses, fg: st.fg };
    }
    for (let u = 0; u < P; u++) {
      if (!mv.moving[spanFull[(u * G + st.poses[u]) * A + a] >> 8]) nextPoses[u] = mul[mv.invIdx][st.poses[u]];
    }
    return { poses: nextPoses, fg: mul[st.fg][mv.rotIdx] };
  }

  let built = null;
  function ensureBuilt() {
    if (built) return built;
    const homeSt = { poses: new Uint8Array(P), fg: 0 };
    const homeSig = blockSigAuto(homeSt);
    const tree = new Map([[homeSig.key, { st: homeSt, fwd: [], inv: [] }]]);
    const queue = [homeSig.key], candidateLoops = [];
    const MAX_SHAPES = 6000, MAX_LOOPS = 3000;

    for (let qi = 0; qi < queue.length && tree.size < MAX_SHAPES; qi++) {
      const node = tree.get(queue[qi]);
      if (node.fwd.length >= 18) continue;
      const moves = listLegalAutoMoves(node.st);
      for (let mi = 0; mi < moves.length; mi++) {
        const mv = moves[mi], nxtSt = stepAuto(node.st, mv), nxtKey = blockSigAuto(nxtSt).key;
        const fMove = { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle };
        const iMove = invertSingleMove(fMove);
        if (!tree.has(nxtKey)) {
          if (tree.size < MAX_SHAPES) {
            tree.set(nxtKey, { st: nxtSt, fwd: [...node.fwd, fMove], inv: [iMove, ...node.inv] });
            queue.push(nxtKey);
          }
        } else if (candidateLoops.length < MAX_LOOPS) {
          const oth = tree.get(nxtKey);
          const fl = compactAxisLayerMoves([...node.fwd, fMove, ...oth.inv]);
          const il = compactAxisLayerMoves([...oth.fwd, iMove, ...node.inv]);
          if (fl.length >= 1 && fl.length <= 28) candidateLoops.push({ fwd: fl, inv: il });
        }
      }
    }
    // Add random excursions returning to tree for deeper bandaged loops
    let wSeed = 0x517cc1b7;
    const wRnd = n => { wSeed = (Math.imul(wSeed, 1664525) + 1013904223) >>> 0; return wSeed % n; };
    for (let w = 0; w < 600 && candidateLoops.length < MAX_LOOPS + 600; w++) {
      let cur = homeSt;
      const fwd = [], inv = [];
      const len = 3 + (w % 12);
      for (let s = 0; s < len; s++) {
        const ms = listLegalAutoMoves(cur);
        if (!ms.length) break;
        const pk = ms[wRnd(ms.length)];
        cur = stepAuto(cur, pk);
        const fm = { axisNo: pk.axisNo, layer: pk.layer, angle: pk.angle };
        fwd.push(fm);
        inv.unshift(invertSingleMove(fm));
      }
      const hit = tree.get(blockSigAuto(cur).key);
      if (hit && fwd.length + hit.inv.length >= 1 && fwd.length + hit.inv.length <= 32) {
        candidateLoops.push({ fwd: compactAxisLayerMoves([...fwd, ...hit.inv]), inv: compactAxisLayerMoves([...hit.fwd, ...inv]) });
      }
    }
    candidateLoops.sort((a, b) => a.fwd.length - b.fwd.length);

    function replayAutoSeq(startSt, seq) {
      let cur = startSt;
      for (let i = 0; i < seq.length; i++) {
        const m = seq[i], legal = listLegalAutoMoves(cur), wantW = wrapPi(m.angle);
        const bm = byAxisLayer.get(`${m.axisNo}:${m.layer}`);
        let hit = null;
        for (let k = 0; k < legal.length; k++) {
          if (legal[k].axisNo === m.axisNo && Math.abs(wrapPi(legal[k].angle - wantW)) < 1e-3 && bm && bm.layers.every((on, li) => !on || legal[k].moving[li])) {
            hit = legal[k]; break;
          }
        }
        if (!hit) return null;
        cur = stepAuto(cur, hit);
      }
      return cur;
    }

    let poseLoopSolver = null;
    if (uniqHomeCells) {
      const filter = createOnlineSubgroupFilter32(degree);
      const rawLoopGens = [];
      for (const cand of candidateLoops) {
        if (rawLoopGens.length >= 56) break;
        // Fast integer screening FIRST before floating-point simulator check!
        const endSt = replayAutoSeq(homeSt, cand.fwd);
        if (!endSt || blockSigAuto(endSt).key !== homeSig.key) continue;
        const perm = extractCellPosePerm(endSt.poses, endSt.fg);
        if (!perm || isIdentityPerm(perm) || !filter.tryAddGenerator(perm)) continue;
        probeSim.reset();
        let ok = true;
        for (const m of cand.fwd) {
          const bm = byAxisLayer.get(`${m.axisNo}:${m.layer}`);
          if (!bm) { ok = false; break; }
          try { probeSim.turn({ ...bm, angle: m.angle }, 1); } catch { ok = false; break; }
        }
        if (!ok) continue;
        probeSim.reset();
        for (const m of cand.inv) {
          const bm = byAxisLayer.get(`${m.axisNo}:${m.layer}`);
          try { probeSim.turn({ ...bm, angle: m.angle }, 1); } catch { ok = false; break; }
        }
        if (!ok) continue;
        rawLoopGens.push({ perm, move: cand.fwd, invMove: cand.inv });
      }
      probeSim.reset();
      if (rawLoopGens.length > 0) {
        poseLoopSolver = createScalableMultiOrbitSolver(rawLoopGens, degree, homeCellTokens);
      }
    }
    built = { homeKey: homeSig.key, homeBlockedCnt: homeSig.blockedCnt, tree, poseLoopSolver };
    return built;
  }

  function findPathToHomeBlock(startSt) {
    const { tree, homeKey, homeBlockedCnt } = ensureBuilt();
    const sig0 = blockSigAuto(startSt);
    if (sig0.key === homeKey) return [];
    if (tree.has(sig0.key)) return tree.get(sig0.key).inv;
    const seen = new Set([sig0.key]);
    let beam = [{ st: startSt, path: [], score: sig0.mismatch * 4 + Math.abs(sig0.blockedCnt - homeBlockedCnt) }];
    for (let depth = 0; depth < 36 && beam.length > 0; depth++) {
      const next = [];
      for (const node of beam) {
        const ms = listLegalAutoMoves(node.st);
        for (let mi = 0; mi < ms.length; mi++) {
          const mv = ms[mi], nxtSt = stepAuto(node.st, mv), sg = blockSigAuto(nxtSt);
          const mObj = { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle };
          if (tree.has(sg.key)) return compactAxisLayerMoves([...node.path, mObj, ...tree.get(sg.key).inv]);
          if (seen.has(sg.key)) continue;
          seen.add(sg.key);
          next.push({ st: nxtSt, path: [...node.path, mObj], score: sg.mismatch * 4 + Math.abs(sg.blockedCnt - homeBlockedCnt) });
        }
      }
      next.sort((a, b) => a.score - b.score);
      beam = next.slice(0, 180);
    }
    return null;
  }

  return {
    strategy: 'constructive-bandaged-return-cascade',
    solveSim(sim) {
      const b = ensureBuilt();
      const st0 = readSimAutoState(sim);
      if (!st0) return { solved: false, moves: null, method: 'pose-outside-group' };
      const prefix = findPathToHomeBlock(st0);
      if (!prefix) return { solved: false, moves: null, method: 'home-block-unreachable' };
      for (const m of prefix) {
        const bm = byAxisLayer.get(`${m.axisNo}:${m.layer}`);
        if (!bm) return { solved: false, moves: null, method: 'unknown-prefix-move' };
        try { sim.turn({ ...bm, angle: m.angle }, 1); } catch { return { solved: false, moves: null, method: 'prefix-blocked' }; }
      }
      if (sim.isSolved()) return { solved: true, moves: prefix, moveCount: prefix.length, method: 'bandaged-shape-direct' };
      if (!b.poseLoopSolver) return { solved: false, moves: null, method: 'no-return-loops' };
      const st1 = readSimAutoState(sim);
      const curPerm = st1 ? extractCellPosePerm(st1.poses, st1.fg) : null;
      if (!curPerm) return { solved: false, moves: null, method: 'post-prefix-collision' };
      let res = b.poseLoopSolver.solveExact(curPerm);
      if (!res.solved && homeCellTokens) {
        const curTokens = new Int32Array(degree);
        for (let i = 0; i < degree; i++) curTokens[curPerm[i]] = homeCellTokens[i];
        res = b.poseLoopSolver.solveVisual(curTokens);
      }
      if (res.solved) {
        const flat = compactAxisLayerMoves([...prefix, ...res.moves]);
        return { solved: true, moves: flat, moveCount: flat.length, method: `bandaged-return:${res.method}` };
      }
      return res;
    },
  };
}

export function createRc59DynamicSolver(rawSpec) {
  const spec = rawSpec?.spec ?? rawSpec;
  const probeSim = createDynamicSimulator(spec);
  let maxRad = 0.2;
  for (const p of probeSim.parts) for (const v of p.vertices) maxRad = Math.max(maxRad, Math.hypot(v[0], v[1], v[2]));
  const cScale = 400 / maxRad;

  // Probe 12 turns to detect genuine dynamic move blocking vs unbandaged group
  probeSim.reset();
  const homeCanon = canonicalPrincipalMoves(probeSim);
  const homeLegalCount = probeSim.legalMoves().length;
  const blockedAtHome = probeSim.moves.some(bm => probeSim.options(bm).length === 0);
  const hasAngleStops = probeSim.axes.some(ax => ax.layers.some(l => !l.fixed && (l.maxAngle - l.minAngle) < Math.PI * 2 - 1e-2));
  let everBlockedOrChanged = blockedAtHome || hasAngleStops || homeCanon.length === 0;
  if (!everBlockedOrChanged) {
    const homeCanonKeys = new Set(homeCanon.map(m => m.key));
    let s = 0x13579bdf;
    const rng = n => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s % n; };
    const checkSteps = probeSim.parts.length > 500 ? 6 : 16;
    for (let step = 0; step < checkSteps; step++) {
      const leg = probeSim.legalMoves();
      const curCanon = canonicalPrincipalMoves(probeSim);
      if (
        leg.length !== homeLegalCount ||
        curCanon.length !== homeCanonKeys.size ||
        curCanon.some(m => !homeCanonKeys.has(m.key)) ||
        probeSim.moves.some(bm => probeSim.options(bm).length === 0)
      ) {
        everBlockedOrChanged = true; break;
      }
      probeSim.turn(leg[rng(leg.length)], 1);
    }
    if (!everBlockedOrChanged) {
      const curCanon = canonicalPrincipalMoves(probeSim);
      if (
        probeSim.legalMoves().length !== homeLegalCount ||
        curCanon.length !== homeCanonKeys.size ||
        curCanon.some(m => !homeCanonKeys.has(m.key)) ||
        probeSim.moves.some(bm => probeSim.options(bm).length === 0)
      ) {
        everBlockedOrChanged = true;
      }
    }
  }
  probeSim.reset();

  // Also detect non-jumbling regular move subset when full legalMoves includes jumbling stops
  let regMoveSubset = null;
  if (everBlockedOrChanged && !blockedAtHome && !hasAngleStops) {
    const homeSnap = probeSim.snapshot();
    const homeKeys = new Set(homeCanon.map(m => m.key));
    const cands = [];
    for (const cm of homeCanon) {
      probeSim.restore(homeSnap);
      probeSim.turn(cm, 1);
      if (probeSim.legalMoves().length === homeLegalCount && !probeSim.moves.some(bm => probeSim.options(bm).length === 0)) {
        const nxt = canonicalPrincipalMoves(probeSim);
        if (nxt.length === homeKeys.size && nxt.every(x => homeKeys.has(x.key))) cands.push(cm);
      }
    }
    probeSim.restore(homeSnap);
    if (cands.length >= probeSim.axes.length) regMoveSubset = cands;
  }

  const models = [];
  if (!everBlockedOrChanged) {
    const worldSlot = tryBuildSlotCascadeModel(probeSim, spec, cScale, true);
    if (worldSlot) models.push(worldSlot);
    const frameSlot = !worldSlot ? tryBuildSlotCascadeModel(probeSim, spec, cScale, false) : null;
    if (frameSlot) models.push(frameSlot);
  }
  const needInfra = everBlockedOrChanged || models.length === 0;
  const infra = needInfra ? buildCellPoseInfrastructure(probeSim, spec) : null;
  if (!everBlockedOrChanged && !models.length && infra) {
    const cellPose = tryBuildCellPoseCascadeModel(infra, probeSim);
    if (cellPose) models.push(cellPose);
  }
  if (infra && (everBlockedOrChanged || !models.length)) {
    if (everBlockedOrChanged && regMoveSubset) {
      const regSlot = tryBuildSlotCascadeModel(probeSim, spec, cScale, true, regMoveSubset)
        ?? tryBuildSlotCascadeModel(probeSim, spec, cScale, false, regMoveSubset);
      if (regSlot) models.push({ ...regSlot, strategy: 'constructive-regular-subgroup-slot' });
      else {
        const regPose = tryBuildCellPoseCascadeModel(infra, probeSim, regMoveSubset);
        if (regPose) models.push({ ...regPose, strategy: 'constructive-regular-subgroup-pose' });
      }
    }
    const bandModel = tryBuildBandagedReturnModel(infra, probeSim, spec, cScale);
    if (bandModel) models.push(bandModel);
  }
  // Unified regular-subgroup + bounded de-jumbling corridor for infinite-SO(3) mixed regular+jumbling specs
  // (handles both static-axis world-slot and moving-axis axis-frame-slot regular subgroups without leaking
  // bare 'off-slot' or twisted 'corrupted-piece-signature' on deep SO(3) jumbling states).
  let discoveredSlotRegMoves = null;
  if (!models.length && homeCanon.length > 0 && probeSim.stickers.length > 0) {
    probeSim.reset();
    const N = probeSim.stickers.length;
    const hasMovingAxes = probeSim.axes.some(ax => ax.turnAxesWithLayer !== -1 || ax.turnAxesWithPartNo !== -1);
    // For moving-axis infinite-SO(3) specs where requireHomePlanes is true, frameBasis cannot close finitely;
    // use axis-frame slot cascade when frameBasis tracking is not required, or world-frame with frame normalization.
    const useWorldForReg = !hasMovingAxes;
    const slotMap = new Map();
    let uniqueSlots = true;
    const homePP = probeSim.getPartPoses();
    for (let i = 0; i < N; i++) {
      const t = probeSim.stickers[i];
      const pose = useWorldForReg ? probeSim.poseFor(t) : homePP[t.part];
      const sk = slotKeyForSticker(t, pose, cScale);
      if (slotMap.has(sk)) { uniqueSlots = false; break; }
      slotMap.set(sk, i);
    }
    if (uniqueSlots) {
      const byAxisLayer = new Map(probeSim.moves.map(bm => [`${bm.axisNo}:${bm.layer}`, bm]));
      const readSlotPerm = s => {
        const perm = new Int32Array(N);
        const used = new Uint8Array(N);
        const pp = useWorldForReg ? null : s.getPartPoses();
        for (let i = 0; i < N; i++) {
          const t = s.stickers[i];
          const pose = useWorldForReg ? s.poseFor(t) : pp[t.part];
          const dst = slotMap.get(slotKeyForSticker(t, pose, cScale));
          if (dst === undefined || used[dst]) return null;
          used[dst] = 1;
          perm[i] = dst;
        }
        return perm;
      };
      const seedCandidates = regMoveSubset ?? homeCanon;
      const classMap = new Map();
      for (const cm of seedCandidates) {
        const absAng = Math.abs(Math.abs(wrapPi(cm.angle)) - Math.PI) < 1e-3 ? 31416 : Math.round(Math.abs(wrapPi(cm.angle)) * 10000);
        const ck = `${cm.axisNo}:${absAng}`;
        probeSim.reset();
        try { probeSim.turn(cm, 1); } catch { continue; }
        const perm = readSlotPerm(probeSim);
        if (!perm) continue;
        if (!classMap.has(ck)) {
          classMap.set(ck, { ck, axisNo: cm.axisNo, absAng, rep: cm, perm, moves: [cm] });
        } else {
          classMap.get(ck).moves.push(cm);
        }
      }
      probeSim.reset();
      let activeClasses = [...classMap.values()];
      const compat = new Map();
      for (let i = 0; i < activeClasses.length; i++) {
        for (let j = i + 1; j < activeClasses.length; j++) {
          const A = activeClasses[i], B = activeClasses[j];
          if (A.axisNo === B.axisNo) continue;
          probeSim.reset();
          let ok = false;
          try {
            probeSim.turn(A.rep, 1);
            probeSim.turn(B.rep, 1);
            const act = readSlotPerm(probeSim);
            if (act) {
              const exp = composePerm(A.perm, B.perm);
              ok = true;
              for (let q = 0; q < N; q++) if (act[q] !== exp[q]) { ok = false; break; }
            }
          } catch { ok = false; }
          compat.set(`${A.ck}|${B.ck}`, ok);
          compat.set(`${B.ck}|${A.ck}`, ok);
        }
      }
      probeSim.reset();
      while (activeClasses.length > 1) {
        let hasConflict = false;
        for (let i = 0; i < activeClasses.length && !hasConflict; i++) {
          for (let j = i + 1; j < activeClasses.length; j++) {
            if (activeClasses[i].axisNo !== activeClasses[j].axisNo && !compat.get(`${activeClasses[i].ck}|${activeClasses[j].ck}`)) {
              hasConflict = true; break;
            }
          }
        }
        if (!hasConflict) break;
        let worstIdx = 0, worstScore = Infinity, worstAng = Infinity;
        for (let i = 0; i < activeClasses.length; i++) {
          const A = activeClasses[i];
          const goodAxes = new Set([A.axisNo]);
          for (let j = 0; j < activeClasses.length; j++) {
            const B = activeClasses[j];
            if (B.axisNo !== A.axisNo && compat.get(`${A.ck}|${B.ck}`)) goodAxes.add(B.axisNo);
          }
          if (goodAxes.size < worstScore || (goodAxes.size === worstScore && A.absAng < worstAng)) {
            worstScore = goodAxes.size;
            worstAng = A.absAng;
            worstIdx = i;
          }
        }
        activeClasses.splice(worstIdx, 1);
      }
      const survAxes = new Set(activeClasses.map(c => c.axisNo));
      if (survAxes.size >= 2) {
        discoveredSlotRegMoves = activeClasses.flatMap(c => c.moves);
        const regSlot = tryBuildSlotCascadeModel(probeSim, spec, cScale, useWorldForReg, discoveredSlotRegMoves);
        if (regSlot) {
          const staticDirRule =
            !hasMovingAxes &&
            (spec.solvedRule === 'same-direction-per-color' || spec.solvedRule === 'same-or-opposite-direction-per-color');
          const countOffSlot = s => {
            const pp = (!useWorldForReg || staticDirRule) ? s.getPartPoses() : null;
            let off = 0;
            for (let i = 0; i < N; i++) {
              const t = s.stickers[i];
              const pose = pp ? pp[t.part] : s.poseFor(t);
              if (!slotMap.has(slotKeyForSticker(t, pose, cScale))) off++;
            }
            return off;
          };
          models.push({
            strategy: 'constructive-regular-subgroup-slot',
            solveSim(sim) {
              if (staticDirRule) {
                const snap = sim.snapshot();
                snap.framePose = IDENTITY_MAT4.slice();
                sim.restore(snap);
              }
              const declineCode = !infra ? 'infinite-so3-deep-jumbling' : 'deep-jumbling-off-slot';
              const tryRegSolve = s => { try { return regSlot.solveSim(s); } catch { return { solved: false, moves: null, method: 'regular-subgroup-word-cap' }; } };
              if (countOffSlot(sim) === 0) {
                const direct = tryRegSolve(sim);
                if (direct.solved) return direct;
                if (direct.method === 'regular-subgroup-word-cap') return direct;
              }
              // Bounded shallow de-jumbling search (depth <= 2) requiring BOTH countOffSlot === 0 AND valid subgroup solve
              const startSnap = sim.snapshot();
              const queue = [{ snap: startSnap, prefix: [], off: countOffSlot(sim) }];
              for (let qi = 0; qi < queue.length && qi < 48; qi++) {
                const node = queue[qi];
                if (node.prefix.length >= 2) continue;
                sim.restore(node.snap);
                const leg = sim.legalMoves();
                for (const mv of leg) {
                  if (Math.abs(wrapPi(mv.angle)) < 1e-3) continue;
                  sim.restore(node.snap);
                  const bm = byAxisLayer.get(`${mv.axisNo}:${mv.layer}`);
                  if (!bm) continue;
                  try { sim.turn({ ...bm, angle: mv.angle }, 1); } catch { continue; }
                  const nextPrefix = [...node.prefix, { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle }];
                  const off = countOffSlot(sim);
                  if (off === 0) {
                    const sub = tryRegSolve(sim);
                    if (sub.solved) {
                      const flat = compactAxisLayerMoves([...nextPrefix, ...sub.moves]);
                      return { solved: true, moves: flat, moveCount: flat.length, method: `jumbling-return:${sub.method}` };
                    }
                  } else if (off < node.off && queue.length < 48) {
                    queue.push({ snap: sim.snapshot(), prefix: nextPrefix, off });
                  }
                }
              }
              sim.restore(startSnap);
              return { solved: false, moves: null, moveCount: -1, method: declineCode };
            },
          });
        }
      }
    }
  }

  const workSim = createDynamicSimulator(spec);
  const supported = models.length > 0;
  const worldRotInvariantStatic =
    !probeSim.axes.some(ax => ax.turnAxesWithLayer !== -1 || ax.turnAxesWithPartNo !== -1) &&
    !spec.requireHomePlanes &&
    !spec.savedStateDeclaration &&
    spec.solvedRule !== 'saved-sticker-layout';

  return {
    supported,
    everBlockedOrChanged,
    regularMoves: regMoveSubset ?? discoveredSlotRegMoves,
    strategies: models.map(m => m.strategy),
    solve(rawInput) {
      const t0 = performance.now();
      const norm = normalizeDynamicImportedState(spec, rawInput);
      restoreNormalizedState(workSim, norm);
      if (workSim.isSolved()) {
        return {
          solved: true,
          moves: [],
          exactInverses: [],
          moveCount: 0,
          maxStepInverseError: 0,
          strategy: 'already-solved',
          elapsedMs: performance.now() - t0,
        };
      }
      const workNorm = worldRotInvariantStatic
        ? { framePose: IDENTITY_MAT4.slice(), partPoses: norm.partPoses }
        : norm;
      let lastMethod = !infra && models.length === 0 ? 'infinite-so3-pure-jumbling' : 'unsupported-class';
      for (const model of models) {
        restoreNormalizedState(workSim, workNorm);
        let res;
        try {
          res = model.solveSim(workSim);
        } catch (err) {
          lastMethod = `exception:${err.message}`;
          continue;
        }
        if (!res?.solved || !Array.isArray(res.moves)) {
          if (res?.method) lastMethod = res.method;
          continue;
        }
        const compacted = compactAxisLayerMoves(res.moves);
        for (const candidateMoves of [compacted, res.moves]) {
          const ver = verifyDynamicSolutionAndExactInverses(spec, norm, candidateMoves);
          if (ver.valid) {
            return {
              solved: true,
              moves: candidateMoves,
              exactInverses: ver.exactInverses,
              moveCount: candidateMoves.length,
              maxStepInverseError: ver.maxStepInverseError,
              strategy: model.strategy,
              method: res.method,
              importedFromStickerCloud: norm.importedFromStickerCloud,
              elapsedMs: performance.now() - t0,
            };
          }
        }
        lastMethod = 'verification-rejected';
      }
      return {
        solved: false,
        moves: null,
        moveCount: -1,
        strategy: models[0]?.strategy ?? 'none',
        method: lastMethod,
        elapsedMs: performance.now() - t0,
      };
    },
  };
}
