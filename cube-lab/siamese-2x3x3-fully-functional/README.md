# Siamese 2×3×3 Fully Functional

Reconstruction of the pCubes archive entry
`Puzzles/Cubic/Multi-core/Siamese 2x3x3 Fully Functional.xml`. Two 2×3×3
dominoes overlap in a central two-layer joint. Each has two away-facing
half-turn cuts. The two shared half-turns are about the global vertical
axis and each transfers five real pieces in each direction between the
dominoes. The central joint's 2×2 tiles turn together with their layer.

This is not the previous Siamese 2×2 with another size: quarter-turns
cannot fit in these rectangular arm slices. The half-turns preserve the
three sticker axes, though the colors themselves move. The two outer
shape cuts on each side and the shared upper/lower cuts are actual rigid
motions with continuous separation at their exact cut planes. The
simulation renders all 20 moving arm tiles and the two joint layers.

The state solver factors 52 sticker labels via an exact Schreier–Sims
chain. It covers all 298,598,400 reachable labeled states, with a
constructive 387-turn bound and no history input or timeout. The live
solved display accepts visually identical swapped colors, and the
returned plans solve even the stronger exact label state. The fully mixed
4,000-turn test includes 1,348 shared-axis moves and replays in 254 turns.

Run `node --test cube-lab/siamese-2x3x3-fully-functional/replay.test.mjs`
for geometry, parity/reachability and deep history-free replay. Serve the
repository root, then run `CHROMIUM=/path/to/chromium node cube-lab/siamese-2x3x3-fully-functional/browser-smoke.cjs http://127.0.0.1:8529`
to verify actual direct drag (both kinds), orbit, import and playback.
