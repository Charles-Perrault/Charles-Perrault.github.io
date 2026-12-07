const names = ['X', 'Y', 'Z', 'W', 'V', 'U', 'T', 'S', 'R', 'Q'];
export function stickerIndex(n, dimensions, cell, coords) {
  let offset = 0;
  for (let a = 0; a < dimensions; a++) if (a !== (cell >> 1)) offset = offset * n + coords[a];
  return cell * n ** (dimensions - 1) + offset;
}
export function highCube(n, dimensions) {
  if (!Number.isInteger(dimensions) || dimensions < 5 || dimensions > 10 || !Number.isSafeInteger(n) || n < 2) throw new Error('Enter a whole size of at least 2.');
  const area = n ** (dimensions - 1), count = 2 * dimensions * area;
  if (count > 2 ** 32) throw new RangeError('This size exceeds the sticker indexing capacity.');
  const home = Uint8Array.from({ length: count }, (_, id) => Math.floor(id / area));
  const state = home.slice(), next = home.slice(), moves = [], permutations = new Map();
  const cacheBudget = 64 * 1024 ** 2;
  let cacheBytes = 0;
  for (let a = 0; a < dimensions; a++) for (let b = a + 1; b < dimensions; b++)
    for (let c = 0; c < dimensions; c++) if (c !== a && c !== b)
      for (let layer = 0; layer < n; layer++) moves.push({ a, b, c, layer, name: `${names[a]}${names[b]} · ${names[c]} ${layer + 1}` });
  function destination(id, { a, b, c, layer }, direction) {
    const cell = Math.floor(id / area), axis = cell >> 1, positive = !(cell % 2), p = Array(dimensions);
    let offset = id % area;
    for (let i = dimensions - 1; i >= 0; i--) {
      p[i] = i === axis ? (positive ? n - 1 : 0) : offset % n;
      if (i !== axis) offset = Math.floor(offset / n);
    }
    if (p[c] !== layer) return id;
    const pa = p[a], pb = p[b];
    p[a] = direction > 0 ? n - 1 - pb : pb;
    p[b] = direction > 0 ? pa : n - 1 - pa;
    const destAxis = axis === a ? b : axis === b ? a : axis;
    const destPositive = axis === (direction > 0 ? b : a) ? !positive : positive;
    return stickerIndex(n, dimensions, 2 * destAxis + Number(!destPositive), p);
  }
  function permutationFor(move) {
    let permutation = permutations.get(move);
    if (permutation) {
      permutations.delete(move);
      permutations.set(move, permutation);
      return permutation;
    }
    const sliced = (2 * dimensions - 2) * area / n;
    const outer = move.layer === 0 || move.layer === n - 1;
    const sources = new Uint32Array(sliced + (outer ? area : 0));
    const targets = new Uint32Array(sources.length);
    let used = 0;
    const record = id => {
      const to = destination(id, move, 1);
      if (to !== id) { sources[used] = id; targets[used++] = to; }
    };
    for (let cell = 0; cell < 2 * dimensions; cell++) {
      const normal = cell >> 1, face = cell * area;
      if (normal === move.c) {
        if (move.layer === (cell % 2 ? 0 : n - 1)) {
          for (let i = 0; i < area; i++) record(face + i);
        }
      } else {
        const digit = move.c - Number(normal < move.c);
        const stride = n ** (dimensions - 2 - digit);
        for (let base = move.layer * stride; base < area; base += n * stride) {
          for (let i = 0; i < stride; i++) record(face + base + i);
        }
      }
    }
    permutation = [sources.subarray(0, used), targets.subarray(0, used)];
    const bytes = 2 * sources.byteLength;
    if (bytes <= cacheBudget) {
      while (cacheBytes + bytes > cacheBudget) {
        const oldest = permutations.keys().next().value;
        cacheBytes -= 2 * permutations.get(oldest)[0].buffer.byteLength;
        permutations.delete(oldest);
      }
      permutations.set(move, permutation);
      cacheBytes += bytes;
    }
    return permutation;
  }
  return { n, dimensions, home, state, moves, destination, permutationFor, turn(move, direction) {
    const permutation = permutationFor(move);
    const [sources, targets] = direction > 0 ? permutation : [permutation[1], permutation[0]];
    for (let i = 0; i < sources.length; i++) next[i] = state[sources[i]];
    for (let i = 0; i < targets.length; i++) state[targets[i]] = next[i];
  } };
}
