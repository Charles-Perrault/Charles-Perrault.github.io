# Super Master Pyraminx

Guan Yang's mixed-axis puzzle, as archived in pCubes under Tetrahedron → Mixed. It adds 90° Cartesian turns to 120° body-diagonal cap turns. In particular a single Cartesian half can change the tetrahedral outline and populate a previously empty opposite cap. This is not a decal on Master Pyraminx.

The shell is reconstructed from planes, including the 0.94W cosmetic bevels: there are 52 solids, 36 with paint. Thirty-two tiny hidden supports implement the middle-slice restrictions. Their normalized centers have absolute coordinate triples `(1/3,1/3,1/3)` and the three permutations of `(2/3,1/6,1/6)`, with all eight sign combinations; their half-width is 0.05W. The seven axis families preserve the arrangement when a cut is permitted. Thus none of the four inner diagonal intervals is legal, while the two caps per diagonal and both Cartesian halves remain permitted when occupied. All 24 octahedral orientations preserve the remaining planes; the browser rotates the same rigid body that's in the state.

The history-free constructive solver transports 52 oriented shell pieces on the finite set of possible slots. A partial stabilizer chain restores all real bodies without treating initially vacant slots as labeled pieces. Completely empty turns are omitted. Candidate plans are replayed under the simulator's cut rules before animation. The two-way short paths only optimize states near home; deeper states use the constructive chain.

- `node cube-lab/super-master-pyraminx/test.mjs`: plane and blocker invariants, checking the 90°/120° move orders and how an empty cap opens, independent world-coordinate replay of 20 imported 180-move positions.
- `CUBE_LAB_TEST_URL=http://127.0.0.1:8554/cube-lab/ node cube-lab/super-master-pyraminx/browser-smoke.cjs`: 1,280 px mouse and 390 px touch drag, continued 90° reshaping, WebGL, solver worker and playback.
