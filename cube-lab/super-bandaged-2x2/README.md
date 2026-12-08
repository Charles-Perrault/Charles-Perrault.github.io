# Super Bandaged 2×2×2

The archived Liapis Nikolaos puzzle is not a conventional 2×2 with glued exterior stickers. It has eight colored corner blocks, recessed direction-sensitive four-color centers, twelve unmarked gray edge supports, and an off-center internal bridge whose orientation can obstruct a turn. For example, from the start a D turn carries the bridge into the B cut and blocks B; reversing D frees it. An aligned color layout is not enough if a center badge is rotated.

The model uses the original pCubes ratio D/W = 0.3 and CH/W = 0.97. It reconstructs the three off-center cutting planes, original corner and edge widths, the separate bridge volume, and all six badge home poses produced by the repeated AddCenter and Undo operations. The archive lets the cut frame follow the positive layer of an off-center turn. In that relative frame the actual local puzzle motion is a quarter or half turn of the negative cap, which is the convention used here. An integer box-extrema test forbids a layer when the rotated bridge crosses its plane. A bridge and any cubie it overlaps with positive volume remain on the same side of every legal cut; it cannot detach through a legal turn.

## State-only solve

Import/export stores exact signed-rotation indexes for all 27 geometric bodies, with no scramble history. The finite bridge graph has **18 reachable poses**. Follow a shortest path backward from the observed bridge pose to its home pose. Every legal graph edge can be closed into a bridge-preserving loop using two paths in that graph. These loops generate all moves that preserve the home bridge. Build a group stabilizer of their actions on the eight colored corners and six directional center badges, and use it to finish the remaining colored state. The unmarked gray supports are visually and mechanically interchangeable and need not restore their private labels. The solver applies every returned move under the actual bridge legality predicate and verifies all corner, directional badge and bridge poses at the goal.

Source: official pCubes **Puzzles/Cubic/Bandaged/Bandaged-2/Super 2x2x2 bandaged.xml**, programmed by xchemist. Original renderer and solver; no runtime archive dependency.

## Reproduce

    node --test cube-lab/super-bandaged-2x2/model.test.mjs
    python -m http.server 8548
    # In a separate shell with Playwright and Chromium:
    node cube-lab/super-bandaged-2x2/browser-smoke.cjs

The Node suite verifies the bridge graph, oriented action consistency, inverses and 32 fresh seeded imports at scramble lengths up to 401. Chromium tests real desktop mouse and narrow-screen touch drags, including a D drag that physically blocks B, and independently imported 200-turn solve playback.
