// RC59 Constructive Group, Pure-Orbit Commutator & Visual-Token Coset Engine
// Int32Array-safe for arbitrary degree (including 2,500+ part hyper-order puzzles).

export const EMPTY_WORD = Object.freeze({ len: 0, atom: -1, left: null, right: null, inv: null });

export function composePerm(a, b) {
  const n = a.length;
  const out = new Int32Array(n);
  for (let i = 0; i < n; i++) out[i] = b[a[i]];
  return out;
}

export function invertPerm(a) {
  const n = a.length;
  const out = new Int32Array(n);
  for (let i = 0; i < n; i++) out[a[i]] = i;
  return out;
}

export function isIdentityPerm(a) {
  for (let i = 0; i < a.length; i++) if (a[i] !== i) return false;
  return true;
}

export function applyPermToTokens(curTokens, perm) {
  const n = curTokens.length;
  const next = new Int32Array(n);
  for (let s = 0; s < n; s++) next[perm[s]] = curTokens[s];
  return next;
}

export function makeAtom(fwdIdx, invIdx) {
  const f = { len: 1, atom: fwdIdx, left: null, right: null, inv: null };
  const b = invIdx === fwdIdx ? f : { len: 1, atom: invIdx, left: null, right: null, inv: f };
  f.inv = b;
  return f;
}

export function invertWord(w) {
  if (w.len === 0) return EMPTY_WORD;
  if (w.inv) return w.inv;
  const res = { len: w.len, atom: -1, left: invertWord(w.right), right: invertWord(w.left), inv: w };
  w.inv = res;
  return res;
}

export function joinWords(a, b) {
  if (a.len === 0) return b;
  if (b.len === 0) return a;
  return { len: a.len + b.len, atom: -1, left: a, right: b, inv: null };
}

export function expandWord(w, invGenOf, maxLen = 3000000) {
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

export function makeZobrist32(_nSlots, _maxVal) {
  return arr => {
    let h = 0x9e3779b97f4a7c15n ^ BigInt(arr.length);
    for (let i = 0; i < arr.length; i++) {
      let z = (BigInt(i + 1) * 0x517cc1b727220a95n + BigInt(arr[i] + 1) * 0x94d049bb133111ebn) & 0xffffffffffffffffn;
      z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & 0xffffffffffffffffn;
      h = ((h ^ z) * 0x9e3779b97f4a7c15n + 0xda942042e4dd58b5n) & 0xffffffffffffffffn;
    }
    return h ^ (h >> 31n);
  };
}

export function createOnlineSubgroupFilter32(degree) {
  const identity = Int32Array.from({ length: degree }, (_, i) => i);
  let nextGenId = 1;
  const levels = Array.from({ length: degree }, (_, root) => ({
    root,
    gens: [],
    paths: new Map([[root, { perm: identity, invPerm: identity }]]),
    orbitPts: [root],
    pairChecked: new Set(),
  }));

  function extendLvl(l, perm, invP, gid) {
    const lv = levels[l];
    let movesOrbit = false;
    for (let i = 0; i < lv.orbitPts.length; i++) {
      if (perm[lv.orbitPts[i]] !== lv.orbitPts[i]) { movesOrbit = true; break; }
    }
    const gObj = { id: gid, perm, invPerm: invP };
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
    const fId = nextGenId++, bId = nextGenId++;
    for (let m = 0; m <= l; m++) {
      extendLvl(m, perm, invP, fId);
      extendLvl(m, invP, perm, bId);
    }
  }

  function pumpSchreier(fromLevel, maxSifts) {
    let sifts = 0;
    for (let l = fromLevel; l >= 0 && sifts < maxSifts; l--) {
      const lv = levels[l];
      for (let pi = 0; pi < lv.orbitPts.length && sifts < maxSifts; pi++) {
        const pt = lv.orbitPts[pi], pe = lv.paths.get(pt);
        for (let gi = 0; gi < lv.gens.length && sifts < maxSifts; gi++) {
          const g = lv.gens[gi];
          const pk = pt * 1048576 + g.id;
          if (lv.pairChecked.has(pk)) continue;
          lv.pairChecked.add(pk);
          const te = lv.paths.get(g.perm[pt]);
          if (pt === l && te === pe) continue;
          sifts++;
          const prod = composePerm(composePerm(pe.perm, g.perm), te.invPerm);
          const sf = sift(prod, l + 1);
          if (!sf.hit) {
            insertStrong(sf.level, sf.residue);
          }
        }
      }
    }
  }

  return {
    isFullAlternating() {
      if (degree < 5) return false;
      for (let l = 0; l <= degree - 3; l++) if (levels[l].orbitPts.length !== degree - l) return false;
      return true;
    },
    closeAll(maxSifts = 4000) {
      pumpSchreier(degree - 1, maxSifts);
    },
    contains(perm) {
      return sift(perm, 0).hit;
    },
    tryAddGenerator(perm) {
      const s0 = sift(perm, 0);
      if (s0.hit) return false;
      insertStrong(s0.level, s0.residue);
      pumpSchreier(s0.level, 280);
      return true;
    },
  };
}

// Constructive Stabilizer + Minkwitz Short-Word + Visual-Token Coset Solver on a bounded domain
export function createConstructiveGroupSolver(rawGenerators, options = {}) {
  if (!rawGenerators.length) {
    return {
      solvePermutationState: p => ({ solved: isIdentityPerm(p), moves: [], moveCount: 0, method: 'trivial-empty' }),
      solveTokenState: (cur, tgt) => {
        for (let i = 0; i < cur.length; i++) if (cur[i] !== tgt[i]) return { solved: false, moves: null };
        return { solved: true, moves: [], moveCount: 0, method: 'trivial-empty' };
      },
    };
  }
  const degree = rawGenerators[0].perm.length;
  const identity = Int32Array.from({ length: degree }, (_, i) => i);
  const hashPerm = makeZobrist32(degree, Math.max(degree, 2));
  const permKey = p => hashPerm(p).toString(16) + ':' + p[0] + ':' + p[p.length >> 1];

  const gens = [];
  const permMap = new Map();
  for (const rg of rawGenerators) {
    const p = Int32Array.from(rg.perm);
    if (isIdentityPerm(p)) continue;
    const k = permKey(p);
    if (!permMap.has(k)) {
      permMap.set(k, gens.length);
      gens.push({ perm: p, invPerm: invertPerm(p), move: rg.move, invMove: rg.invMove ?? null, invIdx: -1, cost: Array.isArray(rg.move) ? rg.move.length : 1 });
    }
  }
  if (!gens.length) {
    return {
      solvePermutationState: p => ({ solved: isIdentityPerm(p), moves: [], moveCount: 0, method: 'trivial-id' }),
      solveTokenState: (cur, tgt) => {
        for (let i = 0; i < cur.length; i++) if (cur[i] !== tgt[i]) return { solved: false, moves: null };
        return { solved: true, moves: [], moveCount: 0, method: 'trivial-id' };
      },
    };
  }
  const initCnt = gens.length;
  for (let i = 0; i < initCnt; i++) {
    const g = gens[i], ik = permKey(g.invPerm);
    if (permMap.has(ik)) {
      g.invIdx = permMap.get(ik);
    } else if (g.invMove !== null) {
      const idx = gens.length;
      permMap.set(ik, idx);
      gens.push({ perm: g.invPerm, invPerm: g.perm, move: g.invMove, invMove: g.move, invIdx: i, cost: Array.isArray(g.invMove) ? g.invMove.length : 1 });
      g.invIdx = idx;
    } else {
      let cur = g.perm, ord = 1;
      while (!isIdentityPerm(cur) && ord < 256) { cur = composePerm(cur, g.perm); ord++; }
      if (ord === 2) g.invIdx = i;
      else {
        const idx = gens.length;
        permMap.set(ik, idx);
        const rep = Array.isArray(g.move) ? Array.from({ length: ord - 1 }, () => g.move).flat() : { repeatMove: g.move, times: ord - 1 };
        gens.push({ perm: g.invPerm, invPerm: g.perm, move: rep, invMove: g.move, invIdx: i, cost: g.cost * (ord - 1) });
        g.invIdx = idx;
      }
    }
  }
  const invGenOf = Int32Array.from(gens, g => g.invIdx);
  const atoms = gens.map((_, i) => makeAtom(i, invGenOf[i]));
  for (let i = 0; i < gens.length; i++) atoms[i].inv = atoms[invGenOf[i]];

  // Partition moved points into G-orbits and sort by ascending token multiplicity!
  const orbitOfPt = new Int32Array(degree).fill(-1);
  const orbits = [];
  const ht = options.homeTokens && options.homeTokens.length === degree ? options.homeTokens : null;
  const multByPt = new Int32Array(degree).fill(1);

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
    if (ht) {
      const cnt = new Map();
      for (const u of q) cnt.set(ht[u], (cnt.get(ht[u]) ?? 0) + 1);
      for (const u of q) {
        // Put painted/non-zero tokens ahead of unpainted 0 tokens
        multByPt[u] = ht[u] === 0 ? 100000 + cnt.get(0) : cnt.get(ht[u]);
      }
    }
    // Group orbit points by minimal imprimitivity block (all stickers on the same rigid piece consecutive!)
    // Prevents exponential cross-piece backtracking in solveTokenState on checkered / symmetric puzzles.
    if (q.length >= 4 && q.length <= 240) {
      const idxOf = new Map(q.map((pt, idx) => [pt, idx]));
      const m = q.length;
      let bestBlockOf = null, bestBlockSize = m;
      for (let cand = 1; cand < m; cand++) {
        const parent = Int32Array.from({ length: m }, (_, k) => k);
        const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
        const pairQ = [[0, cand]];
        parent[cand] = 0;
        let sz0 = 2;
        for (let pq = 0; pq < pairQ.length && sz0 < bestBlockSize; pq++) {
          const [u, v] = pairQ[pq];
          for (let gi = 0; gi < gens.length; gi++) {
            const gu = idxOf.get(gens[gi].perm[q[u]]);
            const gv = idxOf.get(gens[gi].perm[q[v]]);
            if (gu === undefined || gv === undefined) continue;
            const ru = find(gu), rv = find(gv);
            if (ru !== rv) {
              const keep = ru === find(0) ? ru : rv;
              const drop = keep === ru ? rv : ru;
              parent[drop] = keep;
              if (keep === find(0)) {
                sz0 = 0;
                for (let z = 0; z < m; z++) if (find(z) === keep) sz0++;
                if (sz0 >= bestBlockSize) break;
              }
              pairQ.push([gu, gv]);
            }
          }
        }
        if (sz0 > 1 && sz0 < bestBlockSize && m % sz0 === 0) {
          bestBlockSize = sz0;
          bestBlockOf = Int32Array.from({ length: m }, (_, k) => find(k));
          if (bestBlockSize <= 3) break;
        }
      }
      if (bestBlockOf) {
        const buckets = new Map();
        for (let k = 0; k < m; k++) {
          const r = bestBlockOf[k];
          if (!buckets.has(r)) buckets.set(r, []);
          buckets.get(r).push(q[k]);
        }
        const blockList = [...buckets.values()];
        if (ht) {
          for (const blk of blockList) blk.sort((a, b) => (multByPt[a] - multByPt[b]) || (a - b));
          blockList.sort((A, B) => (multByPt[A[0]] - multByPt[B[0]]) || (A[0] - B[0]));
        }
        q.length = 0;
        for (const blk of blockList) for (const pt of blk) q.push(pt);
      } else if (ht) {
        q.sort((a, b) => (multByPt[a] - multByPt[b]) || (a - b));
      }
    } else if (ht) {
      q.sort((a, b) => (multByPt[a] - multByPt[b]) || (a - b));
    }
    // Keep only points that actually distinguish tokens if ht is given, else all orbit points
    const activePts = ht ? q.filter(u => ht[u] !== 0 || q.every(x => ht[x] === 0)) : q;
    orbits.push({ id: oid, pts: activePts.length ? activePts : q, minMult: Math.min(...q.map(u => multByPt[u])) });
  }
  orbits.sort((a, b) => (a.minMult - b.minMult) || (a.pts.length - b.pts.length));

  const moved = [];
  if (Array.isArray(options.base) && options.base.length > 0) {
    const inB = new Uint8Array(degree);
    for (const pt of options.base) {
      if (pt >= 0 && pt < degree && !inB[pt] && orbitOfPt[pt] >= 0) { inB[pt] = 1; moved.push(pt); }
    }
    for (const orb of orbits) for (const pt of orb.pts) if (!inB[pt]) { inB[pt] = 1; moved.push(pt); }
  } else {
    for (const orb of orbits) for (const pt of orb.pts) moved.push(pt);
  }
  // Ensure faithful stabilizer base: append any remaining moved points at the tail
  const inMoved = new Uint8Array(degree);
  for (const pt of moved) inMoved[pt] = 1;
  for (let s = 0; s < degree; s++) {
    if (!inMoved[s] && orbitOfPt[s] >= 0) moved.push(s);
  }

  const base = Int32Array.from(moved);
  const B = base.length;
  const maxBuildMs = options.maxBuildMs ?? 18000;

  const levels = Array.from({ length: B }, (_, i) => ({
    root: base[i],
    gens: [],
    genHashes: new Set(),
    paths: new Map([[base[i], { perm: identity, invPerm: identity, word: EMPTY_WORD }]]),
    orbitPts: [base[i]],
    pairChecked: new Set(),
  }));

  function compactWord(w) {
    const maxCompactLen = degree > 140 ? 96 : 4096;
    if (w.len <= 24 || w.len > maxCompactLen) return w;
    const raw = expandWord(w, invGenOf, 3000000);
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
    const fwdObj = { id: `${lvlIdx}:${levels[lvlIdx].genHashes.size}`, perm, invPerm: invP, word: w };
    levels[lvlIdx].genHashes.add(h);
    for (let m = 0; m <= lvlIdx; m++) extendLevelWithGen(m, fwdObj);
    const ih = hashPerm(invP);
    if (!levels[lvlIdx].genHashes.has(ih)) {
      const invObj = { id: `${lvlIdx}:${levels[lvlIdx].genHashes.size}`, perm: invP, invPerm: perm, word: invertWord(w) };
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

    // Constructive commutator pre-seeding ([u, v] and conjugates)
    let pRng = 0x9e3779b9;
    const pRand = n => { pRng = (Math.imul(pRng, 1664525) + 1013904223) >>> 0; return pRng % n; };
    const preRounds = Math.min(480, Math.max(160, B * 2));
    for (let r = 0; r < preRounds && gens.length >= 2; r++) {
      if (performance.now() - t0 > maxBuildMs * 0.3) break;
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
      for (let i = 0; i < B && curW.len <= 64; i++) {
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

    // Level-targeted small-support commutator & setup-conjugate seeding when raw gens all have large support
    let hasSmallRawGen = false;
    if (B >= 20) {
      const thresh = Math.max(8, Math.floor(B * 0.22));
      for (let gi = 0; gi < gens.length; gi++) {
        let mc = 0;
        for (let i = 0; i < B; i++) if (gens[gi].perm[base[i]] !== base[i] && ++mc > thresh) break;
        if (mc > 0 && mc <= thresh) { hasSmallRawGen = true; break; }
      }
    }
    if (B >= 20 && gens.length >= 2 && !hasSmallRawGen) {
      const posInBase = new Int32Array(degree).fill(-1);
      for (let i = 0; i < B; i++) posInBase[base[i]] = i;
      const maxSeedSupp = Math.max(12, Math.floor(B * 0.28));
      const smallSeeds = [];
      const trySeed = (cp, cw) => {
        const supp = [];
        for (let i = 0; i < B; i++) {
          const pt = base[i];
          if (cp[pt] !== pt) { supp.push(pt); if (supp.length > maxSeedSupp) return; }
        }
        if (supp.length > 0) smallSeeds.push({ perm: cp, word: compactWord(cw), supp });
      };
      let sRng = 0x7f4a7c15;
      const sRand = n => { sRng = (Math.imul(sRng, 1664525) + 1013904223) >>> 0; return sRng % n; };
      const basePairs = [];
      for (let t = 0; t < Math.min(240, gens.length * gens.length) && smallSeeds.length < 12; t++) {
        const ga = sRand(gens.length), gb = sRand(gens.length);
        if (ga === gb || invGenOf[ga] === gb) continue;
        const cp = composePerm(composePerm(gens[ga].perm, gens[gb].perm), composePerm(gens[ga].invPerm, gens[gb].invPerm));
        if (isIdentityPerm(cp)) continue;
        const cw = joinWords(joinWords(atoms[ga], atoms[gb]), joinWords(atoms[invGenOf[ga]], atoms[invGenOf[gb]]));
        trySeed(cp, cw);
        if (basePairs.length < 16) basePairs.push({ perm: cp, invPerm: invertPerm(cp), word: cw });
      }
      for (let pi = 0; pi < basePairs.length && smallSeeds.length < 8; pi++) {
        const m1 = basePairs[pi];
        for (let gi = 0; gi < gens.length && smallSeeds.length < 8; gi += 2) {
          const g = gens[gi];
          const conjP = composePerm(composePerm(g.perm, m1.perm), g.invPerm);
          const cp2 = composePerm(composePerm(m1.perm, conjP), composePerm(m1.invPerm, invertPerm(conjP)));
          if (isIdentityPerm(cp2)) continue;
          const conjW = joinWords(joinWords(atoms[gi], m1.word), atoms[invGenOf[gi]]);
          const cw2 = joinWords(joinWords(m1.word, conjW), joinWords(invertWord(m1.word), invertWord(conjW)));
          trySeed(cp2, cw2);
        }
      }
      if (smallSeeds.length > 0) {
        smallSeeds.sort((a, b) => (a.supp.length - b.supp.length) || (a.word.len - b.word.len));
        const topS = smallSeeds.slice(0, 2);
        const supp0 = topS[0].supp;
        const setups = [{ perm: identity, invPerm: identity, word: EMPTY_WORD }];
        const seenTup = new Set([supp0.join(',')]);
        const maxSetups = Math.min(360, Math.max(140, B * 5));
        for (let qi = 0; qi < setups.length && setups.length < maxSetups; qi++) {
          const cur = setups[qi];
          if (cur.word.len >= 6) continue;
          for (let gi = 0; gi < gens.length && setups.length < maxSetups; gi++) {
            const np = composePerm(cur.perm, gens[gi].perm);
            let key = '';
            for (let k = 0; k < supp0.length; k++) key += (k ? ',' : '') + np[supp0[k]];
            if (seenTup.has(key)) continue;
            seenTup.add(key);
            setups.push({ perm: np, invPerm: invertPerm(np), word: joinWords(cur.word, atoms[gi]) });
          }
        }
        const countByLvl = new Int32Array(B);
        for (const sd of topS) {
          for (let si = 0; si < setups.length; si++) {
            const st = setups[si];
            let minLvl = B;
            for (let k = 0; k < sd.supp.length; k++) {
              const lv = posInBase[st.perm[sd.supp[k]]];
              if (lv >= 0 && lv < minLvl) minLvl = lv;
            }
            // Insert directly into levels[minLvl] ONLY (since G^(0) already contains the full generating set!)
            if (minLvl >= 2 && minLvl < B && countByLvl[minLvl] < 2) {
              const cp = composePerm(composePerm(st.invPerm, sd.perm), st.perm);
              if (cp[base[minLvl]] !== base[minLvl]) {
                const h = hashPerm(cp);
                const lvObj = levels[minLvl];
                if (!lvObj.genHashes.has(h)) {
                  const w = compactWord(joinWords(joinWords(invertWord(st.word), sd.word), st.word));
                  const invP = invertPerm(cp);
                  lvObj.genHashes.add(h);
                  extendLevelWithGen(minLvl, { id: `s:${minLvl}:${lvObj.genHashes.size}`, perm: cp, invPerm: invP, word: w });
                  const ih = hashPerm(invP);
                  if (!lvObj.genHashes.has(ih)) {
                    lvObj.genHashes.add(ih);
                    extendLevelWithGen(minLvl, { id: `si:${minLvl}:${lvObj.genHashes.size}`, perm: invP, invPerm: cp, word: invertWord(w) });
                  }
                  countByLvl[minLvl]++;
                }
              }
            }
          }
        }
      }
    }

    // Exact Schreier-Sims closure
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

    // Minkwitz short-word refinement
    const minkRounds = options.minkwitzRounds ?? 1600;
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
        const len = 2 + mRand(6);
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
      for (let i = 0; i < B && curW.len <= 72; i++) {
        const lv = levels[i];
        if (lv.orbitPts.length <= 1) continue;
        const img = curP[base[i]];
        if (img === base[i]) continue;
        const ex = lv.paths.get(img);
        if (ex && curW.len + 2 < ex.word.len) {
          const cw = compactWord(curW), invCur = invertPerm(curP);
          lv.paths.set(img, { perm: curP, invPerm: invCur, word: cw });
          if (cw.len <= 24 && lv.gens.length < 40) {
            const fObj = { id: `m:${i}:${r}`, perm: curP, invPerm: invCur, word: cw };
            const bObj = { id: `mi:${i}:${r}`, perm: invCur, invPerm: curP, word: invertWord(cw) };
            for (let m = 0; m <= i; m++) if (levels[m].gens.length < 44) levels[m].gens.push(fObj, bObj);
          }
          curP = composePerm(ex.perm, invCur);
          curW = joinWords(ex.word, invertWord(cw));
          continue;
        }
        if (!ex) break;
        curP = composePerm(curP, ex.invPerm);
        curW = joinWords(curW, invertWord(ex.word));
      }
    }
    for (let i = 0; i < B; i++) {
      const lv = levels[i];
      if (lv.orbitPts.length > 1 && lv.gens.length > 0) {
        lv.gens.sort((a, b) => a.word.len - b.word.len);
        runLevelDijkstra(lv);
      }
    }
    closed = true;
  }

  function expandGenIndicesToMoves(genIdxSeq) {
    const moves = [];
    for (const gi of genIdxSeq) {
      const m = gens[gi].move;
      if (Array.isArray(m)) {
        for (let k = 0; k < m.length; k++) moves.push(m[k]);
      } else if (m && typeof m === 'object' && 'repeatMove' in m) {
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
    ensureClosed,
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
        const chunk = expandWord(fws[wi], invGenOf, 3000000);
        for (let k = 0; k < chunk.length; k++) {
          const g = chunk[k];
          if (streamed.length > 0 && invGenOf[streamed[streamed.length - 1]] === g) streamed.pop();
          else streamed.push(g);
        }
      }
      const rawIdx = compressGenIndices(startPerm, streamed);
      const moves = expandGenIndicesToMoves(rawIdx);
      return { solved: true, moves, moveCount: moves.length, method: 'constructive-schreier-sims' };
    },
    solveTokenState(curTokens, targetTokens, maxBTOverride = null, probeOnly = false) {
      let solvedNow = true;
      for (let i = 0; i < degree; i++) if (curTokens[i] !== targetTokens[i]) { solvedNow = false; break; }
      if (solvedNow) return { solved: true, moves: [], moveCount: 0, method: 'already-solved' };
      ensureClosed();
      const maxBT = maxBTOverride ?? options.maxTokenBacktracks ?? 18000;
      let backtracks = 0;
      function dfs(lvl, tokensNow, accWord) {
        if (lvl >= B) {
          for (let i = 0; i < degree; i++) if (tokensNow[i] !== targetTokens[i]) return null;
          return accWord;
        }
        const b = base[lvl], want = targetTokens[b];
        if (want === 0 && tokensNow[b] === 0 && multByPt[b] >= 100000) {
          return dfs(lvl + 1, tokensNow, accWord);
        }
        const lv = levels[lvl];
        const cands = [];
        for (let pi = 0; pi < lv.orbitPts.length; pi++) {
          const pt = lv.orbitPts[pi];
          if (tokensNow[pt] === want) cands.push(lv.paths.get(pt));
        }
        cands.sort((a, c) => a.word.len - c.word.len);
        for (let ci = 0; ci < cands.length; ci++) {
          const step = cands[ci];
          const nxtTokens = step.word.len === 0 ? tokensNow : applyPermToTokens(tokensNow, step.invPerm);
          const res = dfs(lvl + 1, nxtTokens, joinWords(accWord, invertWord(step.word)));
          if (res !== null) return res;
          if (++backtracks > maxBT) return null;
        }
        return null;
      }
      const solW = dfs(0, curTokens, EMPTY_WORD);
      if (!solW) return { solved: false, moves: null, moveCount: -1, method: 'token-coset-exhausted' };
      if (probeOnly) return { solved: true, moves: [], moveCount: 0, method: 'probe-ok' };
      const rawStream = expandWord(solW, invGenOf, 3000000);
      const rawIdx = compressGenIndices(identity, rawStream);
      const moves = expandGenIndicesToMoves(rawIdx);
      return { solved: true, moves, moveCount: moves.length, method: 'constructive-token-coset' };
    },
  };
}
