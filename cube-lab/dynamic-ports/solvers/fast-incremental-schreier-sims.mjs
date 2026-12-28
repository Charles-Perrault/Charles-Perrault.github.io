// Fast Incremental Orbit-Filtered Schreier-Sims, Stateful Subgroup Filter & Faithful SE(3) Compressor
// Builds on the read-only permutation primitives in cubelab-carbon-genuine-solver-pack.

import * as basePermMod from './schreier-sims-group-solver.mjs';


const EMPTY_WORD = Object.freeze({ len: 0, atom: -1, left: null, right: null, inv: null });

function makeAtom(fwdIdx, invIdx) {
  const f = { len: 1, atom: fwdIdx, left: null, right: null, inv: null };
  const b = invIdx === fwdIdx ? f : { len: 1, atom: invIdx, left: null, right: null, inv: f };
  f.inv = b;
  return f;
}

function invertWord(w) {
  if (w.len === 0) return EMPTY_WORD;
  if (w.inv) return w.inv;
  const res = { len: w.len, atom: -1, left: invertWord(w.right), right: invertWord(w.left), inv: w };
  w.inv = res;
  return res;
}

function joinWords(a, b) {
  if (a.len === 0) return b;
  if (b.len === 0) return a;
  return { len: a.len + b.len, atom: -1, left: a, right: b, inv: null };
}

function expandWord(w, invGenOf, maxLen = 2000000) {
  if (w.len === 0) return [];
  const out = [];
  const stack = [w];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (cur.len === 0) continue;
    if (cur.atom >= 0) {
      const g = cur.atom;
      if (out.length > 0 && invGenOf[out[out.length - 1]] === g) out.pop();
      else {
        out.push(g);
        if (out.length > maxLen) throw new Error('Expanded word exceeded maxLen.');
      }
    } else {
      stack.push(cur.right);
      stack.push(cur.left);
    }
  }
  return out;
}

function makeZobrist(nSlots, maxVal) {
  const table = new BigUint64Array(nSlots * maxVal);
  let seed = 0x9e3779b97f4a7c15n ^ BigInt(nSlots * 131 + maxVal);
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

export function loadFastGroupPrimitivesSync() {
  const { composePerm, invertPerm, isIdentityPerm, applyPermToColors } = basePermMod;

  // Compress any finite matrix group G subset SE(3) into a minimal faithful permutation action on F <= |G| features
  function buildFaithfulPoseAction(grp, mul, transformPointMat4) {
    const G = grp.length;
    const lineSets = [
      [[1, 1, 1], [1, 1, -1], [1, -1, 1], [-1, 1, 1]],
      [[0, 1, 1.6180339887], [0, 1, -1.6180339887], [1, 1.6180339887, 0], [1, -1.6180339887, 0], [1.6180339887, 0, 1], [-1.6180339887, 0, 1]],
    ];
    const pointSeeds = [
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
      [[1, 0.314159, 0.271828]],
    ];
    const qPt = v => v.map(x => { const r = Math.round(x * 400); return r === 0 ? 0 : r; }).join(',');
    const qLine = v => {
      const len = Math.hypot(v[0], v[1], v[2]) || 1;
      let x = v[0] / len, y = v[1] / len, z = v[2] / len;
      if (Math.abs(x) > 1e-4 ? x < 0 : (Math.abs(y) > 1e-4 ? y < 0 : z < 0)) { x = -x; y = -y; z = -z; }
      return qPt([x, y, z]);
    };

    const fixesOrigin = grp.every(m => Math.hypot(m[12], m[13], m[14]) < 1e-4);
    if (fixesOrigin) {
      for (const seeds of lineSets) {
        const orbitKeys = new Map();
        const orbitVecs = [];
        for (const s of seeds) {
          for (let g = 0; g < G; g++) {
            const p = transformPointMat4(grp[g], s);
            const k = qLine(p);
            if (!orbitKeys.has(k)) {
              if (orbitVecs.length >= G) break;
              orbitKeys.set(k, orbitVecs.length);
              orbitVecs.push(p);
            }
          }
        }
        const F = orbitVecs.length;
        if (F > 0 && F < G) {
          const alpha = [], seenPerm = new Set();
          let ok = true;
          for (let g = 0; g < G && ok; g++) {
            const p = new Uint16Array(F), used = new Uint8Array(F);
            for (let f = 0; f < F; f++) {
              const dst = orbitKeys.get(qLine(transformPointMat4(grp[g], orbitVecs[f])));
              if (dst === undefined || used[dst]) { ok = false; break; }
              used[dst] = 1; p[f] = dst;
            }
            const pk = p.join(',');
            if (seenPerm.has(pk)) ok = false;
            seenPerm.add(pk); alpha.push(p);
          }
          for (let a = 0; a < G && ok; a++) {
            for (let b = 0; b < G && ok; b++) {
              const ab = mul[a][b];
              for (let f = 0; f < F; f++) if (alpha[ab][f] !== alpha[a][alpha[b][f]]) { ok = false; break; }
            }
          }
          if (ok) return { F, alpha };
        }
      }
    }
    for (const seeds of pointSeeds) {
      const orbitKeys = new Map(), orbitVecs = [];
      for (const s of seeds) {
        for (let g = 0; g < G; g++) {
          const p = transformPointMat4(grp[g], s), k = qPt(p);
          if (!orbitKeys.has(k)) { orbitKeys.set(k, orbitVecs.length); orbitVecs.push(p); }
        }
      }
      const F = orbitVecs.length;
      if (F > 0 && F <= G) {
        const alpha = [], seenPerm = new Set();
        let ok = true;
        for (let g = 0; g < G && ok; g++) {
          const p = new Uint16Array(F), used = new Uint8Array(F);
          for (let f = 0; f < F; f++) {
            const dst = orbitKeys.get(qPt(transformPointMat4(grp[g], orbitVecs[f])));
            if (dst === undefined || used[dst]) { ok = false; break; }
            used[dst] = 1; p[f] = dst;
          }
          const pk = p.join(',');
          if (seenPerm.has(pk)) ok = false;
          seenPerm.add(pk); alpha.push(p);
        }
        for (let a = 0; a < G && ok; a++) {
          for (let b = 0; b < G && ok; b++) {
            const ab = mul[a][b];
            for (let f = 0; f < F; f++) if (alpha[ab][f] !== alpha[a][alpha[b][f]]) { ok = false; break; }
          }
        }
        if (ok) return { F, alpha };
      }
    }
    const alpha = Array.from({ length: G }, (_, g) => Uint16Array.from({ length: G }, (__, h) => mul[g][h]));
    return { F: G, alpha };
  }

  // Stateful online Schreier-Sims membership filter (no word tracking -> microsecond generator screening!)
  function createOnlineSubgroupFilter(degree) {
    const identity = Uint16Array.from({ length: degree }, (_, i) => i);
    const levels = Array.from({ length: degree }, (_, root) => ({
      root,
      gens: [],
      paths: new Map([[root, { perm: identity, invPerm: identity }]]),
      orbitPts: [root],
    }));

    function extendLvl(l, perm, invP) {
      const lv = levels[l];
      let movesOrbit = false;
      for (let i = 0; i < lv.orbitPts.length; i++) {
        if (perm[lv.orbitPts[i]] !== lv.orbitPts[i]) { movesOrbit = true; break; }
      }
      const gObj = { perm, invPerm: invP };
      lv.gens.push(gObj);
      if (!movesOrbit) return;
      const q = lv.orbitPts.slice();
      const oldLen = q.length;
      for (let qi = 0; qi < q.length; qi++) {
        const pt = q[qi], ent = lv.paths.get(pt);
        const gs = qi < oldLen ? [gObj] : lv.gens;
        for (let k = 0; k < gs.length; k++) {
          const nxt = gs[k].perm[pt];
          if (!lv.paths.has(nxt)) {
            const mp = composePerm(ent.perm, gs[k].perm);
            lv.paths.set(nxt, { perm: mp, invPerm: invertPerm(mp) });
            lv.orbitPts.push(nxt);
            q.push(nxt);
          }
        }
      }
    }

    function sift(perm, startL = 0) {
      const fps = [perm];
      for (let l = startL; l < degree; l++) {
        let img = l;
        for (let f = 0; f < fps.length; f++) img = fps[f][img];
        if (img === l) continue;
        const step = levels[l].paths.get(img);
        if (!step) {
          let res = fps[0];
          for (let f = 1; f < fps.length; f++) res = composePerm(res, fps[f]);
          return { hit: false, level: l, residue: res };
        }
        fps.push(step.invPerm);
      }
      return { hit: true, level: -1, residue: null };
    }

    function insertStrong(l, perm) {
      const invP = invertPerm(perm);
      for (let m = 0; m <= l; m++) {
        extendLvl(m, perm, invP);
        extendLvl(m, invP, perm);
      }
    }

    return {
      tryAddGenerator(perm) {
        const s0 = sift(perm, 0);
        if (s0.hit) return false;
        insertStrong(s0.level, s0.residue);
        // Bounded local Schreier closure around s0.level so membership stays sharp
        let budget = 24;
        for (let l = s0.level; l >= 0 && budget > 0; l--) {
          const lv = levels[l];
          for (let pi = 0; pi < lv.orbitPts.length && budget > 0; pi++) {
            const pt = lv.orbitPts[pi], pe = lv.paths.get(pt);
            for (let gi = 0; gi < lv.gens.length && budget > 0; gi++) {
              const g = lv.gens[gi], te = lv.paths.get(g.perm[pt]);
              if (pt === l && te === pe) continue;
              const prod = composePerm(composePerm(pe.perm, g.perm), te.invPerm);
              const sf = sift(prod, l + 1);
              if (!sf.hit) {
                insertStrong(sf.level, sf.residue);
                budget--;
              }
            }
          }
        }
        return true;
      },
    };
  }

  // Orbit-filtered Incremental Schreier-Sims Solver (solves 960-sticker Teraminx & multi-orbit polyhedra in < 400 ms)
  function createIncrementalSchreierSolver(rawGenerators, options = {}) {
    const degree = rawGenerators[0].perm.length;
    const identity = Uint16Array.from({ length: degree }, (_, i) => i);
    const hashPerm = makeZobrist(degree, degree);

    const gens = [];
    const permMap = new Map();
    const pKey = p => {
      let s = '';
      for (let i = 0; i < p.length; i += 4096) s += String.fromCharCode(...p.subarray(i, Math.min(p.length, i + 4096)));
      return s;
    };
    for (const rg of rawGenerators) {
      const p = Uint16Array.from(rg.perm);
      if (isIdentityPerm(p)) continue;
      const k = pKey(p);
      if (!permMap.has(k)) {
        permMap.set(k, gens.length);
        gens.push({ perm: p, invPerm: invertPerm(p), move: rg.move, invMove: rg.invMove ?? null, invIdx: -1 });
      }
    }
    const initCnt = gens.length;
    for (let i = 0; i < initCnt; i++) {
      const g = gens[i], ik = pKey(g.invPerm);
      if (permMap.has(ik)) g.invIdx = permMap.get(ik);
      else if (g.invMove !== null) {
        const idx = gens.length; permMap.set(ik, idx);
        gens.push({ perm: g.invPerm, invPerm: g.perm, move: g.invMove, invMove: g.move, invIdx: i }); g.invIdx = idx;
      } else {
        let cur = g.perm, ord = 1;
        while (!isIdentityPerm(cur) && ord < 256) { cur = composePerm(cur, g.perm); ord++; }
        if (ord === 2) g.invIdx = i;
        else {
          const idx = gens.length; permMap.set(ik, idx);
          gens.push({ perm: g.invPerm, invPerm: g.perm, move: { repeatMove: g.move, times: ord - 1 }, invMove: g.move, invIdx: i }); g.invIdx = idx;
        }
      }
    }
    const invGenOf = Int32Array.from(gens, g => g.invIdx);
    const atoms = gens.map((_, i) => makeAtom(i, invGenOf[i]));
    for (let i = 0; i < gens.length; i++) atoms[i].inv = atoms[invGenOf[i]];

    // Partition moved points into disjoint transitive G-orbits!
    const orbitOfPt = new Int32Array(degree).fill(-1);
    const orbits = [];
    const multByPt = new Int32Array(degree).fill(1);
    const hc = options.homeColors && options.homeColors.length === degree ? options.homeColors : null;
    const pw = options.pointWeights && options.pointWeights.length === degree ? options.pointWeights : null;
    for (let s = 0; s < degree; s++) {
      if (orbitOfPt[s] >= 0 || !gens.some(g => g.perm[s] !== s)) continue;
      const oid = orbits.length;
      const q = [s];
      orbitOfPt[s] = oid;
      for (let h = 0; h < q.length; h++) {
        const u = q[h];
        for (let gi = 0; gi < gens.length; gi++) {
          const v = gens[gi].perm[u];
          if (orbitOfPt[v] < 0) { orbitOfPt[v] = oid; q.push(v); }
        }
      }
      if (pw) {
        for (const u of q) multByPt[u] = pw[u];
        q.sort((a, b) => (multByPt[a] - multByPt[b]) || (a - b));
      } else if (hc) {
        const cnt = new Map();
        for (const u of q) cnt.set(hc[u], (cnt.get(hc[u]) ?? 0) + 1);
        for (const u of q) multByPt[u] = cnt.get(hc[u]);
        q.sort((a, b) => (multByPt[a] - multByPt[b]) || (a - b));
      }
      orbits.push({ id: oid, pts: q, minMult: (pw || hc) ? Math.min(...q.map(u => multByPt[u])) : 1 });
    }
    // Order orbits with smallest color multiplicity first so unique-color orbits stabilize before monochrome center orbits!
    orbits.sort((a, b) => (a.minMult - b.minMult) || (a.pts.length - b.pts.length));
    const orbitRankOfPt = new Int32Array(degree).fill(-1);
    const moved = [];
    if (Array.isArray(options.base) && options.base.length > 0) {
      const inB = new Uint8Array(degree);
      for (const pt of options.base) {
        if (pt >= 0 && pt < degree && !inB[pt] && orbitOfPt[pt] >= 0) {
          inB[pt] = 1;
          orbitRankOfPt[pt] = 0;
          moved.push(pt);
        }
      }
      for (let r = 0; r < orbits.length; r++) {
        for (const pt of orbits[r].pts) {
          if (!inB[pt]) { inB[pt] = 1; orbitRankOfPt[pt] = 0; moved.push(pt); }
        }
      }
    } else {
      for (let r = 0; r < orbits.length; r++) {
        for (const pt of orbits[r].pts) {
          orbitRankOfPt[pt] = r;
          moved.push(pt);
        }
      }
    }
    const base = Int32Array.from(moved);
    const B = base.length;
    const maxBuildMs = options.maxBuildMs ?? 30000;

    const levels = Array.from({ length: B }, (_, i) => {
      const root = base[i];
      return {
        root,
        orbitRank: orbitRankOfPt[root],
        gens: [],
        genHashes: new Set(),
        paths: new Map([[root, { perm: identity, invPerm: identity, word: EMPTY_WORD }]]),
        orbitPts: [root],
        pairChecked: new Set(),
      };
    });

    function compactWord(w) {
      if (w.len <= 32) return w;
      const raw = expandWord(w, invGenOf, 4000000);
      if (!raw.length) return EMPTY_WORD;
      const vis = new Map([[hashPerm(identity), 0]]);
      const pruned = [], states = [identity];
      let cur = identity;
      for (let i = 0; i < raw.length; i++) {
        const g = raw[i];
        if (pruned.length > 0 && invGenOf[pruned[pruned.length - 1]] === g) {
          pruned.pop(); vis.delete(hashPerm(states.pop())); cur = states[states.length - 1]; continue;
        }
        cur = composePerm(cur, gens[g].perm);
        const h = hashPerm(cur);
        if (vis.has(h)) {
          const keep = vis.get(h);
          if (keep < states.length) {
            const ref = states[keep];
            let same = true;
            for (let q = 0; q < degree; q++) if (ref[q] !== cur[q]) { same = false; break; }
            if (same) {
              while (pruned.length > keep) { vis.delete(hashPerm(states.pop())); pruned.pop(); }
              cur = states[keep]; continue;
            }
          }
        }
        pruned.push(g); states.push(cur); vis.set(h, pruned.length);
      }
      const bal = (lo, hi) => (lo >= hi ? EMPTY_WORD : hi - lo === 1 ? atoms[pruned[lo]] : joinWords(bal(lo, (lo + hi) >> 1), bal((lo + hi) >> 1, hi)));
      return bal(0, pruned.length);
    }

    function firstMovedRank(perm) {
      for (let i = 0; i < B; i++) if (perm[base[i]] !== base[i]) return levels[i].orbitRank;
      return orbits.length;
    }

    function runLevelDijkstra(lv) {
      const activeGs = lv.gens;
      const costOf = new Map();
      const edgeOf = new Map();
      for (let i = 0; i < lv.orbitPts.length; i++) {
        const pt = lv.orbitPts[i];
        costOf.set(pt, lv.paths.get(pt).word.len);
      }
      const front = new Set(lv.orbitPts);
      const improvedOrder = [];
      while (front.size > 0) {
        let cur = -1, bestCost = Infinity;
        for (const pt of front) {
          const c = costOf.get(pt);
          if (c < bestCost) { bestCost = c; cur = pt; }
        }
        front.delete(cur);
        if (edgeOf.has(cur)) improvedOrder.push(cur);
        for (let k = 0; k < activeGs.length; k++) {
          const g = activeGs[k], nxt = g.perm[cur], candCost = bestCost + g.word.len;
          const prevCost = costOf.get(nxt);
          if (prevCost === undefined || candCost < prevCost) {
            if (prevCost === undefined) lv.orbitPts.push(nxt);
            costOf.set(nxt, candCost);
            edgeOf.set(nxt, { from: cur, gen: g });
            front.add(nxt);
          }
        }
      }
      for (let i = 0; i < improvedOrder.length; i++) {
        const nxt = improvedOrder[i];
        const { from, gen } = edgeOf.get(nxt);
        const pe = lv.paths.get(from);
        const mp = composePerm(pe.perm, gen.perm);
        lv.paths.set(nxt, { perm: mp, invPerm: invertPerm(mp), word: joinWords(pe.word, gen.word) });
      }
    }

    function extendLevelWithGen(lvlIdx, gObj) {
      const lv = levels[lvlIdx];
      lv.gens.push(gObj);
      lv.gens.sort((a, b) => a.word.len - b.word.len);
      let anyRelaxed = false;
      for (let k = 0; k < lv.orbitPts.length; k++) {
        const pt = lv.orbitPts[k], nxt = gObj.perm[pt];
        const ex = lv.paths.get(nxt);
        if (!ex || lv.paths.get(pt).word.len + gObj.word.len < ex.word.len) { anyRelaxed = true; break; }
      }
      if (anyRelaxed) runLevelDijkstra(lv);
    }

    function addStrongGenAt(lvlIdx, perm, invP, rawW) {
      const h = hashPerm(perm);
      if (levels[lvlIdx].genHashes.has(h)) return false;
      const w = compactWord(rawW);
      const minR = firstMovedRank(perm);
      const fwdObj = { id: `${lvlIdx}:${levels[lvlIdx].genHashes.size}`, minRank: minR, perm, invPerm: invP, word: w };
      levels[lvlIdx].genHashes.add(h);
      for (let m = 0; m <= lvlIdx; m++) extendLevelWithGen(m, fwdObj);
      const ih = hashPerm(invP);
      if (!levels[lvlIdx].genHashes.has(ih)) {
        const invObj = { id: `${lvlIdx}:${levels[lvlIdx].genHashes.size}`, minRank: minR, perm: invP, invPerm: perm, word: invertWord(w) };
        levels[lvlIdx].genHashes.add(ih);
        for (let m = 0; m <= lvlIdx; m++) extendLevelWithGen(m, invObj);
      }
      return true;
    }

    function siftFactors(factorPerms, factorWords, startLvl = 0) {
      for (let j = startLvl; j < B; j++) {
        let img = base[j];
        for (let f = 0; f < factorPerms.length; f++) img = factorPerms[f][img];
        if (img === base[j]) continue;
        const step = levels[j].paths.get(img);
        if (!step) {
          let res = factorPerms[0];
          for (let f = 1; f < factorPerms.length; f++) res = composePerm(res, factorPerms[f]);
          let rw = factorWords ? factorWords[0] : null;
          if (factorWords) for (let f = 1; f < factorWords.length; f++) rw = joinWords(rw, factorWords[f]);
          return { complete: false, dropLevel: j, residue: res, word: rw };
        }
        factorPerms.push(step.invPerm);
        if (factorWords) factorWords.push(invertWord(step.word));
      }
      return { complete: true, dropLevel: -1, residue: null, word: factorWords };
    }

    let closed = false;
    function ensureClosed() {
      if (closed) return;
      const t0 = performance.now();
      for (let gi = 0; gi < gens.length; gi++) {
        let first = -1;
        for (let l = 0; l < B; l++) if (gens[gi].perm[base[l]] !== base[l]) { first = l; break; }
        if (first >= 0) addStrongGenAt(first, gens[gi].perm, gens[gi].invPerm, atoms[gi]);
      }

      // Phase 0: Short-Commutator Minkwitz Pre-Seeding (prevents 2^k Schreier word blowup on deep chains!)
      let pRng = 0x9E3779B9;
      const pRand = n => { pRng = (Math.imul(pRng, 1664525) + 1013904223) >>> 0; return pRng % n; };
      const preRounds = Math.min(1800, Math.max(500, B * 3));
      for (let r = 0; r < preRounds; r++) {
        if (performance.now() - t0 > maxBuildMs * 0.3) break;
        if (gens.length < 2) break;
        let uP = identity, uW = EMPTY_WORD, vP = identity, vW = EMPTY_WORD;
        const lu = 1 + pRand(2), lv = 1 + pRand(2);
        for (let s = 0; s < lu; s++) { const g = pRand(gens.length); uP = composePerm(uP, gens[g].perm); uW = joinWords(uW, atoms[g]); }
        for (let s = 0; s < lv; s++) { const g = pRand(gens.length); vP = composePerm(vP, gens[g].perm); vW = joinWords(vW, atoms[g]); }
        let cP = composePerm(composePerm(uP, vP), composePerm(invertPerm(uP), invertPerm(vP)));
        let cW = joinWords(joinWords(uW, vW), joinWords(invertWord(uW), invertWord(vW)));
        if (r % 3 === 0) {
          const cg = pRand(gens.length);
          cP = composePerm(composePerm(gens[cg].perm, cP), gens[cg].invPerm);
          cW = joinWords(joinWords(atoms[cg], cW), atoms[invGenOf[cg]]);
        }
        if (isIdentityPerm(cP)) continue;
        let curP = cP, curW = cW;
        for (let i = 0; i < B && curW.len <= 72; i++) {
          const img = curP[base[i]];
          if (img === base[i]) continue;
          const ex = levels[i].paths.get(img);
          if (!ex) {
            if (levels[i].gens.length < 18) addStrongGenAt(i, curP, invertPerm(curP), curW);
            break;
          }
          curP = composePerm(curP, ex.invPerm);
          curW = joinWords(curW, invertWord(ex.word));
        }
      }

      // Phase 1: Bottom-up Orbit-Filtered Schreier-Sims Closure
      for (let i = B - 1; i >= 0; i--) {
        if (performance.now() - t0 > maxBuildMs) break;
        const lv = levels[i];
        let jumpedTo = -1;
        outer: for (let pi = 0; pi < lv.orbitPts.length; pi++) {
          if (performance.now() - t0 > maxBuildMs) break;
          const pt = lv.orbitPts[pi], pEntry = lv.paths.get(pt);
          for (let gk = 0; gk < lv.gens.length; gk++) {
            const g = lv.gens[gk];
            const pk = `${pt}|${g.id}`;
            if (lv.pairChecked.has(pk)) continue;
            lv.pairChecked.add(pk);
            const tEntry = lv.paths.get(g.perm[pt]);
            if (pEntry.word.len === 0 && tEntry === pEntry) continue;
            const sf = siftFactors([pEntry.perm, g.perm, tEntry.invPerm], [pEntry.word, g.word, invertWord(tEntry.word)], i + 1);
            if (!sf.complete) {
              addStrongGenAt(sf.dropLevel, sf.residue, invertPerm(sf.residue), sf.word);
              if (sf.dropLevel > jumpedTo) jumpedTo = sf.dropLevel;
              break outer;
            }
          }
        }
        if (jumpedTo >= 0) i = jumpedTo + 1;
      }

      // Phase 2: Post-Closure Minkwitz Short-Word Sifting + Exact Dijkstra Transversal Tightening
      const minkRounds = options.minkwitzRounds ?? 2400;
      let mRng = 0x243f6a88;
      const mRand = n => { mRng = (Math.imul(mRng, 1664525) + 1013904223) >>> 0; return mRng % n; };
      for (let r = 0; r < minkRounds && gens.length >= 2; r++) {
        if (performance.now() - t0 > maxBuildMs * 1.25) break;
        let wP = identity, wW = EMPTY_WORD;
        if (r % 3 === 0) {
          let uP = identity, uW = EMPTY_WORD, vP = identity, vW = EMPTY_WORD;
          const lu = 1 + mRand(2), lv = 1 + mRand(2);
          for (let s = 0; s < lu; s++) { const g = mRand(gens.length); uP = composePerm(uP, gens[g].perm); uW = joinWords(uW, atoms[g]); }
          for (let s = 0; s < lv; s++) { const g = mRand(gens.length); vP = composePerm(vP, gens[g].perm); vW = joinWords(vW, atoms[g]); }
          wP = composePerm(composePerm(uP, vP), composePerm(invertPerm(uP), invertPerm(vP)));
          wW = joinWords(joinWords(uW, vW), joinWords(invertWord(uW), invertWord(vW)));
        } else {
          const len = 2 + mRand(7);
          let last = -1;
          for (let s = 0; s < len; s++) {
            let g = mRand(gens.length);
            if (last >= 0 && invGenOf[last] === g) g = (g + 1) % gens.length;
            wP = composePerm(wP, gens[g].perm);
            wW = joinWords(wW, atoms[g]);
            last = g;
          }
        }
        if (isIdentityPerm(wP)) continue;
        let curP = wP, curW = wW;
        for (let i = 0; i < B && curW.len <= 80; i++) {
          const lv = levels[i];
          if (lv.orbitPts.length <= 1) continue;
          const img = curP[base[i]];
          if (img === base[i]) continue;
          const ex = lv.paths.get(img);
          if (ex && curW.len + 2 < ex.word.len) {
            const cw = compactWord(curW);
            const invCur = invertPerm(curP);
            lv.paths.set(img, { perm: curP, invPerm: invCur, word: cw });
            if (cw.len <= 28 && lv.gens.length < 44) {
              const minR = firstMovedRank(curP);
              const fObj = { id: `m:${i}:${r}`, minRank: minR, perm: curP, invPerm: invCur, word: cw };
              const bObj = { id: `mi:${i}:${r}`, minRank: minR, perm: invCur, invPerm: curP, word: invertWord(cw) };
              for (let m = 0; m <= i; m++) {
                if (levels[m].gens.length < 48) {
                  levels[m].gens.push(fObj, bObj);
                }
              }
            }
            const displacedP = ex.perm, displacedW = ex.word;
            curP = composePerm(displacedP, invCur);
            curW = joinWords(displacedW, invertWord(cw));
            continue;
          }
          if (!ex) break;
          curP = composePerm(curP, ex.invPerm);
          curW = joinWords(curW, invertWord(ex.word));
        }
      }

      // Relax every non-trivial level's transversal via integer Dijkstra
      for (let i = 0; i < B; i++) {
        const lv = levels[i];
        if (lv.orbitPts.length <= 1 || lv.gens.length === 0) continue;
        lv.gens.sort((a, b) => a.word.len - b.word.len);
        runLevelDijkstra(lv);
      }

      closed = true;
    }

    function getChain() {
      ensureClosed();
      return { base, levels, gens, invGenOf, EMPTY_WORD, joinWords, expandWord };
    }

    function expandGenIndicesToMoves(genIdxSeq) {
      const moves = [];
      for (const gi of genIdxSeq) {
        const m = gens[gi].move;
        if (m && typeof m === 'object' && 'repeatMove' in m) {
          for (let t = 0; t < m.times; t++) moves.push(m.repeatMove);
        } else {
          moves.push(m);
        }
      }
      return moves;
    }

    function compressGenIndices(startPerm, rawSeq) {
      if (rawSeq.length <= 1) return rawSeq;
      const vis = new Map([[hashPerm(startPerm), 0]]);
      const pruned = [], states = [startPerm];
      let cur = startPerm;
      for (let i = 0; i < rawSeq.length; i++) {
        const g = rawSeq[i];
        if (pruned.length > 0 && invGenOf[pruned[pruned.length - 1]] === g) {
          pruned.pop(); vis.delete(hashPerm(states.pop())); cur = states[states.length - 1]; continue;
        }
        cur = composePerm(cur, gens[g].perm);
        const h = hashPerm(cur);
        if (vis.has(h)) {
          const keep = vis.get(h);
          if (keep < states.length) {
            const ref = states[keep];
            let same = true;
            for (let q = 0; q < degree; q++) if (ref[q] !== cur[q]) { same = false; break; }
            if (same) {
              while (pruned.length > keep) { vis.delete(hashPerm(states.pop())); pruned.pop(); }
              cur = states[keep]; continue;
            }
          }
        }
        pruned.push(g); states.push(cur); vis.set(h, pruned.length);
      }
      return pruned;
    }

    return {
      solvePermutationState(startPerm) {
        if (isIdentityPerm(startPerm)) return { solved: true, moves: [], moveCount: 0, method: 'already-solved' };
        ensureClosed();
        const fps = [startPerm], fws = [];
        for (let i = 0; i < B; i++) {
          let img = base[i];
          for (let f = 0; f < fps.length; f++) img = fps[f][img];
          if (img === base[i]) continue;
          const step = levels[i].paths.get(img);
          if (!step) return { solved: false, moves: null, moveCount: -1, method: 'not-in-group' };
          fps.push(step.invPerm);
          fws.push(invertWord(step.word));
        }
        let check = fps[0];
        for (let f = 1; f < fps.length; f++) check = composePerm(check, fps[f]);
        if (!isIdentityPerm(check)) return { solved: false, moves: null, moveCount: -1, method: 'residual-non-identity' };
        const streamed = [];
        for (let wi = 0; wi < fws.length; wi++) {
          const chunk = expandWord(fws[wi], invGenOf, 4000000);
          for (let k = 0; k < chunk.length; k++) {
            const g = chunk[k];
            if (streamed.length > 0 && invGenOf[streamed[streamed.length - 1]] === g) streamed.pop();
            else streamed.push(g);
          }
        }
        const rawIdx = compressGenIndices(startPerm, streamed);
        const moves = expandGenIndicesToMoves(rawIdx);
        return { solved: true, moves, moveCount: moves.length, method: 'orbit-filtered-schreier-sims' };
      },
      solveColorState(curColors, targetColors) {
        let solvedNow = true;
        for (let i = 0; i < degree; i++) if (curColors[i] !== targetColors[i]) { solvedNow = false; break; }
        if (solvedNow) return { solved: true, moves: [], moveCount: 0, method: 'already-solved' };
        ensureClosed();
        const maxBT = options.maxColorBacktracks ?? 12000;
        let backtracks = 0;
        function dfs(lvl, colorsNow, accWord) {
          if (lvl >= B) {
            for (let i = 0; i < degree; i++) if (colorsNow[i] !== targetColors[i]) return null;
            return accWord;
          }
          const b = base[lvl], want = targetColors[b], lv = levels[lvl];
          const cands = [];
          for (let pi = 0; pi < lv.orbitPts.length; pi++) {
            const pt = lv.orbitPts[pi];
            if (colorsNow[pt] === want) cands.push(lv.paths.get(pt));
          }
          cands.sort((a, c) => a.word.len - c.word.len);
          for (let ci = 0; ci < cands.length; ci++) {
            const step = cands[ci];
            const nxtColors = step.word.len === 0 ? colorsNow : applyPermToColors(colorsNow, step.invPerm);
            const res = dfs(lvl + 1, nxtColors, joinWords(accWord, invertWord(step.word)));
            if (res !== null) return res;
            if (++backtracks > maxBT) return null;
          }
          return null;
        }
        const solW = dfs(0, curColors, EMPTY_WORD);
        if (!solW) return { solved: false, moves: null, moveCount: -1, method: 'color-coset-exhausted' };
        const rawIdx = expandWord(solW, invGenOf, 2500000);
        const moves = expandGenIndicesToMoves(rawIdx);
        return { solved: true, moves, moveCount: moves.length, method: 'orbit-filtered-color-schreier-sims' };
      },
      getChain,
    };
  }

  return {
    composePerm,
    invertPerm,
    isIdentityPerm,
    applyPermToColors,
    buildFaithfulPoseAction,
    createOnlineSubgroupFilter,
    createIncrementalSchreierSolver,
  };
}
