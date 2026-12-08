# BiCopter

The pCubes archive `Other forms/2d/BiCopter` describes El Cubitero’s two-rotor BiCopter, distinct from BiCube and David Pitcher's Bicopter 6. Its planar cut axes meet at 60°, with detents at 180° and the intermediate jumbling offsets derived from acos(1/3).

This implementation reconstructs an original rounded envelope and uses the archived planar cut directions, relative cut depth, angular detents, and swept split sequences. It does not copy or precisely reproduce the archive’s native mesh and color overlays.

## State and solver scope

The complete key carries both rotor detents and every labeled piece’s exact rotation matrix; there is no shape quotient or color-equivalence key. Each detent rotation has rational entries with a denominator that is a power of three, so positions and symbolic inverses are recorded without quantization or cumulative rotational drift. The renderer and cut test convert exact frames to floats. Cut legality uses the extrema of the convex reconstructed pieces with a 10⁻⁷ plane tolerance. In the model a moving cap stays on its side of the plane throughout rotation; the test does not establish sub-tolerance collision behavior or verify a physical build.

Bidirectional search covers any finite legal path from a reachable model state if enough resources are available. Consecutive turns of the same rotor cannot alter capture membership, since they preserve distance to its cutting plane, so they can be replaced by a single detent change. Every reported path is replayed from the input and checked for exact solved pose. There is no in-app planning timeout; planning can be stopped, and no practical time/completeness guarantee is made for unreachable inputs or deep bandaged states.

## Verification and research variants

Production route: `/bicopter/`. Additional research paths below are deliberately not normal options and require an explicit query flag:
- `/bicopter/?variant=ban1&research=1`
- `/bicopter/?variant=ban2&research=1`
- `/bicopter/?variant=plus&research=1`

These variants move the rigid pieces into the source-defined cut setups, place the extra cuts, and restore the frames. On this reconstructed envelope the base has 22 pieces, Ban1 25, Ban2 26, and Plus 29. The archived `(AC)` alternatives are not implemented.

Base Node tests verify 45 state-only mixes from 15–191 turns. Each research variant also passed five fixed 10–45-turn state-only solves. For deeper checking, the fixed benchmark runs eight independent 60–200-turn mixes per variant (each exercises all 12 detent commands) with a 5-second benchmark limit. This limit is not used in the app. With exact pose keys, replay-verified solves completed within the budget for base 8/8 (slowest 654 ms), Ban1 6/8, Ban2 3/8, and Plus 0/8. This benchmark measures representative performance, not a coverage guarantee.

```sh
node --test cube-lab/bicopter/{model,exact-poses,variants}.test.mjs
node cube-lab/bicopter/benchmark.mjs
# With the repo root served on port 8539:
node cube-lab/bicopter/browser-smoke.cjs
```
