# Floppy Comet and Floppy Comet Plus

Original geometry and state-based solvers for the distinct archived puzzles by Marcell Mágori. The sibling page at `../floppy-comet-plus/` shares the renderer and the solver engine, not the cut geometry.

| Variant | Solved outline | Moving-layer half-turns | Solid pieces | Tagged reachable states |
| --- | --- | ---: | ---: | ---: |
| Floppy Comet | Hexagonal prism | 6 | 16 | 58,982,400 |
| Floppy Comet Plus | Decagonal prism | 4 | 19 | 101,606,400 |

The original has a central split with two independently selectable half-layers, four offset pivots, and two non-turning cuts. Plus uses four different offset pivots. Its late cuts are made while successive pairs of opposite layers are turned; refining 9 to 13 to 17 to 19 pieces before returning to the solved geometry matches both the pCubes definition and the [inventor’s physical breakdown](https://www.math.u-szeged.hu/~vigvik/matematikaikaleidoszkop/en/kulonleges-targyak.html).

All turns are 180°. Each is a rigid reflection in the prism plane plus a thickness flip, about the specified affine pivot. Cut legality comes from convex vertex signs. Each reflected polygon lands on one exact existing silhouette slot; orbit enumeration verifies a signed slot uniquely specifies each piece's affine pose. Consequently each physical move is a fixed permutation on the orientations of the slots, even on a scrambled puzzle.

The solver builds and closes a Schreier stabilizer chain, factors the imported signed permutation, and replays every half-turn against the geometry. A bounded precomputed neighborhood handles very short solves, but no position search, move-history record, or timeout is needed for the general solve. It solves tagged pieces exactly; visually identical paint alone does not override the model.

Run `node cube-lab/floppy-comet/test.mjs` from the repository root. Tests check both exact group orders and 32 imported 200-turn states per puzzle. `browser-smoke.cjs` expects Playwright, Chromium, and a live local static server; it checks both pages and desktop/mobile viewports.
