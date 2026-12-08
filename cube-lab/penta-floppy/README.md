# Penta Floppy

Katsuhiko Okamoto's pCubes entry `Other forms/Prism/Pentagonal Prism/Face Turning/Penta Floppy.xml` has five 180° edge flips and no other turns. Each cut moves the three exterior wedges on one side, leaving the middle piece stationary. The outline stays pentagonal.

The independent mesh is clipped using exact plane signs in Q(sqrt(5)). Each physical pose is an element of the ten-element pentagonal dihedral group. Reverse BFS from the labeled solved state visits exactly 30,720 states; the farthest shortest solution has 15 flips. There is no search cutoff or reverse-scramble fallback. Every reachable table entry was replayed to exact solved.

**Manual moves → Show state / Import state** works with an array of eleven exact pose IDs, without history. Imports are checked before the displayed puzzle changes.

```sh
node --test cube-lab/penta-floppy/model.test.mjs
# Serve repo root on 8543:
node cube-lab/penta-floppy/browser-smoke.cjs
```
