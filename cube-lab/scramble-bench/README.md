# Scramble recommendations for solver handoffs

A 20-move scramble is a quick smoke test, not a universal difficulty setting.
For each solver, specify the puzzle size and variants, native scramble generator,
move metric, and separate **light**, **typical** and **stress** test lengths or
random-state settings. Never give the solver the scramble sequence. Replay every
returned solution from the isolated state.

## First measured recommendations

These are practical **full-scramble benchmark floors** for the current Cube Lab
generators, not tournament formats, optimal lengths, or uniform distribution
claims. Counts are elementary legal slice turns, except Clock wheel rotations.
The site's existing full and instant defaults are unchanged.

| Size | FTO | Pyraminx | Megaminx |
| ---: | ---: | ---: | ---: |
| 3 | 40 | 40 | 60 |
| 5 | 60 | 60 | 80 |
| 7 | 80 | 80 | 120 |
| 11 | 120 | 120 | 180 |
| 15 | 180 | 180 | 260 |

For the standard 3×3 Clock, use the existing randomized 14-coordinate basis
scramble, not 20 random moves (typically 12–14 nonzero wheel rotations in our
sample). For big Clock, samples at sizes 4, 7, 11 and 15 gave tentative minimums
of 20, 20, 30 and 40 turns, respectively, using the current random-pin generator.
Those large Clock results check dial displacement only, not independence or
uniformity, so keep the long existing defaults until there is stronger evidence.

## What to include with a new solver

- Report legal generators by size. Test both ordinary and deepest legal layers.
  For puzzles with state-dependent moves, also sample shape/lock transitions
  and alternative reachable shapes; count only accepted legal moves.
- Choose a recommendation against a longer reference and repeat on fresh seeds
  (or use a verified random-state sampler when available). Measure generator
  coverage and at least one puzzle-specific mixing signal; color displacement
  alone misses oriented pieces, locked regions, and small hidden orbits.
- Return seed(s), count policy, replay success, median and p95 planning times
  and solve lengths at each tier. If only light scrambles work, label that
  limitation rather than quietly making the default shorter.
- Don't change the user's Light scramble override. Show any recommendation
  separately from custom counts.

The pilot used two disjoint sets of 96 draws per family/size, with 16 times
the generator count as the long comparison. It took the slower of the two
first-observed lengths at which the lower decile of generator coverage was at
least 90%, the lower decile of displaced face colors was within four percentage
points of the longer draw, and all sampled scrambles were unsolved. Inverse
replay restored exact visible sticker colors in both sets. At size 11, 20 moves
covered only about 35% of FTO/Pyraminx and 27% of Megaminx face/layer generators
in the first set's lower decile. The Clock pilot replayed both the classic
basis solve and large rectangle solve; the latter used a separate dial metric.

## Reproduce

From the repository root, run:

```sh
node cube-lab/scramble-bench/benchmark.mjs
node cube-lab/scramble-bench/benchmark.mjs 19000003
```

The script prints machine-readable JSON. It imports the same puzzle modules
used by the live app and does not change any puzzle or solver.
