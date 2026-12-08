# Mastermorphix Fused

Jay Hensley's Mastermorphix Fused, as archived in pCubes under Tetrahedron → Edge Turning. This is a single mechanism with one giant fused corner, not two independently solving Fused pocket cubes. The signed axis planes are x, −y and z. The archive first cuts each at −0.1W and sets aside the body at the (+,−,+) vertex, then cuts every other body at +0.1W. The result is a single 2×2×2 footprint left rigid and 19 other movable shell solids.

Each axis independently permits an outside 90° move or the complementary 90° move on the side of the fused corner. The latter physically carries the large block and the puzzle's axis frame. The renderer keeps these turns distinct; in the relative frame the complementary move is equivalent to the inverse outside turn. Unlike ordinary Mastermorphix the fused corner never splits and the three otherwise adjacent faces cannot turn independently.

The solver preserves tagged piece orientations in the moving frame, uses three independent outside generators and an exact stabilizer chain, and verifies all returned turns. It does not take scramble history. The global orientation of the reassembled tetrahedron is free. Near-home bidirectional lookup is an optimization only.

- `node cube-lab/mastermorphix-fused/test.mjs`: tests both physical selections on each axis, fourth powers, movable-frame coordinate transport of every vertex and 20 history-free 160-turn imports.
- `CUBE_LAB_TEST_URL=http://127.0.0.1:8554/cube-lab/ node cube-lab/mastermorphix-fused/browser-smoke.cjs`: desktop mouse and mobile touch, WebGL, fused-side 90° shape change and worker solve/replay.
