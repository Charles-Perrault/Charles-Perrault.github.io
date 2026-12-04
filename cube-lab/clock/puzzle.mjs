const mod = (value, base = 12) => (value % base + base) % base;
const quadrants = [[0, 1, 3, 4], [1, 2, 4, 5], [3, 4, 6, 7], [4, 5, 7, 8]];
const corners = [0, 2, 6, 8];
const cross = [1, 3, 4, 5, 7];
export const mirror = index => index ^ 1;

// Both sides share the corner gears. Back cross dials have their own slots,
// indexed from the front so a wheel and its pin use the same physical index.
export function gearVector(pins, wheel) {
  const front = Boolean(pins & (1 << wheel));
  const vector = new Int8Array(14);
  for (const [pin, quadrant] of quadrants.entries()) {
    if (Boolean(pins & (1 << pin)) !== front) continue;
    for (const dial of quadrant) {
      const shared = corners.includes(dial);
      vector[shared || front ? dial : 9 + cross.indexOf(dial)] = front || shared ? 1 : -1;
    }
  }
  return vector;
}

export function turn(state, pins, wheel, amount) {
  gearVector(pins, wheel).forEach((sign, dial) => { state[dial] += sign * amount; });
}

export function dialHours(state, back, dial) {
  if (!back) return state[dial];
  const frontDial = dial + 2 - 2 * (dial % 3);
  return corners.includes(frontDial) ? -state[frontDial] : state[9 + cross.indexOf(frontDial)];
}

const family = [2, 8, 4, 1, 3, 10, 12, 5, 15];
const patterns = [...family.map(pins => ({ pins, back: false })),
  ...family.slice(4).map(pins => ({ pins: 15 ^ pins, back: true }))];
export const basis = patterns.map(({ pins, back }) => ({
  pins, back,
  wheel: corners.findIndex((_, pin) => Boolean(pins & (1 << pin)) !== back),
}));

export function scramble(random = Math.random) {
  return basis.map(move => ({ ...move, amount: Math.floor(random() * 12) - 5 })).filter(move => move.amount);
}

export const isSolved = state => state.every(hour => mod(hour) === 0);

export function solve(state) {
  const columns = basis.map(({ pins, wheel }) => gearVector(pins, wheel));
  // 12 is composite. Solve separately modulo 3 and 4, then combine
  // the residues so every returned wheel rotation is legal.
  function eliminate(base) {
    const rows = Array.from(state, (hour, row) =>
      [...columns.map(column => mod(column[row], base)), mod(-hour, base)]);
    for (let col = 0; col < rows.length; col++) {
      const pivot = rows.findIndex((row, i) => i >= col && (row[col] === 1 || row[col] === base - 1));
      if (pivot === -1) throw new Error('Cannot solve this Clock position.');
      [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
      const unit = rows[col][col];
      rows[col] = rows[col].map(value => mod(value * unit, base));
      rows.forEach((row, i) => {
        if (i === col) return;
        const coefficient = row[col];
        rows[i] = row.map((value, j) => mod(value - coefficient * rows[col][j], base));
      });
    }
    return rows.map(row => row.at(-1));
  }
  const a = eliminate(3), b = eliminate(4);
  return basis.map((move, i) => ({ ...move, amount: mod(4 * a[i] + 9 * b[i] + 5) - 5 }))
    .filter(move => move.amount);
}

// Larger clocks extend the four shared corner gears and connect overlapping
// 2×2 groups whose pins are on the same side.
export function genericVector(n, pins, wheel) {
  const count = n * n, width = n - 1, front = pins[wheel];
  const vector = new Int8Array(2 * count - 4);
  const corners = [0, n - 1, count - n, count - 1];
  const backSlot = dial => count + dial - corners.filter(corner => corner < dial).length;
  const seen = new Set([wheel]), queue = [wheel];
  for (let at = 0; at < queue.length; at++) {
    const pin = queue[at], row = Math.floor(pin / width), col = pin % width;
    for (const dial of [row * n + col, row * n + col + 1, (row + 1) * n + col, (row + 1) * n + col + 1]) {
      const shared = corners.includes(dial);
      vector[shared || front ? dial : backSlot(dial)] = front || shared ? 1 : -1;
    }
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const r = row + dr, c = col + dc, next = r * width + c;
      if (r >= 0 && r < width && c >= 0 && c < width && !seen.has(next) && pins[next] === front) {
        seen.add(next); queue.push(next);
      }
    }
  }
  return vector;
}
export function genericTurn(state, n, pins, wheel, amount) {
  genericVector(n, pins, wheel).forEach((sign, dial) => { state[dial] += sign * amount; });
}
export function genericDialHours(state, n, back, dial) {
  if (!back) return state[dial];
  const count = n * n, mapped = Math.floor(dial / n) * n + n - 1 - dial % n;
  const corners = [0, n - 1, count - n, count - 1];
  return corners.includes(mapped) ? -state[mapped] : state[count + mapped - corners.filter(corner => corner < mapped).length];
}
