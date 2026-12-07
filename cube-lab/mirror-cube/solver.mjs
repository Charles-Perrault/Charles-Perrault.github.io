import { Cube, parseMoves, solvedColors } from '../cube.mjs';
import { isLegalTurn, isSolved, validSize } from './model.mjs?v=4';

// Solve the shape in its original frame. A rigid rotation does not alter the
// shape, but returning the frame keeps the camera and exact geometry stable.
function restoreFrame(cube, sample, apply) {
  const key = state => solvedColors.map((_, face) => state.stickerAt(face, sample, sample)).join(',');
  const goal = solvedColors.join(',');
  const start = key(cube);
  if (start === goal) return;
  const queue = [{cube: cube.clone(), path: []}], seen = new Set([start]);
  for (const node of queue) {
    for (const axis of [0, 1, 2]) for (const turns of [-1, 1, 2]) {
      const move = {axis, layer: 0, endLayer: cube.size - 1, turns};
      const draft = node.cube.clone();
      draft.apply(move);
      const id = key(draft);
      if (seen.has(id)) continue;
      const path = [...node.path, move];
      if (id === goal) {
        path.forEach(apply);
        return;
      }
      seen.add(id);
      queue.push({cube: draft, path});
    }
  }
  throw new Error('Mirror Cube colors do not form a valid cube orientation.');
}

let ThreeByThree;
function faceletString(cube) {
  let result = '';
  for (let face = 0; face < 6; face++) for (let row = 0; row < cube.size; row++) for (let col = 0; col < cube.size; col++) {
    result += 'URFDLB'[solvedColors.indexOf(cube.stickerAt(face,row,col))];
  }
  return result;
}

export async function solveMirror({size = 3, faces, orientations}, report = () => {}) {
  if (!validSize(size)) throw new RangeError('Mirror Cube size must be an exact whole number of 2 or greater.');
  if (!Array.isArray(faces) || faces.some(face => !face?.slice)) throw new Error('Missing Mirror Cube pieces.');
  const cube = new Cube(size, faces.map(face => face.slice()), orientations?.slice());
  const counts = new Uint32Array(6);
  for (const face of cube.faces) for (const color of face) {
    if (color >= counts.length) throw new Error('Invalid Mirror Cube piece identity.');
    counts[color]++;
  }
  if (counts.some(count => count !== size*size)) throw new Error('Incorrect Mirror Cube piece counts.');
  if (isSolved(cube)) return [];

  const solution = [];
  const apply = move => {
    if (!isLegalTurn(move, size)) throw new Error('Mirror Cube solution contained an invalid slice.');
    cube.apply(move);
    solution.push(move);
  };
  report(undefined, 'Planning mirror solution');
  if (!cube.isSolved()) {
    if (size === 2) {
      const {solveSmallCube} = await import('../small-cube-solver.mjs');
      for (const move of await solveSmallCube(cube)) apply(move);
    } else if (size === 3) {
      restoreFrame(cube, 1, apply);
      if (!cube.isSolved()) {
        if (!ThreeByThree) {
          ({default: ThreeByThree} = await import('../vendor/cubejs/solve.mjs'));
          ThreeByThree.initSolver();
        }
        for (const move of parseMoves(ThreeByThree.fromString(faceletString(cube)).solve(), size)) apply(move);
      }
    } else {
      const {solveCubeFast} = await import('../full-solver.mjs');
      let count = 0;
      const plan = solveCubeFast(cube, (phase, fraction) => {
        if (count++ % 32 === 0) report(fraction, phase === 'finish' ? 'Finishing mirror solution' : 'Reducing mirror cube');
      });
      for (const move of plan) apply(move);
    }
  }
  if (!cube.isSolved()) throw new Error('Mirror Cube solution did not restore the pieces.');
  report(.9, 'Verifying mirror shape');
  restoreFrame(cube, 0, apply);
  if (!isSolved(cube)) throw new Error('Mirror Cube solution did not restore the full shape.');
  report(1, 'Shape verified');
  return solution;
}
