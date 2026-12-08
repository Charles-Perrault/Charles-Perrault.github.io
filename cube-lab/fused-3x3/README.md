# Fused 3×3×3

This is the archived pCubes **Fused 3x3x3** multicore puzzle, not the Fused 2×2×2 (which shares a single corner) or Fused Cubes 2 (which joins unequal chambers with different cut sets). Two six-unit cubes overlap in a four-unit-wide black 2×2×2 joint. The joint is fixed and the two chambers each expose nineteen unit cubelets.

There are six allowed physical face axes: three far faces around each chamber. They are shown as **A:U/R/F** and **B:U/R/F** in their local chamber frames. The three documented inner halves per chamber have zero turning angle in the archive. Every allowed move rotates nine cubelets about its own chamber's center. The moving volume stays beyond its cut plane for the entire turn, while the opposite chamber stays on the other side. This both prevents collisions and proves that opposing chamber moves commute. Neither their omission nor a common artificial pivot is used to make solving easier.

Drag a sticker on either chamber to turn a layer that contains it. Right-drag or drag the background to orbit. Import/export stores two arrays of 54 local sticker IDs and no history. **Solve** animates all verified turns; **Solve instantly** applies the same word without animation. On phones, the move list opens via **Show solution moves** so it does not cover the puzzle during playback.

## Complete constructive solution

Each local U/R/F action leaves a solved reference corner and three edges inside the joint. It acts on seven mobile corners and nine mobile edges. A single quarter turn corrects both permutation parities if needed. We then solve corners and edges independently by conjugation of two verified physical words:

- Pure corner cycle: `U R U′ R′ F R U R′ U′ R′ F′ R`.
- Pure edge cycle: `U2 R2 F2 R2 U2 R2 F2 R2`.

The complete conjugation tables cover **1,890** oriented corner triples and **1,344** oriented edge triples. These suffice to place one piece at a time; a final pair of twists or flips can be resolved through an already placed temporary buffer. Each chamber has `7! × 3^6 × 9! × 2^8 / 2 = 170,659,735,142,400` reachable labeled states. The product has **29,124,745,198,874,117,548,277,760,000** states. The solver combines the two independent answers and replays every move against the original combined snapshot. A small nearby lookup may shorten easy states but is not used as the complete solution; the constructive bound is **1,410** face turns, counting one half turn as one move.

Source: official pCubes `Puzzles/Cubic/Multi-core/Fused 3x3x3.xml` (programmed by Boris). The volume meshes and moves here are reconstructed from the geometry, not copied archive assets.

## Verify

```sh
node --test cube-lab/fused-3x3/replay.test.mjs
python3 -m http.server 8527
# In a separate shell, with Playwright installed:
node cube-lab/fused-3x3/browser-smoke.cjs http://127.0.0.1:8527
```
