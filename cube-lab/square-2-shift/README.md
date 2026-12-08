# Square-2 Shift

The six-color pCubes Square-2 Shift entry attributed to Lee Zhen Xing. The cube outline is cut after turning one half 90°, then the remaining radial cuts are completed by repeating the archived cut at 30° offsets. This yields 24 equal-angle outer wedges and two central bodies. The page opens at the archive's final shifted quarter-slice position; Reset returns to the saved solved orientation.

In this archived simulation a 90° slice is a genuine parked geometry. The rotated middle body crosses both outer cut planes, so neither ring can turn until a second quarter turn or the inverse unlocks them. The retail puzzle is typically described with a 180° slice; this page is reproducing the archived geometric model. With the puzzle coordinate frame attached to the middle band, moving the band itself is equivalent to counter-rotating both outer rings. Turning the other side of the central slice is likewise equivalent up to whole-puzzle rotation.

Once the side pivot is aligned, exact slot decoding gives the ordinary Square-2 move group with 24 wedges and one middle flip. The solver first releases the quarter-slice lock if necessary, then invokes Cube Lab's constructive Square-2 solver. It replays all moves against the shifted bodies from the snapshot. No history or timeout is used. The aligned move group is shared, but the prism geometry and quarter-slice lock are not cosmetic palette changes.

Run `node cube-lab/square-2-shift/test.mjs` from repo root. The tests verify the blocking witness, correspondence with Square-2, and 24 serialized 125-turn scrambles including the parked poses.
