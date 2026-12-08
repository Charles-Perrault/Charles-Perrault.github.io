# Floppy Pentagonal Super

The bevel-shaped pentagonal prism designed by Beni Issler and archived in pCubes under Pentagonal Prism / Face Turning. This is not the archive's Squared silhouette, the plain half-turn Penta Floppy, or the diametrically cut Floppy Pyraminx Crystal. Five offset pivot layers each support ±90° and 180° rotations. Quarter turns change the visible outline without blocking the other caps.

The renderer starts with the archive's two regular pentagonal radii and two different heights, then cuts the closed bevel solid in the five specified exterior planes. Eleven independent convex solid pieces result. The legality test computes the sign of each vertex relative to the cut plane, so no piece can be silently split by a move.

Each piece's complete orientation orbit is generated directly from its exact simulated turns before building the solver. Across 171 oriented addresses there is no cut intersection in any reachable piece pose. This proves legal moves stay independent of arrangement even in unusual shapes. A stabilizer chain factors the current oriented addresses over the original moves. The group has 10,969,567,664,799,744,000 tagged poses. The browser does not send or need scramble history; every solution is checked by replaying the original convex-body rules. Plans are constructive rather than shortest.

Run `node cube-lab/floppy-pentagonal-super/test.mjs` from repository root for all orientation claims and 24 imported 180-turn full replays. The Chromium smoke tests direct dragging, light scrambles, worker playback and the all-caps-still-available behavior after a visible quarter turn.
