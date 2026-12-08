# Siamese 3×3×3 Fully Functional

Independently reconstructed from `Puzzles/Cubic/Multi-core/Siamese 3x3x3 Fully Functional.xml`
in the official pCubes archive. Two offset 3×3 chambers share one vertical
corner column. Each chamber has two outside and two real middle quarter-turn
cuts. Each of three shared horizontal sheets turns by 180°, exchanging
eight pieces per chamber. The center Ring is not a whole-puzzle rotation:
it leaves the top and bottom sheets untouched.

Every turn takes place in a solid planar slab. The other chamber can touch
the inward boundary of a local middle slab but cannot enter it. The pivot
rotation leaves the slab-normal coordinate constant throughout every move;
the tests check this against every solid surface and verify the painted
sticker normals after each turn. A monochrome joint cap can be dragged for
its layer, while the Ring is dragged from the exposed middle band.

The solver restores a history-free sticker export, with 12 centers,
22 edges and 12 corners. The Ring is an independent edge parity generator
besides the local outer and middle generators. Center, edge and corner
permutations may therefore have independently chosen parities. Edge flips
still sum to zero mod 2, and corner twists sum to zero mod 3.

The constructive implementation corrects parity, then uses verified pure
three-cycles and two-piece orientation fixes. Its five full catalogs have
440 center triples, 12,320 oriented edge triples, 3,960 oriented corner
triples, 462 edge flip pairs and 132 paired corner twists. This covers the
complete exact group of `12!² × 22! × 2^21 × 3^11` labeled states, independently
confirmed by a closed permutation stabilizer. The replay-verified solver is
bounded by 1,693 moves, does not need history, and never times out. A fresh
4,000-turn import with 390 Ring moves restored to solved in 445 moves.

Run `node --test cube-lab/siamese-3x3-fully-functional/replay.test.mjs` from
repository root for geometry and replay proofs. On a local server, run
`CHROMIUM=/path/to/chromium node cube-lab/siamese-3x3-fully-functional/browser-smoke.cjs http://127.0.0.1:8529`
to check actual desktop and mobile Top/Ring and outer/middle drags, orbit,
import/export and animated or instant solve.
