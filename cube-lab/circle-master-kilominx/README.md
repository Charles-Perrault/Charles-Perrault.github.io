# Circle Master Kilominx

A standalone reconstruction of the registered pCubes
`Puzzles/Other forms/Platonic solids/Dodecahedron/Face Turning/Crazy/Circle Master Kilominx.xml`.
With unit circumradius, the six signed split planes on each of six
fivefold axes lie at ±0.6428889727400946, ±0.491123473188423,
and ±0.7946544722917661. In sorted cut order, the archive couples bands
0+2 and 4+6, leaves bands 1 and 5 free, and fixes band 3.
There are 24 distinct ±72° rotors, not 12 ordinary face caps.
A Ring move must move both an independent disk layer and a shell slice.

The geometry reproduces the archive's hide/remove masks by probe:
hide the center bodies, split the rest, retain the edge-and-center
support mask in gray and its complement in color. Select the disk
fragments around the face-to-vertex midpoints in color, and leave the
complement gray. Separate circles are offset by a factor of 1.001
and have radius 0.395. The independent ring geometry uses 160 vertices
to approximate each smooth circle; all detent planes and address
transitions remain geometric. The model has 242 underlying physical shell
cells and 312 disk patches, of which 80 and 180, respectively, carry
color. Gray parts are carried on legal moves and are indistinguishable
as uncolored support; they are not extra visual targets.

## Constructive solving

The address projection has two different 20×3 orientable factors
(physical corners and three-sector disk tips), a 60-piece shell-wing
factor, and a pair of synchronized 60-piece disk-ribbon factors.
The same generator permutations on the ribbon factors are certified
by an equivariant bijection. Separate short commutator words give
oriented tip, ribbon, corner, and wing three-cycles while protecting
already restored factors in that order. The solver verifies the words
and conjugates them to 184,680 or 205,320 accessible ordered triples as
appropriate. Opposite twists are restored without changing positions.
Every output is compacted modulo five and replayed on the original
physical state to restore every colored body and disk fragment. There
is no scramble-history input or cutoff-limited solving search.

The test suite verified 24 mixed and layered imports 180–525 turns
deep, with replays of 2,949–3,378 moves. Chromium verified direct mouse
and touch drag, the explicit ring control, animated solve, and a
126-turn history-free worker import.

From the repository root:

```sh
node --test cube-lab/circle-master-kilominx/solver.test.mjs
python -m http.server 8554
# Run in a second shell:
CHROMIUM_PATH=/path/to/chromium node cube-lab/circle-master-kilominx/browser-smoke.cjs
```
