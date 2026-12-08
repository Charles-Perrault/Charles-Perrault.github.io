# Trimixup Prism

El Cubitero's pCubes entry `Other forms/Prism/Triangular Prism/Face Turning/Trimixup Prism.xml` is a triangular shape-mod with independent 60° axial layers and three horizontal 180° cut axes. This is not the hexagonal Mixup Triangular Prism. Here both outer layers share the three base cuts, only the middle is additionally split during the 60° setup, and the archive removes the parts with no external stickers. An outer-layer 60° turn visibly changes the silhouette, and blocks all horizontal cuts until the cuts are realigned.

The 26 rigid pieces (7/12/7 across the three layers) are reconstructed with integer planar clipping. Pose keys are exact elements of the 12-element dihedral rotation group. The solver first restores the cut signature on a four-node graph, then restores the labeled poses with a stabilizer chain assembled from the legal loops in that graph. State-only solutions are replayed move by move to exact solved. Deeper solutions are constructive, not shortest.

**Manual moves → Show state** exports the JSON pose array. **Import state** checks that the state is reachable before applying it. No history is part of the format.

```sh
node --test cube-lab/trimixup-prism/model.test.mjs
node cube-lab/trimixup-prism/benchmark.mjs
# With the repo root served on port 8541:
node cube-lab/trimixup-prism/browser-smoke.cjs
```

Twelve independently seeded 30–250-turn mixes (15–83 horizontal flips each) verified exact replay. In the reference run, cold planning took 75 ms, warm planning took 1–15 ms, and solutions ranged from 343–1,017 moves. These are planning times, not playback times.
