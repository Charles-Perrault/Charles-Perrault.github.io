# Crazy Master Pyraminx A / B / C

The three exact lock patterns from pCubes share the quarter-depth tetrahedron and inset-circle geometry of Circle Master Pyraminx. They differ mechanically and are options on one simulator page:

| Pattern | Shell layer linked to each opposite circle (A–D axes) | Base-linked circles |
| --- | --- | --- |
| A | 1, 2, 1, 2 | 2 |
| B | 1, 2, 2, 2 | 1 |
| C | 1, 2, 1, 1 | 3 |

Layer 0 is the circle on the opposite face. Unlike the fixed-frame Circle Master, the four-axis frame follows a physical turn of layer 2. The renderer turns only the physical slice(s), while the internal state normalizes the other pieces and carries the resulting frame orientation forward. Every angle is ±120°. The black insert marks are only on the archive's layer-2-linked circles, giving 2, 3 and 1 marks for A, B and C respectively.

## Solver

A complete tagged snapshot stores 86 rigid orientations and the principal frame. Relative to that frame, turning layer 2 is the inverse of the composition of the other three groups on its axis, so the solver can use the other groups as generators without losing any reachable state. Each generator acts on an exact oriented-slot permutation.

A deterministic stabilizer chain restores seven of the eleven families. Four remaining size-12 orbits are independent even permutations: each primitive changes an even permutation, and the calibrated word for each family is verified to move exactly three addresses while fixing all others. Its conjugacy table reaches all 1,320 ordered triples, which constructs arbitrary three-cycles and hence solves every even residual. The full solution is replayed under the moving-frame model before worker playback. Global tetrahedral orientation is not a solved-state constraint. No step consumes scramble history.

- `node cube-lab/crazy-master-pyraminx/test.mjs` independently checks world-coordinate motion and imported 160-turn positions for all three lock patterns.
- `CUBE_LAB_TEST_URL=http://127.0.0.1:8554/cube-lab/ node cube-lab/crazy-master-pyraminx/browser-smoke.cjs` exercises six desktop/mobile browser combinations once a static server is running.
- `calibrate.mjs` rediscovers isolated three-cycles in an optional offline search. The running solver uses the checked seeds and does not search for deep solutions.
