import { cubeSlots } from '../helicopter-cube/model.mjs';
import { restoreShape } from '../helicopter-cube/shape.mjs';
import { solveHelicopter } from '../helicopter-cube/solver.mjs';
import { edges, isSolved, move, pieceCount } from './model.mjs';

/**
 * Glue-preserving Curvy Copter reduction. The center/corner geometry has the
 * same move graph as Helicopter; unlike Helicopter, the 12 edge rotors are
 * visible and must be oriented. Every planned turn is replayed through the
 * curved-piece legality check. The final gate checks the extra rotor colors
 * as well as the entire center/corner state.
 */
export function solveCurvyCopter(snapshot, report = () => {}) {
  if (!Array.isArray(snapshot?.poses) || snapshot.poses.length !== pieceCount - edges.length ||
      !snapshot.poses.every(pose => Array.isArray(pose) && pose.length === 3 &&
        pose.every(vector => Array.isArray(vector) && vector.length === 3 && vector.every(Number.isFinite))) ||
      snapshot.rotors?.length !== edges.length ||
      !Array.from(snapshot.rotors).every(rotor => Number.isInteger(rotor) && rotor >= 0 && rotor <= 5)) {
    throw new Error('Invalid Curvy Copter snapshot.');
  }
  let state = {poses:snapshot.poses, rotors:Uint8Array.from(snapshot.rotors)};
  const solution = [];
  const apply = word => {
    for (const command of word) {
      state = move(state, command);
      solution.push(command);
    }
  };
  if (!cubeSlots(state)) {
    report('Restoring cube shape', undefined);
    apply(restoreShape(state, count => report('Restoring cube shape · ' + count + ' shapes checked', undefined)));
  }

  report('Orienting the visible edge rotors', .25);
  for (const edge of edges.keys()) {
    if (state.rotors[edge] === 3) apply([{edge, angle:Math.PI}]);
  }
  // After edge orientation the physical corner permutation is even. The
  // constructive corner and center algorithms then preserve each rotor
  // (every base word contributes an even number of half turns per axis,
  // and mixed-center algorithms are conjugates of a commutator).
  apply(solveHelicopter(state, (stage, fraction) => {
    if (stage === 'Restoring aligned axes') return;
    if (stage === 'Solution verified') return;
    report(stage, Number.isFinite(fraction) ? .26 + .68 * fraction : undefined);
  }));
  if (!isSolved(state)) throw new Error('The Curvy Copter solution did not restore all pieces and edge rotors.');
  report('Solution verified', 1);
  return solution;
}
