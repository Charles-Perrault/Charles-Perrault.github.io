# Half Helicopter 2×2×2

This is Justin Costa's pCubes entry `Other cubes/Mixed/Face-Edge/Half Helicopter 2x2x2.xml`. Its three face-center planes split the cube into octants. The four extra archive splits are the vertical XY edge planes, so each octant consists of two triangular prisms. All six ordinary 90° face turns are available. A 180° edge flip is legal exactly when its shallow cutting plane does not cross any rigid piece; face turns can move the diagonal seams and change which edges are available.

The model uses integer polyhedron vertices and exact signed-coordinate rotation matrices. Thus cut tests are exact; floating point is used only for display. A cut-grid spanning tree covers all 2,187 geometries. Closed walks supply an exact rigid-motion stabilizer, and final replay validates every move and every labeled pose. No scramble history is used.

**Manual moves → Show state / Import state** uses the JSON array of 16 pose IDs. Imports are validated before replacing the visible puzzle. The test suite checks every legal inverse across the cut graph and nine fresh 30–250-turn mixed imports.

```sh
node --test cube-lab/half-helicopter-2x2x2/model.test.mjs
# Serve the repo root on port 8547:
node cube-lab/half-helicopter-2x2x2/browser-smoke.cjs
```
