# Penta Mixup Gimmick

The separately archived variant by Braden Ganetsky. It has three pentagonal rings, with 72° turns on the two outer rings and 18° on the middle ring, and 180° caps on both sides of each of five horizontal axes. The shallower cuts are not a recolor of Penta Mixup: after an 18° middle turn, a side half-turn captures exactly two stickered equator pieces, matching the [museum description](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=9430).

Geometry is generated as 33 bounded convex bodies, with the three different cut layers resolved before turning. The middle is cut in its displaced phase, then returned without discarding those extra boundaries. A side turn is blocked whenever its plane straddles an existing convex body.

The solver produces the complete two-class phase quotient from each body's exact cut signatures. Closed walks in that finite graph generate the permutations in the starting phase. A stabilizer chain factors the signed positions from the current state. The result is replayed physically, without a search timeout or scramble history. The constructive plans are not shortest.

`node cube-lab/penta-mixup-gimmick/test.mjs` verifies 16 imported 120-turn positions, including side mixups. The Playwright browser smoke verifies WebGL, direct drag, middle-ring unlock, side turns, and solver playback on both desktops and narrow screens.
