# Skewb Compy

Two rulesets share one simulator. The default reproduces the six logical
bands encoded in the pCubes **Skewb Compy.xml** entry: at ±8/3, ±4/3 and 0
in unnormalized diagonal coordinates on the cube [-1,1]³. The shallow
±8/3 planes allow free tip turns and independent ring turns. The optional
`?mode=physical` implements Tom van der Zanden's four-band physical
[Compy Skewb](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=1686):
the shallow tip and ring stay together, and the visible corners track
the internal mechanism. This is not the Paton Compy Skewb II or Seven
Cube. The XML's cosmetic edge/vertex relief cuts are represented by rendered
seams; no archival art or code is imported.

Each diagonal has two ends, with an inner slice and outer cap per end.
A wide 120° Skewb turn moves both on that half. In the pCubes ruleset each
outer cap also splits into separately turning tip and ring. A layer menu
controls which ordinary drag gesture to use.

## State-only solver

Clipping the cube against the diagonal planes gives exact 126- and
150-facelet motion maps. The physical projection has six independent
12-piece orbits, six centers, and two four-corner orbits. On a two-sided
piece, both stickers' paths follow the same permutation with no independent
flip, so the solver tracks one representative. Seven isolated 3-cycles
were found using bounded commutator analysis; the planner verifies
their exact motion and closes the oriented triples under conjugation.
It then uses the triple tables to sort all seven non-corner orbits.

An inner turn gives a 3-cycle of physical corners. An outer cap gives a
single corner twist. Each is followed by the exact non-corner planner to
construct a protected corner macro. The resulting exact weighted tables
cover (12 × 3⁴ = 972) configurations for each corner quartet independently.
The pCubes projection is then repaired by at most one legal turn per
extra shallow tip. All accepted plans replay from the input, restoring
individual labels as well as colors; no scramble history or timeout is
needed.

```sh
node --test cube-lab/skewb-compy/solver.test.mjs
node cube-lab/skewb-compy/verify-order.mjs # independent group-order validation
python -m http.server 8527
# In another shell with Playwright installed:
node cube-lab/skewb-compy/browser-smoke.cjs
```
