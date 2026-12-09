// Rhombicinx — Shard 6/10 Entry #3131 (Batch 2)
// Pinned archive path: Puzzles/Other forms/Catalan Solids/Rhombic Dodecahedron/Rhombicinx.xml
// Pinned XML SHA-256:  066b8bd628dcef3674dfeeeb836aeb3b74b634d8fdf7c9a583cc178d59f14c92

import { splitPartsAcrossPlanes, vNorm } from '../shared/math3d.mjs';
import { buildRhombicDodecahedronShell } from '../shared/catalan-shells.mjs';
import { StaticPolyhedralSimulator } from '../shared/static-mechanism.mjs';

export const RHOMBICINX_SOURCE = Object.freeze({
  shardIndex: 3131,
  sourcePath: 'Puzzles/Other forms/Catalan Solids/Rhombic Dodecahedron/Rhombicinx.xml',
  sourceSha256: '066b8bd628dcef3674dfeeeb836aeb3b74b634d8fdf7c9a583cc178d59f14c92',
  figurePath: 'Figures/Rhombic Dodecahedron.xml',
  figureSha256: '17c5e590cd12b5f82c5f977c9053c137893bb8dcdd13f4fac1be6e21af03ea58',
  R: 0.7,
});

export function createRhombicinxModel() {
  const { R } = RHOMBICINX_SOURCE;
  const stepAngle = (2 * Math.PI) / 5;
  const mAngle = Math.atan(2);
  const ss = Math.sin(mAngle / 2);
  const cs = Math.cos(mAngle / 2);
  const D = ss * R;

  const axisDirs = [
    { name: 'F1', norm: vNorm([  0,  ss,  cs]) },
    { name: 'F2', norm: vNorm([  0, -ss,  cs]) },
    { name: 'F3', norm: vNorm([ ss,  cs,   0]) },
    { name: 'F4', norm: vNorm([-ss,  cs,   0]) },
    { name: 'F5', norm: vNorm([ cs,   0,  ss]) },
    { name: 'F6', norm: vNorm([ cs,   0, -ss]) },
  ];

  const { shell, homeFacePlanes } = buildRhombicDodecahedronShell(R);
  const cutPlanes = axisDirs.flatMap(({ norm }) => [
    { unitNorm: norm, dist: -D },
    { unitNorm: norm, dist:  D },
  ]);
  const parts = splitPartsAcrossPlanes([shell], cutPlanes);

  const axes = axisDirs.map(({ name, norm }) => ({
    name,
    norm,
    planeDistances: [-D, D],
    turningAngle: stepAngle,
    fixedLayers: [1],
  }));

  return new StaticPolyhedralSimulator({
    id: 'rhombicinx',
    name: 'Rhombicinx',
    shardIndex: RHOMBICINX_SOURCE.shardIndex,
    sourcePath: RHOMBICINX_SOURCE.sourcePath,
    sourceSha256: RHOMBICINX_SOURCE.sourceSha256,
    inventor: 'Andreas Nortmann',
    museumUrl: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=1505',
    dedupNote:
      'Distinct from public cube-lab/hexaminx/ and kilohexaminx/ (6-color cubes [-1,1]^3 cut at tan(pi/5) or 0.63): Rhombicinx is Andreas Nortmann’s 12-color Rhombic Dodecahedron cut at +/-sin(atan(2)/2)*R, shape-shifting its 12 rhombic faces across 12 dodecahedral +/-72° caps around a fixed core.',
    parts,
    homeFacePlanes,
    axes,
  });
}
