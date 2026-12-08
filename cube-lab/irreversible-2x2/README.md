# Irreversible 2×2×2

Six faces, but only single clockwise quarter turns. After a legal turn, both faces on that axis latch. A clockwise turn about one of the other two axes releases the old latch and engages the new one. Clockwise and counterclockwise drags on the same sticker are not interchangeable; only the legal direction turns. Background drag or right-drag orbits. Manual controls disable both latched faces.

Official pCubes Puzzles/Cubic/Constrained/Irreversible 2x2x2.xml identifies the custom TIrreversibleCube behavior and the clockwise arrow motif. [Inventor Oskar van Deventer demonstrates and specifies the constraint](https://www.youtube.com/watch?v=eMGeKdog8Ws). The geometry, display glyphs and solver are independently implemented. Alternating is a different archive entry and isn't included here.

## State-only solve

The snapshot contains eight exact corner poses and the **current mechanical latch** (−1 at reset, otherwise the X/Y/Z axis index). It contains no scramble or move list. Losing the latch when exporting a scrambled state would lose which moves are currently legal. Solve restores the exact original aligned corner pose; a solved cube need not release its final latch.

The planner first matches nearby forward paths against a reverse directed table, then looks for short directed solutions with oriented-corner and permutation pattern tables. If that limited optimization doesn't find a path, it finds an ordinary geometric answer and translates every step into mechanically legal clockwise quarters. Its complete fallback sifts the ordinary corner permutation via a finite stabilizer chain, then uses the same translation.

Specifically, if clockwise face turns a,b use different axes and ab has order k, then b(ab)^(k−1) has the geometric effect of a′. Choose b on neither the current locked axis nor the axis of a. To insert a clockwise turn on the currently locked axis, first apply the identity (bc)^ord(bc) with b,c on the two other axes. All resulting transitions alternate axes and are clockwise; the returned plan is replayed under those actual rules before animation. The simulator intentionally does not expose ordinary inversion as an undo.

## Verification

    node --test cube-lab/irreversible-2x2/model.test.mjs
    python -m http.server 8548
    # In a separate shell (Playwright and Chromium installed):
    node cube-lab/irreversible-2x2/browser-smoke.cjs

The browser suite tests an actual mouse drag and a narrow-screen Chromium touch drag, countersense rejection, both disabled latched buttons, a normal scramble/solve, and a separately imported 200-turn state with zero available scramble history.
