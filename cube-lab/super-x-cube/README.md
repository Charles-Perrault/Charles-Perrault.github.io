# Super X-Cube

This is the X-shaped 3×3 shape mod cataloged in pCubes as
`Puzzles/Other forms/Wheel/Super cube/Super X-Cube.xml`, not Adam
Cowan’s face-and-corner-turning Super X. Its two rounded caps and four
rectangular arms are divided into rigid 3×3-core pieces. Any of the three
layers on any axis can turn by 90° or 180°. The renderer builds the caps
and arms procedurally; it does not load pCubes assets.

The solver identifies piece locations and orientations from the imported
state. Middle-slice turns can rotate the reference frame of the six
centers, so it first normalizes that frame. It then checks ordinary 3×3
corner and edge parity, solves with the existing Cube Lab CubeJS backend,
and checks the returned moves by replay before sending them to the app.
Whole-puzzle rotations of the solved model count as solved. Centers have
fourfold rotational symmetry and do not need separate orientation moves.

Run the model and solve checks from the repository root:

```sh
node --test cube-lab/super-x-cube/solver.test.mjs
```

For desktop and mobile Chromium controls and imported-state playback,
serve the repository over HTTP, install Playwright and Chromium, then run:

```sh
BASE_URL=http://127.0.0.1:8571 node cube-lab/super-x-cube/browser-smoke.cjs
```

Set `CHROMIUM_PATH` to use an existing Chromium binary.
