# Latch Compy Cube

Justin Costa's Latch Compy carries a one-way latch on every edge. Each latch
affects one of that edge's two neighboring corner circles and keeps its
handedness when the edge moves. A corner can turn either way with no active
latches, only in the marked direction with agreeing latches, and not at all
with opposing latches. For a one-way corner, two 120° turns reverse a single
120° turn without forcing the physical lock.

The solved edge/sticker pairs match the Latch Compy Cube in pCubes. The
marked circles and round-cut appearance refer to the [physical puzzle photos
at the TwistyPuzzles museum](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=10364).
The exterior uses generated circular arcs, not imported artwork; the radius is
an approximation from the photographs.

## State-only solver

The edge orientation is implied by Dino Cube's two sticker orbits. In each
edge's transported frame, its latch has one of four types: active endpoint
times handedness. Each type occurs three times. Neither labels within one type
nor cap twists affect legality, so the solver first routes just the 12 type
IDs to their solved order by reverse BFS. Of the 369,600 arrangements of four
triples, 369,568 are connected to the solved arrangement.

At solved latch types, legal closed walks implement a seven-word basis that
generates all 648 even permutations of the labeled edges within their types.
Eight more closed walks fix every edge and span all 6,561 cap orientations.
Each phase routes through its small exact table, weighted by the number of
legal elementary turns in a macro. Taken together, these cover every state in
the solved component, without needing scramble history or a runtime search cap;
the resulting legal plan is not necessarily globally shortest. The solver
replays the complete returned plan on the imported labeled state and checks
all edges and all tips before publishing moves.

```sh
node --test cube-lab/latch-compy-cube/solver.test.mjs
node cube-lab/latch-compy-cube/generate-macros.mjs # regenerate the basis
python -m http.server 8527
# In a second shell with Playwright available:
node cube-lab/latch-compy-cube/browser-smoke.cjs
```
