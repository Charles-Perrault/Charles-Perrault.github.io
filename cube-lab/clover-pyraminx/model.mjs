import { BarrelState } from '../barrel/model.mjs';
import { solveBarrel } from '../barrel/solver.mjs';

export const inverse = move => ({...move, direction:-move.direction});

export class CloverState extends BarrelState {
  legal(move) {
    return move && Number.isInteger(move.axis) && move.axis >= 0 && move.axis < 3 &&
      (move.layer === 0 || move.layer === 2) && (move.direction === 1 || move.direction === -1);
  }
  turn(move) {
    return this.legal(move) && super.turn(move);
  }
}

// The physical puzzle shares the fixed-center, outer-turn supercube group;
// a loaded snapshot cannot contain any frame permutation of the centers.
export async function solveClover(snapshot, report = () => {}) {
  const state = new CloverState();
  if (!state.centerIds.every(id => {
    const position = snapshot?.pieces?.[id]?.position;
    return Array.isArray(position) && position.length === 3 && position.every((x,i) => x === state.pieces[id].position[i]);
  })) throw Error('Clover Pyraminx centers must remain on their original axes.');
  const plan = await solveBarrel(snapshot, (fraction, label) =>
    report(fraction,label.replaceAll('Barrel Cube','Clover Pyraminx')));
  Object.assign(state, structuredClone(snapshot));
  if (!plan.every(move=>state.turn(move)) || !state.solved) throw Error('Clover Pyraminx solution failed verification.');
  return plan;
}
