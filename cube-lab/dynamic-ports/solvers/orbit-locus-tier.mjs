// Portable Constructive Orbit-Locus Wreath Tier (M >= P)
// Handles off-home 3D spatial excursions and moving-axis shape-shifters (e.g. K-Cube)
// with subdivision-invariant surface-area centroids, G-barycenter pose compression,
// occupied-aware surjective equivariant orbit reduction, and bounded Schreier-Sims sifting.

import { createDynamicSimulator } from '../sim/dynamic-simulator.mjs';
import {
  IDENTITY_MAT4,
  LAYER_DELTA,
  TAU,
  dot3,
  mulMat4,
  rotationMat4,
  sub3,
  transformPointMat4,
  wrapPi,
} from '../sim/math3d.mjs';
import { loadFastGroupPrimitivesSync } from './fast-incremental-schreier-sims.mjs';
import { snapRationalAngle } from './rc59-imported-state-codec.mjs';

const groupDeps = loadFastGroupPrimitivesSync();

function surfaceAreaCentroidAndArea(part) {
  let totA = 0, cx = 0, cy = 0, cz = 0;
  for (const face of part.faces) {
    const poly = face.polygon;
    const p0 = poly[0];
    for (let i = 1; i + 1 < poly.length; i++) {
      const p1 = poly[i], p2 = poly[i + 1];
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
      const area2 = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      totA += area2;
      cx += area2 * (p0[0] + p1[0] + p2[0]) / 3;
      cy += area2 * (p0[1] + p1[1] + p2[1]) / 3;
      cz += area2 * (p0[2] + p1[2] + p2[2]) / 3;
    }
  }
  if (totA < 1e-12) {
    const vs = part.vertices;
    return {
      c: [0, 1, 2].map(k => vs.reduce((s, v) => s + v[k], 0) / vs.length),
      area: 0,
    };
  }
  return { c: [cx / totA, cy / totA, cz / totA], area: totA * 0.5 };
}

function invertWordNode(w, emptyWord) {
  if (!w || w.len === 0) return emptyWord;
  if (w.inv) return w.inv;
  const res = {
    len: w.len,
    atom: -1,
    left: invertWordNode(w.right, emptyWord),
    right: invertWordNode(w.left, emptyWord),
    inv: w,
  };
  w.inv = res;
  return res;
}

function makeVecZobrist(nSlots, maxVal) {
  const table = new BigUint64Array(nSlots * maxVal);
  let seed = 0x9e3779b97f4a7c15n ^ BigInt(nSlots * 257 + maxVal);
  for (let i = 0; i < table.length; i++) {
    seed ^= seed >> 30n;
    seed = (seed * 0xbf58476d1ce4e5b9n) & 0xffffffffffffffffn;
    seed ^= seed >> 27n;
    seed = (seed * 0x94d049bb133111ebn) & 0xffffffffffffffffn;
    seed ^= seed >> 31n;
    table[i] = seed;
  }
  return arr => {
    let h = 0n;
    for (let i = 0; i < nSlots; i++) h ^= table[i * maxVal + arr[i]];
    return h;
  };
}

function sameU16(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function tightenDeepStabilizers(chain, maxNeededLevel, composePerm, invertPerm, isIdentityPerm, budgetMs = 180) {
  const t0 = performance.now();
  const { base, levels, gens, invGenOf, joinWords, expandWord, EMPTY_WORD } = chain;
  const B = Math.min(levels.length, maxNeededLevel + 1);
  if (B <= 2 || gens.length === 0) return;
  const deg = gens[0].perm.length;
  const idPerm = Uint16Array.from({ length: deg }, (_, i) => i);
  const hashFull = makeVecZobrist(deg, deg);
  const atomNodes = gens.map((_, gi) => ({ len: 1, atom: gi, left: null, right: null, inv: null }));
  for (let gi = 0; gi < gens.length; gi++) atomNodes[gi].inv = atomNodes[invGenOf[gi]];

  function compactFullWord(w) {
    if (w.len <= 28) return w;
    const raw = expandWord(w, invGenOf, 500000);
    if (!raw.length) return EMPTY_WORD;
    const states = [idPerm], hashes = [hashFull(idPerm)];
    const seen = new Map([[hashes[0], 0]]);
    const pruned = [];
    for (let i = 0; i < raw.length; i++) {
      const g = raw[i];
      if (pruned.length > 0 && invGenOf[pruned[pruned.length - 1]] === g) {
        seen.delete(hashes.pop()); states.pop(); pruned.pop(); continue;
      }
      const cur = composePerm(states[states.length - 1], gens[g].perm);
      const h = hashFull(cur);
      if (seen.has(h)) {
        const keep = seen.get(h);
        if (keep < states.length && sameU16(states[keep], cur)) {
          while (pruned.length > keep) { seen.delete(hashes.pop()); states.pop(); pruned.pop(); }
          continue;
        }
      }
      pruned.push(g); states.push(cur); hashes.push(h); seen.set(h, pruned.length);
    }
    const bal = (lo, hi) => (lo >= hi ? EMPTY_WORD : hi - lo === 1 ? atomNodes[pruned[lo]] : joinWords(bal(lo, (lo + hi) >> 1), bal((lo + hi) >> 1, hi)));
    return bal(0, pruned.length);
  }

  const relaxLevel = lv => {
    if (lv.orbitPts.length <= 1 || lv.gens.length === 0) return;
    lv.gens.sort((a, b) => a.word.len - b.word.len);
    const costOf = new Map(), edgeOf = new Map();
    for (const pt of lv.orbitPts) costOf.set(pt, lv.paths.get(pt).word.len);
    const front = new Set(lv.orbitPts), order = [];
    while (front.size > 0) {
      let cur = -1, best = Infinity;
      for (const pt of front) { const c = costOf.get(pt); if (c < best) { best = c; cur = pt; } }
      front.delete(cur);
      if (edgeOf.has(cur)) order.push(cur);
      for (const g of lv.gens) {
        const nxt = g.perm[cur], nc = best + g.word.len, pc = costOf.get(nxt);
        if (pc !== undefined && nc < pc) { costOf.set(nxt, nc); edgeOf.set(nxt, { from: cur, gen: g }); front.add(nxt); }
      }
    }
    for (const nxt of order) {
      const { from, gen } = edgeOf.get(nxt), pe = lv.paths.get(from);
      const mp = composePerm(pe.perm, gen.perm);
      lv.paths.set(nxt, { perm: mp, invPerm: invertPerm(mp), word: joinWords(pe.word, gen.word) });
    }
  };

  let rng = 0x517cc1b7;
  const rnd = n => { rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0; return rng % n; };
  for (let startL = 0; startL < B; startL += 2) {
    if (performance.now() - t0 > budgetMs) break;
    relaxLevel(levels[startL]);
    const srcGs = levels[startL].gens.filter(g => g.word.len > 0 && g.word.len <= 1600).sort((a, b) => a.word.len - b.word.len).slice(0, 16);
    if (srcGs.length < 2) continue;
    for (let r = 0; r < 120; r++) {
      if (performance.now() - t0 > budgetMs) break;
      const g1 = srcGs[rnd(srcGs.length)], g2 = srcGs[rnd(srcGs.length)];
      if (g1 === g2) continue;
      const wP = r % 2 === 0
        ? composePerm(composePerm(g1.perm, g2.perm), composePerm(g1.invPerm, g2.invPerm))
        : composePerm(g1.perm, g2.perm);
      const wW = r % 2 === 0
        ? joinWords(joinWords(g1.word, g2.word), joinWords(invertWordNode(g1.word, EMPTY_WORD), invertWordNode(g2.word, EMPTY_WORD)))
        : joinWords(g1.word, g2.word);
      if (wW.len > 2200 || isIdentityPerm(wP)) continue;
      let curP = wP, curW = wW;
      for (let i = startL; i < B && curW.len <= 2800; i++) {
        const lv = levels[i];
        if (lv.orbitPts.length <= 1) continue;
        const img = curP[base[i]];
        if (img === base[i]) continue;
        const ex = lv.paths.get(img);
        if (!ex) break;
        if (curW.len + 2 < ex.word.len) {
          const cw = compactFullWord(curW);
          const invCur = invertPerm(curP);
          lv.paths.set(img, { perm: curP, invPerm: invCur, word: cw });
          if (cw.len <= 240 && lv.gens.length < 56) {
            const fObj = { id: `dt:${i}:${r}`, minRank: 0, perm: curP, invPerm: invCur, word: cw };
            const bObj = { id: `dti:${i}:${r}`, minRank: 0, perm: invCur, invPerm: curP, word: invertWordNode(cw, EMPTY_WORD) };
            for (let m = startL; m <= i; m++) if (levels[m].gens.length < 56) levels[m].gens.push(fObj, bObj);
          }
          curP = composePerm(ex.perm, invCur);
          curW = joinWords(ex.word, invertWordNode(cw, EMPTY_WORD));
          continue;
        }
        curP = composePerm(curP, ex.invPerm);
        curW = joinWords(curW, invertWordNode(ex.word, EMPTY_WORD));
      }
    }
  }
  for (let i = 0; i < B; i++) relaxLevel(levels[i]);
}

function buildMaskAngleCompressor(legalMoves) {
  const aKey = a => {
    const w = wrapPi(a);
    if (Math.abs(w) < 1e-3) return 0;
    return Math.abs(Math.abs(w) - Math.PI) < 1e-3 ? 31416 : Math.round(w * 10000);
  };
  const elemByMask = new Map();
  for (const mv of legalMoves) {
    const w = wrapPi(mv.angle);
    if (Math.abs(w) < 1e-3) continue;
    const maskStr = mv.movingLayers.map(Number).join('');
    const mk = `${mv.axisNo}:${maskStr}`;
    if (!elemByMask.has(mk)) elemByMask.set(mk, new Map());
    const ak = aKey(w);
    const bucket = elemByMask.get(mk);
    if (!bucket.has(ak) || Math.abs(mv.angle) < Math.abs(bucket.get(ak).angle)) {
      bucket.set(ak, { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle });
    }
  }
  const tableByMask = new Map();
  for (const [mk, bucket] of elemByMask) {
    const elems = [...bucket.values()];
    const bestWord = new Map([[0, { ang: 0, moves: [] }]]);
    let front = [{ ang: 0, moves: [] }];
    for (let d = 1; d <= 6 && front.length > 0; d++) {
      const next = [];
      for (const cur of front) {
        for (const em of elems) {
          const na = wrapPi(cur.ang + em.angle);
          const nk = aKey(na);
          if (!bestWord.has(nk)) {
            const entry = { ang: na, moves: [...cur.moves, em] };
            bestWord.set(nk, entry);
            if (bestWord.size < 96) next.push(entry);
          }
        }
      }
      front = next;
    }
    tableByMask.set(mk, bestWord);
  }
  return (genSeq, gens) => {
    const out = [];
    let i = 0;
    while (i < genSeq.length) {
      const m0 = gens[genSeq[i]].move;
      const mk = m0.maskKey;
      let sum = m0.angle;
      const rawRun = [{ axisNo: m0.axisNo, layer: m0.layer, angle: m0.angle }];
      let j = i + 1;
      while (j < genSeq.length && gens[genSeq[j]].move.maskKey === mk) {
        const mj = gens[genSeq[j]].move;
        sum = wrapPi(sum + mj.angle);
        rawRun.push({ axisNo: mj.axisNo, layer: mj.layer, angle: mj.angle });
        j++;
      }
      const ak = aKey(sum);
      if (ak !== 0) {
        const tbl = tableByMask.get(mk);
        const hit = tbl ? tbl.get(ak) : null;
        if (hit && hit.moves.length <= rawRun.length) out.push(...hit.moves);
        else out.push(...rawRun);
      }
      i = j;
    }
    return out;
  };
}

export function tryBuildOrbitLocusCascadeModel(rawSpec) {
  const spec = rawSpec?.spec ?? rawSpec;
  const { composePerm, invertPerm, isIdentityPerm, buildFaithfulPoseAction, createIncrementalSchreierSolver } = groupDeps;
  const sim = createDynamicSimulator(spec);

  const hasAnyBlockedPlane = s => {
    for (let axisNo = 0; axisNo < s.axes.length; axisNo++) {
      const ax = s.axes[axisNo];
      if (!ax.enabled) continue;
      for (let pNo = 0; pNo + 1 < ax.layers.length; pNo++) {
        if (s.isPlaneBlocked(axisNo, pNo)) return true;
      }
    }
    return false;
  };
  if (hasAnyBlockedPlane(sim)) return null;
  const aKey = a => {
    const w = wrapPi(a);
    return Math.abs(Math.abs(w) - Math.PI) < 1e-3 ? 31416 : Math.round(w * 10000);
  };
  const moveKeySet = s => {
    const set = new Set();
    for (const mv of s.legalMoves()) {
      if (Math.abs(wrapPi(mv.angle)) < 1e-3) continue;
      set.add(`${mv.axisNo}:${mv.movingLayers.map(Number).join('')}:${aKey(mv.angle)}`);
    }
    return set;
  };
  const homeKeys = moveKeySet(sim);
  if (homeKeys.size === 0) return null;
  let probeSeed = 0x13579bdf;
  const probeRnd = n => { probeSeed = (Math.imul(probeSeed, 1664525) + 1013904223) >>> 0; return probeSeed % n; };
  for (let step = 0; step < 12; step++) {
    const ms = sim.legalMoves().filter(m => Math.abs(wrapPi(m.angle)) > 1e-3);
    if (!ms.length) return null;
    sim.turn(ms[probeRnd(ms.length)], 1);
    if (hasAnyBlockedPlane(sim)) return null;
    const ck = moveKeySet(sim);
    if (ck.size !== homeKeys.size) return null;
    for (const k of ck) if (!homeKeys.has(k)) return null;
  }
  sim.reset();

  const gms = [];
  for (const ax of sim.axes) {
    if (!ax.enabled) continue;
    for (const l of ax.layers) {
      if (l.fixed) continue;
      for (const a of l.availableAngles) {
        if (Math.abs(a) <= 1e-4) continue;
        const sa = snapRationalAngle(a, TAU);
        gms.push(rotationMat4(ax.base, ax.normal, sa), rotationMat4(ax.base, ax.normal, -sa));
      }
    }
  }
  const grp = [IDENTITY_MAT4.slice()];
  const lookup = m => {
    let best = -1, bestD = 1e-3;
    for (let g = 0; g < grp.length; g++) {
      let d = 0;
      for (let q = 0; q < 16; q++) { const df = m[q] - grp[g][q]; d += df * df; }
      if (d < bestD) { bestD = d; best = g; }
    }
    return best;
  };
  for (let i = 0; i < grp.length; i++) {
    for (const gm of gms) {
      const nxt = mulMat4(gm, grp[i]);
      if (lookup(nxt) < 0) {
        if (grp.length >= 240) return null;
        grp.push(nxt);
      }
    }
  }
  const G = grp.length;
  const mul = Array.from({ length: G }, (_, a) => Int16Array.from({ length: G }, (__, b) => lookup(mulMat4(grp[a], grp[b]))));
  if (mul.some(row => row.some(v => v < 0))) return null;
  const invG = new Int16Array(G);
  for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) if (mul[a][b] === 0) invG[a] = b;

  let bx = 0, by = 0, bz = 0;
  for (let g = 0; g < G; g++) {
    const o = transformPointMat4(grp[g], [0, 0, 0]);
    bx += o[0]; by += o[1]; bz += o[2];
  }
  bx /= G; by /= G; bz /= G;
  const centeredGrp = grp.map(m => {
    const c = m.slice();
    const ib = transformPointMat4(m, [bx, by, bz]);
    c[3] = ib[0] - bx; c[7] = ib[1] - by; c[11] = ib[2] - bz;
    return c;
  });
  const { F, alpha } = buildFaithfulPoseAction(centeredGrp, mul, transformPointMat4);

  const vis = [];
  for (let pi = 0; pi < sim.parts.length; pi++) if (sim.parts[pi].visible) vis.push(pi);
  const P = vis.length;
  if (P === 0 || P > 150) return null;
  let maxR = 0.2;
  for (const p of sim.parts) for (const v of p.vertices) maxR = Math.max(maxR, Math.hypot(v[0], v[1], v[2]));
  const tol = 2.5e-3 * maxR;
  const partStats = vis.map(pi => surfaceAreaCentroidAndArea(sim.parts[pi]));
  const homeC = partStats.map(s => s.c);
  let needShell = false;
  for (let u = 0; u < P; u++) {
    for (let v = u + 1; v < P; v++) {
      if (Math.hypot(homeC[u][0] - homeC[v][0], homeC[u][1] - homeC[v][1], homeC[u][2] - homeC[v][2]) < tol) needShell = true;
    }
  }
  const shellTag = vis.map((pi, u) => {
    if (!needShell) return '0';
    const vs = sim.parts[pi].vertices, c = homeC[u];
    const ds = vs.map(v => Math.round((Math.hypot(v[0] - c[0], v[1] - c[1], v[2] - c[2]) / maxR) * 400)).sort((a, b) => a - b);
    const areaKey = Math.round((partStats[u].area / (maxR * maxR)) * 1000);
    return `${ds[0]}:${ds[ds.length >> 1]}:${ds[ds.length - 1]}:${vs.length}:${areaKey}:${sim.parts[pi].faces.length}`;
  });

  const loci = [];
  const findLocus = (pt, sh) => {
    let best = -1, bestD = tol;
    for (let i = 0; i < loci.length; i++) {
      if (loci[i].shell !== sh) continue;
      const d = Math.hypot(pt[0] - loci[i].pt[0], pt[1] - loci[i].pt[1], pt[2] - loci[i].pt[2]);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  };
  const locusAt = new Int32Array(P * G);
  const homeSeen = new Set();
  for (let u = 0; u < P; u++) {
    for (let g = 0; g < G; g++) {
      const pt = transformPointMat4(grp[g], homeC[u]);
      let lid = findLocus(pt, shellTag[u]);
      if (lid < 0) { lid = loci.length; loci.push({ pt, shell: shellTag[u] }); }
      locusAt[u * G + g] = lid;
      if (g === 0) {
        if (homeSeen.has(lid)) return null;
        homeSeen.add(lid);
      }
    }
  }
  const M = loci.length;
  const needFrame = sim.axes.some(ax => ax.turnAxesWithLayer !== -1 || ax.turnAxesWithPartNo !== -1);
  const fullDeg = (M + (needFrame ? 1 : 0)) * F;
  if (fullDeg > 32000) return null;
  const fullHomeBase = [];
  const isHomeTok = new Uint8Array(fullDeg);
  for (let u = 0; u < P; u++) {
    const hL = locusAt[u * G];
    for (let f = 0; f < F; f++) { const t = hL * F + f; fullHomeBase.push(t); isHomeTok[t] = 1; }
  }
  if (needFrame) for (let f = 0; f < F; f++) { const t = M * F + f; fullHomeBase.push(t); isHomeTok[t] = 1; }

  sim.reset();
  const homeLegalMoves = sim.legalMoves();
  const fuseMoves = buildMaskAngleCompressor(homeLegalMoves);
  const fullGens = [];
  const genByMaskAng = new Map();
  for (const mv of homeLegalMoves) {
    if (Math.abs(wrapPi(mv.angle)) < 1e-3) continue;
    const maskStr = mv.movingLayers.map(Number).join('');
    const gk = `${mv.axisNo}:${maskStr}:${aKey(mv.angle)}`;
    if (genByMaskAng.has(gk)) continue;
    const ax = sim.axes[mv.axisNo];
    const sa = snapRationalAngle(mv.angle, TAU);
    const rIdx = lookup(rotationMat4(ax.base, ax.normal, sa));
    const irIdx = lookup(rotationMat4(ax.base, ax.normal, -sa));
    if (rIdx < 0 || irIdx < 0) return null;
    const perm = new Uint16Array(fullDeg), used = new Uint8Array(fullDeg);
    for (let lid = 0; lid < M; lid++) {
      const dProj = dot3(sub3(loci[lid].pt, ax.base), ax.normal);
      let lay = 0;
      for (let i = 1; i < ax.layers.length; i++) if (ax.layers[i].distanceFrom < dProj + LAYER_DELTA) lay = i; else break;
      const inMoving = Boolean(mv.movingLayers[lay]);
      const actR = !mv.turnWithAxes ? (inMoving ? rIdx : 0) : (!inMoving ? irIdx : 0);
      const dstL = actR === 0 ? lid : findLocus(transformPointMat4(grp[actR], loci[lid].pt), loci[lid].shell);
      if (dstL < 0) return null;
      for (let f = 0; f < F; f++) {
        const dstTok = dstL * F + alpha[actR][f];
        if (used[dstTok]) return null;
        used[dstTok] = 1;
        perm[lid * F + f] = dstTok;
      }
    }
    if (needFrame) {
      const fAct = mv.turnWithAxes ? irIdx : 0;
      for (let f = 0; f < F; f++) perm[M * F + f] = M * F + alpha[fAct][f];
    }
    genByMaskAng.set(gk, perm);
    if (!isIdentityPerm(perm)) {
      fullGens.push({
        perm,
        move: { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle, maskKey: `${mv.axisNo}:${maskStr}` },
        invMove: { axisNo: mv.axisNo, layer: mv.layer, angle: -mv.angle, maskKey: `${mv.axisNo}:${maskStr}` },
      });
    }
  }
  if (!fullGens.length) return null;

  sim.reset();
  let accCheck = Uint16Array.from({ length: fullDeg }, (_, i) => i);
  for (let s = 0; s < 10; s++) {
    const ms = sim.legalMoves().filter(m => Math.abs(wrapPi(m.angle)) > 1e-3);
    const mv = ms[probeRnd(ms.length)];
    const gp = genByMaskAng.get(`${mv.axisNo}:${mv.movingLayers.map(Number).join('')}:${aKey(mv.angle)}`);
    if (!gp) return null;
    sim.turn(mv, 1);
    accCheck = composePerm(accCheck, gp);
    const fg = lookup(sim.getFramePose());
    const pp = sim.getPartPoses();
    if (fg < 0) return null;
    for (let u = 0; u < P; u++) {
      const pgU = lookup(pp[vis[u]]);
      if (pgU < 0) return null;
      const expL = locusAt[u * G + pgU], hL = locusAt[u * G];
      for (let f = 0; f < F; f++) if (accCheck[hL * F + f] !== expL * F + alpha[pgU][f]) return null;
    }
    if (needFrame) {
      const iv = invG[fg];
      for (let f = 0; f < F; f++) if (accCheck[M * F + f] !== M * F + alpha[iv][f]) return null;
    }
  }
  sim.reset();

  const allPerms = [];
  for (const g of fullGens) {
    allPerms.push(g.perm);
    const iv = new Uint16Array(fullDeg);
    for (let i = 0; i < fullDeg; i++) iv[g.perm[i]] = i;
    allPerms.push(iv);
  }
  const orbOf = new Int32Array(fullDeg).fill(-1), orbits = [];
  for (let s = 0; s < fullDeg; s++) {
    if (orbOf[s] >= 0 || !allPerms.some(p => p[s] !== s)) continue;
    const q = [s]; orbOf[s] = orbits.length;
    for (let h = 0; h < q.length; h++) {
      for (const p of allPerms) {
        const v = p[q[h]];
        if (orbOf[v] < 0) { orbOf[v] = orbits.length; q.push(v); }
      }
    }
    const homePts = q.filter(u => isHomeTok[u]);
    if (homePts.length > 0) orbits.push({ pts: q, homePts });
  }
  orbits.sort((a, b) => (b.homePts.length - a.homePts.length) || (b.pts.length - a.pts.length));
  const fullHomeIdxOf = new Int32Array(fullDeg).fill(-1);
  for (let i = 0; i < fullHomeBase.length; i++) fullHomeIdxOf[fullHomeBase[i]] = i;
  const keptOrbits = [];
  const homeConsistencyChecks = [];
  for (const cand of orbits) {
    let covered = false;
    for (const src of keptOrbits) {
      if (src.pts.length < cand.pts.length || src.pts.length % cand.pts.length !== 0) continue;
      const s0 = src.homePts[0];
      for (const c0 of cand.pts) {
        const phi = new Int32Array(fullDeg).fill(-1);
        phi[s0] = c0;
        const q = [s0];
        let okPhi = true;
        for (let h = 0; h < q.length && okPhi; h++) {
          const u = q[h], pu = phi[u];
          for (const p of allPerms) {
            const nu = p[u], npu = p[pu];
            if (phi[nu] < 0) { phi[nu] = npu; q.push(nu); }
            else if (phi[nu] !== npu) { okPhi = false; break; }
          }
        }
        if (!okPhi) continue;
        const hitSrc = new Map();
        for (const sh of src.homePts) {
          const ch = phi[sh];
          if (isHomeTok[ch] && !hitSrc.has(ch)) hitSrc.set(ch, sh);
        }
        if (hitSrc.size === cand.homePts.length) {
          for (const [ch, sh] of hitSrc) {
            homeConsistencyChecks.push({ shIdx: fullHomeIdxOf[sh], chIdx: fullHomeIdxOf[ch], phi });
          }
          covered = true;
          break;
        }
      }
      if (covered) break;
    }
    if (!covered) keptOrbits.push(cand);
  }
  const totalRedDeg = keptOrbits.reduce((s, o) => s + o.pts.length, 0);
  if (totalRedDeg === 0 || totalRedDeg > 420) return null;

  const probeSnaps = [];
  for (let p = 0; p < 2; p++) {
    sim.reset();
    for (let k = 0; k < 30; k++) {
      const ms = sim.legalMoves().filter(m => Math.abs(wrapPi(m.angle)) > 1e-3);
      sim.turn(ms[probeRnd(ms.length)], 1);
    }
    probeSnaps.push({
      framePose: sim.getFramePose(),
      partPoses: sim.getPartPoses(),
    });
  }
  sim.reset();

  function tryBuildOrderedChain(orderMode, maxBuildMs) {
    const ordered = keptOrbits.slice().sort((a, b) =>
      orderMode === 'smallest-first'
        ? (a.pts.length - b.pts.length) || (a.homePts.length - b.homePts.length)
        : (b.homePts.length - a.homePts.length) || (b.pts.length - a.pts.length)
    );
    const oldToNew = new Int32Array(fullDeg).fill(-1);
    let redDeg = 0;
    for (const ko of ordered) for (const pt of ko.pts) oldToNew[pt] = redDeg++;
    const redHomeBase = [], redHomeSrcFullIdx = [];
    for (const ko of ordered) {
      for (const pt of ko.homePts) {
        redHomeBase.push(oldToNew[pt]);
        redHomeSrcFullIdx.push(fullHomeIdxOf[pt]);
      }
    }
    const redGens = [];
    for (const fg of fullGens) {
      const rp = new Uint16Array(redDeg);
      for (const ko of ordered) for (const pt of ko.pts) rp[oldToNew[pt]] = oldToNew[fg.perm[pt]];
      if (!isIdentityPerm(rp)) redGens.push({ perm: rp, move: fg.move, invMove: fg.invMove });
    }
    const inc = createIncrementalSchreierSolver(redGens, {
      base: redHomeBase,
      minkwitzRounds: 1600,
      maxBuildMs,
    });
    const chain = inc.getChain();
    const KR = redHomeBase.length;
    const maxNeededLevel = Math.max(...redHomeBase.map(hb => chain.base.indexOf(hb)).filter(x => x >= 0));
    const homePosInRed = new Int32Array(redDeg).fill(-1);
    for (let i = 0; i < KR; i++) homePosInRed[redHomeBase[i]] = i;
    const idRed = Uint16Array.from({ length: redDeg }, (_, i) => i);

    const extractStartImg = snap => {
      const fg = lookup(snap.framePose);
      if (fg < 0) return null;
      const fullImg = new Int32Array(fullHomeBase.length);
      let idxF = 0;
      const usedTok = new Set();
      for (let u = 0; u < P; u++) {
        const pg = lookup(snap.partPoses[vis[u]]);
        if (pg < 0) return null;
        const lid = locusAt[u * G + pg];
        for (let f = 0; f < F; f++) {
          const tok = lid * F + alpha[pg][f];
          if (usedTok.has(tok)) return null;
          usedTok.add(tok);
          fullImg[idxF++] = tok;
        }
      }
      if (needFrame) {
        const invFG = invG[fg];
        for (let f = 0; f < F; f++) fullImg[idxF++] = M * F + alpha[invFG][f];
      }
      for (const chk of homeConsistencyChecks) {
        if (chk.phi[fullImg[chk.shIdx]] !== fullImg[chk.chIdx]) return null;
      }
      const startImg = new Uint16Array(KR);
      for (let i = 0; i < KR; i++) {
        const rt = oldToNew[fullImg[redHomeSrcFullIdx[i]]];
        if (rt < 0) return null;
        startImg[i] = rt;
      }
      return startImg;
    };

    const siftOnly = startImg => {
      let accInv = idRed;
      const fws = [];
      for (let l = 0; l <= maxNeededLevel; l++) {
        const b = chain.base[l], hIdx = homePosInRed[b];
        if (hIdx < 0) continue;
        const curDest = accInv[startImg[hIdx]];
        if (curDest === b) continue;
        const step = chain.levels[l].paths.get(curDest);
        if (!step) return null;
        accInv = composePerm(accInv, step.invPerm);
        fws.push(invertWordNode(step.word, chain.EMPTY_WORD));
      }
      for (let i = 0; i < KR; i++) if (accInv[startImg[i]] !== redHomeBase[i]) return null;
      return fws;
    };

    for (const ps of probeSnaps) {
      const si = extractStartImg(ps);
      if (!si || !siftOnly(si)) return null;
    }
    return { redDeg, KR, redHomeBase, maxNeededLevel, chain, extractStartImg, siftOnly, idRed };
  }

  const built = tryBuildOrderedChain('smallest-first', 1200) || tryBuildOrderedChain('largest-first', 1800);
  if (!built) return null;

  const { redDeg, KR, redHomeBase, maxNeededLevel, chain, extractStartImg, siftOnly, idRed } = built;
  tightenDeepStabilizers(chain, maxNeededLevel, composePerm, invertPerm, isIdentityPerm, 180);

  const hashImg = makeVecZobrist(KR, redDeg);
  const homeImgVec = Uint16Array.from(redHomeBase);
  const goalBall = new Map([[hashImg(homeImgVec), { img: homeImgVec, depth: 0, toGoalGen: -1 }]]);
  let front = [idRed];
  for (let d = 1; d <= 5 && front.length > 0; d++) {
    const next = [];
    let full = false;
    for (let fi = 0; fi < front.length; fi++) {
      const cur = front[fi];
      for (let gi = 0; gi < chain.gens.length; gi++) {
        const nxt = composePerm(cur, chain.gens[gi].perm);
        const img = new Uint16Array(KR);
        for (let i = 0; i < KR; i++) img[i] = nxt[redHomeBase[i]];
        const h = hashImg(img);
        if (!goalBall.has(h)) {
          goalBall.set(h, { img, depth: d, toGoalGen: chain.invGenOf[gi] });
          next.push(nxt);
          if (goalBall.size >= 4000) { full = true; break; }
        }
      }
      if (full) break;
    }
    if (full) break;
    front = next;
  }

  const applyGenToImg = (img, gi) => {
    const gp = chain.gens[gi].perm;
    const out = new Uint16Array(KR);
    for (let i = 0; i < KR; i++) out[i] = gp[img[i]];
    return out;
  };

  function optimizeOccupiedGenSeq(startImg, rawGenSeq) {
    const states = [startImg], hashes = [hashImg(startImg)];
    const firstSeen = new Map([[hashes[0], 0]]);
    const seq = [];
    for (let i = 0; i < rawGenSeq.length; i++) {
      const gi = rawGenSeq[i];
      if (seq.length > 0 && chain.invGenOf[seq[seq.length - 1]] === gi) {
        firstSeen.delete(hashes.pop()); states.pop(); seq.pop(); continue;
      }
      const nxt = applyGenToImg(states[states.length - 1], gi);
      const nh = hashImg(nxt);
      if (firstSeen.has(nh)) {
        const keep = firstSeen.get(nh);
        if (keep < states.length && sameU16(states[keep], nxt)) {
          while (seq.length > keep) { firstSeen.delete(hashes.pop()); states.pop(); seq.pop(); }
          continue;
        }
      }
      seq.push(gi); states.push(nxt); hashes.push(nh); firstSeen.set(nh, seq.length);
    }
    return seq;
  }

  return {
    strategy: 'constructive-orbit-locus-wreath',
    locusMeta: { visibleParts: P, spatialLoci: M, offHomeLoci: M - P, poseGroupOrder: G, reducedDegree: redDeg },
    solveSim(workSim) {
      const snap = { framePose: workSim.getFramePose(), partPoses: workSim.getPartPoses() };
      const startImg = extractStartImg(snap);
      if (!startImg) return { solved: false, moves: null, method: 'off-orbit-or-unreachable' };
      if (sameU16(startImg, homeImgVec)) return { solved: true, moves: [], moveCount: 0, method: 'already-solved' };
      const fws = siftOnly(startImg);
      if (!fws) return { solved: false, moves: null, method: 'off-orbit-or-unreachable' };
      const streamed = [];
      for (const w of fws) {
        const chunk = chain.expandWord(w, chain.invGenOf, 1000000);
        for (const gi of chunk) {
          if (streamed.length && chain.invGenOf[streamed[streamed.length - 1]] === gi) streamed.pop();
          else streamed.push(gi);
        }
      }
      const optSeq = optimizeOccupiedGenSeq(startImg, streamed);
      const moves = fuseMoves(optSeq, chain.gens);
      return { solved: true, moves, moveCount: moves.length, method: 'orbit-locus-constructive-sift' };
    },
  };
}
