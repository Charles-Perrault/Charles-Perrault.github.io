# Curvy Mosaic Cube

Runchuan Lan’s puzzle from the pCubes definition
`Puzzles/Other cubes/Vertex Turning/Curvy Mosaic Cube.xml`. The procedural
pillowed cube is split by four planes across each body diagonal. It has
44 visible cells and four legal 120° layers per diagonal: a tip and an
inner layer at each end, with the middle layer fixed. This is distinct
from the two-layer Vertex-turning Rex Cube and from edge-turning puzzles.

All completed turns are exact signed-coordinate rotations. Each
oriented slot is one point in a finite permutation representation.
Starting with points for the 44 home pieces, the model closes them under
the 16 layer generators, producing 456 oriented slot points. Knowing the
current point of every home piece determines the full labeled pose.
The solver uses a Schreier stabilizer chain on these points to restore
all 44 labeled home poses. For a state reached by these generators, the
corresponding permutation belongs to that chain by construction, so the
solver is constructive and does not search up to a turn limit. It does
not optimize for shortest solutions. Before sending an answer to the
page, it replays every turn and checks the exact solved pose. Imports
contain pose IDs only, and no scramble history is consulted.

```sh
node --test cube-lab/curvy-mosaic-cube/model.test.mjs
python -m http.server 8571
# In another terminal with Playwright and Chromium:
BASE_URL=http://127.0.0.1:8571 node cube-lab/curvy-mosaic-cube/browser-smoke.cjs
```
