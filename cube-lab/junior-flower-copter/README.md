# Junior Flower Copter

Implements Kevin Uhrik's active pCubes **Junior Flower Copter** from
`Puzzles/Other forms/Sphere/Junior Flower Copter.xml`, not the
faceted Flower Copter, Flower Copter Plus, or Junior Flower Copter Plus.
The Junior's spherical edge caps sit at 0.89 of the radius and its
vertex caps at 0.84. Its archive specifies discrete 180° edge and
120° vertex turns, with no fractional or jumbling angle.

The exact cap arrangement gives one stationary core, 12 edge-only
caps, 8 vertex-only caps, and 24 two-cap lens pieces. Neither cap
family overlaps itself; adjacent edge and vertex caps are the only
intersections. The artwork is tessellated for rendering, but legal
moves use the exact signed cube orientations and their permutation of
the cap masks. There is no mesh-based hit approximation in legality.

Drag a sticker to turn a cap, or drag the background/right-drag to orbit.
The manual controls separately label edge and vertex turns. Export/import
records piece orientations, not scramble history.

## Solver

Restore each fixed cap's orientation. Each edge cap flip corresponds
to a swap of two lenses, so this leaves even lens parity. Construct
isolated lens 3-cycles from commutators of adjacent edge and vertex
moves; an exhaustive conjugation catalog reaches all 12,144 ordered
lens triples. Lens slots uniquely fix their rigid orientations, so this
constructive phase solves the full real state without history or search
limits. Every resulting plan is replayed before it is displayed.

From the repo root:
- `node --test cube-lab/junior-flower-copter/model.test.mjs`
- With Playwright installed and the repo served at localhost:8752,
  `CHROMIUM=/path/to/chromium node cube-lab/junior-flower-copter/browser-smoke.cjs`.

The tests cover fresh states after 80 edge turns followed by 180–300
mixed edge/vertex turns.
