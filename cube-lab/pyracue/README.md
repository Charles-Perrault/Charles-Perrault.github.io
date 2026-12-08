# Pyracue

Hiroshi Ishino’s Pyracue, archive entry `Other cubes/Edge Turning/Pyracue.xml`, [TwistyPuzzles Museum 1356](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=1356). It is also called Skewb X Cube. The archived cube has four tetrahedrally spaced but edge-offset axes. Four procedural cuts at distance `(√2−1)/(2√3)` from the center of a unit cube create 14 visible bodies and one hidden core. Its 120° turns genuinely change the silhouette. It is not the existing Super X-Cube.

A turn cycles the nonselected cut normals and preserves the selected cut. Consequently it never changes the cut assignment combinatorics, even when the silhouette is not cubic. Every cap action is a fixed permutation on rigid poses; a stabilizer chain uses those exact generators to solve the current imported pose tuple without history, depth limits, or a deadline. The solver checks the full replay before returning it. Solutions are constructive, not necessarily short.

Run `node --test cube-lab/pyracue/model.test.mjs` for exact geometry/detents, 64 fresh deep imports, verified replays and physical cap clearance during random walks. Use `browser-smoke.cjs` with Chromium, Playwright and a local repository HTTP server for desktop mouse and mobile touch drag/import/replay.
