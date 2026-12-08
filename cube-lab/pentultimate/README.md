# Pentultimate

This is Jason Smith’s base **Pentultimate**, as specified by the pCubes
archive at `Puzzles/Other forms/Platonic solids/Dodecahedron/Face Turning/Pentultimate/Pentultimate.xml`.
It is neither the shallow-face Megaminx nor the existing three-axis
Pentultimate Master Fused. Six diametral planes, each normal to a pair of
opposite pentagonal faces, divide the dodecahedron through its center.
Each side of each plane is a separate 72° hemisphere rotor. No fractional
or jumble detents are archived. Generated geometry gives 32 physical
pieces: 20 three-sticker corners and 12 moving face centers.

The solver reads just a labeled sticker permutation. It rejects a split
or reflected body, cross-family placement, odd relative permutation, or
nonzero total corner twist. A nested commutator gives a center 3-cycle in
the center projection; the first phase restores the centers, possibly
moving corners. A separate word makes an oriented corner 3-cycle while
fixing every center. Verified conjugation tables cover all 1,320 ordered
center triples, and all 184,680 oriented distinct-corner triples.
Two such oriented cycles restore any remaining opposite corner twists.
The solver simplifies adjacent equal-axis turns modulo five and validates
the complete plan against the original snapshot before playback.

Node tests replay 48 history-free imports 120–500 legal turns deep, with
layered and mixed prefixes. Result lengths were 412–814 actual 72° moves.
The ordinary page uses mouse or finger drags, lists the exact solution,
and accepts optional state-file imports from the manual moves section.

From the repo root:

```sh
node --test cube-lab/pentultimate/solver.test.mjs
python -m http.server 8527
# Run in a second shell:
CHROMIUM=/path/to/chromium node cube-lab/pentultimate/browser-smoke.cjs
```
