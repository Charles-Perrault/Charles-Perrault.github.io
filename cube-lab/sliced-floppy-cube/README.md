# Sliced Floppy Cube

Matt Lozano's archived Mixed / Face–Edge design: a 1:1:⅓ solid, diagonal cuts through the center, and two pairs of cardinal cuts one-fifth of the half-width from the center. The resulting thin square has 16 convex pieces. This is not another polygon count for a one-cut floppy prism.

Two diagonal axes split the puzzle into halves of eight bodies. On each of the two cardinal axes, each outside cap has five bodies and the independently moveable **middle slice** has six. All ten actions are 180° moves. The renderer and collision logic originate from the same actual plane cuts.

For each piece the eight rigid poses are enumerated and every finite generator is checked against the full convex vertex geometry, including the body between both boundaries of a middle slice. The configuration group has 15,482,880 fully tagged states. A stabilizer chain factors the oriented snapshot directly and then replays every move using the actual cut model. There is no timeout or scramble history.

`node cube-lab/sliced-floppy-cube/test.mjs` verifies all transformed vertices on all 128 oriented addresses and solves 28 imported 200-turn scrambles. The Chromium smoke covers both desktop and narrow screens, direct drag, worker playback and a dedicated middle-slice move.
