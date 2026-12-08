# Fused Swing and Fused Spindle

Two distinct archived pCubes 3×3×3 bandages designed by Andre Kutepow:

| Puzzle | Rigid regions | Solved-frame legal faces | Exact layouts | Complete sticker states | Constructive bound |
|---|---|---|---:|---:|---:|
| Fused Swing | 2×2×2 core, one bar, two dominoes | U, R | 182 | 3,396,556,800 | 792 |
| Fused Spindle | 2×2×2 core, one slab, one bar, one domino | U, L | 320 | 2,764,800 | 574 |

“Core” includes the invisible cubic origin. Every outer quarter/half turn either moves a whole band or is blocked. All three central cuts cross the fixed core, so middle slices are never legal. The renderer reconstructs the archive's cuboid regions on the standard six-colored shell and joins stickers across each band.

The graphs are distinct from one another and the existing fixed-core and other bandages (Fused Clock, Fused Fork, Fused Twist, Devil’s Bandage, Bandaged 3, BiCube). The two cuboid layouts are also individually unique among 187 parseable archived layouts under every rotation and reflection.

## State-only solving

The same exact pose-loop method as [Fused Fork](../fused-fork/README.md) is parametrized separately for each band layout. Return the bands to their home pose, then use the stabilizer chain of all legal loops to restore the remaining stickers. Fork’s kernel and solver code are reused without changing its puzzle. The output is replayed from the actual imported 54-sticker state and checked against solved; the solver never reads the scramble sequence. The constructive bounds count a half-turn as one move.

Drag a sticker along a face turn; a blocked attempt does not mutate the cube. Right-drag or drag the background to orbit. **Solve** animates the entire plan, and **Instant solve** applies it without animation. Both expose the verified move list.

Sources: official pCubes files `Fused Swing.xml` and `Fused Spindle.xml` in `Puzzles/Cubic/Bandaged/Bandaged-3/`. No archived code or meshes are reused.

## Verification

```sh
node --test cube-lab/fused-swing/replay.test.mjs
python3 -m http.server 8525
# In another shell with Playwright installed:
node cube-lab/fused-swing/browser-smoke.cjs http://127.0.0.1:8525
```
