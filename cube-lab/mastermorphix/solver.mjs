import ThreeByThree from '../vendor/cubejs/solve.mjs';
import { parseMoves } from '../cube.mjs';
import { PictureState } from '../cube-display.mjs';
import { finishPicture } from '../picture-solver.mjs';

let initialized = false;
export function solve(history) {
  const cube = new ThreeByThree();
  const picture = new PictureState(3);
  for (const token of history) {
    cube.move(token);
    for (const move of parseMoves(token, 3)) picture.apply(move);
  }
  if (picture.isSolved()) return [];
  if (!initialized) { ThreeByThree.initSolver(); initialized = true; }
  const solution = [];
  for (const move of parseMoves(cube.solve(), 3)) {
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
