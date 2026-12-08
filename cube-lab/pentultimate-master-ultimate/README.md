# Pentultimate Master Ultimate

Archived reference:
`Puzzles/Other forms/Platonic solids/Dodecahedron/Face Turning/Pentultimate/Pentultimate Master Ultimate.xml`.
The 18 independent 72° detents, six paired cuts at ±.06 / .7, and 122
physical carriers match Pentultimate Master. Before cutting, the
archive constructs every pentagonal face from five differently colored
triangles assembled around its center; the colors identify the five
adjacent faces. Accordingly the generated shell splits 192 ordinary
patches into 360 true marked sectors. The sector borders are paint,
not additional mechanical incisions. No catalog assets are included.

In Master, any rotation in place of a single-color center is invisible.
Ultimate makes those twelve orientations a distinct physical goal.
The local orbit check verifies 60 rigid marked poses per piece.
Corners, edges and wings have no new in-place phase beyond the
corresponding unmarked state; each center has five.
The solver certifies one 120-move and eleven 90-move center-phase
relations. They fix all original Master stickers and every noncenter
marker, and their center effects span all twelve coordinates over F5.
Thus the projection kernel is exactly 5^12, and the marked-state group
has 244,140,625 times as many states as ordinary Master at the same
depth. A legal one-center rotation is verified to be solved under
Master's goal and unsolved here.

The native import contains 360 labels. The constructive solver
validates each marked rigid pose and ordinary group constraints,
solves the inherited carrier assignment, then reduces the independent
center phases by linear algebra. It verifies the complete playback
against the original 360-panel state. In 48 seeded mixed/layered
120–500-turn imports, it returned 2,663–3,990 turns and reached exact
solved in all 48. No scramble history or search timeout is used.

From the repo root:

```sh
node --test cube-lab/pentultimate-master-ultimate/solver.test.mjs
python -m http.server 8527
# Run in a second shell:
CHROMIUM=/path/to/chromium node cube-lab/pentultimate-master-ultimate/browser-smoke.cjs
```
