# Cross Cube Master

This implements Dane Christianson's archived `Cubic/Cross/3x3x3/Cross Cube Master.xml` and its cross-construction macro. The three beams are cut at their overlaps and the coincident central blocks are removed before the seven-layer cuts are applied. The result is six arms, each 3×3×2, with an empty core and 108 physical pieces. The source's painted outer arm surfaces and bare arm roots are distinct. It is not a solid 7×7 with decorative stickers.

The 21 slices turn in 90° increments on the archive's exact integer lattice. Each turn is an exact signed coordinate permutation; every piece stays in the same radial tier and coordinate orbit. Thus the cross outline and central vacancies stay fixed under completed turns. The renderer presents individual pieces and direct drag turns.

The history-free solver first restores the exact center poses and the four coupled permutation parities. Each remaining orbit has 24 pieces and is even. Two nested face/strip commutators give a pure three-cycle on each applicable radial tier and orbit. A finite table for all ordered triples transports the cycle (by legal conjugation) to the targeted positions until the orbit is solved. Every primitive move is replayed and all 108 labeled poses are verified. There is a short prepass for nearby states; deep paths are constructive, not shortest.

**Manual moves → Show state / Import state** uses a JSON array of 108 exact pose IDs. No move history or solid-cube filler is used. The twelve seeded 30–250-turn imported states in the benchmark all solved in 972–1,070 legal moves. Observed planning was 235 ms cold and 22–53 ms warm, excluding playback.

```sh
node --test cube-lab/cross-cube-master/model.test.mjs
node cube-lab/cross-cube-master/benchmark.mjs
# Serve repo root on port 8548:
node cube-lab/cross-cube-master/browser-smoke.cjs
```
