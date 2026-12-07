# 4-Leaf Clover Cube

This route models the QiYi/Yukang Wu edge-turning 4-Leaf Clover Cube. It is
neither Clover Plus, which adds 2×2 face turns, nor Leslie Le's Trifurcation
Cube, which has two overlapping cutters around each edge. The 4-Leaf
reference is the physical QiYi specimen photographed [by Rob Stegmann](https://www.robspuzzlepage.com/rearrangement.htm).
There are 24 externally visible leaves, 12 visible two-color rotors, and 8
recessed corners. The simulator exposes the standard half-turn and
shape-changing stops derived from the cube's edge axes; it does not provide
arbitrary manual angles. It solves the recessed corners as well as the visible
stickers.

## Cut geometry

Take the cube to be `[-1,1]^3`. A cutter is a unit sphere centered at a
cube edge midpoint `c`; for example, `c=(1,1,0)`. The deep cuts intersect
each outside face at its center and corners. On a face adjacent to the cutter,
the arc in face coordinates is `y = 1 − sqrt(1 − x²)`. Hidden corners occupy
the triple-overlap volumes but have no exposed planar face area.

The map `q=2p/(1+|p|²)` commutes with rotations around the puzzle center
and maps the cube onto the closed unit ball. It takes the inequality
`|p−c|² ≤ 1` to the half-space `q·c ≥ 1`. Consequently, all cuts at every
pose can be tested by linear optimization over a ball-clipped polyhedron.
The model enumerates feasible stationary points on the ball, on the
intersection of the ball and one or two active planes, and among
polyhedral vertices. There is a blocked turn if both strict signs occur
for one rigid piece or if it would move someone else's fixed-axis rotor.
The 3D artwork uses an arc tessellation, but the legality test does not.

The unit-ball clipping changes the actual shape graph. From solved,
after UF +acos(1/3), UB can turn on Clover but is blocked on Curvy Copter.
The original Curvy jumbling solver is therefore not a substitute.

## Solver

1. Find a legal path to cube shape in this puzzle's geometry. A home-side
   frontier and a directed beam speed up the result. If the beam does not
   meet, breadth-first traversal of complete geometric shape classes
   takes over. The home-side path is reflected/rotated into the current
   frame and independently replayed.
2. Orient the twelve rotors and perform constructive corner and leaf
   placement using the aligned Helicopter subgroup.
3. Replay each move under Clover's own cutter rules and verify the final
   colors. If the aligned subgroup cannot finish a reachable coloring,
   the solver can fall back to a complete search of the current full
   colored geometry. There is no arbitrary depth or clock cutoff; large
   exact searches can take substantially longer. The worker can be stopped.

The solver accepts a pose snapshot only. Undo scramble is a separate UI
control and does not supply inputs to the solver.

Run `node cube-lab/clover-cube/solver.test.mjs` for seeded-aligned and
jumbled replays, the cutter difference fixture, inverse transitions,
geometry tessellation and worker messages.
