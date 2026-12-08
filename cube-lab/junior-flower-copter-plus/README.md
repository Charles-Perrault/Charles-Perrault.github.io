# Junior Flower Copter Plus

This separate pCubes model adds six face quarter-turn caps and uses revised edge and vertex cut depths, rather than recoloring Junior Flower Copter. Reference: `Puzzles/Other forms/Sphere/Junior Flower Copter Plus.xml` in the official pCubes archive, credited there to xchemist. There are twelve edge half-turn caps (offset .90 radius), eight vertex ±120° caps (.91), and six face ±90° caps (.77). The active archive has no intermediate/jumble detents. Reference geometry and assets are not embedded: the game uses a generated spherical mesh.

Applying the 26 normalized planes to the reference's 386-vertex, 384-face shell yielded the same 147 nonempty cut masks as the generated model: one core, 26 single-cap fixtures, 72 two-cap fragments and 48 three-cap fragments. The renderer approximates the smooth display shell, but state transitions and piece membership use only the 24 exact signed coordinate permutations. Each turn therefore preserves the full cut arrangement, not just the visible surface.

## State-only solver

The fixed caps can each turn only on their own axis. Undo their measured orientations; that action also removes the five permutation parities induced by the original turns. The remaining pieces occupy five independent 24-slot orbits. Two nonparallel cut normals determine each movable fragment's rigid orientation, so restoring its slot also restores its entire pose. Nested commutators isolate the two triple-cut orbits. Elementary commutators act on one double-cap orbit and both triple-cap orbits; undo those two side effects to isolate each remaining ordinary orbit. For each orbit, the solver verifies a base three-cycle and conjugates it to cover all 12,144 ordered distinct triples. This constructs the full alternating group separately in each orbit after fixture alignment.

Every accepted import is checked against fixture, occupancy, orbit, and parity constraints. The complete result is replayed against the original pose snapshot before it is offered to the player. The solver does not read scramble history. Move counts are constructive, not shortest. Every animated move is available in the normal playback controls; Solve Instantly skips animation by choice.

From the repository root:

```sh
node --test cube-lab/junior-flower-copter-plus/model.test.mjs
# Run a static HTTP server from the repo root, then:
CHROMIUM=/path/to/chromium node cube-lab/junior-flower-copter-plus/browser-smoke.cjs http://127.0.0.1:8752
```
