# Pentultimate Super

Archive reference: `Puzzles/Other forms/Platonic solids/Dodecahedron/Face Turning/Pentultimate/Pentultimate Super.xml`
and its `_Macro_For_Super.xml`. The base dodecahedron retains twelve 72°
hemisphere detents and its six diameter cutting planes. Twelve separate
low pentagonal frusta sit on the face-center carriers. Each upper face
has the carrier color and the five distinct sides carry neighboring
colors. No center phase may be discarded: a base-solved state with a
single twisted cap is legal and **not** solved.

The geometry is constructed from regular dodecahedral normals and the
archive's two cap-height cuts, not downloaded assets. The five side
markers are group labels on the same center carrier and rotate
as a rigid pentagonal body. A geometric check certifies that no
added piece crosses a neighboring active zero-depth split.

The native state stores the base's 72 stickers plus 60 panel labels.
Base corner and center placement uses the proven Pentultimate solver.
A separate exact orientation phase fixes all 12 cap rotations. A
24-move word and eleven 48-move commutator powers act trivially on
the base model and span all 12 coordinates over F5, as proved by a
runtime-verified elimination basis. Thus the base projection's kernel
has exactly 5^12 elements, and the full marked-state group is exactly
244,140,625 times larger than the base group. The planner never reads
scramble history. Every emitted turn is replayed against the original
augmented state and animation uses that exact sequence.

Node verification solved 48 layered/mixed imports of 120–500 legal turns,
returning 938–1,614 moves. Tests also solve a pure center-angle mismatch
and reject reflected marker assignments.

From the repo root:

```sh
node --test cube-lab/pentultimate-super/solver.test.mjs
python -m http.server 8527
# Run in a second shell:
CHROMIUM=/path/to/chromium node cube-lab/pentultimate-super/browser-smoke.cjs
```
