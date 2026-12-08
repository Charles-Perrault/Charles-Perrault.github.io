# Little Chop Fused

An independent reconstruction of the active pCubes **Little Chop
Fused** XML (Matt Shepit), not the deeper-cut Little Chop Master Fused.
Its four moving rotor planes and two additional seams all pass through
the origin. The face-center body is left fused during those extra
splits, giving **20 movable wedges and one stationary fused body**.
This topological difference changes the ordinary state space from seven
mobile factors (Master Fused) to one 20-slot orbit.

Direct drag turns an eligible edge; drag the background or right-drag
to orbit. Choose 180° or a signed arccos(1/3) or complementary jumble
in Manual moves. Fractional moves change shape and can physically block
other cuts. Piece transforms are canonical rational matrices, and
boundary contacts use rational reconstructed vertices and exact signs.

The ordinary solver constructs a 3-cycle using a 60-half-turn relator,
routes it by a complete conjugation table, and fixes the one slot
permutation. At the exact home slots, the mobile wedges have no
independent twists. The mixed solver seeks a near-home or verified
ordinary state using actual legal geometry. Its uncapped exact fallback
is cancellable. Exported JSON stores only rigid poses and has no
scramble or move history. The worker replays every returned move.

All sixteen 20–32-turn mixed imports passed: eight from home and eight
after a separate 85-turn ordinary scramble. At least two axes underwent
fractional turns in each case, and only one or two cuts were open in
the loaded states. The cases replayed in 503–794 moves.

## Verification

- `node --test cube-lab/little-chop-fused/model.test.mjs`
- `node cube-lab/little-chop-fused/benchmark.mjs`
- `node cube-lab/little-chop-fused/benchmark.mjs --ordinary-first`
- Serve the repository at localhost:8752 and run
  `CHROMIUM=/path/to/chromium node cube-lab/little-chop-fused/browser-smoke.cjs`
  with Playwright installed.
