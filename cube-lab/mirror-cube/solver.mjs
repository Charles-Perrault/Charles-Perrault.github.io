import { Cube, parseMoves, solvedColors } from '../cube.mjs';
import { isOuterTurn, isSolved } from './model.mjs';

const faces = 'URFDLB';
function shapeFacelets(cube) {
  let text = '';
  for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const index = solvedColors.indexOf(cube.stickerAt(f, r, c));
    if (index < 0) throw new Error('Mirror Cube position has an invalid piece identity.');
    text += faces[index];
  }
  return text;
}

let ThreeByThree;
export async function solveMirror({faces: stickers, orientations}, report = () => {}) {
  const cube = new Cube(3, stickers.map(face => face.slice()), orientations.slice());
  if (isSolved(cube)) return [];
  const solution = [];
  const apply = move => {
    if (!isOuterTurn(move)) throw new Error('Mirror Cube solution contained an invalid turn.');
    cube.apply(move);
    solution.push(move);
  };

  report(undefined, 'Planning mirror solution');
  if (!ThreeByThree) {
    ({default: ThreeByThree} = await import('../vendor/cubejs/solve.mjs'));
    ThreeByThree.initSolver();
  }
  const ordinary = ThreeByThree.fromString(shapeFacelets(cube));
  const moves = parseMoves(ordinary.solve(), 3);
  report(.9, 'Verifying mirror shape');
  for (const move of moves) apply(move);
  if (!isSolved(cube)) throw new Error('Mirror Cube solution did not restore the full shape.');
  report(1, 'Shape verified');
  return solution;
}
