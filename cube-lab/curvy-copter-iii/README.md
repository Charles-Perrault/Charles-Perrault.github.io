# Curvy Copter III

Mr. Fok's model, from the separate pCubes `Curvy Copter III.xml`
archive entry and [TwistyPuzzles Museum item 4808](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=4808).
The generated pillowed hull has (W=.50, A=.60, B=.10), and the twelve
edge planes are at distance (D=.385). This is not a III label applied
to the II model. Of its 75 rigid cells, 74 have visible colored faces,
including twelve edge rotors that are hidden on II. The legal turn
topologies match on sampled coupled positions, but the solved-state
conditions differ. The tests show a shared deep scramble where a complete
II solve leaves exactly four exposed III rotors flipped.

All twelve axes support the archived 180° turns and intermediate
jumble stops from `acos(1/3)`. A piece that straddles a cut blocks it.
Drag a piece along a free turn, or select the axis and absolute stop
for fine control. Imports store only rigid pose matrices. There is no
scramble log or history-based shortcut.

## Solver

The worker restores the cube silhouette using its own 3,017-shape
local table and beam. Normalized words generated from native legal
shape loops act on the exterior sticker polygons. The stabilizer keeps
only generator-equivariant sticker representatives, including every
III-specific exposed rotor orientation. It sets the remaining sticker
families and coupled parity flags, then solves two isolated 24-position
orbits from complete oriented 3-cycle tables (4,048 triples apiece).

Every accepted answer is replayed through the original cut model and
checked for aligned shape and correctly colored polygons. If the fast
path misses, the worker can continue in a slower, cancellable
legal-graph fallback without a fixed timeout or depth cutoff. The
optimized finish is not a shortest-move solver.

```sh
node --test cube-lab/curvy-copter-iii/model.test.mjs
node cube-lab/curvy-copter-iii/generate-macros.mjs
python -m http.server 8571
# In a second terminal with Playwright and Chromium:
BASE_URL=http://127.0.0.1:8571 node cube-lab/curvy-copter-iii/browser-smoke.cjs
```
