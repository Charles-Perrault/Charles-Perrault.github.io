import { Cube } from '../cube.mjs';
import { GearCube, solveGear } from './model.mjs?v=4';
import { solveHalfTurns } from './orbit-solver.mjs';

const restoreCube = ({ size, faces, orientations }) => new Cube(size, faces, orientations);

self.onmessage = ({ data }) => {
  try {
    let plan;
    if (data.gear) {
      const cube = new GearCube(data.cube.size);
      cube.pieces = data.cube.pieces;
      plan = solveGear(cube);
      for (const move of plan) cube.turn(move.axis,move.direction,move.side);
      if(!cube.solved)throw new Error('Gear Cube solution did not replay to solved.');
    } else {
      const cube=restoreCube(data.cube);
      plan = solveHalfTurns(restoreCube(data.tracker));
      for(const move of plan){
        if(move.turns!==2)throw new Error('Gear Cube plan contains a non-half-turn move.');
        cube.apply(move);
      }
      if(!cube.isSolved())throw new Error('Gear Cube solution did not replay to solved.');
    }
    self.postMessage({ plan });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
