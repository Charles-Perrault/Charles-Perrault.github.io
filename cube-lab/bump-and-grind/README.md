# Bump and Grind 2×2×2

The base six-color Marco Crawley entry, not its monochrome mirror or two-color variants. The box is offset on all three axes, and the archived cut construction rotates the upper half before making two perpendicular diagonal cuts and rotates it back afterward. The result is eight uneven pieces with a seam mismatch even in the solved rectangular silhouette. Three orthogonal axes have 45° detents. Changing that detent can physically block turns on two other axes. The puzzler must realign the seams to change axes and restore the specific archived start shape at the end.

Each piece contains the full solid cone of one octant near the origin. A proposed axis cut is legal only when each oriented octant lies strictly on one side, allowing boundary contact. The geometry follows exact sign classes of eight original octant cones. The 96 orientation matrices have entries from zero, plus or minus one, and plus or minus sqrt(1/2); short rounded signatures identify these discrete rotation matrices without accumulating transforms. The model keeps the archive’s cut frame attached to the negative half. In that frame, turning a negative half is equivalent to turning the positive half oppositely; playback uses this canonical camera frame. There are four seam modes: all three axes aligned or either side of only X, Y or Z available.

## Solver

Import/export carries eight piece poses only, never a scramble list. When necessary, turn 45° around the sole open axis, reducing to the aligned core. Solve the seven moving corners and their orientations with an exact bidirectional nearby search, backed by a complete permutation stabilizer. The eighth corner is fixed in the canonical negative-half frame. End with the archived upper-half detent, restoring the original outer box and mismatch. The worker replays every returned move under the octant legality rule and checks the complete aligned-to-archived pose, not just its shape.

Source: official pCubes Puzzles/Other cubes/2x2x2 variants/Bump and Grind 2x2x2.xml (programmed by xchemist). The box, cuts, colors and moves are reconstructed from dimensions and mechanisms; no archive geometry or code is used at runtime.

## Reproduce

    node --test cube-lab/bump-and-grind/model.test.mjs
    python -m http.server 8548
    # In a separate shell with Playwright and Chromium:
    node cube-lab/bump-and-grind/browser-smoke.cjs

Tests cover all 42 cut detents, inverse consistency, all four seam modes, 32 deep imports, and actual Chromium desktop mouse and narrow-screen touch drag, including blocked X before the initial Z step and enabled after it.
