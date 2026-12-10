// Compact exact model of a StaticAxisPuzzle for state-only solving.
// Independently written. Built ONLY from the public StaticAxisPuzzle instance
// (its parts, rotation group, turn table, layerOf legality and sticker
// signature goal); no pCubes data or Script is read here.
//
// Reduction (every step is checked at build time, else the build throws):
//  * A part's pose decides its layer on every axis. A "cell" is that layer
//    vector. No part straddles any plane in any pose, so the engine's
//    'blocked' rule never fires, and each turn permutes the occupied cells of
//    its layer, so the 'empty layer' rule never fires: every turn in the
//    compact move list is legal in every reachable state.
//  * Visible class of (part, pose) = (cell, sorted sticker strings exactly as
//    StaticAxisPuzzle.signature formats them). Poses in one class stay in one
//    class under every turn (checked), so a state is one class index per part.
//  * Goal = StaticAxisPuzzle.isSolved: the sticker signature equals the home
//    signature under one of the 24 cube rotations. With distinct target
//    sticker strings this is per-part: every sticker of every part lies in the
//    target set. Goal states are enumerated explicitly.
import { StaticAxisPuzzle, cubeRotations } from './static-engine.mjs';

const q = v => { const r = Math.round(v * 1000); return Object.is(r, -0) ? 0 : r; };
const matKey = m => m.map(v => { const r = Math.round(v * 1e6); return Object.is(r, -0) ? 0 : r; }).join(',');

export function buildModel(def, { Engine = StaticAxisPuzzle, goalTransforms = null } = {}) {
  const E = new Engine(def);
  const nP = E.parts.length, nG = E.group.length, mul = E.mulTable;
  const inv = mul.map(row => row.indexOf(0));
  const axesN = E.axes.length;

  // --- per part/pose: cell (layer vector) and sticker strings
  const layerVec = [], stick = [];
  for (let p = 0; p < nP; p++) {
    layerVec.push([]); stick.push([]);
    for (let h = 0; h < nG; h++) {
      E.reset(); E.poses[p] = h;
      const lv = E.axes.map(ax => E.layerOf(ax.index, p));
      if (lv.includes(null)) throw new Error('part straddles a plane; exact compact model unsupported');
      layerVec[p].push(lv);
      const R = E.group[h];
      const ss = E.parts[p].faces.filter(f => f.color != null).map(f => {
        const c = [0, 1, 2].map(i => R[3 * i] * f.centroid[0] + R[3 * i + 1] * f.centroid[1] + R[3 * i + 2] * f.centroid[2]);
        const n = [0, 1, 2].map(i => R[3 * i] * f.normal[0] + R[3 * i + 1] * f.normal[1] + R[3 * i + 2] * f.normal[2]);
        return `${f.color}@${c.map(q)}/${n.map(q)}`;
      }).sort();
      stick[p].push(ss);
    }
  }
  E.reset();
  // cells
  const cellIds = new Map(), cellOfPose = layerVec.map(row => row.map(lv => {
    const k = lv.join(','); if (!cellIds.has(k)) cellIds.set(k, cellIds.size); return cellIds.get(k);
  }));
  const cellLayers = [...cellIds.keys()].map(k => k.split(',').map(Number));
  // classes
  const cls = [], rep = [], nv = [], classCell = [], classStickers = [];
  for (let p = 0; p < nP; p++) {
    const m = new Map(), c = new Uint8Array(nG), r = [];
    for (let h = 0; h < nG; h++) {
      const k = cellOfPose[p][h] + '#' + stick[p][h].join('|');
      if (!m.has(k)) { m.set(k, r.length); r.push(h); }
      c[h] = m.get(k);
    }
    if (r.length > 255) throw new Error('too many classes');
    cls.push(c); rep.push(r); nv.push(r.length);
    classCell.push(r.map(h => cellOfPose[p][h]));
    classStickers.push(r.map(h => stick[p][h]));
  }
  const homeCells = new Set(E.parts.map((_, p) => cellOfPose[p][0]));
  if (homeCells.size !== nP) throw new Error('two parts share a cell at home');

  // rotation table on classes for the parts whose cell satisfies `sel(cell)`
  const tableFor = (g, sel) => {
    const t = [];
    for (let p = 0; p < nP; p++) {
      const row = new Uint8Array(nv[p]);
      for (let h = 0; h < nG; h++) {
        const v = cls[p][h], to = sel(cellOfPose[p][h]) ? cls[p][mul[g][h]] : v;
        if (h === rep[p][v]) row[v] = to; else if (row[v] !== to) throw new Error('class not closed under turn');
      }
      t.push(row);
    }
    return t;
  };

  // --- moves: every elementary turn {axis, layer, dir} the engine offers
  const moves = [];
  for (const ax of E.axes) for (let l = 0; l < ax.layers; l++) for (const dir of [1, -1]) {
    if (ax.fixed.has(l) || !(ax.turning[l] > 0)) continue;
    const g = E.turnIndex.get(`${ax.index}:${l}:${dir}`);
    const sel = c => cellLayers[c][ax.index] === l;
    // legality is state independent: the turn permutes the home cells of its layer
    const layerCells = [...homeCells].filter(sel);
    if (!layerCells.length) throw new Error('empty layer at home');
    const t = tableFor(g, sel);
    for (let p = 0; p < nP; p++) for (let v = 0; v < nv[p]; v++) if (!homeCells.has(classCell[p][t[p][v]])) throw new Error('turn leaves home cell set');
    moves.push({ axis: ax.index, layer: l, dir, g, t, id: moves.length });
  }
  const sameT = (a, b) => a.t.every((row, p) => row.every((x, v) => x === b.t[p][v]));
  for (const m of moves) {
    m.dup = moves.findIndex(o => o.id < m.id && sameT(o, m));
    m.inverse = moves.findIndex(o => o.axis === m.axis && o.layer === m.layer && o.dir === -m.dir);
  }
  // distinct-effect moves for search (a 180° turn with dir -1 duplicates dir +1)
  const searchMoves = moves.filter(m => m.dup < 0);
  for (const m of searchMoves) m.inv = searchMoves.findIndex(o => sameT(o, moves[m.inverse]));

  // --- goal: per cube rotation T, allowed classes per part
  const goalOk = [];
  // goalTransforms(E) must list the matrices T for which the engine's own
  // isSolved accepts signature(T) (default: the 24 cube rotations).
  for (const T of goalTransforms ? goalTransforms(E) : cubeRotations()) {
    const target = E.signature(T).split('|').filter(Boolean);
    const set = new Set(target);
    if (set.size !== target.length) throw new Error('duplicate target sticker strings');
    const ok = classStickers.map(rows => rows.map(ss => ss.every(s => set.has(s))));
    goalOk.push({ T, ok, count: target.length });
  }
  // enumerate goal states (cartesian product of allowed classes, cell-disjoint, sticker count exact)
  const goals = new Map();
  for (const { ok, count } of goalOk) {
    const choice = ok.map(row => row.map((x, v) => (x ? v : -1)).filter(v => v >= 0));
    if (choice.some(c => !c.length)) continue;
    const total = choice.reduce((t, c) => t * c.length, 1);
    if (total > 4096) throw new Error('too many goal candidates');
    for (let i = 0; i < total; i++) {
      let x = i; const s = new Uint8Array(nP);
      for (let p = 0; p < nP; p++) { s[p] = choice[p][x % choice[p].length]; x = Math.floor(x / choice[p].length); }
      const cells = new Set([...s].map((v, p) => classCell[p][v]));
      const nst = [...s].reduce((t, v, p) => t + classStickers[p][v].length, 0);
      if (cells.size === nP && nst === count) goals.set(stateKey(s), s);
    }
  }
  const goalStates = [...goals.values()];
  if (!goalStates.length) throw new Error('no goal state');

  const M = { def, engine: E, nP, nG, mul, inv, cls, rep, nv, classCell, classStickers, cellLayers, homeCells,
    moves, searchMoves, goalOk, goalStates, tableFor };

  // --- whole-puzzle rotations realisable by turning every layer of one axis
  const allSel = () => true;
  const freeGens = E.axes.filter(ax => ax.fixed.size === 0 && ax.turning.every(a => a === ax.turning[0] && a > 0))
    .map(ax => E.turnIndex.get(`${ax.index}:0:1`));
  const globals = [0];
  for (let i = 0; i < globals.length; i++) for (const g of freeGens) { const h = mul[g][globals[i]]; if (!globals.includes(h)) globals.push(h); }
  M.globals = globals;
  M.globalT = globals.map(h => tableFor(h, allSel));
  const isGoal = s => M.goalSet.has(stateKey(s));
  M.goalSet = goals;
  M.isGoal = isGoal;
  // Frame fixing is exact only if every pose is a realisable whole-puzzle
  // rotation and the goal set is closed under those rotations.
  const goalClosed = goalStates.every(s => M.globalT.every(t => isGoal(applyT(t, s))));
  const R = nv.findIndex(n => n === nG);
  M.goalClosedUnderGlobals = goalClosed;
  if (globals.length === nG && goalClosed && R >= 0) {
    M.R = R;
    M.normT = rep[R].map(h => tableFor(inv[h], allSel));
    // frame move: a turn of the reference part's layer == inverse turn of the
    // complementary layers followed by a whole-puzzle rotation
    const homeR = cellOfPose[R][0];
    M.frameMoves = searchMoves.map(m => {
      const inRLayer = cellLayers[homeR][m.axis] === m.layer;
      if (!inRLayer) return { ...m, complement: false };
      return { ...m, t: tableFor(inv[m.g], c => cellLayers[c][m.axis] !== m.layer), complement: true };
    });
    M.frameGoals = new Map(goalStates.map(s => { const n = normalize(M, s); return [stateKey(n), n]; }));
  }
  return M;
}

export function applyT(t, s, out = new Uint8Array(s.length)) {
  for (let p = 0; p < s.length; p++) out[p] = t[p][s[p]];
  return out;
}
export function normalize(M, s) { return M.normT ? applyT(M.normT[s[M.R]], s) : s.slice(); }
export const stateKey = s => String.fromCharCode.apply(null, s);

// Import an engine snapshot (pose index per part, StaticAxisPuzzle group order)
// or rotation matrices; returns the class state. Throws on malformed input.
export function importPoses(M, input) {
  const E = M.engine;
  let poses = input;
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    if (Array.isArray(input.poses)) poses = input.poses;
    else if (Array.isArray(input.rotations)) {
      const idx = new Map(E.group.map((m, i) => [matKey(m), i]));
      poses = input.rotations.map(r => {
        if (!Array.isArray(r) || r.length !== 9 || !r.every(Number.isFinite)) throw new Error('bad rotation matrix');
        const k = matKey(r); if (!idx.has(k)) throw new Error('rotation not in puzzle group'); return idx.get(k);
      });
    } else throw new Error('state needs poses or rotations');
  }
  if (!Array.isArray(poses) || poses.length !== M.nP) throw new Error(`expected ${M.nP} part poses`);
  const s = new Uint8Array(M.nP), cells = new Set();
  poses.forEach((h, p) => {
    if (!Number.isInteger(h) || h < 0 || h >= M.nG) throw new Error(`bad pose for part ${p}`);
    s[p] = M.cls[p][h];
    const c = M.classCell[p][s[p]];
    if (!M.homeCells.has(c) || cells.has(c)) throw new Error('parts overlap or leave the body cells');
    cells.add(c);
  });
  return s;
}
