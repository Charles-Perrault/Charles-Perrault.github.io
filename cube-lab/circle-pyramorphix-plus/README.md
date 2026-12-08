# Circle Pyramorphix Plus

Guan Yang's design is documented in pCubes under `Other forms/Pillowed/Tetrahedron/Circle Pyramorphix Plus.xml`. The simulator reconstructs the shell and cuts independently: three Cartesian half-block axes, and shallow caps at each end of the four body diagonals. The outer shell is tessellated using the spherical patches of a rounded tetrahedron, then clipped to build the 36 visible rigid pieces. No pCubes mesh or code was copied.

Each move preserves its own cutting plane. A turn is blocked if a rigid piece crosses that plane. Orientations are exact proper signed coordinate permutations. In the reconstructed model the unlabeled bandaging graph has 70 nodes. A spanning-tree path restores the bandaging shape, and tree-edge loops generate the legal fixed-shape pose group. The state-based solver uses a stabilizer chain on that group, then verifies every move and exact labeled piece. Near states use a small shortest-path prepass; deeper positions can produce long legal solutions.

`node --test cube-lab/circle-pyramorphix-plus/model.test.mjs` verifies the move families, full shape graph, legality, and serialized-state replay.
