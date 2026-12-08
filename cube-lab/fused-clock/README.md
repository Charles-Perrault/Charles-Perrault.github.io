# Fused Clock

Fused Clock is the pCubes bandaged 3×3×3 puzzle, not the two-sided puzzle with dials. The layout comes from the official catalog entry `Puzzles/Cubic/Bandaged/Bandaged-3/Fused Clock.xml`, listed as programmed by Andre Kutepow. It has one 2×2×2 core block and three fused dominoes. Each rigid block is drawn without seams between its adjacent stickers.

The fixed 3D reference frame matches the catalog coordinate arrangement; the camera can orbit independently. Only U and B turn from the solved pose. As the dominoes move, L can become legal. The core block never leaves home in this frame and always prevents the other three outer layers and all middle slices from moving on their own. A two-layer turn, where possible, is the opposite outer turn viewed from a different angle, so it adds no states with the core used as the reference frame.

## Controls

Drag a sticker to turn its face, or right-drag or drag an empty area to orbit. A blocked turn leaves the puzzle unchanged. The manual buttons disable blocked faces; hold Shift to invert a button turn. Import/export uses a 54-element sticker state array, with no history. **Solve** plays the legal solution and **Instant solve** applies it immediately; both show the move list.

## Solver and verification

The solver projects the state onto the positions of its fused pieces. It exhausts the resulting **50-node** configuration graph starting from solved, without a brute-force search of all sticker states. A BFS tree gives a legal prefix restoring any reachable fused layout; every graph edge plus the two relevant tree paths gives a legal return loop. These loops generate the entire sticker subgroup at the home layout. Cube Lab’s stabilizer chain finds a word in those loops directly, then the app replays the complete solution. The calculation gives **21,163,161,600** sticker states per graph node, or **1,058,158,080,000** states total in this frame. The constructive upper bound is **1,868** moves in face-turn metric, counting a 180° turn as one. Typical solutions are not shortest.

```sh
node --test cube-lab/fused-clock/replay.test.mjs
python3 -m http.server 8519
# In another shell with Playwright installed:
node cube-lab/fused-clock/browser-smoke.cjs http://127.0.0.1:8519
```
