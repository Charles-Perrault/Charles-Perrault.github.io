import { Cube } from '../cube.mjs';
import { solveSmallCube } from '../small-cube-solver.mjs';
import { parseMoves } from '../cube.mjs';
import { PictureState } from '../cube-display.mjs';
import { finishPicture } from '../picture-solver.mjs';

export async function solve(history) {
  const cube = new Cube(3);
  const picture = new PictureState(3);
  for (const token of history) {
    for (const move of parseMoves(token, 3)) { cube.apply(move); picture.apply(move); }
  }
  if (picture.isSolved()) return [];
  let normalMoves;
  try { normalMoves = await solveSmallCube(cube); }
  catch (error) {
    // The bounded search can time out; retain a complete two-phase fallback.
    const { default: ThreeByThree } = await import('../vendor/cubejs/solve.mjs');
    ThreeByThree.initSolver();
    const fallback = new ThreeByThree();
    for (const token of history) fallback.move(token);
    normalMoves = parseMoves(fallback.solve(), 3);
  }
  const solution = [];
  for (const move of normalMoves) {
    picture.apply(move);
    solution.push(move);
  }
  finishPicture(picture, move => solution.push(move));
  // finishPicture updates its own state for fixed centers; verify the entire
  // sequence independently, including the original position.
  const check = new PictureState(3);
  for (const token of history) for (const move of parseMoves(token, 3)) check.apply(move);
  for (const move of solution) check.apply(move);
  if (!check.isSolved()) throw new Error('Mastermorphix solution verification failed.');
  return solution;
}
