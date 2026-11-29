import { solveHypercube } from './hyper-solver.mjs?v=2';
import { solveMoves } from './ndsolve.mjs';

// Interior slices cannot touch a corner. The extreme slices act on the
// corners exactly like the two slices of a 2×2×2×2.
export function cornerStickerIds(size) {
  const area = size ** 3;
  const last = size - 1;
  return Array.from({ length: 64 }, (_, id) => {
    const corner = id % 8;
    return Math.floor(id / 8) * area + last * (
      (corner >> 2) * size ** 2 + ((corner >> 1) & 1) * size + (corner & 1)
    );
  });
}

export function solveHyperCorners(puzzle, input = puzzle.state) {
  const { n, home } = puzzle;
  if (input.length !== home.length) throw new Error('Invalid 4D sticker count.');
  const cornerIds = cornerStickerIds(n);
  if (cornerIds.every(id => input[id] === home[id])) return [];
  const projected = Uint8Array.from(cornerIds, id => input[id]);
  const moves = solveHypercube(projected, solveMoves, 2);
  return moves.map(({ index, direction }) => ({
    index: Math.floor(index / 2) * n + (index % 2) * (n - 1),
    direction,
  }));
}
