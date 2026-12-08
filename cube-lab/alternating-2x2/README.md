# Alternating 2×2×2

The 2×2 starts with a clockwise quarter turn. Each move changes which direction is permitted: clockwise, counterclockwise, clockwise, and so on. Any face is legal in the current direction, including reversing the exact move just made. The UI shows the current direction and accepts a sticker drag in that sense only. This is distinct from Irreversible 2×2×2, where all moves are clockwise and the axis, not the direction, changes.

Source: official pCubes Puzzles/Cubic/Constrained/Alternating 2x2x2.xml, and [participant Bas Verseveldt’s first-hand account of Oskar’s puzzle](https://pyth.eu/de-puzzel-van-oskar). The archive supplies the 2×2 cut layout and marks the special class, and the physical account gives the actual direction rule and 14 permutation classes. This implementation uses original geometry and sticker marks.

## Exact solver

An import contains eight exact corner poses and the next direction. One inverse face turn is geometrically and mechanically legal immediately after every move, so the augmented state graph is undirected. A whole-cube proper rotation preserves clockwise sense; fix the reference corner’s full pose to quotient out the 24 such rotations. The table started at the original solved configuration with clockwise next. Exact BFS reached **30,618 states** (14 permutation classes × 2,187 corner orientations), with a maximum shortest plan of **18 quarter turns**. The solver conjugates each normalized BFS parent move back to the current real puzzle frame, then applies and verifies it under the direction rule. A globally rotated uniform cube is solved. No scramble history is read.

## Reproduce

    node --test cube-lab/alternating-2x2/model.test.mjs
    python -m http.server 8548
    # In a separate shell with Playwright/Chromium installed:
    node cube-lab/alternating-2x2/browser-smoke.cjs

The Node suite verifies every normalized state and fresh deep imports. Chromium exercises desktop mouse and actual mobile touch input, the wrong direction being rejected, legal same-face reversal, normal scramble/solve, and a 200-turn separately imported solve with zero scramble history.
