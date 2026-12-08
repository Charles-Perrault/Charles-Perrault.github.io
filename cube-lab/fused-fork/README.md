# Fused Fork and Fused Twist

Two mechanically different pCubes bandages, sharing the fixed-core solver implementation but not a state graph:

| Puzzle | Rigid regions in the archive | Solved-frame legal faces | Legal bandage layouts | Full labeled states | Verified solver upper bound |
| --- | --- | --- | ---: | ---: | ---: |
| Fused Fork | 2×2×2 core, three dominoes, and one bar | D, R | 4,192 | 36,218,880 | 233 |
| Fused Twist | 2×2×2 core and two bars | R | 84 | 13,547,520 | 1,968 |

The fixed core contains the invisible origin; the simulated sticker state includes the seven visible members. No outer turn can move the core, and each middle cut crosses it. Legal turns keep every band on one side of the rotating cut. Whole-cube rotations are camera moves and do not add states.

Both graphs differ from Fused Clock, Devil’s Bandage Cube, Bandaged 3, and BiCube. Their full state counts differ, not just their sticker colors. Comparing the 187 parseable Bandaged-3 archive band layouts under all rotations and reflections also found no other exact layout for either puzzle.

## Controls and solve

Drag a sticker to turn its face, or right-drag or drag empty space to orbit. Blocked turns are rejected without altering the cube. The manual controls disable them too. **Solve** animates all turns and **Instant solve** applies the same verified plan immediately. Both give a browsable move list. The import is a 54-sticker permutation, not a scramble sequence.

The solver enumerates the legal bandage-layout graph. A root-to-layout path can be reversed to restore all bandage locations from the imported snapshot. Every legal edge plus its two tree paths induces a return loop. The return-loop moves generate exactly the complete sticker subgroup with home bandage locations; the shared stabilizer-chain solver expresses the remaining state as a legal word in those loops. The full solution is replayed against the original snapshot. Nearby states may use a short exact lookup, but that is not a depth cap on the complete solve. The bounds above count one 180° turn as one face turn; neither solver promises minimum length.

Source: official pCubes files `Fused Fork.xml` (YGCuber) and `Fused Twist.xml` (Andre Kutepow). Layouts are reconstructed from the cubie regions; no source assets or executable puzzle code are used.

## Reproduce for both routes

```sh
node --test cube-lab/fused-fork/replay.test.mjs
python3 -m http.server 8524
# In another shell with Playwright installed:
node cube-lab/fused-fork/browser-smoke.cjs http://127.0.0.1:8524
```
