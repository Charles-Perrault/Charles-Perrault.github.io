// Genuine State-Only Finite Permutation & Color-Orbit Group Solver
// Combines:
//  1. Bidirectional BFS / Meet-in-the-Middle Goal Ball for optimal short solutions
//  2. Commutator-Enriched + Minkwitz Short-Word Schreier-Sims Stabilizer Chain
//  3. Color-Orbit Coset Backtracking (solves indistinguishable-sticker states with zero hidden IDs)
//  4. Group-Algebraic Cancellation & Sliding-Window Bidirectional Word Compression

export function composePerm(a, b) {
  // Apply a then b: out[i] = b[a[i]]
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

export function applyPermToColors(colors, perm) {
  // If slot `i` moves to `perm[i]`, then newColors[perm[i]] = colors[i]
  const out = new Uint16Array(colors.length);
  for (let i = 0; i < colors.length; i++) out[perm[i]] = colors[i];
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

// Compact word DAG node to avoid O(L^2) array copying during Schreier-Sims
const EMPTY_WORD = Object.freeze({ len: 0, atom: -1, left: null, right: null, inv: null });

function atomWord(genIdx, invGenIdx) {
  const fwd = { len: 1, atom: genIdx, left: null, right: null, inv: null };
  const bwd = invGenIdx === genIdx
    ? fwd
    : { len: 1, atom: invGenIdx, left: null, right: null, inv: fwd };
  fwd.inv = bwd;
  return fwd;
}

function invertWord(w) {
  if (w.len === 0) return EMPTY_WORD;
  if (w.inv) return w.inv;
  const res = {
    len: w.len,
    atom: -1,
    left: invertWord(w.right),
    right: invertWord(w.left),
    inv: w,
  };
  w.inv = res;
  return res;
}

function joinWords(a, b) {
  if (a.len === 0) return b;
  if (b.len === 0) return a;
  return { len: a.len + b.len, atom: -1, left: a, right: b, inv: null };
}

function expandWord(w, invGenOf, maxLen = 500000) {
  if (w.len === 0) return [];
  const out = [];
  const stack = [w];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (cur.len === 0) continue;
    if (cur.atom >= 0) {
      const g = cur.atom;
      if (out.length > 0 && invGenOf[out[out.length - 1]] === g) {
        out.pop();
      } else {
        out.push(g);
        if (out.length > maxLen) throw new Error('Expanded Schreier word exceeded maxLen.');
      }
    } else {
      stack.push(cur.right);
      stack.push(cur.left);
    }
  }
  return out;
}

/**
 * Build a reusable state-only permutation & color-orbit group solver.
 *
 * @param {Array<{ perm: ArrayLike<number>, move: any, inverseIndex?: number }>} rawGenerators
 * @param {object} options
 */
export function createPermutationGroupSolver(rawGenerators, options = {}) {
  if (!Array.isArray(rawGenerators) || rawGenerators.length === 0) {
    throw new Error('createPermutationGroupSolver requires at least one generator.');
  }
  const degree = rawGenerators[0].perm.length;
  const identity = Uint16Array.from({ length: degree }, (_, i) => i);

  // Deduplicate & close generator set under inverses
  const gens = [];
  const permKeyMap = new Map();
  const permKey = p => {
    let s = '';
    for (let i = 0; i < p.length; i += 4096) {
      s += String.fromCharCode(...p.subarray(i, Math.min(p.length, i + 4096)));
    }
    return s;
  };

  for (const rg of rawGenerators) {
    const p = Uint16Array.from(rg.perm);
    if (isIdentityPerm(p)) continue;
    const k = permKey(p);
    if (!permKeyMap.has(k)) {
      permKeyMap.set(k, gens.length);
      gens.push({ perm: p, invPerm: invertPerm(p), move: rg.move, invMove: rg.invMove ?? null, invIdx: -1 });
    }
  }

  const initialCount = gens.length;
  for (let i = 0; i < initialCount; i++) {
    const g = gens[i];
    const ik = permKey(g.invPerm);
    if (permKeyMap.has(ik)) {
      g.invIdx = permKeyMap.get(ik);
    } else if (g.invMove !== null) {
      const idx = gens.length;
      permKeyMap.set(ik, idx);
      gens.push({ perm: g.invPerm, invPerm: g.perm, move: g.invMove, invMove: g.move, invIdx: i });
      g.invIdx = idx;
    } else {
      // Compute finite order power p^(ord-1) if inverse wasn't explicitly supplied
      let cur = g.perm;
      let ord = 1;
      while (!isIdentityPerm(cur) && ord < 256) {
        cur = composePerm(cur, g.perm);
        ord++;
      }
      if (ord === 2) {
        g.invIdx = i;
      } else {
        const idx = gens.length;
        permKeyMap.set(ik, idx);
        gens.push({
          perm: g.invPerm,
          invPerm: g.perm,
          move: { repeatMove: g.move, times: ord - 1 },
          invMove: g.move,
          invIdx: i,
        });
        g.invIdx = idx;
      }
    }
  }
  for (let i = 0; i < gens.length; i++) {
    if (gens[i].invIdx < 0) {
      const ik = permKey(gens[i].invPerm);
      gens[i].invIdx = permKeyMap.get(ik) ?? i;
    }
  }
  const invGenOf = Int32Array.from(gens, g => g.invIdx);
  const atomWords = gens.map((g, i) => atomWord(i, g.invIdx));
  // Link mutual inverses cleanly
  for (let i = 0; i < gens.length; i++) {
    const j = invGenOf[i];
    atomWords[i].inv = atomWords[j];
  }

  const hashPerm = makeZobrist(degree, degree);

  // Build Bidirectional Goal Ball on permutations around identity
  const goalBallLimit = options.goalBallStates ?? 25000;
  const permGoalBall = (() => {
    const table = new Map(); // hash -> { perm, depth, toGoalGenIdx }
    table.set(hashPerm(identity), { perm: identity, depth: 0, toGoalGenIdx: -1 });
    let frontier = [identity];
    let radius = 0;
    let complete = false;
    for (let d = 1; d <= 16; d++) {
      const next = [];
      let stopped = false;
      for (let fi = 0; fi < frontier.length; fi++) {
        const cur = frontier[fi];
        for (let gi = 0; gi < gens.length; gi++) {
          const nxt = composePerm(cur, gens[gi].perm);
          const h = hashPerm(nxt);
          if (!table.has(h)) {
            if (table.size >= goalBallLimit) { stopped = true; break; }
            table.set(h, { perm: nxt, depth: d, toGoalGenIdx: invGenOf[gi] });
            next.push(nxt);
          }
        }
        if (stopped) break;
      }
      if (stopped) break;
      radius = d;
      frontier = next;
      if (!frontier.length) { complete = true; break; }
    }
    return { table, radius, complete };
  })();

  function extractBallSuffix(startPerm) {
    const out = [];
    let cur = startPerm;
    for (let step = 0; step < 32; step++) {
      if (isIdentityPerm(cur)) return out;
      const entry = permGoalBall.table.get(hashPerm(cur));
      if (!entry) return null;
      let same = true;
      for (let i = 0; i < degree; i++) if (entry.perm[i] !== cur[i]) { same = false; break; }
      if (!same || entry.toGoalGenIdx < 0) return null;
      out.push(entry.toGoalGenIdx);
      cur = composePerm(cur, gens[entry.toGoalGenIdx].perm);
    }
    return isIdentityPerm(cur) ? out : null;
  }

  function tryBidirectionalPermSolve(startPerm, maxFwdDepth = 5, maxFwdStates = 18000) {
    if (isIdentityPerm(startPerm)) return [];
    const direct = extractBallSuffix(startPerm);
    if (direct) return direct;
    if (permGoalBall.complete) return null;

    const seen = new Set([hashPerm(startPerm)]);
    let frontier = [{ perm: startPerm, path: [] }];
    for (let d = 1; d <= maxFwdDepth && frontier.length > 0; d++) {
      const next = [];
      for (let fi = 0; fi < frontier.length; fi++) {
        const node = frontier[fi];
        const lastG = node.path.length ? node.path[node.path.length - 1] : -1;
        for (let gi = 0; gi < gens.length; gi++) {
          if (lastG >= 0 && invGenOf[lastG] === gi) continue;
          const nxt = composePerm(node.perm, gens[gi].perm);
          const h = hashPerm(nxt);
          if (permGoalBall.table.has(h)) {
            const suf = extractBallSuffix(nxt);
            if (suf) return [...node.path, gi, ...suf];
          }
          if (d < maxFwdDepth && !seen.has(h) && seen.size < maxFwdStates) {
            seen.add(h);
            next.push({ perm: nxt, path: [...node.path, gi] });
          }
        }
      }
      frontier = next;
    }
    return null;
  }

  // Lazy Schreier-Sims + Commutator + Minkwitz Short-Word Stabilizer Chain
  let chainCache = null;

  function getChain() {
    if (chainCache) return chainCache;
    const maxMs = options.maxBuildMs ?? 8000;
    const t0 = performance.now();

    // Choose base points: moved points ordered by optional caller base first,
    // or by ascending color-multiplicity in each orbit if `options.homeColors` is supplied
    // (unique-color-in-orbit slots FIRST -> 0 branching; indistinguishable monochrome slots LAST!).
    const moved = [];
    const inBase = new Uint8Array(degree);
    if (Array.isArray(options.base)) {
      for (const pt of options.base) {
        if (pt >= 0 && pt < degree && !inBase[pt]) {
          if (gens.some(g => g.perm[pt] !== pt)) {
            inBase[pt] = 1;
            moved.push(pt);
          }
        }
      }
    } else if (options.homeColors && options.homeColors.length === degree) {
      const hc = options.homeColors;
      const compId = new Int32Array(degree).fill(-1);
      const multByPt = new Int32Array(degree).fill(1);
      let cid = 0;
      for (let s = 0; s < degree; s++) {
        if (compId[s] >= 0) continue;
        const q = [s];
        compId[s] = cid++;
        for (let h = 0; h < q.length; h++) {
          const u = q[h];
          for (let gi = 0; gi < gens.length; gi++) {
            const v = gens[gi].perm[u];
            if (compId[v] < 0) { compId[v] = compId[s]; q.push(v); }
          }
        }
        const colorCounts = new Map();
        for (const u of q) colorCounts.set(hc[u], (colorCounts.get(hc[u]) ?? 0) + 1);
        for (const u of q) multByPt[u] = colorCounts.get(hc[u]);
      }
      const movedPts = [];
      for (let pt = 0; pt < degree; pt++) {
        if (gens.some(g => g.perm[pt] !== pt)) movedPts.push(pt);
      }
      movedPts.sort((a, b) => (multByPt[a] - multByPt[b]) || (a - b));
      for (const pt of movedPts) {
        inBase[pt] = 1;
        moved.push(pt);
      }
    }
    for (let pt = 0; pt < degree; pt++) {
      if (!inBase[pt] && gens.some(g => g.perm[pt] !== pt)) {
        inBase[pt] = 1;
        moved.push(pt);
      }
    }

    const base = Int32Array.from(moved);
    const numLevels = base.length;
    const basePosOf = new Int32Array(degree).fill(-1);
    for (let i = 0; i < numLevels; i++) basePosOf[base[i]] = i;

    const firstMovedLevel = perm => {
      for (let i = 0; i < numLevels; i++) {
        if (perm[base[i]] !== base[i]) return i;
      }
      return -1;
    };

    const levelGens = Array.from({ length: numLevels }, () => []);
    const levelGenHashes = Array.from({ length: numLevels }, () => new Set());

    function compactWordNode(w) {
      if (w.len <= 24) return w;
      const raw = expandWord(w, invGenOf, 2000000);
      if (raw.length === 0) return EMPTY_WORD;
      // Erase state-trajectory loops from identity so strong-generator words never grow as 2^k
      const visited = new Map([[hashPerm(identity), 0]]);
      const pruned = [];
      const states = [identity];
      let cur = identity;
      for (let i = 0; i < raw.length; i++) {
        const g = raw[i];
        if (pruned.length > 0 && invGenOf[pruned[pruned.length - 1]] === g) {
          pruned.pop();
          const popped = states.pop();
          visited.delete(hashPerm(popped));
          cur = states[states.length - 1];
          continue;
        }
        cur = composePerm(cur, gens[g].perm);
        const h = hashPerm(cur);
        if (visited.has(h)) {
          const keep = visited.get(h);
          if (keep < states.length) {
            let exact = true;
            const ref = states[keep];
            for (let q = 0; q < degree; q++) { if (ref[q] !== cur[q]) { exact = false; break; } }
            if (exact) {
              while (pruned.length > keep) {
                const poppedState = states.pop();
                visited.delete(hashPerm(poppedState));
                pruned.pop();
              }
              cur = states[keep];
              continue;
            }
          }
        }
        pruned.push(g);
        states.push(cur);
        visited.set(h, pruned.length);
      }
      // Rebuild balanced binary word tree from pruned atoms
      const buildBalanced = (lo, hi) => {
        if (lo >= hi) return EMPTY_WORD;
        if (hi - lo === 1) return atomWords[pruned[lo]];
        const mid = (lo + hi) >> 1;
        return joinWords(buildBalanced(lo, mid), buildBalanced(mid, hi));
      };
      return buildBalanced(0, pruned.length);
    }

    function addStrongGen(lvl, perm, invP, rawWord) {
      const h = hashPerm(perm);
      if (levelGenHashes[lvl].has(h)) return false;
      const word = compactWordNode(rawWord);
      levelGenHashes[lvl].add(h);
      levelGens[lvl].push({ perm, invPerm: invP, word });
      const ih = hashPerm(invP);
      if (!levelGenHashes[lvl].has(ih)) {
        levelGenHashes[lvl].add(ih);
        levelGens[lvl].push({ perm: invP, invPerm: perm, word: invertWord(word) });
      }
      return true;
    }

    for (let gi = 0; gi < gens.length; gi++) {
      const g = gens[gi];
      const lvl = firstMovedLevel(g.perm);
      if (lvl >= 0) addStrongGen(lvl, g.perm, g.invPerm, atomWords[gi]);
    }

    // Phase 0 (Minkwitz Pre-Seeding): Sift short random words & short commutators top-down
    // into an incremental transversal table BEFORE exact Schreier-Sims closure so deep stabilizer
    // levels start with short words (len <= 96) instead of cascading 2^k Schreier words!
    {
      const preTable = Array.from({ length: numLevels }, () => new Map());
      let pRng = 0x9E3779B9;
      const pRand = n => { pRng = (Math.imul(pRng, 1664525) + 1013904223) >>> 0; return pRng % n; };
      const preRounds = Math.min(2800, Math.max(900, numLevels * 45));
      const maxPreLen = 96;
      const siftSeed = (perm0, word0) => {
        let curP = perm0;
        let curW = word0;
        for (let i = 0; i < numLevels && curW.len <= maxPreLen; i++) {
          const b = base[i];
          const img = curP[b];
          if (img === b) continue;
          const tbl = preTable[i];
          const ex = tbl.get(img);
          if (!ex) {
            const invCur = invertPerm(curP);
            tbl.set(img, { perm: curP, invPerm: invCur, word: curW });
            if (levelGens[i].length < 24) addStrongGen(i, curP, invCur, curW);
            break;
          }
          if (curW.len + 2 < ex.word.len) {
            const invCur = invertPerm(curP);
            const old = ex;
            tbl.set(img, { perm: curP, invPerm: invCur, word: curW });
            if (levelGens[i].length < 28) addStrongGen(i, curP, invCur, curW);
            // Continue sifting the displaced element against the new shorter representative
            curP = composePerm(old.perm, invCur);
            curW = joinWords(old.word, invertWord(curW));
            continue;
          }
          curP = composePerm(curP, ex.invPerm);
          curW = joinWords(curW, invertWord(ex.word));
        }
      };

      for (let r = 0; r < preRounds; r++) {
        if (performance.now() - t0 > maxMs * 0.35) break;
        if (r % 2 === 0 && gens.length >= 2) {
          // Short commutator [u, v] or conjugate w * [u, v] * w^-1
          let uP = identity, uW = EMPTY_WORD;
          let vP = identity, vW = EMPTY_WORD;
          const lu = 1 + pRand(3), lv = 1 + pRand(3);
          for (let s = 0; s < lu; s++) { const g = pRand(gens.length); uP = composePerm(uP, gens[g].perm); uW = joinWords(uW, atomWords[g]); }
          for (let s = 0; s < lv; s++) { const g = pRand(gens.length); vP = composePerm(vP, gens[g].perm); vW = joinWords(vW, atomWords[g]); }
          let cP = composePerm(composePerm(uP, vP), composePerm(invertPerm(uP), invertPerm(vP)));
          let cW = joinWords(joinWords(uW, vW), joinWords(invertWord(uW), invertWord(vW)));
          if (r % 4 === 0) {
            const cg = pRand(gens.length);
            cP = composePerm(composePerm(gens[cg].perm, cP), gens[cg].invPerm);
            cW = joinWords(joinWords(atomWords[cg], cW), atomWords[invGenOf[cg]]);
          }
          if (!isIdentityPerm(cP)) siftSeed(cP, cW);
        } else {
          let wP = identity, wW = EMPTY_WORD, last = -1;
          const len = 2 + pRand(10);
          for (let s = 0; s < len; s++) {
            let g = pRand(gens.length);
            if (last >= 0 && invGenOf[last] === g) g = (g + 1) % gens.length;
            wP = composePerm(wP, gens[g].perm);
            wW = joinWords(wW, atomWords[g]);
            last = g;
          }
          if (!isIdentityPerm(wP)) siftSeed(wP, wW);
        }
      }
    }

    // Dijkstra shortest-word transversal builder per level
    function buildTransversal(lvl, activeGens) {
      const root = base[lvl];
      const paths = new Map([[root, { perm: identity, invPerm: identity, word: EMPTY_WORD }]]);
      // Bucket/priority queue by word length
      const frontier = new Set([root]);
      while (frontier.size > 0) {
        let cur = -1;
        let bestCost = Infinity;
        for (const pt of frontier) {
          const c = paths.get(pt).word.len;
          if (c < bestCost) { bestCost = c; cur = pt; }
        }
        frontier.delete(cur);
        const curEntry = paths.get(cur);
        for (let k = 0; k < activeGens.length; k++) {
          const g = activeGens[k];
          const nxtPt = g.perm[cur];
          const newCost = curEntry.word.len + g.word.len;
          const existing = paths.get(nxtPt);
          if (existing && existing.word.len <= newCost) continue;
          const map = composePerm(curEntry.perm, g.perm);
          paths.set(nxtPt, {
            perm: map,
            invPerm: invertPerm(map),
            word: joinWords(curEntry.word, g.word),
          });
          frontier.add(nxtPt);
        }
      }
      return paths;
    }

    const levels = new Array(numLevels).fill(null);
    function rebuildRange(fromLvl, endLvl) {
      const accum = [];
      for (let i = numLevels - 1; i >= fromLvl; i--) {
        for (let k = 0; k < levelGens[i].length; k++) accum.push(levelGens[i][k]);
        if (i <= endLvl) {
          const sorted = accum.slice().sort((a, b) => a.word.len - b.word.len);
          levels[i] = { generators: sorted, paths: buildTransversal(i, sorted) };
        }
      }
    }

    // Complete Schreier-Sims chain strictly bottom-up (never rebuilding levels < i before reaching i!)
    for (let i = numLevels - 1; i >= 0; i--) {
      if (!levels[i]) rebuildRange(i, i);
      if (performance.now() - t0 > maxMs) break;
      const { generators: gs, paths } = levels[i];
      let addedAt = -1;
      outer: for (const [pt, pathEntry] of paths) {
        if (performance.now() - t0 > maxMs) break;
        for (let gk = 0; gk < gs.length; gk++) {
          const g = gs[gk];
          const targetEntry = paths.get(g.perm[pt]);
          if (pathEntry.word.len === 0 && targetEntry === pathEntry) continue;
          const factorPerms = [pathEntry.perm, g.perm, targetEntry.invPerm];
          const factorWords = [pathEntry.word, g.word, invertWord(targetEntry.word)];
          for (let j = i + 1; j < numLevels; j++) {
            let img = base[j];
            for (let f = 0; f < factorPerms.length; f++) img = factorPerms[f][img];
            if (img === base[j]) continue;
            const step = levels[j].paths.get(img);
            if (!step) {
              let residue = factorPerms[0];
              for (let f = 1; f < factorPerms.length; f++) residue = composePerm(residue, factorPerms[f]);
              let rWord = factorWords[0];
              for (let f = 1; f < factorWords.length; f++) rWord = joinWords(rWord, factorWords[f]);
              addStrongGen(j, residue, invertPerm(residue), rWord);
              rebuildRange(i, j);
              addedAt = j;
              break outer;
            }
            factorPerms.push(step.invPerm);
            factorWords.push(invertWord(step.word));
          }
        }
      }
      if (addedAt >= 0) {
        i = addedAt + 1;
      }
    }
    // Ensure any remaining unbuilt top levels are populated if maxMs hit
    for (let i = numLevels - 1; i >= 0; i--) {
      if (!levels[i]) rebuildRange(i, i);
    }

    // Minkwitz Short-Word Transversal Refinement Pass: sample random short words & commutators
    // and directly tighten bloated transversal entries!
    const minkwitzRounds = options.minkwitzRounds ?? 900;
    let rng = 0x12345678;
    const rand = n => { rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0; return rng % n; };
    let improvedCount = 0;
    for (let r = 0; r < minkwitzRounds; r++) {
      if (performance.now() - t0 > maxMs) break;
      // Build random short word of length 3..9 (or commutator of two length-2/3 words)
      let wPerm = identity;
      let wNode = EMPTY_WORD;
      if (r % 3 === 0 && gens.length >= 2) {
        // Random short commutator [u, v]
        let uP = identity, uW = EMPTY_WORD;
        let vP = identity, vW = EMPTY_WORD;
        const lu = 1 + rand(2), lv = 1 + rand(2);
        for (let s = 0; s < lu; s++) { const gIdx = rand(gens.length); uP = composePerm(uP, gens[gIdx].perm); uW = joinWords(uW, atomWords[gIdx]); }
        for (let s = 0; s < lv; s++) { const gIdx = rand(gens.length); vP = composePerm(vP, gens[gIdx].perm); vW = joinWords(vW, atomWords[gIdx]); }
        wPerm = composePerm(composePerm(uP, vP), composePerm(invertPerm(uP), invertPerm(vP)));
        wNode = joinWords(joinWords(uW, vW), joinWords(invertWord(uW), invertWord(vW)));
      } else {
        const len = 2 + rand(7);
        let last = -1;
        for (let s = 0; s < len; s++) {
          let gIdx = rand(gens.length);
          if (last >= 0 && invGenOf[last] === gIdx) gIdx = (gIdx + 1) % gens.length;
          wPerm = composePerm(wPerm, gens[gIdx].perm);
          wNode = joinWords(wNode, atomWords[gIdx]);
          last = gIdx;
        }
      }

      // Sift wPerm down the chain; whenever wNode is shorter than the existing transversal for cur[base[i]], adopt it!
      let curP = wPerm;
      let curW = wNode;
      for (let i = 0; i < numLevels && curW.len < 96; i++) {
        const b = base[i];
        const img = curP[b];
        if (img === b) continue;
        const existing = levels[i].paths.get(img);
        if (existing && curW.len + 2 < existing.word.len) {
          const invCur = invertPerm(curP);
          levels[i].paths.set(img, { perm: curP, invPerm: invCur, word: curW });
          improvedCount++;
          break;
        }
        if (!existing) break;
        curP = composePerm(curP, existing.invPerm);
        curW = joinWords(curW, invertWord(existing.word));
      }
    }

    // Only run full Dijkstra re-propagation on compact groups; on high-degree groups,
    // in-place Minkwitz transversal replacements already shorten sifting without O(L^2) rebuilds.
    if (improvedCount > 0 && numLevels <= 72 && performance.now() - t0 <= maxMs * 0.5) {
      for (let i = numLevels - 1; i >= 0; i--) {
        for (const [, entry] of levels[i].paths) {
          if (entry.word.len > 0 && entry.word.len <= 16) {
            addStrongGen(i, entry.perm, entry.invPerm, entry.word);
          }
        }
      }
      rebuildRange(0, numLevels - 1);
    }

    let order = 1n;
    for (let i = 0; i < numLevels; i++) order *= BigInt(levels[i].paths.size);
    chainCache = { base, levels, order, buildMs: performance.now() - t0 };
    return chainCache;
  }

  // Post-optimization: cancel inverses, collapse group cycles along prefix states, & run local bidirectional window replacement
  function compressGenSequence(startPerm, genIndices, maxPasses = 2, allowGoalBallShortcut = true) {
    if (genIndices.length <= 1) return genIndices.slice();

    // Pass 1: Loop/cycle erasure in group state trajectory!
    let seq = [];
    for (const g of genIndices) {
      if (seq.length > 0 && invGenOf[seq[seq.length - 1]] === g) seq.pop();
      else seq.push(g);
    }

    for (let pass = 0; pass < maxPasses && seq.length > 2; pass++) {
      // Erase any exact state revisits along the trajectory
      const states = [startPerm];
      const stateHashes = [hashPerm(startPerm)];
      const firstVisit = new Map([[stateHashes[0], 0]]);
      const pruned = [];
      let cur = startPerm;
      for (let i = 0; i < seq.length; i++) {
        const g = seq[i];
        cur = composePerm(cur, gens[g].perm);
        const h = hashPerm(cur);
        if (firstVisit.has(h)) {
          const idx = firstVisit.get(h);
          const prevSt = states[idx];
          let exact = true;
          for (let k = 0; k < degree; k++) if (prevSt[k] !== cur[k]) { exact = false; break; }
          if (exact) {
            for (let drop = states.length - 1; drop > idx; drop--) {
              if (firstVisit.get(stateHashes[drop]) === drop) firstVisit.delete(stateHashes[drop]);
            }
            pruned.length = idx;
            states.length = idx + 1;
            stateHashes.length = idx + 1;
            continue;
          }
        }
        pruned.push(g);
        states.push(cur);
        stateHashes.push(h);
        if (!firstVisit.has(h)) firstVisit.set(h, pruned.length);
      }
      seq = pruned;

      // Check if any intermediate state hits permGoalBall directly (only when startPerm is the actual state being solved to identity)
      if (allowGoalBallShortcut) {
        for (let idx = 0; idx < states.length; idx++) {
          const st = states[idx];
          if (permGoalBall.table.has(hashPerm(st)) && (seq.length - idx) > permGoalBall.radius) {
            const suf = extractBallSuffix(st);
            if (suf && idx + suf.length < seq.length) {
              seq = [...seq.slice(0, idx), ...suf];
              break;
            }
          }
        }
      }

      // Local window replacement (window = 6 -> replace with <= 2 moves when possible)
      if (seq.length <= 600 && gens.length <= 48) {
        const traj = [startPerm];
        for (let i = 0; i < seq.length; i++) traj.push(composePerm(traj[i], gens[seq[i]].perm));
        let changed = false;
        const win = 6;
        for (let i = 0; i + 3 <= seq.length; i++) {
          const j = Math.min(seq.length, i + win);
          const sA = traj[i], sB = traj[j];
          const hB = hashPerm(sB);
          let rep = null;
          // Check 1-move shortcut
          for (let g1 = 0; g1 < gens.length; g1++) {
            const p1 = composePerm(sA, gens[g1].perm);
            if (hashPerm(p1) === hB && p1.every((v, k) => v === sB[k])) { rep = [g1]; break; }
          }
          // Check 2-move shortcut if curLen >= 3
          if (!rep && j - i >= 3) {
            outer2: for (let g1 = 0; g1 < gens.length; g1++) {
              const p1 = composePerm(sA, gens[g1].perm);
              for (let g2 = 0; g2 < gens.length; g2++) {
                if (invGenOf[g1] === g2) continue;
                const p2 = composePerm(p1, gens[g2].perm);
                if (hashPerm(p2) === hB && p2.every((v, k) => v === sB[k])) { rep = [g1, g2]; break outer2; }
              }
            }
          }
          if (rep && rep.length < j - i) {
            seq = [...seq.slice(0, i), ...rep, ...seq.slice(j)];
            changed = true;
            break;
          }
        }
        if (!changed) break;
      } else {
        break;
      }
    }
    return seq;
  }

  function genIndicesToMoves(genIndices) {
    const out = [];
    for (const gi of genIndices) {
      const m = gens[gi].move;
      if (m && typeof m === 'object' && 'repeatMove' in m) {
        for (let r = 0; r < m.times; r++) out.push(m.repeatMove);
      } else {
        out.push(m);
      }
    }
    return out;
  }

  /**
   * Solve an exact permutation `perm` (`perm[homeSlot] = currentSlot`) to identity.
   */
  function solvePermutationState(rawPerm, opts = {}) {
    const t0 = performance.now();
    const perm = Uint16Array.from(rawPerm);
    if (isIdentityPerm(perm)) {
      return { solved: true, genIndices: [], moves: [], moveCount: 0, method: 'trivial', elapsedMs: 0 };
    }

    // 1. Fast Bidirectional BFS against Goal Ball
    const defaultMitmDepth = gens.length <= 20 ? 4 : gens.length <= 48 ? 2 : 1;
    const mitm = tryBidirectionalPermSolve(perm, opts.mitmFwdDepth ?? defaultMitmDepth);
    if (mitm) {
      const moves = genIndicesToMoves(mitm);
      return {
        solved: true,
        genIndices: mitm,
        moves,
        moveCount: moves.length,
        method: 'bidirectional-mitm',
        elapsedMs: performance.now() - t0,
      };
    }

    // 2. Sift through Commutator+Minkwitz Schreier-Sims Chain
    const chain = getChain();
    let rem = perm;
    const wordPieces = [];
    for (let i = 0; i < chain.base.length; i++) {
      const b = chain.base[i];
      const dest = rem[b];
      if (dest === b) continue;
      const step = chain.levels[i].paths.get(dest);
      if (!step) {
        return { solved: false, genIndices: null, moves: null, moveCount: -1, method: 'unreachable', elapsedMs: performance.now() - t0 };
      }
      rem = composePerm(rem, step.invPerm);
      wordPieces.push(invertWord(step.word));
    }
    if (!isIdentityPerm(rem)) {
      return { solved: false, genIndices: null, moves: null, moveCount: -1, method: 'unreachable-residue', elapsedMs: performance.now() - t0 };
    }

    let combinedWord = EMPTY_WORD;
    for (let i = 0; i < wordPieces.length; i++) combinedWord = joinWords(combinedWord, wordPieces[i]);
    const rawGenSeq = expandWord(combinedWord, invGenOf);
    const compressed = compressGenSequence(perm, rawGenSeq);
    const moves = genIndicesToMoves(compressed);
    return {
      solved: true,
      genIndices: compressed,
      moves,
      moveCount: moves.length,
      method: 'schreier-sims-minkwitz',
      elapsedMs: performance.now() - t0,
    };
  }

  /**
   * Solve a sticker-color array `currentColors` to `homeColors` (handles indistinguishable pieces
   * via Color-Orbit Coset Backtracking down the Schreier-Sims chain — ZERO hidden IDs!).
   */
  const colorHasherCache = new Map();
  function solveColorState(rawCurrentColors, rawHomeColors, opts = {}) {
    const t0 = performance.now();
    const curColors = Uint16Array.from(rawCurrentColors);
    const homeColors = Uint16Array.from(rawHomeColors);
    const colorsMatch = c => {
      for (let i = 0; i < degree; i++) if (c[i] !== homeColors[i]) return false;
      return true;
    };
    if (colorsMatch(curColors)) {
      return { solved: true, genIndices: [], moves: [], moveCount: 0, method: 'trivial-color', elapsedMs: 0 };
    }

    // 1. Short BFS check for shallow color scrambles
    {
      let maxColorVal = 1;
      for (let i = 0; i < degree; i++) {
        if (homeColors[i] + 1 > maxColorVal) maxColorVal = homeColors[i] + 1;
        if (curColors[i] + 1 > maxColorVal) maxColorVal = curColors[i] + 1;
      }
      let hashCol = colorHasherCache.get(maxColorVal);
      if (!hashCol) {
        hashCol = makeZobrist(degree, maxColorVal);
        colorHasherCache.set(maxColorVal, hashCol);
      }
      const seen = new Set([hashCol(curColors)]);
      let front = [{ col: curColors, path: [] }];
      const maxD = degree > 200 ? 1 : (gens.length <= 20 ? 4 : gens.length <= 48 ? 2 : 1);
      for (let d = 1; d <= maxD && front.length > 0 && seen.size < 12000; d++) {
        const next = [];
        for (let fi = 0; fi < front.length; fi++) {
          const node = front[fi];
          const last = node.path.length ? node.path[node.path.length - 1] : -1;
          for (let gi = 0; gi < gens.length; gi++) {
            if (last >= 0 && invGenOf[last] === gi) continue;
            const nc = applyPermToColors(node.col, gens[gi].perm);
            if (colorsMatch(nc)) {
              const seq = [...node.path, gi];
              const moves = genIndicesToMoves(seq);
              return { solved: true, genIndices: seq, moves, moveCount: moves.length, method: 'color-bfs', elapsedMs: performance.now() - t0 };
            }
            const h = hashCol(nc);
            if (d < maxD && !seen.has(h) && seen.size < 12000) {
              seen.add(h);
              next.push({ col: nc, path: [...node.path, gi] });
            }
          }
        }
        front = next;
      }
    }

    // 2. Color-Orbit Coset Backtracking down the Schreier-Sims stabilizer chain!
    const chain = getChain();
    const numLevels = chain.base.length;
    const chosenWords = [];
    let backtracks = 0;
    const maxBacktracks = opts.maxBacktracks ?? 8000;

    function dfsColor(lvl, colorsNow) {
      if (colorsMatch(colorsNow)) return true;
      if (lvl === numLevels) return false;
      const b = chain.base[lvl];
      const targetColor = homeColors[b];
      const paths = chain.levels[lvl].paths;

      // Collect all orbit slots `srcSlot` in paths whose current color equals targetColor:
      // Applying `step.invPerm` moves a sticker at `srcSlot` (`step.perm[b] = srcSlot`) back to `b`!
      const candidates = [];
      for (const [srcSlot, step] of paths) {
        if (colorsNow[srcSlot] === targetColor) {
          candidates.push({ srcSlot, step });
        }
      }
      if (candidates.length === 0) return false;
      // Prefer identity (srcSlot === b, 0 moves) first, then shortest transversal word!
      candidates.sort((u, v) => u.step.word.len - v.step.word.len);

      for (let ci = 0; ci < candidates.length; ci++) {
        const { step } = candidates[ci];
        const nextColors = step.word.len === 0 ? colorsNow : applyPermToColors(colorsNow, step.invPerm);
        chosenWords.push(invertWord(step.word));
        if (dfsColor(lvl + 1, nextColors)) return true;
        chosenWords.pop();
        if (++backtracks > maxBacktracks) return false;
      }
      return false;
    }

    if (!dfsColor(0, curColors)) {
      return { solved: false, genIndices: null, moves: null, moveCount: -1, method: 'color-coset-exhausted', elapsedMs: performance.now() - t0 };
    }

    let totalW = EMPTY_WORD;
    for (const w of chosenWords) totalW = joinWords(totalW, w);
    const rawSeq = expandWord(totalW, invGenOf);
    const compressed = compressGenSequence(identity, rawSeq, 1, false);
    const moves = genIndicesToMoves(compressed);
    return {
      solved: true,
      genIndices: compressed,
      moves,
      moveCount: moves.length,
      method: 'color-orbit-schreier-sims',
      elapsedMs: performance.now() - t0,
    };
  }

  return {
    degree,
    generatorCount: gens.length,
    goalBallSize: permGoalBall.table.size,
    goalBallRadius: permGoalBall.radius,
    goalBallComplete: permGoalBall.complete,
    getGroupOrder: () => getChain().order,
    solvePermutationState,
    solveColorState,
  };
}
