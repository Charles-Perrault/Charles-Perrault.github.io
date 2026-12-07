import { Cube } from '../cube.mjs';
import { GearCube, solveGear } from './model.mjs?v=4';
import { StickerIdentity, solveIdentities } from './identity-solver.mjs?v=2';
import { solveHalfTurns } from './half-solver.mjs?v=2';

const restoreCube = ({ size, faces, orientations }) => new Cube(size, faces, orientations);

self.onmessage = ({ data }) => {
  try {
    let plan;
    if (data.gear) {
      const cube = new GearCube(data.cube.size);
      cube.pieces = data.cube.pieces;
      plan = solveGear(cube);
    } else {
      const cube = restoreCube(data.cube);
      plan = data.channels ? solveIdentities(new StickerIdentity(cube.size, data.channels.map(restoreCube)))
        : solveHalfTurns(cube);
    }
    self.postMessage({ plan });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
