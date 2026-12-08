# Crazy 3×3×3 (Center-Locking)

Implements the base **Center-Locking** pCubes puzzle, not the I/II variants
or the Crazy Planet models. The [museum item](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=10343) is the reference in the base pCubes XML.
[The Calvin's physical model description](https://www.puzzlemaster.ca/browse/cubepuzzle/otherrubiks/16602-full-function-crazy-3x3x3-center-locking-black-body) confirms six locked face circles and no internal corner pieces.

## Mechanism

The pCubes base geometry gives a 3×3 grid at one-third of the normalized
half-width, a circle of radius √2/3 tangent to the corners of the inner
center square, and quarter turns. An outer layer turns freely around the
stationary circle on that face and carries the four adjacent circle caps.
A middle slice carries the circles at both axis ends, plus the caps and
stickers intersected on the four side faces. The render has 54 outer
stickers and 24 independently moving inner caps; the six center squares
remain part of the normal outer-center orbit.

Drag a sticker in the direction a chosen layer would move, or right-drag
to orbit. The Manual moves panel exposes all nine quarter turns. Import
and export accepts full digital state JSON without scramble history.

## Solver

- Normalize center colors with a shortest middle-slice path in the
  24-orientation state space.
- Solve the outer facelets with Cube Lab's existing 3×3 CubeJS solver.
- For each outer axis, the four adjacent caps form a disjoint belt.
  Turning a layer advances just its own belt, so the remaining status is
  six digits mod four. Core-identity relators necessarily have even total
  phase parity. Generate relators from powers of short outer words, test
  their labeled outer permutations, and use a weighted lookup to solve
  all 2,048 parity-even phase vectors. The catalog covers that full upper
  bound.
- Replay every returned quarter turn from the original state. Neither
  import, verification, nor solution construction reads move history.

Eight seeded 32-quarter-turn scrambles replayed in 74–118 turns, including
the outer solve and cleanup. This solver is not move-optimal.

## Verification

From the repo root:
`node --test cube-lab/crazy-3x3-center-locking/model.test.mjs`.

For browser smoke, serve the repo with `python -m http.server 8752` and run
`CHROMIUM=/path/to/chromium node cube-lab/crazy-3x3-center-locking/browser-smoke.cjs`
with Playwright installed.
