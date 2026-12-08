# Hexaminx Master

The exact pCubes **Hexaminx Master** entry by Ben Streeter uses a flat
six-color cube and two cut distances at each end of the six oblique
axis pairs. In half-width units they are 0.7265425280 and 0.8085425280:
the second is 0.041 farther from the origin in the archive's original units (half-width 0.5).
There are twelve separately turning outer caps and twelve inner slices,
all of order five. The broad middle is fixed. The UI's wide cap is
the legal composition of the matched inner and outer 72° moves.
This is not the rounded Gigahexaminx geometry.

The cube is split by all 24 planes into its real convex colored cells.
Gray-only bodies are absent, as specified in the archive. Cut-face
frames carry the painted and unpainted geometry together through every
turn. The additional cuts add three 60-piece families (180 genuine
new pieces), alongside the normal Hexaminx corner, edge, and center
families. The smaller cells on the face don't just change stickers:
their whole meshes rotate and reshape the puzzle.

## State-only solver

The ordinary corner, edge and center families project exactly onto
Cube Lab's regular Hexaminx using outer-only turns. The planner first
replays that constructive reduction, then restores the other three
families using oriented three-cycles. Each seed word is verified to
protect every previously settled orbit and all center angles; its
conjugates cover every oriented triple within the intended 60-piece
family. Those three extra families have no independent flips or
twists. The planner simplifies exact order-five turns and verifies
every label and center rotation by replay before returning. There is
no scramble-history dependency or timeout.

Use **Manual moves → Export state / Import state** for JSON positions.

```sh
node --test cube-lab/hexaminx-master/solver.test.mjs
python -m http.server 8527
# In another shell with Playwright installed:
node cube-lab/hexaminx-master/browser-smoke.cjs
```
