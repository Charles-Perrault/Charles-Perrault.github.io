# Rediminx and Rediminx Master

The archived ordinary Rediminx is a raised dodecahedron with twelve fixed
face colors, thirty two-color edges and twenty clockwise/counterclockwise
120° vertex axes. An elementary turn moves the tip and cycles three adjacent
edges. The [physical Rediminx](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=7436)
has curved cuts; the simulator follows the *pCubes* entry's faceted raised
shell and planar slice at 0.79 circumradius.

Rediminx Master follows the archive's distinctly raised shell and the
0.77/0.83 cuts. Its inner ring and outer cap rotate separately at each
vertex. The wide gesture turns both as a convenience. The archived
“Rediminx unbandaged” is **not** this model: it adds 60° turns and a
different cut system.

## Solver

Ordinary edges form the signed even-permutation group: every even
order of the thirty pieces and every even set of flips is attainable.
The solver conjugates an edge 3-cycle and closes the set of 32,480
oriented triples, not the state space. After ordering the edges it uses
two versions of the same triple to flip a chosen pair without moving
either edge. For adjacent axes A and B, the edge projection of (AB)
is a signed 5-cycle of order five. Combining (AB)⁵ with (AB′)⁵ gives
a single-tip macro. The planner verifies each macro's exact sticker action.

Master has two independent signed 30-edge orbits, plus two 60-sticker
traces that always move in lockstep. Four-turn commutators provide an
isolated seed for each of the three independent factors. Tables cover
all their oriented triples; each atomic cap turn followed by the
non-corner solver gives the same cap rotation while protecting every
other piece. This yields a total constructive solver, with no
scramble-history input and no timeout. The combination is not globally
move-optimal. Both modes verify exact sticker labels through a complete
replay before displaying the plan.

Use **Manual moves → Export state / Import state** to share a state
without its scramble. Tests:
```sh
node --test cube-lab/rediminx/solver.test.mjs
node cube-lab/rediminx/verify-order.mjs  # optional independent group proof
python -m http.server 8527
# In another shell with Playwright installed:
node cube-lab/rediminx/browser-smoke.cjs
```
