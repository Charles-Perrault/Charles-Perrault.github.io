# Mixup Triangular Prism

Adrián Cures's archived entry `Other forms/Prism/Hexagonal Prism/Mixed/Mixup Triangular Prism.xml` has a hexagonal exterior despite its name. The solver has three layers with 60° turns and three fixed horizontal 180° cut axes. The two outer cross-sections have complementary grids. One outer 60° setup aligns the cuts; a side turn is blocked if its cut passes through a solid piece. This is a separate mechanism from the Trimixup Prism.

The 33-piece mesh (7/19/7 across the three layers) is built using integer half-plane intersections. The simulator stores a rotation/reflection in the 12-element dihedral group for each real rigid piece, not loose stickers or move history. Geometry tests check integer cut signs, not tolerances.

The shape graph has four signatures, using the orbit of each piece’s cut-classification profile over all 12 poses. A path to the home signature restores the cut grid; closed graph walks generate the fixed-shape move group. A stabilizer chain then restores all labeled poses. Every move is checked and replayed to exact home. Shallow cases have a short search prepass. The main solver prioritizes legal completeness instead of optimality: the tested deep mixes produced hundreds to thousands of turns.

Use **Manual moves → Show state** or **Import state** for the JSON array of rigid poses; imports are checked for reachability before replacing the puzzle. The input does not include a move history.

```sh
node --test cube-lab/mixup-triangular-prism/model.test.mjs
node cube-lab/mixup-triangular-prism/benchmark.mjs
# With the repo root served on port 8540:
node cube-lab/mixup-triangular-prism/browser-smoke.cjs
```

The benchmark uses twelve independently seeded 30–250-move mixes with 16–83 horizontal flips. All twelve returned exact legal replays; the one cold run was 99 ms and the warm runs took 3–11 ms on the cloud computer. These are planning durations, not animated playback durations.
