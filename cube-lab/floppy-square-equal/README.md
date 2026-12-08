# Floppy Square-Equal

Matt Lozano's `Other forms/Prism/Tetragonal Prism/Floppy Square-Equal.xml` in pCubes cuts a thin square through the center at four angles (22.5°, 67.5°, 112.5°, 157.5°). Each 180° turn reverses and flips the four selected angular wedges. These are not the outside-row turns of the 3×3 Floppy Cube or the one-slice-plus-ring mechanism of Floppy Super Square-1.

The wedge geometries move rigidly and can change the square outline. Exact sector arithmetic checks which half captures each piece; floating-point coordinates are only used for rendering. Reverse BFS covers all 20,160 labeled states and returns optimal solutions up to nine turns. Tests replay every state exactly.

**Manual moves → Show state / Import state** uses an array of eight exact poses, without a move history.

```sh
node --test cube-lab/floppy-square-equal/model.test.mjs
# Serve the repository root on port 8545:
node cube-lab/floppy-square-equal/browser-smoke.cjs
```
