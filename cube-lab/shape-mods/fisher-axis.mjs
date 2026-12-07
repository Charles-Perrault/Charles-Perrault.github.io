/**
 * A shell is a list of unit outward normals and distances in the coordinate
 * frame of an ordinary symmetric 3×3 mechanism. Geometry is the intersection
 * of this shell and the puzzle's cardinal cut planes at ±1/3.
 */
const colorPairs = [
  [[.78, .12, .14], [1, .43, .08]],  // R/L
  [[.96, .97, 1], [1, .82, .08]],    // U/D
  [[.10, .72, .32], [.13, .35, .91]], // F/B
];

function cubeShell(basis) {
  return basis.flatMap((normal, i) => [
    { normal, offset: 1, color: colorPairs[i][0] },
    { normal: normal.map(value => -value || 0), offset: 1, color: colorPairs[i][1] },
  ]);
}

const q = Math.SQRT1_2;

// Tony Fisher's solved shell is turned 45° about the mechanism's U/D axis.
// The unchanged horizontal cuts and two rotated vertical cuts give the
// familiar square, pentagon and triangle pattern on the top and bottom.
export const fisher = {
  name: 'Fisher Cube',
  shell: cubeShell([[q, 0, q], [0, 1, 0], [-q, 0, q]]),
};

// The Cowan Axis/Axel Cube shell is turned 60° about the body diagonal
// (1, 1, 1); the three columns of this rotation are written exactly.
export const axis = {
  name: 'Axis Cube',
  shell: cubeShell([[2/3, 2/3, -1/3], [-1/3, 2/3, 2/3], [2/3, -1/3, 2/3]]),
};
