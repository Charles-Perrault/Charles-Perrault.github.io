// The solid 30°/60° wedges occupy one ring of twelve angular slots. The high bit
// of each wedge records which sticker face is up; the low bits record its ID.
export const HOME = Object.freeze({ ring: Object.freeze([0,0,1,2,2,3,4,4,5,6,6,7]), cap: 0 });
export const canFlip = ({ring}) => ring[11] !== ring[0] && ring[5] !== ring[6];
export const notation = move => move === 0 ? '/' : `(${move > 6 ? move - 12 : move})`;
export const invert = move => move === 0 ? 0 : 12 - move;
export const isSolved = state => state.cap === 0 && state.ring.every((value, i) => value === HOME.ring[i]);
export const key = state => state.ring.reduce((acc, value) => acc * 16 + value, state.cap);
export function decode(value) {
  const ring = Array(12);
  for (let i = 11; i >= 0; i--) {
    ring[i] = value % 16;
    value = Math.floor(value / 16);
  }
  return {ring, cap: value};
}
export function apply({ring, cap}, move) {
  if (!Number.isInteger(move) || move < 0 || move >= 12) throw Error('Unknown Floppy Super Square-1 move.');
  if (move > 0) {
    return {ring: ring.slice(12 - move).concat(ring.slice(0, 12 - move)), cap};
  }
  if (!canFlip({ring})) throw Error('Line up both opposing wedge gaps to flip.');
  const moved = ring.slice();
  for (let slot = 0; slot < 6; slot++) moved[slot] = ring[5 - slot] ^ 8;
  return {ring: moved, cap: cap ^ 1};
}
export function validate(state) {
  const invalid = () => {throw Error('Invalid Floppy Super Square-1 state.');};
  if (!state || ![0,1].includes(state.cap) || !Array.isArray(state.ring) || state.ring.length !== 12) invalid();
  const {ring} = state;
  const widths = Array(8).fill(0), entries = Array(8).fill(0);
  for (let i = 0; i < 12; i++) {
    const value = ring[i];
    if (!Number.isInteger(value) || value < 0 || value > 15) invalid();
    widths[value & 7]++;
    if (value !== ring[(i + 11) % 12]) entries[value & 7]++;
  }
  if (entries.some(n => n !== 1) || widths.some((n, id) => n !== (id % 2 ? 1 : 2))) invalid();
  return state;
}
export function planScramble(state, length = 18, random = Math.random) {
  const moves = [];
  while (moves.length < length) {
    const previous = moves.at(-1);
    const aligns = [];
    for (let step = 1; step < 12; step++) {
      const trial = apply(state, step);
      if (canFlip(trial)) aligns.push(step);
    }
    let move;
    if (previous > 0 && canFlip(state)) move = 0;
    else move = aligns[Math.floor(random() * aligns.length)];
    if (move === undefined) break;
    let next=apply(state,move);
    if (moves.length===length-1 && isSolved(next)) {
      move=move===1?2:1;
      next=apply(state,move);
    }
    moves.push(move);
    state=next;
  }
  return moves;
}
