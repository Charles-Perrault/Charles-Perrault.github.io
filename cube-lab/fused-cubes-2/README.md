# Fused Cubes 2

The official pCubes asymmetric multicore puzzle: a **2×2 chamber A** and a **3×3 chamber B** sharing one fixed black unit cubelet. This is different from both the symmetric Fused 2×2×2 and the Fused 3×3×3 with its eight-cubelet joint.

The archive gives **nine quarter-turn layer axes**. A can turn its three far faces, while B can turn its three far faces **and all three middle slices**. The half-sides nearest the joint have zero turning angle. All source layer types are implemented, with either quarter-turn direction and half turns. Each moving slab stays strictly outside the opposite chamber’s cut plane, even mid-turn, so the chamber actions commute. Both rotate around their own pivot.

Drag a visible tile to turn a layer that contains it. Middle-slice drags on B move its center stickers as well as edges. Right-drag or drag the background to orbit. The state export contains two arrays of 24 and 54 sticker IDs, not the scramble. **Solve** plays the verified turns, while **Solve instantly** applies the same sequence immediately. On small screens the move list can be opened without overlaying normal playback by default.

## Complete state-only solution

1. Project A onto the regular anchored pocket cube and use Cube Lab’s complete fixed-corner table.
2. Restore B’s center arrangement. The middle slices generate exactly 24 rigid center frames; a small lookup returns the centers to the input’s archived goal.
3. Restore B’s seven free corners and twelve edges. Original quarter turns have matched corner/edge parity; middle turns have matched center/edge parity. After center alignment, one outer quarter turn can correct an odd corner and edge permutation together.
4. Conjugate independent corner and edge 3-cycles through the full legal move set. The complete catalogs cover **1,890 oriented corner triples** and **3,520 oriented edge triples**, including the extra edges unlocked by the middle slices. They restore remaining orientations as well as permutations.
5. Replay every move legally from the original combined snapshot and verify both chambers solved.

There are **3,674,160** reachable A states and **43,252,003,274,489,856,000** reachable B states in this fixed-joint frame. The constructive upper bound is **742** face/slice turns, counting a half turn as one. The solver does not cap the available puzzle state space or use an inverse scramble.

Source: `Puzzles/Cubic/Multi-core/Fused Cubes 2.xml` in the official pCubes archive, programmed by Boris. The volume mesh and state action are independently generated from its cuboid sizes, offsets and cut types.

## Verify

```sh
node --test cube-lab/fused-cubes-2/replay.test.mjs
python3 -m http.server 8528
# In a separate shell, with Playwright installed:
node cube-lab/fused-cubes-2/browser-smoke.cjs http://127.0.0.1:8528
```
