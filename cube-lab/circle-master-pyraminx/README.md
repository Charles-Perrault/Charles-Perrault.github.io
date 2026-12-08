# Circle Master Pyraminx

This is Evgeniy Grigoriev's Circle Master Pyraminx as modeled in pCubes under Tetrahedron → Vertex Turning → Crazy. It is not the plain Master Pyraminx or the Crazy Master Pyraminx with mixed locked and moving circles.

Four axes run from a vertex to the opposite face. Along each axis the tetrahedral shell is split in quarters (34 underlying solids). The circular insert lies just outside the opposing face: 120 raster-independent polygon edges approximate its outline, but move membership is determined by planes, not pixels. The archive's three tiny layer-3 artifact cuts without any layer-1 coordinate are omitted, yielding 13 patches for each of the four inserts. The center of each insert has an orientation mark, as in the archive, drawn independently.

On each axis, insert layer 0 must turn together with shell layer 2. Layer 1, layer 3 and layer 4 are independent. All turns are ±120°. Their boundaries are invariant under the 12 tetrahedral orientations, so the set of physical moves does not depend on the current paint or piece coordinates. The visible circles actually move relative to the tetrahedral grid; they are not textures glued to the shell.

## Solving

Every piece orientation is tracked against a fixed tetrahedral frame. A cut signature partitions the regular solids and disk patches into orbits. The 16 generators act on oriented addresses, and the exact stabilizer chain restores all 86 tagged starting addresses; it does not need to know the scramble or consult gesture history. A radius-two bidirectional pass makes near-solved positions quick. Before playback, the solver replays the returned moves with the same state legality rules. Far-scrambled positions may need thousands of turns, so playback has speed, pause and stop controls.

Run `node cube-lab/circle-master-pyraminx/test.mjs` from the repository root to verify all move orders, a circle-to-shell coupling witness, and 18 imported 180-move states with independent geometric replay. Start the repository on localhost and run `CUBE_LAB_TEST_URL=http://127.0.0.1:8554/cube-lab/ node cube-lab/circle-master-pyraminx/browser-smoke.cjs` for desktop mouse drag and mobile touch drag, WebGL and solver worker/playback checks.
