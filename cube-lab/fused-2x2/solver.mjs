import { solvePocketCube } from '../pocket-cube.mjs';
import { fromNotation, isSolved, projectPieces, turnPieces } from './model.mjs';

export function solveFused(snapshot, report = () => {}) {
  const projected = projectPieces(snapshot);
  report(.05, 'Solving core A');
  const a = solvePocketCube(projected[0]).map(move => fromNotation(0, move));
  report(.55, 'Solving core B');
  const b = solvePocketCube(projected[1]).map(move => fromNotation(1, move));
  const moves = [...a, ...b];
  report(.9, 'Checking both cores');
  const verified = structuredClone(snapshot);
  for (const move of moves) turnPieces(verified, move);
  if (!isSolved(verified)) throw new Error('Fused 2×2 solution failed geometric replay.');
  report(1, 'Solution ready');
  return moves;
}
