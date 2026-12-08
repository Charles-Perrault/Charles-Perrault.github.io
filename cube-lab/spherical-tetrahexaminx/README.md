# Spherical Tetrahexaminx

The pCubes puzzle also called **Compy Ball Plus**, not Compy Cube or Skewb Compy. It has eight 120° diagonal caps cut at ±0.70 of the spherical radius and six independent 90° Cartesian caps cut at ±0.79. The middle bands do not turn. A diagonal cap moves 13 pieces, a Cartesian cap 9.

The round display is independently generated from six gridded square color regions projected onto a sphere; the two spacings of flat planes divide it into 74 rigid patches. Its cut-cell signatures and the color sets in every piece were independently compared against the 386-position geodesic mesh of the archived puzzle. The tessellation, rendering and solver don't include any original mesh data.

## State-only construction

All cut planes are preserved by the 24 octahedral frames. State is the list of actual tagged rotations, not a turn history. An exact stabilizer projection restores the 12 diagonal edges and 8 and 6 caps. The remaining two 24-piece orbits are even because each Cartesian quarter-turn is odd in both orbits and advances the corresponding already-restored Cartesian cap by 90°. A certified isolated 3-cycle in each 24-piece orbit generates any needed cycle by conjugation, with all 12,144 ordered triples checked. These cycles finish both orbits independently without disturbing the restored pieces. The solver replays the full result before returning it.

The similarly named AC archive entry adds colors without changing the planes or mechanical cuts; it is not counted as a separate implementation.

- `node cube-lab/spherical-tetrahexaminx/test.mjs`: exact pose and order checks and 20 imported 150-move scrambles with world-coordinate replay.
- `python cube-lab/spherical-tetrahexaminx/verify-archive.py /path/to/latest.zip`: independent per-cell mesh comparison.
- `CUBE_LAB_TEST_URL=http://127.0.0.1:8554/cube-lab/ node cube-lab/spherical-tetrahexaminx/browser-smoke.cjs`: real browser, mouse and touch dragging, WebGL, and worker solve with playback.
