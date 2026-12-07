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

export function solve(state, progress) {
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
      progress?.(((base === 3 ? 0 : rows.length) + col + 1) / (2 * rows.length));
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
  const slot = backDialSlot(n, count, mapped);
  return slot === mapped ? -state[mapped] : state[slot];
}

function backDialSlot(n, count, dial) {
  if (dial === 0 || dial === n - 1 || dial === count - n || dial === count - 1) return dial;
  return count + dial - Number(dial > 0) - Number(dial > n - 1) - Number(dial > count - n);
}

export function solveLargeClock(n, state, progress) {
  if (n === 2) {
    const amount = mod(5 - state[0]) - 5;
    return amount ? [{ pins: [true], wheel: 0, amount }] : [];
  }
  const count = n * n;
  const coefficients = new Int8Array(8 * count);
  // Each anchored rectangle comes from setting just its pins to the side being
  // solved. Differencing four rectangles isolates one dial. Choose a corner
  // at least two rows and columns away so all four rectangles are legal.
  const farEnd = index => index < 2 || (index < n - 2 && index * 2 > n - 1);
  function addDial(cell, amount) {
    if (amount % 12 === 0) return;
    coefficients[cell] = mod(coefficients[cell] + amount);
    coefficients[cell - 1] = mod(coefficients[cell - 1] - amount);
    coefficients[cell - n] = mod(coefficients[cell - n] - amount);
    coefficients[cell - n - 1] = mod(coefficients[cell - n - 1] + amount);
  }
  for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
    const dial = row * n + col, backSlot = backDialSlot(n, count, dial);
    const bottom = farEnd(row), right = farEnd(col);
    const localRow = bottom ? n - 1 - row : row;
    const localCol = right ? n - 1 - col : col;
    const index = (2 * Number(bottom) + Number(right)) * count + localRow * n + localCol;
    addDial(index, -state[dial]);
    // The front pass handles the shared gears.
    if (backSlot !== dial) addDial(index + 4 * count, state[backSlot]);
    if (col === n - 1 && (row + 1) % Math.max(1, Math.floor(n / 20)) === 0) progress?.((row + 1) / (9 * n - 8));
  }
  const moves = [];
  for (let group = 0; group < 8; group++) {
    const back = group >= 4, bottom = Boolean(group & 2), right = Boolean(group & 1);
    const wheel = (bottom ? (n - 1) * (n - 2) : 0) + (right ? n - 2 : 0);
    for (let row = 1; row < n; row++) {
      for (let col = 1; col < n; col++) {
        const amount = mod(coefficients[group * count + row * n + col] + 5) - 5;
        if (!amount) continue;
        moves.push({ back, wheel, amount, rectangle: {
          top: bottom ? n - 1 - row : 0,
          bottom: bottom ? n - 1 : row,
          left: right ? n - 1 - col : 0,
          right: right ? n - 1 : col,
        } });
      }
      if ((row % Math.max(1, Math.floor(n / 20))) === 0 || row === n - 1) {
        progress?.((n + group * (n - 1) + row) / (9 * n - 8));
      }
    }
  }
  return moves;
}

export function largeClockPins(n, { back, rectangle: { top, bottom, left, right } }) {
  const width = n - 1, pins = Array(width * width).fill(back);
  for (let row = top; row < bottom; row++) {
    pins.fill(!back, row * width + left, row * width + right);
  }
  return pins;
}

export function turnRectangles(state, n, moves) {
  const count = n * n;
  if (moves.length < 8) {
    for (const { back, amount, rectangle: { top, bottom, left, right } } of moves) {
      for (let row = top; row <= bottom; row++) for (let col = left; col <= right; col++) {
        const dial = row * n + col, slot = back ? backDialSlot(n, count, dial) : dial;
        state[slot] += slot === dial ? amount : -amount;
      }
    }
    return;
  }

  // Apply a frame's worth of rectangular turns with four marks per move,
  // followed by a prefix sum over each face.
  const width = n + 1, area = width * width;
  const changes = new Int32Array(2 * area);
  for (const { back, amount, rectangle: { top, bottom, left, right } } of moves) {
    const start = back ? area : 0;
    changes[start + top * width + left] += amount;
    changes[start + top * width + right + 1] -= amount;
    changes[start + (bottom + 1) * width + left] -= amount;
    changes[start + (bottom + 1) * width + right + 1] += amount;
  }
  for (const back of [false, true]) {
    const start = back ? area : 0;
    for (let row = 0; row < n; row++) {
      let horizontal = 0;
      for (let col = 0; col < n; col++) {
        const index = start + row * width + col;
        horizontal += changes[index];
        changes[index] = horizontal + (row ? changes[index - width] : 0);
        const dial = row * n + col, slot = back ? backDialSlot(n, count, dial) : dial;
        state[slot] += slot === dial ? changes[index] : -changes[index];
      }
    }
  }
}
