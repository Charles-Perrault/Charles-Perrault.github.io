# Pentultimate Bandaged (Pentultimate Fused)

Archived original by Jason Gavril:
`Puzzles/Other forms/Platonic solids/Dodecahedron/Face Turning/Pentultimate/Pentultimate Bandaged.xml`.
Three chosen face-normal axes (archival 11, 8 and 9) cut through the
dodecahedron origin. The common negative side is a single rigid body. It
carries the axes, so it is taken as the reference frame. The archive then
uses the other three diametral planes (6, 7 and 10) to split only the pieces
outside that body. All three accessible sides turn ±72°. The opposite sides
belong to the fixed carrier and are not extra turns.

There are 72 labeled patches: 15 fixed on one body, 48 on 16 moving corners,
and nine on moving center pieces. The unbandaged base Pentultimate has
twelve independent hemispheres instead. Three-rotor Pentultimate Master
Fused has nonzero cut depth, 42 extra wings and 18 flippable edges and a
57-patch reference body. It moves 10 corners, five centers, 25 wings and
10 edges per turn; this model moves only 10 corners and five centers.
The independent Schreier check gives exactly
`(16!/2)(9!/2)3^15 = 27235882765234803179520000` reachable labeled states,
not Master Fused’s substantially larger group.

The solver reads just imported sticker labels; it checks all rigid pieces,
two even permutations, invariant reference body, and zero total corner
twist. Verified oriented conjugation tables construct the full alternating
corner and center group and restore independent total-zero corner twists.
The entire word is compacted modulo order five and replayed to an exact
solve before animation. Tests verified 48 layered and mixed states of
depth 120–500, returning 439–770 moves.

From the repository root:

```sh
node --test cube-lab/pentultimate-bandaged/solver.test.mjs
node cube-lab/pentultimate-bandaged/verify-order.mjs
python -m http.server 8527
# Run in a second shell:
CHROMIUM=/path/to/chromium node cube-lab/pentultimate-bandaged/browser-smoke.cjs
```
