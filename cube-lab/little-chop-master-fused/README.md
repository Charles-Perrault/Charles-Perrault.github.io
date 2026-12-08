# Little Chop Master Fused

Reconstructs the active pCubes **Little Chop Master Fused** by Scott
Bedard, not Little Chop, Master Little Chop, or Little Chop Fused. The
archive first cuts the cube along four deep lower-edge rotor planes.
The body containing the opposite face center is kept fused and
stationary; the remaining regions receive the twelve master cuts, and
unstickered internal solids are discarded. This produces 90 rigid
pieces. Rotors turn 180° or by the signed arccos(1/3) jumble and its
109.47° complement. A fractional turn can block the other cuts.

Drag a movable sticker to turn an active rotor, or drag the background
to orbit. Change the regular/jumble detent in Manual moves. In the
browser, all four cut activations derive from the actual convex geometry:
positions are exact matrices over powers of three, and close cut
contacts use exact rational vertex coordinates and side signs.

## State-only solving

The ordinary action has seven mobile slot orbits. Verified 3-cycle
conjugation tables, parity correction, and complete orientation
banks (edge rank 7 over mod 2, corner rank 3 over mod 3) give a
constructive ordinary solver. For jumbled states, the worker searches
legal geometry until it finds an exact near-home match or a verified
ordinary handoff. An unlabeled geometry match proposes moves only;
the original labeled state must replay every move to the goal. Exact
iterative-deepening fallback can be cancelled and has no preset
timeout. JSON import stores only labeled rotations, never history.

Eight mixed 20–32-turn imports from home and four mixed imports after
an 85-turn ordinary prefix passed. Those walks had fractional turns
on at least two axes and finished with only one free cut. Ordinary
constructive plans may be several thousand turns. The worker's
practical worst-case runtime is not guaranteed.

## Verification

- `node --test cube-lab/little-chop-master-fused/model.test.mjs`
- `node cube-lab/little-chop-master-fused/benchmark.mjs`
- `node cube-lab/little-chop-master-fused/benchmark.mjs 81 --ordinary-first`
- With a local static server and Playwright:
  `CHROMIUM=/path/to/chromium node cube-lab/little-chop-master-fused/browser-smoke.cjs`
