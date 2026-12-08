# Triple Fused Domino

A faithful detent model of Aleh Hladzilin’s normal pCubes Triple Fused Domino, not the additional-slice Master. Three 3×3×2 arms meet at a two-plate colored hub. The shell is constructed from thirty unit voxels and the archive’s six plane clips of the triangular hub; no archive mesh is embedded.

There are six off-axis arm cuts, each a **180°** move. The central cut permits a **120°** turn of either sheet, carrying that hub plate and fifteen real pieces around all three arms. These moves do not commute with the arm turns; this is not an independent chamber product. Each cut keeps the rotating body on its chosen side throughout the move, and the exact detents return every piece to a valid slot. Both physical directions of hub turns are available.

Drag a visible tile to turn its arm or a hub plate to rotate its complete sheet. Right-drag or drag empty space to orbit. The manual controls expose all six arm moves and both sheets. Import/export uses the 30 piece slots and six hub sector IDs without a scramble tape. **Solve** animates the full verified word; **Solve instantly** applies it without animation. Phones keep the move list collapsed by default so the puzzle stays visible.

## Complete state-only solver

Coordinates force all piece orientations: the two corner orbits each contain nine pieces, and the two edge orbits each contain six pieces. No hidden piece twist is required. A hub turn shifts a whole plate and transfers pieces between arms without swapping permutation parity. An arm turn flips both corner-orbit parities and the parity of one edge orbit.

The solver aligns the two hub plates, compensates the coupled parities with at most two arm turns, then uses four independently verified pure 3-cycle seeds. Their conjugates cover **168 + 168 + 40 + 40** oriented triples in the four orbits. At least one misplaced piece is restored at each insertion without moving any already restored piece. The result is replayed against the original imported sticker state before being returned.

The exact labeled state count is `3² × (9!)² × (6!)² / 4 = 153,593,761,628,160,000`, independently verified by a generated stabilizer chain. The constructive upper bound is **404** face/sheet turns. A small nearby-state fast path can shorten simple positions but does not limit the general solver.

Source: `Puzzles/Cubic/Multi-core/Triple Fused Domino.xml`, official pCubes archive; design credited to Aleh Hladzilin, pCubes programming to xchemist. The archive’s Master variant has additional cuts and is not represented by this entry.

## Reproduce

```sh
node --test cube-lab/triple-fused-domino/replay.test.mjs
python3 -m http.server 8529
# In another shell, with Playwright installed:
node cube-lab/triple-fused-domino/browser-smoke.cjs http://127.0.0.1:8529
```
