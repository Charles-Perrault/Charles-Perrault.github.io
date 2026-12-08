# Floppy Case Cube

Kyler van der Gaag's pCubes design, with a thin rectangular case rather than a square face. The two diagonal axes each have a pair of outer cuts, giving six independently turnable 180° layers. The additional ±3D cuts are stationary relief cuts specified in the archive. Their convex mesh has 17 pieces, and all six starting moves visibly change the case outline; this is not another size of a flat polygon puzzle.

The exact sign test on each convex body's vertices determines which cut layers turn. There are 68 oriented piece addresses, each closed under the full set of moves. The exact reversible move graph has 768 reachable labeled states. Breadth-first traversal builds a shortest solution table from the home pose. The worker receives only the present arrangement and replays the answer with the same convex-body rules.

`node cube-lab/floppy-case-cube/test.mjs` verifies every one of the 768 reachable states and 32 serialized 200-turn scrambles, and checks the physical vertex rotation inside every returned plan. The Chromium smoke checks desktop and mobile direct dragging, partial scrambles and the movable center strip.
