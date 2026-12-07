# Master Skewb

The simulator follows the straight, shallower corner cuts and piece counts in [Jaap Scherphuis's Master Skewb notes](https://www.jaapsch.net/puzzles/mastskewb.htm). Every move is a 120° turn of a corner cap. The geometry validator checks that exactly 4 corners, 3 edges, 3 centers, and 9 petals turn, and that all clipped sticker polygons map back to the same surface partition.

## Solver

1. Forget the corners and solve the edge, center, and two petal orbits with the Rex solver. The Master Skewb and Rex use the same moves on that projection, even though their cuts look different.
2. Solve the eight corners without affecting any of the 42 other slots, including the invisible identities of same-color petals. A weighted table stores one shortest path per corner state in the supplied macro alphabet. The real-state replay verifies the result before it is returned to the playground.

The six explicit words in `corner-words.mjs` are legal sequences whose projections all equal the identity. Four were found among nested commutators; the other two were obtained from short legal sequences followed by a Rex solution with exact restoration of the labeled slots. Each word is checked against the production Rex permutation maps before being used. These six words generate all 104,976 reachable corner configurations, not just a convenient subset. The table and independent permutation-group order calculation verify the matching lower and upper bounds. The solver is constructive across the two projections; its result does not depend on turn history, a whole-puzzle search, or a wall-clock timeout.

```sh
node cube-lab/master-skewb/solver.test.mjs
python cube-lab/master-skewb/verify-order.py  # optional independent proof; requires SymPy
```
