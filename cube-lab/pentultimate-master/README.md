# Pentultimate Master

This is the unrestricted **Pentultimate Master** from
`Puzzles/Other forms/Platonic solids/Dodecahedron/Face Turning/Pentultimate/Pentultimate Master.xml`
in the official pCubes archive. Its six parallel pairs of face-normal planes
stand at ±0.06 for circumradius 0.7. That leaves **18 independently turnable
72° layers**: 12 outer caps plus six middle slices. The base Pentultimate
has only one plane through the origin per axis; Master Fused has only three
outer rotors and an immobile body. Neither is equivalent to this archive model.

Generated geometry exposes 20 corners, 30 two-sticker edges, 60 one-sticker
wings and 12 movable centers. Each permutation is even. Accepted imported
states additionally require coherent rigid sticker grouping, zero total
corner twist, and even total edge flip. The history-free solver places
corners, edges, wings and centers in that order. Verified short commutators
and a center relation give three-cycle seeds that protect previously
settled families; conjugations span all oriented triples in each family.
Actual solution words are compacted modulo five and replayed against
the imported labeled state. The move listing and animation use only
the exact 72° turns from that validated replay.

In 48 fresh 120–500-turn layered and mixed history-free imports, the solver
returned 1,734–2,219 moves and replayed every case to solved. Tablet, phone
and desktop can all turn by dragging a sticker; the move panel also exposes
all six middle layers directly.

From the repo root:

```sh
node --test cube-lab/pentultimate-master/solver.test.mjs
python -m http.server 8527
# Run in a second shell:
CHROMIUM=/path/to/chromium node cube-lab/pentultimate-master/browser-smoke.cjs
```
