# Penta Mixup / Penta Mixup Wall

Two distinct mechanisms designed by Braden Ganetsky. The browser pages at `penta-mixup/` and `penta-mixup-wall/` share a renderer and a generated solver, not their cut models.

- **Penta Mixup**: 53 convex bodies (32 stickered), 36° ring turns, side-cut offset half the circumradius, all five side half-turns available in the starting alignment. A second cut pass with the middle layer displaced by 36° enables genuine layer jumbles.
- **Penta Mixup Wall**: 63 retained convex bodies (32 stickered), 18° ring turns, half the regular side-cut offset, and two opposite 18° cut passes. The archive removes bodies wholly inside one of the five outer trimming regions. Its solved top must be filled with the distinctive star cuts, as in the [museum reference](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=8530). No side half-turn is available at home; a ring alignment is necessary first.

The geometry is built as closed clipped prisms, with both internal and painted faces. Each side candidate is legal only when no body straddles its cut plane. Rigid moves are encoded as exact finite dihedral frame actions. The solver enumerates every legal phase class (four regular, 32 Wall), taking the multiset of solid types with their full rotated cut signatures as the quotient. Every non-tree edge is joined with its outward and returning phase paths to generate closed legal walks. These permutations are factored using Cube Lab's stabilizer-chain engine; solution playback verifies every turn with the geometry from the original snapshot. No scramble-history input or search timeout is needed. The plans are constructive, not optimal.

From the repo root, run `node cube-lab/penta-mixup/model.test.mjs` for both variants, including 16 imported 120-turn states per puzzle with real side mixup turns. `browser-smoke.cjs` tests both pages with Chromium and a local static server.
