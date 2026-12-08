# Triple Fused 3×3×3 Master

This is the Master, not the plain `Puzzles/Cubic/Multi-core/Triple Fused 3x3x3 Master.xml` variant in pCubes. The three arms each have two outside **and two real middle** quarter-turn cuts. The triangular bridge provides Top, Ring and Bottom rotations of ±120°, each carrying one sheet among all three arms. The larger arms meet a more deeply trimmed central bridge.

The extra cuts are mechanically important: each middle turn cycles four centers; centers form one 18-center orbit instead of being locked to the hub’s Ring rotation. The 66 edge facets are also one orbit, so edge flips are real, unlike the two rigid-orientation edge-facet orbits on plain Triple Fused 3×3×3. An arm face or a middle strip responds to direct drag. Drag a hub section along its plane to rotate its full sheet.

## Geometry and legal action

The archive radius controls three 45°-offset cube chambers arranged 120° apart. Each arm retains its 3×3×3 volume except for the inward corner column and an unmarked internal cell with no permitted position changes. Planes at ±1/3 normalized arm half-width separate the active middle and outside cuts from the rigid inward material. Other arms can touch the infinite mathematical projection of a middle slab but cannot enter the finite sweep radius. The tests clip their exact footprints to the slab and check continuous separation, then independently verify sticker positions and normals at every generator detent.

## Complete state solver

Exports carry 138 labeled arm stickers plus three cyclic sector markers for each of the three hub plates. The arm orbits have 18 centers, 33 edges and 18 corners. Center, edge and corner permutation parities XOR to zero. Edge flips sum to zero modulo two, and corner twists sum to zero modulo three.

The solver restores the hub, corrects any remaining compatible parity using one outer and one middle quarter-turn as needed, and then places centers, edges and corners independently using constructive isolated insertions. It has catalogs of 1,632 center triples, 43,648 oriented edge triples, 14,688 oriented corner triples, 1,056 ordered edge flip pairs and 306 directed opposite corner twist pairs. Each entry is a legal word obtained by conjugating an independently verified seed action. Opposite edge flips are built by composing otherwise identical positional cycles with different orientation transport. Every result is replayed before playback; no scramble history or timeout is involved. It is not move-optimal, but the complete solver has a proven 2,817-move bound.

Run `node --test cube-lab/triple-fused-3x3-master/replay.test.mjs` to check physical constraints, independent permutation-group closure, and deep imported replay. The 4,000-turn test with 1,567 middle and 849 hub turns solves in 826 moves. Serve the repository root and run `CHROMIUM=/path/to/chromium node cube-lab/triple-fused-3x3-master/browser-smoke.cjs http://127.0.0.1:8529` for real Chromium desktop/mobile drag and animation tests.
