# Yeet Ball Plus

The pCubes sphere has four single-ended 120° tetrahedral caps and six 180° Cartesian caps with fixed middle bands. It is not a palette for Spherical Tetrahexaminx: the negative ends of the diagonal axes do not turn, and 90° face turns are not legal. The one-sided diagonal plane lies at 0.333526099730881 times the radius; Cartesian faces lie at ±0.81.

The renderer independently generates the round six-color shell and clips it into 28 rigid surface pieces. At the diagonal intersections the archive's faceted sphere passes exactly through the cut, so there is no painted stationary middle fragment. The verifier matches the 28 supported pieces and their color sets against the original mesh without copying it. The AC palette uses the same physical puzzle and is not counted separately.

The 12-element tetrahedral rotation group preserves all seven cut axes. The move permutations, acting on oriented slots, split into four cell families of sizes 12, 4, 6 and 6. The exact stabilizer chain restores these families without inverse-history input or a depth-dependent failure condition; solutions replay before playback. Half turns in either animation direction are identical as exact permutations.

Run `node cube-lab/yeet-ball-plus/test.mjs` for independent geometric replay of 20 imported 150-move scrambles, and `python cube-lab/yeet-ball-plus/verify-archive.py /path/to/latest.zip` for archived cut-mask and paint correspondence. The `browser-smoke.cjs` script tests both WebGL mouse and touch input and solver playback against a local static server.
