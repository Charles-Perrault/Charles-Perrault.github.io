# Fused Block and Fused, 3 Stripes

Two independent fixed-core bandage puzzles from the official pCubes **Bandaged-3** archive:

| Puzzle | Rigid regions | Solved-frame legal faces | Reachable layouts | Complete labeled states | Constructive upper bound |
| --- | --- | --- | ---: | ---: | ---: |
| Fused Block | 2×2×2 core and one 1×3×2 fused block | R, F | 4 | 12,441,600 | 1,034 |
| Fused, 3 Stripes | 2×2×2 core and three corner–edge dominoes | D, R, F | 2,700 | 20,155,392,000 | 381 |

Middle slices always cross the fixed core. The movable fused block or stripes determine which outer layers turn in the current position. These graphs differ from previously verified bandages, and neither physical layout matches any other of the 187 parseable archive layouts under all rotations or reflections. The archive’s “Fused and Bandaged” layout does duplicate SMAZ C00B40D85A0 up to symmetry and is not shipped here as a third puzzle.

## State-only solving

Both use the exact [Fused Fork pose-loop factorization](../fused-fork/README.md) with their own layouts and tables. A reverse graph path first returns the bands to their home pose. The subgroup of legal pose-return words then restores the sticker permutation by a stabilizer chain. A full replay checks legality and solved on the input state. Neither solve uses the scramble history or a full-puzzle depth cutoff. Bounds count a 180° turn as one move.

Drag a sticker to turn its face. Blocked drags leave the state unchanged; right-drag or drag the background to orbit. Manual buttons expose the legal faces. Import/export takes a 54-sticker permutation. **Solve** plays every returned turn and **Instant solve** applies the same verified word without animation.

Sources: `Fused Block.xml` and Andreas Nortmann’s `Fused, 3 Stripes.xml`, in the official pCubes `Puzzles/Cubic/Bandaged/Bandaged-3/` archive. The layouts are reconstructed from archive cuboid geometry; no archive assets or code are copied.

## Reproduce

```sh
node --test cube-lab/fused-block/replay.test.mjs
python3 -m http.server 8526
# In another shell with Playwright installed:
node cube-lab/fused-block/browser-smoke.cjs http://127.0.0.1:8526
```
