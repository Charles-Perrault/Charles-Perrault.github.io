# Fused Keychain Cube

Based on Vadim Grishin's design and the pCubes archive
`Puzzles/Cubic/Multi-core/Fused Keychain Cube.xml`. It has two 3×3 cubes whose
extents are in the ratio 3:2. The smaller one fills the larger cube's
missing corner, without a separate added piece. The larger chamber has its
three outside and all three documented middle quarter-turn cuts. The
smaller chamber has only its three away-facing quarter-turn cuts.

Every outside turn keeps the other chamber on the stationary side of its
cut. The larger cube's three middle layers also stay clear: the smaller
chamber only reaches the adjacent boundary plane. Rotating around a cut
leaves the coordinate along its perpendicular axis unchanged, proving the
continuous motion does not collide. The exact silhouette, phase masks and
outer/middle drags are tested, not only the formulas for cube stickers.

The independent factors have 43,252,003,274,489,856,000 and
170,659,735,142,400 reachable labeled states; their product is
7,381,375,423,202,656,351,435,515,494,400,000. This differs from the
existing Fused Cubes 2, where the second factor is a 2×2, and from the
equal Fused 3×3 or Fused Junior Cubes, where neither chamber has the three
middle turns. Exact adapters reuse existing constructive state-only math
for both factors; the full word is legally replayed before animation.
There is no dependence on scramble history or timeout. The proven bound is
1,436 face/slice turns (180° counts one).

Run `node --test cube-lab/fused-keychain-cube/replay.test.mjs` from repository
root. It checks continuous cut separation, independently closes both exact
groups, and verifies fresh state-only imports, including 4,000 legal turns
restored in 389. Serve the repository root, then run Chromium checks with
`CHROMIUM=/path/to/chromium node cube-lab/fused-keychain-cube/browser-smoke.cjs http://127.0.0.1:8529`.
