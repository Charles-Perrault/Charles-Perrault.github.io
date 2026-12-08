# Staircase Cube family

One shared simulation/solver entry covers three archived pCubes shapes from `Puzzles/Cubic/2x2x2 variants/`:

| Mode | Geometry in the solved frame |
| --- | --- |
| [Staircase Cube](./) | Three steps, using 12 equal-volume cells |
| [Staircase Cube Master](./?mode=master) | Four steps, using 20 equal-volume cells |
| [Linked Trominoes](../linked-trominoes/) | Two opposite small cubes and six rectangular lobes, equivalent to 14 equal-volume cells |

The shells are generated from their cross-sections or offset-cuboid bounds. They are not generic 2×2 textures. They differ in outline, volume distribution, and the appearance of the exposed surfaces during a scramble, but they share one mechanism and are counted as one solver family.

## Why the reduction is exact

The three turn planes lie through the origin. Any colored body in an octant is carried by that octant, and each legal outer move rotates four whole octants by 90° or 180°. It cannot split any carrier. During the motion, points on the moving side stay on that same side of the turn plane, so the moving half does not pass through the stationary half. The authenticated rotations are rigid signed-axis permutations.

The state stores eight carrier orientations, from which both octant placement and orientation follow. The worker reads virtual corner stickers from these poses and reuses Cube Lab's complete pocket cube distance table. It then legally replays the returned turns on the actual carriers. Solved means that all eight are restored to one common whole-puzzle rotation, recovering the original shape and every sticker, not just a virtual color match. No step reads scramble history. Tests include mismatched carrier slots and an impossible isolated twist.

Drag a visible piece to make a turn; right-drag or drag the background to orbit. The shared buttons support manual, scrambled, animated solve, and instant solve modes. The exported JSON is `{variant,poses}`. The active variant's renderer uses the same carrier pose schema, so the eight-pose array is portable among variants.

Source entries: Staircase Cube (programmed by Boris); Staircase Cube Master (Andreas Nortmann, programmed by Boris); Linked Trominoes (Javier Alla La, programmed by Boris). No pCubes assets or code are reused.

## Reproduce

```sh
node --test cube-lab/staircase-cube/replay.test.mjs
python3 -m http.server 8521
# In a separate shell with Playwright installed:
node cube-lab/staircase-cube/browser-smoke.cjs http://127.0.0.1:8521
```
