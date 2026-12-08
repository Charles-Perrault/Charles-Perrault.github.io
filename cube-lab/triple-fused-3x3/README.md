# Triple Fused 3×3×3

This models the plain `Puzzles/Cubic/Multi-core/Triple Fused 3x3x3.xml` pCubes entry, not the Master. Three 3×3×3 arms each have two true quarter-turn outer cuts. The rigid triangle is split into Bottom, Ring and Top plates, each of which turns ±120° and carries a 15-piece sheet of the arms with it. The arms are not independent, and this is not the plain or Master Domino with another piece layer: a quarter-turn can reorient its corners and transfers pieces between all three levels. Clicking a tile does not turn it; drag along a cut, or orbit by dragging the background/right mouse button.

## Geometry

The arc radius, 45° local arm alignment, corner overlaps and all nine axes come from the archive geometry, built here with independently generated solids. In local arm coordinates, active cubelets have either x or y equal to −1. The triangle is clipped by the six arm planes, yielding chamber interfaces that remain fixed during each arm rotation. Every moving cubelet and its stickers are rotated by an actual axis matrix; every moving volume stays on its side of the relevant cut. For the horizontal hub turns the z coordinate is invariant and both bounding planes remain separating planes throughout the move.

## State solver

The 111 entry export labels 102 stickers on 45 arm cubelets and nine hub sectors. The three hub orientations also determine all six one-sticker center positions. Corner and edge permutation parities must match. The 21 edge pieces have a fixed orientation for each position: the 42 edge facet markers form two invariant orbits of size 21. The eighteen corners do have independent orientations subject to total twist zero.

The solver restores the three hub plates, corrects the common parity with one arm turn if needed, then applies isolated edge three-cycles, oriented corner three-cycles, and opposite corner twists. The seed actions were generated as actual quarter-turn and hub commutators, verified on their full sticker actions, and conjugated to 2,660 edge triples, 14,688 oriented corner triples, and 306 opposite twist pairs. These catalogs cover the allowable orbits, giving a constructive 1,364-move bound. There is no history input or timeout. A separate permutation stabilizer confirms the group order equals `27 × 18! × 21! × 3^17 / 2`.

`node --test cube-lab/triple-fused-3x3/replay.test.mjs` checks cut containment, sticker transforms, the independent whole-group order, and deep history-free solutions. The 4,000-turn case, with 463 Ring turns, solves in 355 legal moves. The Playwright test checks actual rendered Top, Ring and arm drags, import/export, orbit, and animated solve at 1280, 390, and 320 px. Run it with `CHROMIUM=/path/to/chromium node cube-lab/triple-fused-3x3/browser-smoke.cjs http://127.0.0.1:8529` while serving the repository root.
