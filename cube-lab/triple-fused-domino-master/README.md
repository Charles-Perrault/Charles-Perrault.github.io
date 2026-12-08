# Triple Fused Domino Master

This is the Master entry in the [pCubes](https://www.puzzle-shop.de/downloads/pcubes/) archive, `Puzzles/Cubic/Multi-core/Triple Fused Domino Master.xml` (2021-04-27, xchemist). The geometry here is independently generated. The plain Triple Fused Domino does **not** have arm middle turns; it cuts the three arms back to L-shaped sheets of five tiles each. The Master leaves eight tiles per arm/sheet, removes the one corner under the new trimmed hub, and adds six separate middle cuts. Each middle cut really swaps the two cap centers of its arm, which plain Domino cannot do. Top and Bottom transfer an entire 24-piece layer between the arms and turn its hub plate.

## Geometry and legal moves

The arm half-width is 1. Three arm centers sit at the archive radius `R0 = 4 − ((4/3)√3 − 2/3)/√2`, with consecutive 120° azimuths and a local 45° offset. The six arm-axis pairs of planes are at ±1/3 relative to those arm centers. Outside and middle partitions turn 180°; the inward partition sits against the hub and is fixed for arm turns. Two 120° turns separate the plates at `z=0`.

The model uses finite local arm slices. Extending a middle cut plane indefinitely would reach another arm, but moving parts cannot reach that neighboring arm. Their largest axis radius is `√(1 + (2/3)²) < 1.202`, while other arm pieces within the middle slab are more than 4.13 away from the axis in the transverse coordinate alone. The central hub is outside every local moving slab. The tests verify these continuous separation bounds directly from the solid geometry; they do not rely on successful detent permutations as a collision test.

## Complete state solver

An export is a 54-entry labeled permutation, with 48 arm pieces and two cyclic three-sector hub plates. Position determines each surviving sticker axis (a half-turn reverses coordinate signs and the 120° hub turn retains the rotating arm's local frame). Its five arm orbits contain 9, 9, 12, 12 and 6 pieces. Their only parity restrictions are that the corner orbits have equal permutation parity and that the XOR of both edge orbit parities equals either corner parity. All three parity generators can occur: two outside slices and a middle slice.

The Schreier–Sims chain closes on all legal generators, producing exactly `9(9!)²(12!)² 6!/4 = 48,945,752,348,107,891,990,855,680,000,000` labeled states. State-only sifting (no scramble history, no timeout) either constructs a legal solution or rejects an unreachable import. The chain bounds even an unsimplified solution by 2,785 turns. A depth-four meet-in-the-middle fast path handles near-solved cases; longer states go directly through the constructive chain. All solutions are replayed before presentation. This is not a move-optimal full solver.

Run `node --test cube-lab/triple-fused-domino-master/replay.test.mjs` from repository root. For real pointer checks, see `browser-smoke.cjs` (Playwright with Chromium).
