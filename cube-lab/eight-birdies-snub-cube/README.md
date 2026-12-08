# 8 Birdies Bandaged Snub Cube

This is Francisco Bedmar Alvarez’s standard bandaged version, from the
pCubes `8 Birdies Bandaged Snub Cube.xml` definition in
`Other forms/Archimedean Solids/Snub Cube`. It is not the alternate
coloring (AC) or either unbandaged version. The definition points to
[TwistyPuzzles Museum item 11246](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=11246).

The model generates the chiral snub-cube hull, clips 24 vertex cut
planes, and reconstructs the four colored layers and recessed triangles.
The moving assembly has 24 outer rotors, 12 shared bands and 24 recessed
caps, plus a stationary common core. Each rotor has nine stops:
neutral and ±97.6987°, ±55.5843°, ±111.1686°, ±166.7530°. A neighboring
band blocks a turn if a rigid piece straddles its plane. Drag a piece
toward a free rotation, or choose a vertex and absolute stop explicitly.
These are generated geometry and palettes, not copied pCubes meshes.

## State-only solve

The bandaging gives a simpler solver than the unbandaged puzzle:

- A piece is geometrically at home or carried by one of its home shafts,
  at that shaft’s absolute stop. A potential inter-shaft transfer is
  blocked by a private piece that rotates with the band.
- A shared band cannot be home while either of its two shafts is active.
  The tests exhaust each reduced pair graph using only its shared band
  and private pieces; ignoring additional blockers is conservative.
- A legal reset therefore restores captured pieces to their home poses,
  introduces no new geometric blocking, and never changes another
  shaft’s stop. In any reachable position a last-active shaft is free to
  reset: subsequent moves on shafts that end inactive only remove their
  potential geometric blockers. Repeating this resets every active shaft.

Imported files contain one integer pose ID per piece and no move history.
The worker verifies the legal replay. It uses one turn per nonneutral
shaft (at most 24), which is also the move-count lower bound under the
metric “one shaft to one stop is one turn.” No wall-clock timeout or
scramble-specific fallback is used.

```sh
node --test cube-lab/eight-birdies-snub-cube/model.test.mjs
python -m http.server 8571
# In a second terminal with Playwright and Chromium installed:
BASE_URL=http://127.0.0.1:8571 node cube-lab/eight-birdies-snub-cube/browser-smoke.cjs
```
