# Kilohexaminx

The six-color pCubes entry cuts the cube along six opposite pairs of
oblique axes at 0.63 half-width. The middle is fixed, and the twelve
outer layers turn by 72°. This mirrors [the corner-only, gapped
physical puzzle](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=2440).
The retained pieces are the eight original cube corners, twelve
cube-edge cells, and a neutral core. The ordinary model has six colors,
not the archival twelve-color alternate.

The simulator builds the real convex cut solids by plane intersection.
Each moving slot has three oblique plane normals forming a frame. When
a piece moves, its oriented frame carries every vertex and both painted
and unpainted faces with it. The resulting non-cubic silhouettes are
actual geometry, not stationary stickers. The paint/position state can
be imported and exported from **Manual moves**.

## Solver

The rigid corner-frame action is the twenty-corner Kilominx projection:
corner permutations are even, and total twist is conserved. A verified
ten-turn word cycles three corners. Conjugations cover every oriented
triple, then two variants of one 3-cycle transfer residual corner twists
without moving pieces. The solver checks every original frame label by
replay, which implies recovery of the cube silhouette and paint. The
plan uses no scramble history, reverse shortcut, or wall-clock timeout.

```sh
node --test cube-lab/kilohexaminx/solver.test.mjs
node cube-lab/kilohexaminx/verify-order.mjs
python -m http.server 8527
# In another shell with Playwright installed:
node cube-lab/kilohexaminx/browser-smoke.cjs
```
