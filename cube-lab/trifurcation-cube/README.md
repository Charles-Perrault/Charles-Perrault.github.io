# Trifurcation Cube (Clover Cube)

This is the **VeryPuzzle Trifurcation Cube** from the pCubes entry
`Puzzles/Other cubes/Unclassified/Trifurcation Cube (Clover Cube).xml`,
not the QiYi 4-Leaf Clover Cube. The independently reconstructed pillowed
shell has 69 closed convex pieces. It uses all 24 oriented cap normals
(the archive lists 12 axes, each with two movable caps), precise cut
depth, and the archive's two signed angles, approximately ±62.799°
and ±148.600°. After each move, another cap can turn only if none of the
current rigid pieces straddles that cutting plane. There is no ordinary
quarter-turn or half-turn mode.

Drag a sticker in the direction of the closest legal turn, or drag the
background/right-drag to orbit. Choose the turn size or a numbered cut
under Manual moves. Import/export stores the digital rigid-piece state,
not move history. Its lossless format uses the canonical matrices in Q(√2) with dyadic
denominators; distinct poses cannot merge in a search key. Cut vertices
are reconstructed over a quartic field and borderline cut sides are
compared algebraically. It checks that imported transforms are rotations,
but it does not prove edited poses are reachable.

## Solver

The worker finds a state-only route to the labeled exact home shape. It
ranks candidates by independent piece-pose distance, joins an exact
near-home table, and falls through to an exhaustive iterative-deepening
search if ranking misses. Every returned plan is replayed through the
actual rigid cuts before playback. Search has no preset depth/time limit
in the page; use **Stop** to cancel. The planning meter is indeterminate
until the full move sequence is known.

Default scramble length is eight moves. Nine imported seeded states from
6–10 legal turns passed; eight additional 20–32-turn mixes spanning 10–15
different axes solved in 12–21 legal turns. Run `node benchmark.mjs` from
this folder to reproduce the deeper set. Other deep states can be much
harder; this does not claim a fast general constructive unjumbling method.

## Verification

From repo root, run
`node --test cube-lab/trifurcation-cube/model.test.mjs`.
For browser smoke, serve the repo with `python -m http.server 8752`
and run `CHROMIUM=/path/to/chromium node cube-lab/trifurcation-cube/browser-smoke.cjs`
with Playwright installed.
