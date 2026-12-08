# Flower Copter Plus

Implements the active **Flower Copter Plus** pCubes entry, not just a
resized Flower Copter. It reconstructs all twelve archived fragmentation
recipes by jiggling the pairs of opposite edge caps, adding the two
reference cuts, and bringing the shapes back. These recipes divide
125 base carriers into **197 rigid solids**, adding 72 independent
fragments. A unit test finds a legal turn that moves a fragment while
leaving an originally attached, identically posed fragment stationary.

The signed archive cut planes stay rational through all recipe turns
and are kept on the generated faces. Rotation keys are exact integer
matrices with powers-of-three denominators. Near a cut, transformed
three-plane vertices and cut signs are evaluated algebraically, not
inferred visually from screenshots or mesh sampling.

## Playback and solving

Drag on the puzzle to turn a free edge or vertex. Manual moves selects
regular and jumbled detents. Drag empty space (or right-drag) to orbit.
JSON import/export saves only the labeled, lossless poses; edited arrays
are checked for format, not assumed reachable.

Ordinary turns preserve all original carriers. The unit suite verifies
that exact statement for all 24 cubic orientations against the base
Flower Copter caps. The worker can therefore reduce an admissible
ordinary state to that proven solver, then replay on all 197 Plus
pieces. Jumbled fragments are never collapsed unless every fragment of
each original carrier shares the same ordinary pose. A mixed search
joins a near-home table or a verified regular handoff. Its unlabeled
shape table proposes only candidates, never accepted moves; it always
replays the moves on the original labeled geometry. An exhaustive
iterative-deepening fallback remains cancellable, with no fixed
in-app timeout.

Eight seeded 20–32-turn mixed-from-home tests and four states with an
85-turn regular prefix before deeper jumbling recovered and replayed.
The hardest cold mixed test took about 85 seconds under concurrent
load; some verified plans have thousands of moves. This does not
promise fast worst-case solving.

## Verification

- `node --test cube-lab/flower-copter-plus/model.test.mjs`
- `node cube-lab/flower-copter-plus/benchmark.mjs`
- `node cube-lab/flower-copter-plus/benchmark.mjs 23 --ordinary-first`
- Serve the repository at localhost:8752 and run
  `CHROMIUM=/path/to/chromium node cube-lab/flower-copter-plus/browser-smoke.cjs`
  with Playwright installed.
