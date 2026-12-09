// Short solutions for the 3Ã—3 Clock.
//
// The baseline solves against one fixed basis of 14 turns, so it nearly always
// returns 13-14 turns. Here every legal turn is a candidate: a front turn
// moves the front quadrants of any non-empty set of "up" pins, a back turn the
// back quadrants of any non-empty set of "down" pins, 30 distinct gear vectors
// in all. A random order of the 30 columns is reduced greedily (Gauss-Jordan
// modulo 3 and modulo 4, a column becomes a pivot when it has a unit entry in
// an unused row), which always yields a basis that is invertible modulo 12.
// The unique solution in that basis often has several zero amounts. A fixed,
// seeded number of orders is tried and the solution with the fewest turns
// (then fewest dial-hours) is kept; it is never longer than the baseline.

import { gearVector, solve as basisSolve } from './puzzle.mjs?v=5';

const mod = (value, base) => (value % base + base) % base;

const MOVES = [];
for (let set = 1; set < 16; set++) {
  const wheel = [0, 1, 2, 3].find(pin => set >> pin & 1);
  MOVES.push({ pins: set, back: false, wheel });
  MOVES.push({ pins: 15 ^ set, back: true, wheel });
}
const COLUMNS = MOVES.map(({ pins, wheel }) => gearVector(pins, wheel));
const INVERSE3 = [0, 1, 2], INVERSE4 = [0, 1, 0, 3];

function random(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Solution modulo `base` using pivot columns in `order`; null if not full rank.
const MATRIX = { 3: [], 4: [] };
for (const base of [3, 4]) {
  for (let r = 0; r < 14; r++) {
    const row = new Int8Array(31);
    for (let c = 0; c < 30; c++) row[c] = mod(COLUMNS[c][r], base);
    MATRIX[base].push(row);
  }
}
const pivotCol = new Int8Array(14);

function reduce(state, order, base, inverse, out) {
  const rows = MATRIX[base].map((row, r) => { const copy = row.slice(); copy[30] = mod(-state[r], base); return copy; });
  const bias = base * base;
  let used = 0;
  out.fill(0);
  for (const col of order) {
    if (used === 14) break;
    let pivot = -1;
    for (let r = used; r < 14; r++) if (inverse[rows[r][col]]) { pivot = r; break; }
    if (pivot < 0) continue;
    const row = rows[pivot];
    rows[pivot] = rows[used];
    rows[used] = row;
    const unit = inverse[row[col]];
    if (unit !== 1) for (let j = 0; j < 31; j++) row[j] = row[j] * unit % base;
    for (let r = 0; r < 14; r++) {
      const other = rows[r], k = other[col];
      if (r === used || !k) continue;
      for (let j = 0; j < 31; j++) if (row[j]) other[j] = (other[j] - k * row[j] + bias) % base;
    }
    pivotCol[used++] = col;
  }
  if (used < 14) return false;
  for (let r = 0; r < 14; r++) out[pivotCol[r]] = rows[r][30];
  return true;
}

export function solveSmall(state, progress, { tries = 400, seed = 0x3c10c } = {}) {
  const baseline = basisSolve(state);
  const rng = random(seed);
  const a = new Int8Array(30), b = new Int8Array(30);
  const order = Array.from({ length: 30 }, (_, i) => i);
  let support = null;
  let best = null, bestCount = baseline.length, bestHours = baseline.reduce((s, m) => s + Math.abs(m.amount), 0);
  for (let t = 0; t < tries; t++) {
    for (let i = 29; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    // After a warm-up, half the orders start with the best support found so
    // far minus one random turn, which is pushed to the very end.
    if (support && t & 1) {
      const drop = support[Math.floor(rng() * support.length)];
      const front = support.filter(i => i !== drop);
      const rest = order.filter(i => i !== drop && !support.includes(i));
      order.splice(0, 30, ...front, ...rest, drop);
    }
    if (!reduce(state, order, 3, INVERSE3, a) || !reduce(state, order, 4, INVERSE4, b)) continue;
    let count = 0, hours = 0;
    for (let i = 0; i < 30; i++) {
      const amount = mod(4 * a[i] + 9 * b[i] + 5, 12) - 5;
      if (amount) { count++; hours += Math.abs(amount); }
    }
    if (count < bestCount || count === bestCount && hours < bestHours) {
      bestCount = count; bestHours = hours;
      support = [];
      for (let i = 0; i < 30; i++) if (mod(4 * a[i] + 9 * b[i], 12)) support.push(i);
      best = MOVES.map((move, i) => ({ ...move, amount: mod(4 * a[i] + 9 * b[i] + 5, 12) - 5 }))
        .filter(move => move.amount);
    }
    if ((t & 63) === 63) progress?.(t / tries);
  }
  progress?.(1);
  return best ?? baseline;
}
