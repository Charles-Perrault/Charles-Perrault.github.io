# Siamese 2×2×2 Fully Functional

Mike Armbrust's puzzle, reconstructed from the pCubes definition
`Puzzles/Cubic/Multi-core/Siamese 2x2x2 Fully Functional.xml`. Two 2×2 cubes
overlap along one vertical corner column. The local outer faces turn by 90°;
the upper and lower layers of the whole assembly turn by 180°. Each of those
shared half-turns transfers three real corners of each chamber to the other
chamber, not merely an orientation marker or a whole-puzzle camera rotation.
The central left/right walls are unpainted and the top and bottom caps are
each monochrome.

The four local planes are at x/y = ±1 in archive units D; the local pieces
move wholly on the outside of the plane while every stationary piece is
on the other side. The shared turns obey the same separation argument at
z=0. Our tests verify actual cubelet volumes and sticker normals, not just
plausible resulting permutations.

The export stores 36 labeled facets for 12 active corners. The live solved
display treats indistinguishable same-color corners as visually interchangeable.
The constructive solver uses the stronger exact labeled objective: an exact
Schreier–Sims closure yields all 12! × 3¹¹ = 84,853,696,435,200 reachable labeled states.
The simple product of two separate anchored pocket cubes is not the same
group. This state-only solver can never time out and has a 374-turn constructive
upper bound; every returned word is replayed before use.

Run `node --test cube-lab/siamese-2x2-fully-functional/replay.test.mjs` from the
repository root. A 4,000-turn fixture with 1,348 shared sweeps solves in 128
verified turns with no history. For real Chromium drags and animated replay,
serve the repository root and run `CHROMIUM=/path/to/chromium node cube-lab/siamese-2x2-fully-functional/browser-smoke.cjs http://127.0.0.1:8529`.
