# Dual Fold Floppy Cube

Sigurd Wedel's pCubes design. The archived figure first cuts two adjacent full 3×3 sheets away from the base cube and removes the block containing the origin. The remaining solid consists of 15 cubies; perpendicular subdivisions then create the individual mobile pieces. Only the two positive-axis outer faces turn, each in 90° steps. The outside shape is a fixed L in cross section: rotating a fully occupied outer sheet preserves which cells are occupied. This is not a one-layer Floppy Cube, a cosmetic Void Cube, or a shape-shifting variant.

The exact rotation model uses integer cube frames. Each cubie remains in a real unit-cube cell and cannot straddle a layer cut. All 165 reachable single-cubie addresses close on the two original face generators. A stabilizer chain factors the imported tagged array directly over its 587,865,600 reachable poses; no scramble order is required. Original geometry transitions verify the returned plan before playback.

`node cube-lab/dual-fold-floppy/test.mjs` verifies all oriented vertex maps and 24 imported 200-turn scrambles. `browser-smoke.cjs` checks direct drag, partial scramble, and both the manual quarter-turn and worker playback on desktop and mobile Chromium.
