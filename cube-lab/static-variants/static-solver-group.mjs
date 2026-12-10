// Exact reachability test for imported states (deterministic Schreier-Sims).
// Independently written. The group acts on the points (part, class); an
// imported state is reachable iff some group element sends every home point
// (p, 0) to (p, s[p]). The base starts with all home points, so the test is a
// plain sift through the stabiliser chain.
const idPerm = n => { const a = new Int32Array(n); for (let i = 0; i < n; i++) a[i] = i; return a; };
const compose = (a, b) => { const r = new Int32Array(a.length); for (let i = 0; i < a.length; i++) r[i] = b[a[i]]; return r; }; // a then b
const invert = a => { const r = new Int32Array(a.length); for (let i = 0; i < a.length; i++) r[a[i]] = i; return r; };
const isId = a => { for (let i = 0; i < a.length; i++) if (a[i] !== i) return false; return true; };

export function buildChain(M) {
  const off = []; let n = 0;
  for (let p = 0; p < M.nP; p++) { off.push(n); n += M.nv[p]; }
  const gens = M.searchMoves.map(m => {
    const g = new Int32Array(n);
    for (let p = 0; p < M.nP; p++) for (let v = 0; v < M.nv[p]; v++) g[off[p] + v] = off[p] + m.t[p][v];
    return g;
  });
  const base = off.slice(); // home points first
  const S = base.map(() => []), orbits = [];
  const levelOf = g => { for (let i = 0; i < base.length; i++) if (g[base[i]] !== base[i]) return i; return -1; };
  const place = (g, from) => {
    let j = levelOf(g);
    if (j < 0) { const b = g.findIndex((x, i) => x !== i); base.push(b); S.push([]); orbits.push(null); j = base.length - 1; }
    for (let l = from; l <= j; l++) S[l].push(g);
    return j;
  };
  const orbit = i => {
    const tr = new Map([[base[i], idPerm(n)]]), q = [base[i]];
    for (let h = 0; h < q.length; h++) for (const s of S[i]) {
      const y = s[q[h]]; if (!tr.has(y)) { tr.set(y, compose(tr.get(q[h]), s)); q.push(y); }
    }
    return tr;
  };
  const strip = (g, from) => {
    for (let l = from; l < base.length; l++) {
      const tr = orbits[l], y = g[base[l]];
      if (!tr.has(y)) return { g, l };
      g = compose(g, invert(tr.get(y)));
    }
    return { g, l: base.length };
  };
  for (const g of gens) if (!isId(g)) place(g, 0);
  for (let i = 0; i < base.length; i++) orbits[i] = orbit(i);
  let i = base.length - 1;
  outer: while (i >= 0) {
    orbits[i] = orbit(i);
    for (const [beta, u] of orbits[i]) for (const s of S[i]) {
      const sg = compose(compose(u, s), invert(orbits[i].get(s[beta])));
      if (isId(sg)) continue;
      const r = strip(sg, i + 1);
      if (!isId(r.g)) {
        const j = place(r.g, i + 1);
        for (let l = i + 1; l <= j; l++) orbits[l] = orbit(l);
        i = j; continue outer;
      }
    }
    i--;
  }
  let order = 1n; for (const o of orbits) order *= BigInt(o.size);
  return { n, off, base, orbits, order, homeLevels: M.nP };
}

// Number of reachable visible states (orbit of the home tuple).
export function reachableCount(C) { let c = 1n; for (let i = 0; i < C.homeLevels; i++) c *= BigInt(C.orbits[i].size); return c; }

export function isReachable(C, s) {
  let target = Array.from(s, (v, p) => C.off[p] + v);
  for (let i = 0; i < C.homeLevels; i++) {
    const tr = C.orbits[i], u = tr.get(target[i]);
    if (!u) return false;
    const ui = invert(u);
    target = target.map(x => ui[x]);
  }
  return true;
}
