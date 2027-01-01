// V5 Compact-Word DAG Schreier-Sims, 3-Style Disjoint-Bridge Commutator & Setup-Conjugate Engine
// Combines 2-to-1 generator contraction, pure-cycle conjugacy seeding, deep-level tightening, and Beam-4 transversals.

export const EMPTY_WORD = Object.freeze({ len: 0, atom: -1, left: null, right: null, inv: null });

export function invertWord(w) {
  if (!w || w.len === 0) return EMPTY_WORD;
  if (w.inv) return w.inv;
  const res = { len: w.len, atom: -1, left: invertWord(w.right), right: invertWord(w.left), inv: w };
  w.inv = res;
  return res;
}

export function joinWords(a, b, invGenOf = null) {
  if (!a || a.len === 0) return b || EMPTY_WORD;
  if (!b || b.len === 0) return a;
  if (invGenOf && a.atom >= 0 && b.atom >= 0 && invGenOf[a.atom] === b.atom) return EMPTY_WORD;
  return { len: a.len + b.len, atom: -1, left: a, right: b, inv: null };
}

export function expandWord(w, invGenOf, maxLen = 1_500_000) {
  if (!w || w.len === 0) return [];
  const out = [];
  const stack = [w];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || cur.len === 0) continue;
    if (cur.atom >= 0) {
      const g = cur.atom;
      if (out.length > 0 && invGenOf && invGenOf[out[out.length - 1]] === g) out.pop();
      else {
        out.push(g);
        if (out.length > maxLen) throw new Error('Expanded word exceeded maxLen (' + maxLen + ').');
      }
    } else {
      stack.push(cur.right);
      stack.push(cur.left);
    }
  }
  return out;
}

export function composePerm(a, b) {
  const n = a.length;
  const out = new Uint16Array(n);
  for (let i = 0; i < n; i++) out[i] = b[a[i]];
  return out;
}

export function invertPerm(a) {
  const n = a.length;
  const out = new Uint16Array(n);
  for (let i = 0; i < n; i++) out[a[i]] = i;
  return out;
}

export function isIdentityPerm(a) {
  for (let i = 0; i < a.length; i++) if (a[i] !== i) return false;
  return true;
}

function makeZobrist(nSlots) {
  const table = new BigUint64Array(nSlots * nSlots);
  let seed = 0x9e3779b97f4a7c15n ^ BigInt(nSlots * 257);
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
    for (let i = 0; i < nSlots; i++) h ^= table[i * nSlots + arr[i]];
    return h;
  };
}

export function createOnlineSubgroupFilter(degree) {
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
      const pt = q[qi];
      const ent = lv.paths.get(pt);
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
      let budget = 20;
      for (let l = s0.level; l >= 0 && budget > 0; l--) {
        const lv = levels[l];
        for (let pi = 0; pi < lv.orbitPts.length && budget > 0; pi++) {
          const pt = lv.orbitPts[pi];
          const pe = lv.paths.get(pt);
          for (let gi = 0; gi < lv.gens.length && budget > 0; gi++) {
            const g = lv.gens[gi];
            const te = lv.paths.get(g.perm[pt]);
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

const MAX_STABILIZER_TABLE_CACHE = 8;
const stabilizerTableCache = new Map();
let stabilizerCacheHits = 0;
let stabilizerCacheMisses = 0;

export function getStabilizerTableCacheStats() {
  return {
    hits: stabilizerCacheHits,
    misses: stabilizerCacheMisses,
    size: stabilizerTableCache.size,
    maxEntries: MAX_STABILIZER_TABLE_CACHE,
  };
}

export function clearStabilizerTableCache() {
  stabilizerTableCache.clear();
}

function buildStabilizerCacheKey(rawGenerators, options) {
  const degree = rawGenerators[0].perm.length;
  const basePart = Array.isArray(options.base) ? options.base.join(',') : '';
  const flags = degree + '|' + (options.lightweightFallback ? 1 : 0) + '|' + (options.allowCommutingMerge ? 1 : 0) + '|' + (options.tightenBudgetMs ?? 750) + '|' + basePart;
  const genParts = new Array(rawGenerators.length);
  for (let i = 0; i < rawGenerators.length; i++) {
    const rg = rawGenerators[i];
    const mv = rg.move;
    const imv = rg.invMove;
    if (!mv || typeof mv !== 'object' || !('idx' in mv) || Object.keys(mv).length > 2) return null;
    genParts[i] = (rg.weight ?? 1) + ':' + mv.idx + ':' + (mv.dir ?? 1) + ':' + (imv?.idx ?? -1) + ':' + (imv?.dir ?? -1) + ':' + String.fromCharCode(...rg.perm);
  }
  return flags + '||' + genParts.join(';');
}

export function createFastLane2SchreierSolver(rawGenerators, options = {}) {
  const cacheKey = buildStabilizerCacheKey(rawGenerators, options);
  if (cacheKey !== null && stabilizerTableCache.has(cacheKey)) {
    const cachedChain = stabilizerTableCache.get(cacheKey);
    stabilizerTableCache.delete(cacheKey);
    stabilizerTableCache.set(cacheKey, cachedChain);
    stabilizerCacheHits++;
    return { getChain: () => cachedChain, cacheHit: true };
  }
  const degree = rawGenerators[0].perm.length;
  const identity = Uint16Array.from({ length: degree }, (_, i) => i);
  const hashPerm = makeZobrist(degree);

  const gens = [];
  const permMap = new Map();
  const pKey = p => String.fromCharCode(...p);
  for (const rg of rawGenerators) {
    const p = Uint16Array.from(rg.perm);
    if (isIdentityPerm(p)) continue;
    const k = pKey(p);
    const wCost = rg.weight ?? 1;
    if (!permMap.has(k)) {
      permMap.set(k, gens.length);
      gens.push({ perm: p, invPerm: invertPerm(p), move: rg.move, invMove: rg.invMove ?? null, invIdx: -1, weight: wCost });
    } else {
      const ex = gens[permMap.get(k)];
      if (wCost < ex.weight) { ex.move = rg.move; ex.invMove = rg.invMove ?? null; ex.weight = wCost; }
    }
  }
  const initCnt = gens.length;
  for (let i = 0; i < initCnt; i++) {
    const g = gens[i];
    const ik = pKey(g.invPerm);
    if (permMap.has(ik)) g.invIdx = permMap.get(ik);
    else if (g.invMove !== null) {
      const idx = gens.length;
      permMap.set(ik, idx);
      gens.push({ perm: g.invPerm, invPerm: g.perm, move: g.invMove, invMove: g.move, invIdx: i, weight: g.weight });
      g.invIdx = idx;
    } else g.invIdx = i;
  }
  const G = gens.length;
  const invGenOf = Int32Array.from(gens, g => g.invIdx);
  const genWeights = Uint16Array.from(gens, g => g.weight);

  const pairMerge = new Int32Array(G * G).fill(-1);
  for (let a = 0; a < G; a++) {
    pairMerge[a * G + invGenOf[a]] = -2;
    for (let b = 0; b < G; b++) {
      if (b === invGenOf[a]) continue;
      const prod = composePerm(gens[a].perm, gens[b].perm);
      if (isIdentityPerm(prod)) { pairMerge[a * G + b] = -2; continue; }
      const c = permMap.get(pKey(prod));
      if (c !== undefined && genWeights[c] < genWeights[a] + genWeights[b]) pairMerge[a * G + b] = c;
    }
  }
  const commutes = (options.allowCommutingMerge && G <= 1728) ? new Uint8Array(G * G) : null;
  if (commutes) {
    for (let a = 0; a < G; a++) {
      const pa = gens[a].perm;
      for (let b = a + 1; b < G; b++) {
        const pb = gens[b].perm;
        let eq = true;
        for (let i = 0; i < degree; i++) {
          if (pb[pa[i]] !== pa[pb[i]]) { eq = false; break; }
        }
        if (eq) { commutes[a * G + b] = 1; commutes[b * G + a] = 1; }
      }
    }
  }

  function makeAtom(fwdIdx, invIdx) {
    const f = { len: genWeights[fwdIdx], atom: fwdIdx, left: null, right: null, inv: null };
    const b = invIdx === fwdIdx ? f : { len: genWeights[invIdx], atom: invIdx, left: null, right: null, inv: f };
    f.inv = b;
    return f;
  }
  const atoms = gens.map((_, i) => makeAtom(i, invGenOf[i]));
  for (let i = 0; i < G; i++) atoms[i].inv = atoms[invGenOf[i]];

  function jWords(a, b) {
    if (!a || a.len === 0) return b || EMPTY_WORD;
    if (!b || b.len === 0) return a;
    if (a.atom >= 0 && b.atom >= 0) {
      const pm = pairMerge[a.atom * G + b.atom];
      if (pm === -2) return EMPTY_WORD;
      if (pm >= 0) return atoms[pm];
    }
    return { len: a.len + b.len, atom: -1, left: a, right: b, inv: null };
  }

  function expWord(w, maxLen = 60_000) {
    if (!w || w.len === 0) return [];
    const out = [];
    const stack = [w];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!cur || cur.len === 0) continue;
      if (cur.atom >= 0) {
        let g = cur.atom;
        while (out.length > 0) {
          const pm = pairMerge[out[out.length - 1] * G + g];
          if (pm === -2) { out.pop(); g = -1; break; }
          if (pm >= 0) { out.pop(); g = pm; continue; }
          break;
        }
        if (g >= 0) {
          out.push(g);
          if (out.length > maxLen) throw new Error('Expanded word exceeded maxLen (' + maxLen + ').');
        }
      } else { stack.push(cur.right); stack.push(cur.left); }
    }
    return out;
  }

  function reduceGenSequence(raw) {
    if (raw.length <= 1 || raw.length > 25_000) return raw;
    const vis = new Map([[hashPerm(identity), 0]]);
    const pruned = [], states = [identity];
    let cur = identity;
    function pushGen(g0) {
      let g = g0;
      while (pruned.length > 0) {
        const last = pruned[pruned.length - 1];
        const pm = pairMerge[last * G + g];
        if (pm === -2) { pruned.pop(); vis.delete(hashPerm(states.pop())); cur = states[states.length - 1]; return; }
        if (pm >= 0) { pruned.pop(); vis.delete(hashPerm(states.pop())); cur = states[states.length - 1]; g = pm; continue; }
        if (commutes && pruned.length >= 2 && commutes[last * G + g]) {
          const minIdx = Math.max(0, pruned.length - 16);
          let hitIdx = -1;
          for (let s = pruned.length - 2; s >= minIdx; s--) {
            if (pairMerge[pruned[s] * G + g] !== -1) { hitIdx = s; break; }
            if (!commutes[pruned[s] * G + g]) break;
          }
          if (hitIdx >= 0) {
            const pm2 = pairMerge[pruned[hitIdx] * G + g];
            const tail = [];
            while (pruned.length > hitIdx + 1) {
              tail.push(pruned.pop());
              vis.delete(hashPerm(states.pop()));
            }
            pruned.pop();
            vis.delete(hashPerm(states.pop()));
            cur = states[states.length - 1];
            if (pm2 >= 0) pushGen(pm2);
            for (let ti = tail.length - 1; ti >= 0; ti--) pushGen(tail[ti]);
            return;
          }
        }
        break;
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
            cur = states[keep];
            return;
          }
        }
      }
      pruned.push(g); states.push(cur); vis.set(h, pruned.length);
    }
    for (let i = 0; i < raw.length; i++) pushGen(raw[i]);
    return pruned;
  }

  function compactShortWord(w) {
    if (w.len <= 1 || w.len > 25_000) return w;
    const raw = expWord(w, 30_000);
    if (!raw.length) return EMPTY_WORD;
    const pruned = reduceGenSequence(raw);
    const bal = (lo, hi) => (lo >= hi ? EMPTY_WORD : hi - lo === 1 ? atoms[pruned[lo]] : jWords(bal(lo, (lo + hi) >> 1), bal((lo + hi) >> 1, hi)));
    return bal(0, pruned.length);
  }

  const orbitOfPt = new Int32Array(degree).fill(-1);
  const orbits = [];
  for (let s = 0; s < degree; s++) {
    if (orbitOfPt[s] >= 0 || !gens.some(g => g.perm[s] !== s)) continue;
    const oid = orbits.length, q = [s];
    orbitOfPt[s] = oid;
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      for (let gi = 0; gi < G; gi++) {
        const v = gens[gi].perm[u];
        if (orbitOfPt[v] < 0) { orbitOfPt[v] = oid; q.push(v); }
      }
    }
    orbits.push({ id: oid, pts: q });
  }
  const orbitOrder = orbits.slice().sort((a, b) => a.pts.length - b.pts.length);
  const moved = [], inB = new Uint8Array(degree);
  if (Array.isArray(options.base) && options.base.length > 0) {
    if (options.lightweightFallback) {
      const baseSet = new Set(options.base);
      for (const orb of orbitOrder) {
        for (const pt of orb.pts) if (baseSet.has(pt) && !inB[pt]) { inB[pt] = 1; moved.push(pt); }
      }
    } else {
      // Preserve caller's spatial S2L axis-peeling order within each orbit size tier!
      const byOrbit = Array.from({ length: orbits.length }, () => []);
      for (const pt of options.base) {
        const oid = orbitOfPt[pt];
        if (oid >= 0) byOrbit[oid].push(pt);
      }
      for (const orb of orbitOrder) {
        for (const pt of byOrbit[orb.id]) if (!inB[pt]) { inB[pt] = 1; moved.push(pt); }
      }
    }
  }
  for (const orb of orbitOrder) {
    for (const pt of orb.pts) if (!inB[pt]) { inB[pt] = 1; moved.push(pt); }
  }
  const base = Int32Array.from(moved);
  const B = base.length;
  const maxBuildMs = options.maxBuildMs ?? 4500;

  const levels = Array.from({ length: B }, (_, i) => ({
    root: base[i],
    gens: [],
    genHashes: new Set(),
    paths: new Map([[base[i], { perm: identity, invPerm: identity, word: EMPTY_WORD }]]),
    orbitPts: [base[i]],
    pairChecked: new Set(),
  }));

  function firstMovedBaseLvl(perm) {
    for (let i = 0; i < B; i++) if (perm[base[i]] !== base[i]) return i;
    return -1;
  }

  function countMovedPts(perm) {
    let c = 0;
    for (let i = 0; i < degree; i++) if (perm[i] !== i) c++;
    return c;
  }

  function runLevelDijkstra(lv) {
    const activeGs = lv.gens;
    if (!activeGs.length) return;
    const costOf = new Map(), edgeOf = new Map();
    for (let i = 0; i < lv.orbitPts.length; i++) {
      const pt = lv.orbitPts[i];
      costOf.set(pt, lv.paths.get(pt).word.len);
    }
    const front = new Set(lv.orbitPts), improvedOrder = [];
    while (front.size > 0) {
      let cur = -1, bestCost = Infinity;
      for (const pt of front) { const c = costOf.get(pt); if (c < bestCost) { bestCost = c; cur = pt; } }
      front.delete(cur);
      if (edgeOf.has(cur)) improvedOrder.push(cur);
      for (let k = 0; k < activeGs.length; k++) {
        const g = activeGs[k];
        const nxt = g.perm[cur], candCost = bestCost + g.word.len;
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
      lv.paths.set(nxt, { perm: mp, invPerm: invertPerm(mp), word: jWords(pe.word, gen.word) });
    }
  }

  function extendLevelWithGen(lvlIdx, gObj, deferDijkstra = false) {
    const lv = levels[lvlIdx];
    lv.gens.push(gObj);
    if (deferDijkstra) return;
    lv.gens.sort((a, b) => a.word.len - b.word.len);
    let anyRelaxed = false;
    for (let k = 0; k < lv.orbitPts.length; k++) {
      const pt = lv.orbitPts[k], nxt = gObj.perm[pt], ex = lv.paths.get(nxt);
      if (!ex || lv.paths.get(pt).word.len + gObj.word.len < ex.word.len) { anyRelaxed = true; break; }
    }
    if (anyRelaxed) runLevelDijkstra(lv);
  }

  function addStrongGenAt(lvlIdx, perm, invP, rawW, fromLvl = 0, deferDijkstra = false) {
    const h = hashPerm(perm);
    if (levels[lvlIdx].genHashes.has(h)) return false;
    const w = compactShortWord(rawW);
    if (w.len > 120_000) throw new Error('Stabilizer word exceeded 120K safety bound.');
    const startM = w.len <= 64 ? 0 : Math.max(0, Math.min(fromLvl, lvlIdx));
    const fwdObj = { id: lvlIdx + ':' + levels[lvlIdx].genHashes.size, perm, invPerm: invP, word: w };
    levels[lvlIdx].genHashes.add(h);
    for (let m = startM; m <= lvlIdx; m++) extendLevelWithGen(m, fwdObj, deferDijkstra);
    const ih = hashPerm(invP);
    if (!levels[lvlIdx].genHashes.has(ih)) {
      const invObj = { id: lvlIdx + ':' + levels[lvlIdx].genHashes.size, perm: invP, invPerm: perm, word: invertWord(w) };
      levels[lvlIdx].genHashes.add(ih);
      for (let m = startM; m <= lvlIdx; m++) extendLevelWithGen(m, invObj, deferDijkstra);
    }
    return true;
  }

  function siftAndSeedShort(cP, cW, maxGenCap = 24) {
    if (isIdentityPerm(cP)) return;
    let curP = cP, curW = cW;
    for (let i = 0; i < B && curW.len <= 96; i++) {
      if (levels[i].orbitPts.length <= 1 && levels[i].gens.length === 0 && curP[base[i]] === base[i]) continue;
      const img = curP[base[i]];
      if (img === base[i]) continue;
      const ex = levels[i].paths.get(img);
      if (!ex) {
        if (levels[i].gens.length < maxGenCap) addStrongGenAt(i, curP, invertPerm(curP), curW, 0, false);
        break;
      }
      curP = composePerm(curP, ex.invPerm);
      curW = jWords(curW, invertWord(ex.word));
    }
  }

  const cpuNowMs = () => (typeof process !== 'undefined' && typeof process?.cpuUsage === 'function' ? (() => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; })() : performance.now());
  const t0 = performance.now();
  const cpu0 = cpuNowMs();
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
  let lastProgAt = t0;
  const maybeProgress = (stage, detail) => {
    if (!onProgress) return;
    const now = performance.now();
    if (now - lastProgAt >= 180) {
      lastProgAt = now;
      onProgress({ stage, elapsedMs: +(now - t0).toFixed(1), detail });
    }
  };
  for (let gi = 0; gi < G; gi++) {
    const first = firstMovedBaseLvl(gens[gi].perm);
    if (first >= 0) addStrongGenAt(first, gens[gi].perm, gens[gi].invPerm, atoms[gi], 0, false);
  }

  const movedByGen = gens.map(g => {
    const pts = [];
    for (let q = 0; q < degree; q++) if (g.perm[q] !== q) pts.push(q);
    return pts;
  });
  const overlaps = new Uint8Array(G * G);
  for (let a = 0; a < G; a++) {
    const inA = new Uint8Array(degree);
    for (const q of movedByGen[a]) inA[q] = 1;
    for (let b = a + 1; b < G; b++) {
      for (const q of movedByGen[b]) {
        if (inA[q]) { overlaps[a * G + b] = 1; overlaps[b * G + a] = 1; break; }
      }
    }
  }

  const macroPool = [];
  const seenMacroHash = new Set();
  function registerLowSupportMacro(perm, rawW) {
    const h = hashPerm(perm);
    if (seenMacroHash.has(h)) return;
    const movedCnt = countMovedPts(perm);
    if (movedCnt === 0 || movedCnt > 24) return;
    const w = compactShortWord(rawW);
    if (w.len === 0 || w.len > 28) return;
    const invP = invertPerm(perm);
    seenMacroHash.add(h); seenMacroHash.add(hashPerm(invP));
    macroPool.push({ perm, invP, w, movedCnt });
    const fLvl = firstMovedBaseLvl(perm);
    if (fLvl >= 0 && levels[fLvl].gens.length < 64) addStrongGenAt(fLvl, perm, invP, w, 0, true);
  }

  const lightweight = Boolean(options.lightweightFallback);
  const nonCommPairs = [];
  for (let a = 0; a < G; a++) {
    for (let b = a + 1; b < G; b++) {
      if (!overlaps[a * G + b] || invGenOf[a] === b) continue;
      const cP = composePerm(composePerm(gens[a].perm, gens[b].perm), composePerm(gens[a].invPerm, gens[b].invPerm));
      if (isIdentityPerm(cP)) continue;
      const cW = compactShortWord(jWords(jWords(atoms[a], atoms[b]), jWords(atoms[invGenOf[a]], atoms[invGenOf[b]])));
      nonCommPairs.push({ a, b, cP, cW });
      if (!lightweight) {
        let curP = cP, curW = cW;
        for (let k = 1; k <= 6; k++) {
          if (isIdentityPerm(curP)) break;
          registerLowSupportMacro(curP, curW);
          if (k < 6) { curP = composePerm(curP, cP); curW = jWords(curW, cW); }
        }
      }
    }
  }

  // Deduplicated 3-Style Disjoint-Bridge Commutators: [a * b * a^-1, c] with b ∩ c = ∅
  for (let a = 0; !lightweight && a < G && performance.now() - t0 < 480; a++) {
    maybeProgress('stabilizer-seeding', 'Seeding stabilizer commutators (' + ((performance.now() - t0) / 1000).toFixed(1) + 's)…');
    if (genWeights[a] > 2) continue;
    const aP = gens[a].perm, aInv = gens[a].invPerm;
    for (let b = 0; b < G; b++) {
      if (b > invGenOf[b] || b === a || b === invGenOf[a] || !overlaps[a * G + b] || genWeights[b] > 2) continue;
      const xP = composePerm(composePerm(aP, gens[b].perm), aInv);
      const xInv = composePerm(composePerm(aP, gens[b].invPerm), aInv);
      const xW = jWords(jWords(atoms[a], atoms[b]), atoms[invGenOf[a]]);
      const xInvW = invertWord(xW);
      for (let c = b + 1; c < G; c++) {
        if (c > invGenOf[c] || overlaps[b * G + c] || !overlaps[a * G + c] || c === a || c === invGenOf[a] || genWeights[c] > 2) continue;
        let xHitsC = false;
        for (const q of movedByGen[c]) { if (xP[q] !== q) { xHitsC = true; break; } }
        if (!xHitsC) continue;
        const commP = composePerm(composePerm(xP, gens[c].perm), composePerm(xInv, gens[c].invPerm));
        if (isIdentityPerm(commP)) continue;
        const commW = jWords(jWords(xW, atoms[c]), jWords(xInvW, atoms[invGenOf[c]]));
        registerLowSupportMacro(commP, commW);
      }
    }
  }

  if (nonCommPairs.length > 0) {
    let pRng = 0x9e3779b9;
    const pRand = n => { pRng = (Math.imul(pRng, 1664525) + 1013904223) >>> 0; return pRng % n; };
    const pairBudget = lightweight ? maxBuildMs * 0.35 : 780;
    for (let idx = 0; idx < nonCommPairs.length && performance.now() - t0 < pairBudget; idx++) {
      const { cP, cW } = nonCommPairs[idx];
      siftAndSeedShort(cP, cW, 24);
      const c2P = composePerm(cP, cP), c2W = jWords(cW, cW);
      siftAndSeedShort(c2P, c2W, 28);
      const c3P = composePerm(c2P, cP), c3W = jWords(c2W, cW);
      siftAndSeedShort(c3P, c3W, 28);
      const c5P = composePerm(c3P, c2P), c5W = jWords(c3W, c2W);
      siftAndSeedShort(c5P, c5W, 24);
    }
    const preRounds = lightweight ? Math.min(1200, Math.max(400, B * 4)) : 650;
    const roundBudget = lightweight ? maxBuildMs * 0.48 : 1080;
    for (let r = 0; r < preRounds && performance.now() - t0 < roundBudget; r++) {
      if ((r & 31) === 0) maybeProgress('stabilizer-seeding', 'Seeding conjugacy macros (' + ((performance.now() - t0) / 1000).toFixed(1) + 's)…');
      const { cP, cW } = nonCommPairs[pRand(nonCommPairs.length)];
      const cg = pRand(G);
      const mode = r & 3;
      let baseP = cP, baseW = cW;
      if (mode === 1) { baseP = composePerm(cP, cP); baseW = jWords(cW, cW); }
      else if (mode === 2) { const c2 = composePerm(cP, cP); baseP = composePerm(c2, cP); baseW = jWords(jWords(cW, cW), cW); }
      else if (mode === 3) {
        const invCP = invertPerm(cP);
        baseP = composePerm(composePerm(cP, gens[cg].perm), composePerm(invCP, gens[cg].invPerm));
        baseW = jWords(jWords(cW, atoms[cg]), jWords(invertWord(cW), atoms[invGenOf[cg]]));
      }
      if (mode !== 3) {
        baseP = composePerm(composePerm(gens[cg].perm, baseP), gens[cg].invPerm);
        baseW = jWords(jWords(atoms[cg], baseW), atoms[invGenOf[cg]]);
      }
      const nW = compactShortWord(baseW);
      if (!lightweight) registerLowSupportMacro(baseP, nW);
      siftAndSeedShort(baseP, nW, 28);
      if (!lightweight && mode === 3 && nW.len <= 14 && !isIdentityPerm(baseP)) {
        const n2P = composePerm(baseP, baseP);
        if (!isIdentityPerm(n2P)) { const n2W = jWords(nW, nW); registerLowSupportMacro(n2P, n2W); siftAndSeedShort(n2P, n2W, 28); }
      }
    }
  }

  // 2-Hop Setup-Conjugate Seeding (s^-1 * h * s) preserving pure-cycle support into deep stabilizer levels
  if (!lightweight) {
    macroPool.sort((a, b) => a.movedCnt - b.movedCnt || a.w.len - b.w.len);
    for (const mac of macroPool.slice(0, 110)) {
      if (performance.now() - t0 > 1300) break;
      if (mac.w.len > 16) continue;
      for (let s1 = 0; s1 < G; s1++) {
        if (genWeights[s1] > 1) continue;
        let hits = false;
        for (const q of movedByGen[s1]) if (mac.perm[q] !== q) { hits = true; break; }
        if (!hits) continue;
        const cjP = composePerm(composePerm(gens[s1].invPerm, mac.perm), gens[s1].perm);
        registerLowSupportMacro(cjP, jWords(jWords(atoms[invGenOf[s1]], mac.w), atoms[s1]));
      }
    }
    for (const mac of macroPool.filter(m => m.movedCnt <= 9 && m.w.len <= 12).slice(0, 90)) {
      if (performance.now() - t0 > 1550) break;
      for (let s1 = 0; s1 < G; s1++) {
        if (genWeights[s1] > 1) continue;
        let hits = false;
        for (const q of movedByGen[s1]) if (mac.perm[q] !== q) { hits = true; break; }
        if (!hits) continue;
        const cjP = composePerm(composePerm(gens[s1].invPerm, mac.perm), gens[s1].perm);
        registerLowSupportMacro(cjP, jWords(jWords(atoms[invGenOf[s1]], mac.w), atoms[s1]));
      }
    }
  }

  for (let i = 0; i < B; i++) {
    if (levels[i].gens.length > 0) { levels[i].gens.sort((a, b) => a.word.len - b.word.len); runLevelDijkstra(levels[i]); }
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
        let rw = factorWords[0];
        for (let f = 1; f < factorWords.length; f++) rw = jWords(rw, factorWords[f]);
        return { complete: false, dropLevel: j, residue: res, word: rw };
      }
      factorPerms.push(step.invPerm);
      factorWords.push(invertWord(step.word));
    }
    return { complete: true, dropLevel: -1, residue: null, word: null };
  }

  for (let i = B - 1; i >= 0; i--) {
    maybeProgress('stabilizer-closure', 'Building stabilizer table (' + (B - i) + '/' + B + ' levels, ' + ((performance.now() - t0) / 1000).toFixed(1) + 's)…');
    if (cpuNowMs() - cpu0 > maxBuildMs) throw new Error('Exceeded maxBuildMs (' + maxBuildMs + 'ms) during Schreier closure.');
    const lv = levels[i];
    let jumpedTo = -1;
    outer: for (let pi = 0; pi < lv.orbitPts.length; pi++) {
      if ((pi & 7) === 0 && cpuNowMs() - cpu0 > maxBuildMs) throw new Error('Exceeded maxBuildMs (' + maxBuildMs + 'ms) during Schreier closure.');
      const pt = lv.orbitPts[pi], pEntry = lv.paths.get(pt);
      for (let gk = 0; gk < lv.gens.length; gk++) {
        const g = lv.gens[gk], pk = pt + '|' + g.id;
        if (lv.pairChecked.has(pk)) continue;
        lv.pairChecked.add(pk);
        const tEntry = lv.paths.get(g.perm[pt]);
        if (pEntry.word.len === 0 && tEntry === pEntry) continue;
        const sf = siftFactors([pEntry.perm, g.perm, tEntry.invPerm], [pEntry.word, g.word, invertWord(tEntry.word)], i + 1);
        if (!sf.complete) {
          addStrongGenAt(sf.dropLevel, sf.residue, invertPerm(sf.residue), sf.word, i + 1, false);
          if (sf.dropLevel > jumpedTo) jumpedTo = sf.dropLevel;
          break outer;
        }
      }
    }
    if (jumpedTo >= 0) i = jumpedTo + 1;
  }

  const tTight = performance.now();
  const tightenBudgetMs = options.tightenBudgetMs ?? 750;
  function siftTightFrom(startL, cP, cW, maxCap) {
    let curP = cP, curW = cW;
    for (let i = startL; i < B && curW.len <= maxCap; i++) {
      const lv = levels[i];
      if (lv.orbitPts.length <= 1) continue;
      const img = curP[base[i]];
      if (img === base[i]) continue;
      const ex = lv.paths.get(img);
      if (!ex) break;
      if (curW.len + 1 < ex.word.len) {
        const cw = compactShortWord(curW);
        if (cw.len < ex.word.len) {
          const invCur = invertPerm(curP);
          lv.paths.set(img, { perm: curP, invPerm: invCur, word: cw });
          if (cw.len <= 48 && lv.gens.length < 80) {
            const fObj = { id: 'tc:' + i + ':' + lv.gens.length, perm: curP, invPerm: invCur, word: cw };
            const bObj = { id: 'tci:' + i + ':' + lv.gens.length, perm: invCur, invPerm: curP, word: invertWord(cw) };
            for (let k = startL; k <= i; k++) if (levels[k].gens.length < 80) levels[k].gens.push(fObj, bObj);
          }
          const dispP = ex.perm, dispW = ex.word;
          curP = composePerm(dispP, invCur);
          curW = jWords(dispW, invertWord(cw));
          continue;
        }
      }
      curP = composePerm(curP, ex.invPerm);
      curW = jWords(curW, invertWord(ex.word));
    }
  }

  for (let mi = 0; mi < macroPool.length && performance.now() - tTight < tightenBudgetMs * 0.45; mi++) {
    const mac = macroPool[mi];
    const fLvl = firstMovedBaseLvl(mac.perm);
    if (fLvl >= 0) siftTightFrom(fLvl, mac.perm, mac.w, 160);
  }

  for (let m = 0; m < B && performance.now() - tTight < tightenBudgetMs; m++) {
    maybeProgress('stabilizer-tightening', 'Tightening stabilizer table (' + (m + 1) + '/' + B + ' levels, ' + ((performance.now() - t0) / 1000).toFixed(1) + 's)…');
    const lv = levels[m];
    if (lv.orbitPts.length <= 1) continue;
    lv.gens.sort((a, b) => a.word.len - b.word.len);
    runLevelDijkstra(lv);
    let maxW = 0;
    for (const ent of lv.paths.values()) if (ent.word.len > maxW) maxW = ent.word.len;
    if (maxW <= 8) continue;
    const pool = [], seenH = new Set();
    for (const g of lv.gens) {
      if (g.word.len > 48) break;
      const h = hashPerm(g.perm), ih = hashPerm(g.invPerm);
      if (seenH.has(h) || seenH.has(ih)) continue;
      seenH.add(h); seenH.add(ih); pool.push(g);
      if (pool.length >= 18) break;
    }
    for (let a = 0; a < pool.length && performance.now() - tTight < tightenBudgetMs; a++) {
      const ga = pool[a];
      for (let b = a + 1; b < pool.length; b++) {
        const gb = pool[b];
        if (ga.word.len + gb.word.len > 64) continue;
        const cP = composePerm(composePerm(ga.perm, gb.perm), composePerm(ga.invPerm, gb.invPerm));
        if (isIdentityPerm(cP)) continue;
        const cW = compactShortWord(jWords(jWords(ga.word, gb.word), jWords(invertWord(ga.word), invertWord(gb.word))));
        const fLvl = Math.max(m, firstMovedBaseLvl(cP));
        if (fLvl >= 0) siftTightFrom(fLvl, cP, cW, 200);
      }
    }
  }

  for (let i = 0; i < B; i++) {
    const lv = levels[i];
    if (lv.orbitPts.length <= 1 || lv.gens.length === 0) continue;
    lv.gens.sort((a, b) => a.word.len - b.word.len);
    runLevelDijkstra(lv);
  }

  const altPathsByLevel = levels.map(lv => {
    const altMap = new Map();
    if (lv.orbitPts.length <= 1) return altMap;
    const shortGs = lv.gens.filter(g => g.word.len <= 20).slice(0, 24);
    for (const dst of lv.orbitPts) {
      const best = lv.paths.get(dst);
      const alts = [best];
      for (const g of shortGs) {
        if (alts.length >= 5) break;
        const pe = lv.paths.get(g.invPerm[dst]);
        if (!pe || pe.word.len + g.word.len > best.word.len + 8) continue;
        const mp = composePerm(pe.perm, g.perm);
        let dup = false;
        for (const ex of alts) {
          let same = true;
          for (let q = 0; q < degree; q++) if (ex.perm[q] !== mp[q]) { same = false; break; }
          if (same) { dup = true; break; }
        }
        if (!dup) alts.push({ perm: mp, invPerm: invertPerm(mp), word: jWords(pe.word, g.word) });
      }
      altMap.set(dst, alts);
    }
    return altMap;
  });

  const chain = {
    base, levels, gens, invGenOf, genWeights, pairMerge, altPathsByLevel, macroCount: macroPool.length,
    EMPTY_WORD, joinWords: jWords, invertWord, expandWord: (w, _inv, mx) => expWord(w, mx ?? 60_000),
    compactGenStream: reduceGenSequence,
  };
  if (cacheKey !== null) {
    if (stabilizerTableCache.size >= MAX_STABILIZER_TABLE_CACHE) {
      stabilizerTableCache.delete(stabilizerTableCache.keys().next().value);
    }
    stabilizerTableCache.set(cacheKey, chain);
    stabilizerCacheMisses++;
  }
  return { getChain: () => chain, cacheHit: false };
}
