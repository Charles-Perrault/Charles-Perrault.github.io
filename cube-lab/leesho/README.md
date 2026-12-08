# Leesho (1 layer)

The archived Gábor Csete spherical slider has two intersecting grooves. The meridian has ten marble positions, advancing by 36°; the equator has eight, advancing by 45°. The two grooves share their opposite crossings, so there are sixteen marbles rather than eighteen. Eight green marbles fill the equator in the original solved pattern, with orange on the other eight positions. Drag a marble along its track; at a crossing, the drag direction chooses which ring moves.

The shell and colored disks are reconstructed from the archive's sphere, the two perpendicular bands of width 2D, and their dimensions D/K = sin(18°), disk base radius K cos(18°). The simulator uses original spherical meshes and the exact archived eight- and ten-step cycle permutations. No geometry or code is copied from the archive at runtime.

## State-only solve

Import/export is a 16-bit color mask, not a move list. Both cycles preserve opposite pairs, and the archived starting state has two marbles of the same color in every pair. The invariant reduces the search to eight pairs with four green, giving at most 70 states. Exact breadth-first enumeration reaches **all 70 states**, with maximum shortest solution **seven single-slot slides**. The worker returns the shortest sequence, which the app plays as actual ring turns. Invalid color counts and arrangements that split an antipodal pair are rejected.

Source: pCubes **Puzzles/Other forms/Sphere/Slide/Leesho (1 layer).xml**, programmer xchemist, inventor Gábor Csete.

## Reproduce

    node --test cube-lab/leesho/model.test.mjs
    python -m http.server 8548
    # In a separate shell with Playwright and Chromium:
    node cube-lab/leesho/browser-smoke.cjs

Tests replay every state and 32 additional seeds scrambled 50–400 moves. Actual desktop mouse and mobile touch drags are exercised separately on both tracks and checked against the exact model, as are ordinary solve and independently imported 200-turn solve playback.
