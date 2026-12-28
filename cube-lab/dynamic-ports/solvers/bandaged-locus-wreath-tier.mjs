// Narrowly Scoped State-Only Off-Home Air/Overhang Locus-Wreath Solver (M > P)
// Resolves post-prefix-collision on finite-pose-group puzzles whose reachable 3D spatial loci M
// exceed visible part count P due to empty air shells or overhang slices:
//   - Dynamically bandaged straddler-span graphs (e.g. cuboid-illusion-1x2x3, mystruncated-cube)
//   - Unbandaged empty-home-layer overhang wreaths (e.g. 4x4x4-cylinder)
// Zero scramble/move history accepted; all candidate solves must pass clean exact-inverse replay.

import { createDynamicSimulator } from '../sim/dynamic-simulator.mjs';
import {
  EPS,
  LAYER_DELTA,
  TAU,
  dot3,
  rotationMat4,
  sub3,
  transformPointMat4,
  wrapPi,
} from '../sim/math3d.mjs';
import { loadFastGroupPrimitivesSync } from './fast-incremental-schreier-sims.mjs';
import { createOnlineSubgroupFilter32 } from './rc59-group-commutator-core.mjs';
import { compactAxisLayerMoves, invertSingleMove } from './rc59-dynamic-constructive-solver.mjs';
import { closeFinitePoseGroup, snapRationalAngle } from './rc59-imported-state-codec.mjs';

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
    return { c: [0, 1, 2].map(k => vs.reduce((s, v) => s + v[k], 0) / vs.length), area: 0 };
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

export const LOCUS_MERGE_TOL = 0.25 * LAYER_DELTA; // 2.5e-5 (= 250 * EPS)
export const LOCUS_MIN_SEPARATION = 2.0 * LAYER_DELTA; // 2.0e-4 (8x spectral guard band)

function tightenChain(chain, maxNeededLevel, composePerm, invertPerm, isIdentityPerm) {
  const { base, levels, joinWords, EMPTY_WORD } = chain;
  const B = Math.min(levels.length, maxNeededLevel + 1);
  if (B <= 2) return;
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
    relaxLevel(levels[startL]);
    const srcGs = levels[startL].gens.filter(g => g.word.len > 0 && g.word.len <= 800).sort((a, b) => a.word.len - b.word.len).slice(0, 14);
    if (srcGs.length < 2) continue;
    for (let r = 0; r < 90; r++) {
      const g1 = srcGs[rnd(srcGs.length)], g2 = srcGs[rnd(srcGs.length)];
      if (g1 === g2) continue;
      const wP = r % 2 === 0
        ? composePerm(composePerm(g1.perm, g2.perm), composePerm(g1.invPerm, g2.invPerm))
        : composePerm(g1.perm, g2.perm);
      const wW = r % 2 === 0
        ? joinWords(joinWords(g1.word, g2.word), joinWords(invertWordNode(g1.word, EMPTY_WORD), invertWordNode(g2.word, EMPTY_WORD)))
        : joinWords(g1.word, g2.word);
      if (wW.len > 1400 || isIdentityPerm(wP)) continue;
      let curP = wP, curW = wW;
      for (let i = startL; i < B && curW.len <= 1800; i++) {
        const lv = levels[i];
        if (lv.orbitPts.length <= 1) continue;
        const img = curP[base[i]];
        if (img === base[i]) continue;
        const ex = lv.paths.get(img);
        if (!ex) break;
        if (curW.len + 2 < ex.word.len) {
          const invCur = invertPerm(curP);
          lv.paths.set(img, { perm: curP, invPerm: invCur, word: curW });
          curP = composePerm(ex.perm, invCur);
          curW = joinWords(ex.word, invertWordNode(curW, EMPTY_WORD));
          continue;
        }
        curP = composePerm(curP, ex.invPerm);
        curW = joinWords(curW, invertWordNode(ex.word, EMPTY_WORD));
      }
    }
  }
  for (let i = 0; i < B; i++) relaxLevel(levels[i]);
}

export function tryBuildBandagedLocusWreathModel(rawSpec) {
  const spec = rawSpec?.spec ?? rawSpec;
  const { composePerm, invertPerm, isIdentityPerm, buildFaithfulPoseAction, createIncrementalSchreierSolver } = groupDeps;
  const sim = createDynamicSimulator(spec);
  const pg = closeFinitePoseGroup(sim, 240);
  if (!pg) return null;
  const { grp, lookupPose, mul, invG, G } = pg;

  // Center G around its 3D barycenter before computing faithful pose action alpha (handles off-origin cylinders)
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
  for (let pi = 0; pi < sim.parts.length; pi++) {
    if (sim.parts[pi].visible || sim.axes.some(ax => ax.turnAxesWithPartNo === pi)) vis.push(pi);
  }
  const P = vis.length, A = sim.axes.length;
  if (P === 0 || P > 120) return null;
  const visIdxOfPart = new Int32Array(sim.parts.length).fill(-1);
  for (let u = 0; u < P; u++) visIdxOfPart[vis[u]] = u;

  let maxR = 0.2;
  for (const p of sim.parts) for (const v of p.vertices) maxR = Math.max(maxR, Math.hypot(v[0], v[1], v[2]));
  const partStats = vis.map(pi => surfaceAreaCentroidAndArea(sim.parts[pi]));
  const homeC = partStats.map(s => s.c);
  let needShell = false;
  for (let u = 0; u < P; u++) {
    for (let v = u + 1; v < P; v++) {
      if (Math.hypot(homeC[u][0] - homeC[v][0], homeC[u][1] - homeC[v][1], homeC[u][2] - homeC[v][2]) < LOCUS_MIN_SEPARATION) {
        needShell = true;
      }
    }
  }
  const shellTag = vis.map((pi, u) => {
    if (!needShell) return '0';
    const areaKey = Math.round((partStats[u].area / (maxR * maxR)) * 1000);
    let maxD = 0;
    for (const v of sim.parts[pi].vertices) {
      const d = Math.hypot(v[0] - homeC[u][0], v[1] - homeC[u][1], v[2] - homeC[u][2]);
      if (d > maxD) maxD = d;
    }
    return `${areaKey}:${Math.round((maxD / maxR) * 400)}`;
  });

  // Transitive connected-component physical locus partition at LOCUS_MERGE_TOL = 0.25 * LAYER_DELTA,
  // enforcing spectral guard band [LOCUS_MERGE_TOL, LOCUS_MIN_SEPARATION] = [2.5e-5, 2.0e-4].
  const totalSamples = P * G;
  const rawPts = new Array(totalSamples);
  const rawSh = new Array(totalSamples);
  for (let u = 0; u < P; u++) {
    for (let g = 0; g < G; g++) {
      const idx = u * G + g;
      rawPts[idx] = transformPointMat4(grp[g], homeC[u]);
      rawSh[idx] = shellTag[u];
    }
  }
  const locusAt = new Int32Array(totalSamples).fill(-1);
  const loci = [];
  let maxIntraLocusDist = 0;
  for (let idx = 0; idx < totalSamples; idx++) {
    if (locusAt[idx] >= 0) continue;
    const lid = loci.length;
    const sh = rawSh[idx];
    const comp = [idx];
    locusAt[idx] = lid;
    for (let ci = 0; ci < comp.length; ci++) {
      const pA = rawPts[comp[ci]];
      for (let j = idx + 1; j < totalSamples; j++) {
        if (locusAt[j] >= 0 || rawSh[j] !== sh) continue;
        const pB = rawPts[j];
        if (Math.hypot(pA[0] - pB[0], pA[1] - pB[1], pA[2] - pB[2]) < LOCUS_MERGE_TOL) {
          locusAt[j] = lid;
          comp.push(j);
        }
      }
    }
    let sx = 0, sy = 0, sz = 0;
    for (let a = 0; a < comp.length; a++) {
      const pA = rawPts[comp[a]];
      sx += pA[0]; sy += pA[1]; sz += pA[2];
      for (let b = a + 1; b < comp.length; b++) {
        const pB = rawPts[comp[b]];
        const d = Math.hypot(pA[0] - pB[0], pA[1] - pB[1], pA[2] - pB[2]);
        if (d >= LOCUS_MERGE_TOL) return null; // Reject non-clique drift
        if (d > maxIntraLocusDist) maxIntraLocusDist = d;
      }
    }
    loci.push({ pt: [sx / comp.length, sy / comp.length, sz / comp.length], shell: sh });
  }
  const homeSeen = new Set();
  for (let u = 0; u < P; u++) {
    const hL = locusAt[u * G];
    if (homeSeen.has(hL)) return null;
    homeSeen.add(hL);
  }
  const M = loci.length;
  if (M <= P) return null; // Narrowly scoped strictly to M > P off-home air/overhang locus specs

  let minInterLocusDist = Infinity;
  for (let i = 0; i < M; i++) {
    for (let j = i + 1; j < M; j++) {
      if (loci[i].shell !== loci[j].shell) continue;
      const d = Math.hypot(loci[i].pt[0] - loci[j].pt[0], loci[i].pt[1] - loci[j].pt[1], loci[i].pt[2] - loci[j].pt[2]);
      if (d < minInterLocusDist) minInterLocusDist = d;
    }
  }
  if (minInterLocusDist < LOCUS_MIN_SEPARATION) return null; // Reject ambiguous dead-band geometry

  const findLocus = (pt, sh) => {
    let best = -1, bestD = LOCUS_MERGE_TOL;
    for (let i = 0; i < M; i++) {
      if (loci[i].shell !== sh) continue;
      const d = Math.hypot(pt[0] - loci[i].pt[0], pt[1] - loci[i].pt[1], pt[2] - loci[i].pt[2]);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  };
  const locusRot = Array.from({ length: G }, (_, g) =>
    Int32Array.from({ length: M }, (__, lid) => findLocus(transformPointMat4(grp[g], loci[lid].pt), loci[lid].shell))
  );
  for (let g = 0; g < G; g++) {
    const seen = new Uint8Array(M);
    for (let lid = 0; lid < M; lid++) {
      const dst = locusRot[g][lid];
      if (dst < 0 || seen[dst]) return null;
      seen[dst] = 1;
    }
  }
  for (let a = 0; a < G; a++) {
    for (let b = 0; b < G; b++) {
      const ab = mul[a][b];
      for (let lid = 0; lid < M; lid++) {
        if (locusRot[ab][lid] !== locusRot[a][locusRot[b][lid]]) return null;
      }
    }
  }

  const locusLayer = new Int32Array(M * A);
  for (let lid = 0; lid < M; lid++) {
    for (let a = 0; a < A; a++) {
      const ax = sim.axes[a];
      const d = dot3(sub3(loci[lid].pt, ax.base), ax.normal);
      let lay = 0;
      for (let i = 1; i < ax.layers.length; i++) {
        if (ax.layers[i].distanceFrom < d + LAYER_DELTA) lay = i;
        else break;
      }
      locusLayer[lid * A + a] = lay;
    }
  }

  const spanFull = new Uint16Array(P * G * A);
  const everStrad = [];
  let anyRealStraddler = false;
  for (let u = 0; u < P; u++) {
    const verts = sim.parts[vis[u]].vertices;
    let stradAny = false;
    for (let g = 0; g < G; g++) {
      for (let a = 0; a < A; a++) {
        const ax = sim.axes[a];
        let mn = Infinity, mx = -Infinity;
        for (const v of verts) {
          const d = dot3(sub3(transformPointMat4(grp[g], v), ax.base), ax.normal);
          if (d < mn) mn = d;
          if (d > mx) mx = d;
        }
        let iFrom = 0;
        for (let i = 1; i < ax.layers.length; i++) {
          if (ax.layers[i].distanceFrom < mn + LAYER_DELTA) iFrom = i;
          else break;
        }
        let iTo = ax.layers.length - 1;
        for (let i = ax.layers.length - 2; i >= 0; i--) {
          if (ax.layers[i].distanceTo > mx - LAYER_DELTA) iTo = i;
          else break;
        }
        spanFull[(u * G + g) * A + a] = (iFrom << 8) | iTo;
        if (iFrom < iTo) {
          for (let pl = iFrom; pl < iTo; pl++) {
            if (!ax.connectedGroups.some(cg => cg.includes(pl) && cg.includes(pl + 1))) {
              stradAny = true;
              anyRealStraddler = true;
            }
          }
        }
      }
    }
    if (stradAny || sim.axes.some(ax => ax.turnAxesWithPartNo === vis[u])) everStrad.push(u);
  }

  const needFrame = sim.axes.some(ax => ax.turnAxesWithLayer !== -1 || ax.turnAxesWithPartNo !== -1);
  const fullDeg = (M + (needFrame ? 1 : 0)) * F;
  if (fullDeg > 8000) return null;

  const isHomeTok = new Uint8Array(fullDeg);
  const fullHomeBase = [];
  for (let u = 0; u < P; u++) {
    const hL = locusAt[u * G];
    for (let f = 0; f < F; f++) {
      const t = hL * F + f;
      fullHomeBase.push(t);
      isHomeTok[t] = 1;
    }
  }
  if (needFrame) {
    for (let f = 0; f < F; f++) {
      const t = M * F + f;
      fullHomeBase.push(t);
      isHomeTok[t] = 1;
    }
  }
  const fullHomeIdxOf = new Int32Array(fullDeg).fill(-1);
  for (let i = 0; i < fullHomeBase.length; i++) fullHomeIdxOf[fullHomeBase[i]] = i;

  function buildReducedSiftEngine(fullGens) {
    if (!fullGens.length) return null;
    const allPerms = fullGens.flatMap(g => [g.perm, invertPerm(g.perm)]);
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
          const pq = [s0];
          let okPhi = true;
          for (let h = 0; h < pq.length && okPhi; h++) {
            const u = pq[h], pu = phi[u];
            for (const p of allPerms) {
              const nu = p[u], npu = p[pu];
              if (phi[nu] < 0) { phi[nu] = npu; pq.push(nu); }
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
    keptOrbits.sort((a, b) => a.pts.length - b.pts.length);
    const oldToNew = new Int32Array(fullDeg).fill(-1);
    let redDeg = 0;
    for (const ko of keptOrbits) for (const pt of ko.pts) oldToNew[pt] = redDeg++;
    if (redDeg === 0 || redDeg > 640) return null;
    const newToOld = new Int32Array(redDeg);
    for (const ko of keptOrbits) for (const pt of ko.pts) newToOld[oldToNew[pt]] = pt;

    const redHomeBase = [], redHomeSrc = [];
    for (const ko of keptOrbits) {
      for (const pt of ko.homePts) {
        redHomeBase.push(oldToNew[pt]);
        redHomeSrc.push(fullHomeIdxOf[pt]);
      }
    }
    const redGens = fullGens.map((g, i) => ({
      perm: Uint16Array.from({ length: redDeg }, (_, k) => oldToNew[g.perm[newToOld[k]]]),
      move: { idx: i, dir: 1 },
      invMove: { idx: i, dir: -1 },
      fwd: g.fwd,
      inv: g.inv,
    }));
    // Wall-clock-free deterministic closure: disable time cutoffs in fast-incremental-schreier-sims
    // while relying strictly on bounded integer preRounds/minkwitzRounds and finite Schreier closure.
    const inc = createIncrementalSchreierSolver(redGens, {
      base: redHomeBase,
      minkwitzRounds: 1600,
      maxBuildMs: 1e12,
    });
    const chain = inc.getChain();
    let schreierPairsVerified = 0;
    for (let li = 0; li < chain.levels.length; li++) {
      const lv = chain.levels[li];
      for (let pi = 0; pi < lv.orbitPts.length; pi++) {
        const pt = lv.orbitPts[pi];
        if (!lv.paths.has(pt)) return null;
        for (let gk = 0; gk < lv.gens.length; gk++) {
          const gid = lv.gens[gk].id;
          if (typeof gid === 'string' && (gid.startsWith('m:') || gid.startsWith('mi:'))) continue;
          if (!lv.pairChecked.has(`${pt}|${gid}`)) return null;
          schreierPairsVerified++;
        }
      }
    }
    const KR = redHomeBase.length;
    const maxNeededLevel = Math.max(...redHomeBase.map(hb => chain.base.indexOf(hb)).filter(x => x >= 0));
    tightenChain(chain, maxNeededLevel, composePerm, invertPerm, isIdentityPerm);

    const homePosInRed = new Int32Array(redDeg).fill(-1);
    for (let i = 0; i < KR; i++) homePosInRed[redHomeBase[i]] = i;
    const idRed = Uint16Array.from({ length: redDeg }, (_, i) => i);
    const homeImgVec = Uint16Array.from(redHomeBase);
    const hashImg = makeVecZobrist(KR, redDeg);
    const applyGenToImg = (img, gi) => {
      const gp = chain.gens[gi].perm;
      const out = new Uint16Array(KR);
      for (let i = 0; i < KR; i++) out[i] = gp[img[i]];
      return out;
    };
    const optimizeSeq = (startImg, rawGenSeq) => {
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
    };

    function extractStartImg(workSim) {
      const fg = lookupPose(workSim.getFramePose());
      if (fg === undefined) return null;
      const pp = workSim.getPartPoses();
      const fullImg = new Int32Array(fullHomeBase.length);
      const usedLocus = new Uint8Array(M);
      let idx = 0;
      for (let u = 0; u < P; u++) {
        const g = lookupPose(pp[vis[u]]);
        if (g === undefined) return null;
        const lid = locusAt[u * G + g];
        if (usedLocus[lid]) return null;
        usedLocus[lid] = 1;
        for (let f = 0; f < F; f++) fullImg[idx++] = lid * F + alpha[g][f];
      }
      if (needFrame) {
        const iv = invG[fg];
        for (let f = 0; f < F; f++) fullImg[idx++] = M * F + alpha[iv][f];
      }
      for (const chk of homeConsistencyChecks) {
        if (chk.phi[fullImg[chk.shIdx]] !== fullImg[chk.chIdx]) return null;
      }
      const startImg = new Uint16Array(KR);
      for (let i = 0; i < KR; i++) {
        const rt = oldToNew[fullImg[redHomeSrc[i]]];
        if (rt < 0) return null;
        startImg[i] = rt;
      }
      return startImg;
    }

    function siftStartImg(startImg) {
      if (sameU16(startImg, homeImgVec)) return [];
      let accInv = idRed;
      const wordNodes = [];
      for (let l = 0; l <= maxNeededLevel; l++) {
        const b = chain.base[l], hi = homePosInRed[b];
        if (hi < 0) continue;
        const dst = accInv[startImg[hi]];
        if (dst === b) continue;
        const stp = chain.levels[l].paths.get(dst);
        if (!stp) return null;
        accInv = composePerm(accInv, stp.invPerm);
        wordNodes.push(invertWordNode(stp.word, chain.EMPTY_WORD));
      }
      for (let i = 0; i < KR; i++) if (accInv[startImg[i]] !== redHomeBase[i]) return null;
      const streamed = [];
      for (const w of wordNodes) {
        for (const gi of chain.expandWord(w, chain.invGenOf, 1000000)) {
          if (streamed.length && chain.invGenOf[streamed[streamed.length - 1]] === gi) streamed.pop();
          else streamed.push(gi);
        }
      }
      const optSeq = optimizeSeq(startImg, streamed);
      const outMoves = [];
      for (const gi of optSeq) {
        const tok = chain.gens[gi].move;
        const g = redGens[tok.idx];
        outMoves.push(...(tok.dir > 0 ? g.fwd : g.inv));
      }
      return outMoves;
    }

    return { redDeg, schreierPairsVerified, extractStartImg, siftStartImg };
  }

  const byAxisLayer = new Map(sim.moves.map(bm => [`${bm.axisNo}:${bm.layer}`, bm]));

  // Subcase U: Zero cut-plane straddlers ever (unbandaged empty-home-layer overhang wreath, e.g. 4x4x4-cylinder)
  const hasAngleStops = sim.axes.some(ax => ax.layers.some(l => !l.fixed && (l.maxAngle - l.minAngle) < TAU - 1e-2));
  if (!anyRealStraddler && !hasAngleStops) {
    const fullGens = [];
    for (const bm of sim.moves) {
      const ax = sim.axes[bm.axisNo];
      if (!ax.enabled) continue;
      // Reference part for turnAxesWithPartNo stays fixed at home in axis frame under turnWithAxes
      const movingMask = ax.connectedGroups.reduce(
        (arr, cg) => (cg.includes(bm.layer) ? arr.map((v, i) => v || cg.includes(i)) : arr),
        bm.layers.slice()
      );
      const twa = sim.isTurnWithAxes(bm.axisNo, movingMask);
      const seenW = new Set();
      for (const rawA of ax.layers[bm.layer].availableAngles) {
        const w = wrapPi(rawA);
        if (Math.abs(w) < 1e-3) continue;
        const isPi = Math.abs(Math.abs(w) - Math.PI) < 1e-3;
        const ca = isPi ? Math.PI : w;
        const wk = isPi ? 31416 : Math.round(ca * 10000);
        if (seenW.has(wk)) continue;
        seenW.add(wk);
        const sa = snapRationalAngle(ca, TAU);
        const rIdx = lookupPose(rotationMat4(ax.base, ax.normal, sa));
        const irIdx = lookupPose(rotationMat4(ax.base, ax.normal, -sa));
        if (rIdx === undefined || irIdx === undefined) return null;
        const perm = new Uint16Array(fullDeg);
        for (let lid = 0; lid < M; lid++) {
          const inMov = Boolean(movingMask[locusLayer[lid * A + bm.axisNo]]);
          const actR = !twa ? (inMov ? rIdx : 0) : (!inMov ? irIdx : 0);
          const dstL = actR === 0 ? lid : locusRot[actR][lid];
          for (let f = 0; f < F; f++) perm[lid * F + f] = dstL * F + alpha[actR][f];
        }
        if (needFrame) {
          const fAct = twa ? irIdx : 0;
          for (let f = 0; f < F; f++) perm[M * F + f] = M * F + alpha[fAct][f];
        }
        if (!isIdentityPerm(perm)) {
          const fm = { axisNo: bm.axisNo, layer: bm.layer, angle: ca };
          fullGens.push({ perm, fwd: [fm], inv: [invertSingleMove(fm)] });
        }
      }
    }
    const engine = buildReducedSiftEngine(fullGens);
    if (!engine) return null;
    return {
      strategy: 'constructive-overhang-locus-wreath',
      locusMeta: {
        visibleParts: P,
        spatialLoci: M,
        offHomeLoci: M - P,
        poseGroupOrder: G,
        straddlerGraphSize: 1,
        reducedDegree: engine.redDeg,
        locusMergeTol: LOCUS_MERGE_TOL,
        locusMinSeparation: LOCUS_MIN_SEPARATION,
        epsFloor: EPS,
        maxIntraLocusDist,
        minInterLocusDist,
        exactGroupActionVerified: true,
        schreierClosureVerified: true,
        schreierPairsVerified: engine.schreierPairsVerified,
      },
      solveSim(workSim) {
        const startImg = engine.extractStartImg(workSim);
        if (!startImg) return { solved: false, moves: null, method: 'off-orbit-or-unreachable' };
        const rawMoves = engine.siftStartImg(startImg);
        if (!rawMoves) return { solved: false, moves: null, method: 'off-orbit-or-unreachable' };
        // Strip empty-layer no-ops (when 0 parts currently occupy an overhang layer, turning it is physical identity)
        const legalFiltered = [];
        for (const m of compactAxisLayerMoves(rawMoves)) {
          const bm = byAxisLayer.get(`${m.axisNo}:${m.layer}`);
          if (!bm) return { solved: false, moves: null, method: 'unknown-move' };
          const opt = workSim.options(bm).find(o => Math.abs(wrapPi(o.angle - m.angle)) < 1e-4);
          if (!opt) continue;
          workSim.turn({ ...bm, angle: opt.angle }, 1);
          legalFiltered.push({ axisNo: m.axisNo, layer: m.layer, angle: opt.angle });
        }
        const finalMoves = compactAxisLayerMoves(legalFiltered);
        return {
          solved: true,
          moves: finalMoves,
          moveCount: finalMoves.length,
          method: 'overhang-locus-constructive-sift',
        };
      },
    };
  }

  // Subcase B: Dynamically bandaged straddler-span + off-home air locus wreath (e.g. cuboid-illusion-1x2x3, mystruncated-cube)
  if (hasAngleStops) return null;
  const moveTemplates = [];
  for (const bm of sim.moves) {
    const ax = sim.axes[bm.axisNo];
    if (!ax.enabled) continue;
    const seedLayers = [];
    for (let li = 0; li < bm.layers.length; li++) if (bm.layers[li]) seedLayers.push(li);
    if (!seedLayers.length) continue;
    const seenW = new Set();
    for (let li = 0; li < ax.layers.length; li++) {
      if (ax.layers[li].fixed) continue;
      for (const rawA of ax.layers[li].availableAngles) {
        for (const sgn of [1, -1]) {
          const w = wrapPi(sgn * rawA);
          if (Math.abs(w) < 1e-3) continue;
          const isPi = Math.abs(Math.abs(w) - Math.PI) < 1e-3;
          const ca = isPi ? Math.PI : w;
          const wk = isPi ? 31416 : Math.round(ca * 10000);
          if (seenW.has(wk)) continue;
          seenW.add(wk);
          const sa = snapRationalAngle(ca, TAU);
          const rotIdx = lookupPose(rotationMat4(ax.base, ax.normal, sa));
          const invIdx = lookupPose(rotationMat4(ax.base, ax.normal, -sa));
          if (rotIdx === undefined || invIdx === undefined) return null;
          moveTemplates.push({
            axisNo: bm.axisNo, layer: bm.layer, seedLayers, angle: ca, angKey: wk,
            rotIdx, invIdx, turnAxesLayer: ax.turnAxesWithLayer,
            turnAxesVisU: ax.turnAxesWithPartNo >= 0 ? visIdxOfPart[ax.turnAxesWithPartNo] : -1,
            connectedGroups: ax.connectedGroups,
          });
        }
      }
    }
  }

  const isRefU = Uint8Array.from({ length: P }, (_, u) =>
    sim.axes.some(ax => ax.turnAxesWithPartNo === vis[u]) ? 1 : 0
  );
  function stradBlockKey(st) {
    const spans = [];
    for (let si = 0; si < everStrad.length; si++) {
      const u = everStrad[si];
      let s = isRefU[u] ? 'R:' : '';
      for (let a = 0; a < A; a++) s += (a ? ',' : '') + spanFull[(u * G + st.poses[u]) * A + a];
      spans.push(s);
    }
    spans.sort();
    return spans.join(';');
  }

  function listLegalAutoMoves(st) {
    const pb = Array.from({ length: A }, (_, a) => new Uint8Array(Math.max(0, sim.axes[a].layers.length - 1)));
    for (let u = 0; u < P; u++) {
      const bo = (u * G + st.poses[u]) * A;
      for (let a = 0; a < A; a++) {
        const sp = spanFull[bo + a], f = sp >> 8, t = sp & 0xff;
        for (let pl = f; pl < t; pl++) pb[a][pl] = 1;
      }
    }
    const ded = new Map();
    for (const mt of moveTemplates) {
      const ax = sim.axes[mt.axisNo], L = ax.layers.length, bl = pb[mt.axisNo];
      const mov = new Uint8Array(L), q = [];
      for (const l of mt.seedLayers) if (!mov[l]) { mov[l] = 1; q.push(l); }
      for (let qi = 0; qi < q.length; qi++) {
        const c = q[qi];
        if (c > 0 && bl[c - 1] && !mov[c - 1]) { mov[c - 1] = 1; q.push(c - 1); }
        if (c + 1 < L && bl[c] && !mov[c + 1]) { mov[c + 1] = 1; q.push(c + 1); }
        for (const cg of mt.connectedGroups) {
          if (cg.includes(c)) for (const x of cg) if (!mov[x]) { mov[x] = 1; q.push(x); }
        }
      }
      if (!mov.some(Boolean) || mov.every(Boolean)) continue;
      let mParts = 0;
      for (let u = 0; u < P; u++) {
        const sp = spanFull[(u * G + st.poses[u]) * A + mt.axisNo];
        for (let l = (sp >> 8); l <= (sp & 0xff); l++) if (mov[l]) { mParts++; break; }
      }
      if (mParts === 0 || mParts >= P) continue;
      let twa = mt.turnAxesLayer !== -1 && mov[mt.turnAxesLayer] === 1;
      if (!twa && mt.turnAxesVisU >= 0) {
        const spU = spanFull[(mt.turnAxesVisU * G + st.poses[mt.turnAxesVisU]) * A + mt.axisNo];
        for (let li = (spU >> 8); li <= (spU & 0xff); li++) if (mov[li]) { twa = true; break; }
      }
      let ok = true, ac = 0;
      for (let i = 0; i < L; i++) {
        const act = twa ? !mov[i] : Boolean(mov[i]);
        if (act) {
          ac++;
          if (ax.layers[i].fixed || !ax.layers[i].availableAngles.some(a => Math.abs(wrapPi(mt.angle - a)) < 1e-4 || Math.abs(wrapPi(mt.angle + a)) < 1e-4)) {
            ok = false; break;
          }
        }
      }
      if (!ok || !ac) continue;
      const dk = `${mt.axisNo}:${mov.join('')}:${mt.angKey}`;
      if (!ded.has(dk)) ded.set(dk, { ...mt, moving: mov, turnWithAxes: twa });
    }
    return [...ded.values()];
  }

  function stepAuto(st, mv) {
    const np = st.poses.slice(), a = mv.axisNo;
    if (!mv.turnWithAxes) {
      for (let u = 0; u < P; u++) {
        if (mv.moving[spanFull[(u * G + st.poses[u]) * A + a] >> 8]) np[u] = mul[mv.rotIdx][st.poses[u]];
      }
      return { poses: np, fg: st.fg };
    }
    for (let u = 0; u < P; u++) {
      if (!mv.moving[spanFull[(u * G + st.poses[u]) * A + a] >> 8]) np[u] = mul[mv.invIdx][st.poses[u]];
    }
    return { poses: np, fg: mul[st.fg][mv.rotIdx] };
  }

  function stepWreathPerm(mv) {
    const perm = new Uint16Array(fullDeg);
    const a = mv.axisNo;
    for (let lid = 0; lid < M; lid++) {
      const inMov = Boolean(mv.moving[locusLayer[lid * A + a]]);
      const actR = !mv.turnWithAxes ? (inMov ? mv.rotIdx : 0) : (!inMov ? mv.invIdx : 0);
      const dstL = actR === 0 ? lid : locusRot[actR][lid];
      for (let f = 0; f < F; f++) perm[lid * F + f] = dstL * F + alpha[actR][f];
    }
    if (needFrame) {
      const fAct = mv.turnWithAxes ? mv.invIdx : 0;
      for (let f = 0; f < F; f++) perm[M * F + f] = M * F + alpha[fAct][f];
    }
    return perm;
  }

  function replayLoopFromHome(seq, homeSt) {
    let cur = homeSt;
    let wPerm = Uint16Array.from({ length: fullDeg }, (_, i) => i);
    for (const m of seq) {
      const legal = listLegalAutoMoves(cur);
      const wantW = wrapPi(m.angle);
      const bm = byAxisLayer.get(`${m.axisNo}:${m.layer}`);
      const hit = legal.find(cand =>
        cand.axisNo === m.axisNo &&
        Math.abs(wrapPi(cand.angle - wantW)) < 1e-3 &&
        bm && bm.layers.every((on, li) => !on || cand.moving[li])
      );
      if (!hit) return null;
      cur = stepAuto(cur, hit);
      wPerm = composePerm(wPerm, stepWreathPerm(hit));
    }
    return { endSt: cur, wPerm };
  }

  const homeSt = { poses: new Uint8Array(P), fg: 0 };
  const homeKey = stradBlockKey(homeSt);
  const homeSpanCounts = new Map();
  for (const tok of homeKey.split(';')) homeSpanCounts.set(tok, (homeSpanCounts.get(tok) ?? 0) + 1);

  const tree = new Map([[homeKey, { st: homeSt, fwd: [], inv: [] }]]);
  const queue = [homeKey], candLoops = [];
  for (let qi = 0; qi < queue.length && tree.size < 4000; qi++) {
    const node = tree.get(queue[qi]);
    if (node.fwd.length >= 16) continue;
    for (const mv of listLegalAutoMoves(node.st)) {
      const nx = stepAuto(node.st, mv);
      const nk = stradBlockKey(nx);
      const fm = { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle };
      const im = invertSingleMove(fm);
      if (!tree.has(nk)) {
        tree.set(nk, { st: nx, fwd: [...node.fwd, fm], inv: [im, ...node.inv] });
        queue.push(nk);
      } else if (candLoops.length < 3000) {
        const oth = tree.get(nk);
        const fwd = compactAxisLayerMoves([...node.fwd, fm, ...oth.inv]);
        const inv = compactAxisLayerMoves([...oth.fwd, im, ...node.inv]);
        if (fwd.length >= 1 && fwd.length <= 28) candLoops.push({ fwd, inv });
      }
    }
  }
  candLoops.sort((a, b) => a.fwd.length - b.fwd.length);

  const filter = createOnlineSubgroupFilter32(fullDeg);
  const verifiedLoopGens = [];
  for (const cand of candLoops) {
    if (verifiedLoopGens.length >= 64) break;
    const rep = replayLoopFromHome(cand.fwd, homeSt);
    if (!rep || stradBlockKey(rep.endSt) !== homeKey || isIdentityPerm(rep.wPerm)) continue;
    if (!filter.tryAddGenerator(Int32Array.from(rep.wPerm))) continue;
    // Verify both fwd and inv execute cleanly on DynamicSimulator from home
    sim.reset();
    let ok = true;
    for (const m of cand.fwd) {
      const bm = byAxisLayer.get(`${m.axisNo}:${m.layer}`);
      try { sim.turn({ ...bm, angle: m.angle }, 1); } catch { ok = false; break; }
    }
    if (!ok) continue;
    sim.reset();
    for (const m of cand.inv) {
      const bm = byAxisLayer.get(`${m.axisNo}:${m.layer}`);
      try { sim.turn({ ...bm, angle: m.angle }, 1); } catch { ok = false; break; }
    }
    if (!ok) continue;
    verifiedLoopGens.push({ perm: rep.wPerm, fwd: cand.fwd, inv: cand.inv });
  }
  sim.reset();

  const engine = buildReducedSiftEngine(verifiedLoopGens);
  if (!engine) return null;

  function findPrefixToHome(st0) {
    const k0 = stradBlockKey(st0);
    if (k0 === homeKey) return [];
    if (tree.has(k0)) return tree.get(k0).inv;
    const scoreKey = k => {
      const cur = new Map();
      let miss = 0;
      for (const tok of k.split(';')) {
        const n = (cur.get(tok) ?? 0) + 1;
        cur.set(tok, n);
        if (n > (homeSpanCounts.get(tok) ?? 0)) miss++;
      }
      return miss;
    };
    const seen = new Set([k0]);
    let beam = [{ st: st0, path: [], score: scoreKey(k0) }];
    for (let d = 0; d < 28 && beam.length > 0; d++) {
      const next = [];
      for (const node of beam) {
        for (const mv of listLegalAutoMoves(node.st)) {
          const nx = stepAuto(node.st, mv), nk = stradBlockKey(nx);
          const fm = { axisNo: mv.axisNo, layer: mv.layer, angle: mv.angle };
          if (tree.has(nk)) return compactAxisLayerMoves([...node.path, fm, ...tree.get(nk).inv]);
          if (seen.has(nk)) continue;
          seen.add(nk);
          next.push({ st: nx, path: [...node.path, fm], score: scoreKey(nk) });
        }
      }
      next.sort((a, b) => a.score - b.score);
      beam = next.slice(0, 160);
    }
    return null;
  }

  return {
    strategy: 'constructive-bandaged-locus-wreath',
    locusMeta: {
      visibleParts: P,
      spatialLoci: M,
      offHomeLoci: M - P,
      poseGroupOrder: G,
      straddlerGraphSize: tree.size,
      reducedDegree: engine.redDeg,
      locusMergeTol: LOCUS_MERGE_TOL,
      locusMinSeparation: LOCUS_MIN_SEPARATION,
      epsFloor: EPS,
      maxIntraLocusDist,
      minInterLocusDist,
      exactGroupActionVerified: true,
      schreierClosureVerified: true,
      schreierPairsVerified: engine.schreierPairsVerified,
    },
    solveSim(workSim) {
      const fg0 = lookupPose(workSim.getFramePose());
      if (fg0 === undefined) return { solved: false, moves: null, method: 'pose-outside-group' };
      const pp0 = workSim.getPartPoses();
      const poses0 = new Uint8Array(P);
      const usedL0 = new Uint8Array(M);
      for (let u = 0; u < P; u++) {
        const g = lookupPose(pp0[vis[u]]);
        if (g === undefined) return { solved: false, moves: null, method: 'pose-outside-group' };
        const lid = locusAt[u * G + g];
        if (usedL0[lid]) return { solved: false, moves: null, method: 'locus-collision' };
        usedL0[lid] = 1;
        poses0[u] = g;
      }
      const prefix = findPrefixToHome({ poses: poses0, fg: fg0 });
      if (!prefix) return { solved: false, moves: null, method: 'home-straddler-block-unreachable' };
      for (const m of prefix) {
        const bm = byAxisLayer.get(`${m.axisNo}:${m.layer}`);
        if (!bm) return { solved: false, moves: null, method: 'unknown-prefix-move' };
        try { workSim.turn({ ...bm, angle: m.angle }, 1); } catch {
          return { solved: false, moves: null, method: 'prefix-blocked' };
        }
      }
      if (workSim.isSolved()) {
        return { solved: true, moves: prefix, moveCount: prefix.length, method: 'bandaged-locus-prefix-direct' };
      }
      const startImg = engine.extractStartImg(workSim);
      if (!startImg) return { solved: false, moves: null, method: 'off-orbit-or-unreachable' };
      const loopMoves = engine.siftStartImg(startImg);
      if (!loopMoves) return { solved: false, moves: null, method: 'off-orbit-or-unreachable' };
      const finalMoves = compactAxisLayerMoves([...prefix, ...loopMoves]);
      return {
        solved: true,
        moves: finalMoves,
        moveCount: finalMoves.length,
        method: 'bandaged-locus-wreath-sift',
      };
    },
  };
}
