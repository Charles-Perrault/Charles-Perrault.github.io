# Floppy Super Square-1

Mechanical references: the pCubes archive entry `Other cubes/Square-1/Floppy Super Square-1.xml` and [CME Puzzles' physical version and photos](https://www.chewiescustompuzzles.com/puzzleshop/p/gmnsctnvprii76ydsspzplmddo7imj). Original design by Andreas Nortmann. The renderer constructs the geometry from 30° and 60° wedges; it does not use archived code, models, or images.

Unlike standard Square-1, this is one rigid wedge ring around a split, nonrotating center. The fixed cut can flip one half through 180° only if both boundaries are between wedges. That move reverses the order of one half, inverts its wedge faces, and swaps the top and bottom of the moving center cap. Wedge geometry moves with each piece, so a ring twist can move the exterior away from square shape.

The solver keys the 12 slots by wedge identity and face orientation, plus the center cap orientation. Every primitive move has a legal inverse, so reverse breadth-first search from solved exhausts the legal component and provides shortest paths (one move per nonzero ring turn or half-flip). The labeled component has 480 states with diameter 12. No move history is required; we validate snapshot wedge geometry and reject snapshots absent from the reachable component.

Verification:

```sh
node --test cube-lab/floppy-super-square-1/model.test.mjs
python -m http.server 8537
# From a second terminal with Playwright and Chromium installed:
node cube-lab/floppy-super-square-1/browser-smoke.cjs
```
