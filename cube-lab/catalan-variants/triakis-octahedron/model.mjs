// [#3294] Triakis Octahedron — Independent Closed-Form Static-Axis Polyhedral Model
//
// Pinned public reference:
//   Archive: https://pmetro.su/pCubes.zip (sha256: c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3)
//   Shard 6/10 (k=5, [2922, 3507)) index: 3294
//   XML path: Puzzles/Other forms/Catalan Solids/Triakis Octahedron/Triakis Octahedron.xml
//   XML SHA-256: 6f8b544041d1eed53a806bd81fb0ba6faf1ab9e560d6494cc8d703ea5bb256e1
//
// Mathematical Derivation (zero Script/DSL execution, zero copied mesh tables):
//   - Outer shell: 24-color Catalan Triakis Octahedron with W = 0.75, P = 3*(sqrt(2) - 1),
//     constructed as the intersection of 24 canonical truncated-cube dual half-spaces
//     `perm(±(1+sqrt(2)), ±(1+sqrt(2)), ±1) · x <= (1+sqrt(2)) * W`.
//   - 3 Cartesian axes `(1,0,0)`, `(0,1,0)`, `(0,0,1)`:
//       TurningAngles = pi/2 (±90°)
//       D = (W / 3) * P = (sqrt(2) - 1) * W
//       PlaneDistances = [-D, +D], FixedLayers = [1] (stationary central core).
//     Because x = ±D, y = ±D, z = ±D intersect at the 8 cubic apices `(±D, ±D, ±D)`,
//     the 8 corner octants vanish and the shell partitions into 18 painted pieces
//     (6 four-color vertex pyramid centers + 12 two-color edges) plus 1 unpainted core.
//   - Solved goal: upstream declares `<SaveSolvedState/>` + `CheckSolved="CheckSavedStates"`
//     (`solvedMode: 'saved-states'`), which is also 100% equivalent to `coplanar-faces`
//     because every painted piece carries 2 or 4 distinct face colors around the fixed core.

import { splitPartsAcrossPlanes, vNorm } from '../shared/math3d.mjs';
import { buildTriakisOctahedronShell } from './shell.mjs';
import { StaticPolyhedralSimulator } from '../shared/static-mechanism.mjs';

// This source saves the exact solved configuration rather than using only
// the default coplanar-color criterion.
class TriakisSimulator extends StaticPolyhedralSimulator {
  isSolved(tol = 1e-5) {
    return this.isIdentityPose(tol);
  }
}

export const TRIAKIS_OCTAHEDRON_SOURCE = Object.freeze({
  id: 'triakis-octahedron',
  name: 'Triakis Octahedron',
  shardIndex: 3294,
  sourcePath:
    'Puzzles/Other forms/Catalan Solids/Triakis Octahedron/Triakis Octahedron.xml',
  sourceSha256: '6f8b544041d1eed53a806bd81fb0ba6faf1ab9e560d6494cc8d703ea5bb256e1',
  inventor: 'Andreas Nortmann',
  museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=3381',
  dedupNote:
    'No Triakis Octahedron (24-face Catalan dual of truncated cube) exists in public cube-lab/ or Batches 1–2; apex-passing ±(√2−1)·W cuts eliminate corner octants and give 4-color visible center pyramids.',
});

export function createTriakisOctahedronModel() {
  const W = 0.75;
  const P = 3 * (Math.sqrt(2) - 1);
  const D = (W / 3) * P;
  const stepAngle = Math.PI * 0.5;

  const rawAxes = [
    ['X', [1, 0, 0]],
    ['Y', [0, 1, 0]],
    ['Z', [0, 0, 1]],
  ];

  const { shell, homeFacePlanes } = buildTriakisOctahedronShell(W);

  const cutPlanes = [];
  for (const [, raw] of rawAxes) {
    const unitNorm = vNorm(raw);
    cutPlanes.push({ unitNorm, dist: -D }, { unitNorm, dist: D });
  }
  const parts = splitPartsAcrossPlanes([shell], cutPlanes);

  return new TriakisSimulator({
    ...TRIAKIS_OCTAHEDRON_SOURCE,
    parts,
    homeFacePlanes,
    axes: rawAxes.map(([name, norm]) => ({
      name,
      norm,
      turningAngle: stepAngle,
      planeDistances: [-D, D],
      fixedLayers: [1],
    })),
  });
}
