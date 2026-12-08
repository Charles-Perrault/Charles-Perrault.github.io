# Dino Star Plus (four-color)

The pCubes **Dino Star Plus** entry, not the separately listed six-color variant. The LimCube/FangShi puzzle combines a 2×2 mechanism and shallow diagonal turns. Its eight curved octants share the same outline, so the outer shape is restored at each full turn detent, even though the pieces visibly separate during a turn.

- Each hemisphere quarter-turn moves four tips and twelve wings.
- Each diagonal 120° cap turn twists a single tip and cycles six wings.
- There are eight three-color tips and 24 one-color wings, for 48 individually modeled visible sticker sectors. Same-color sticker patterns count as solved, including a whole-cube reorientation.
- The outside mesh is generated from offset spherical sectors with the catalog cut depths. It is a procedural approximation of the rounded physical plastic, not the pCubes mesh.

Drag a colored surface to turn it in the indicated direction. Right-drag or drag the background to orbit, or use the individually labeled manual move buttons. The model accepts an exported state as a 48-number JSON array with no move history. **Solve** animates the full plan; **Solve instantly** applies it immediately. Both provide a move list.

## Constructive solver

1. Restore the eight tip positions via a 40,320-entry table for tip permutations alone.
2. Twist each misplaced tip with its diagonal cap, which leaves the other seven tips unchanged.
3. Now only an even permutation of the 24 wings remains. The legal commutator `[DLB, B DLF B′]` is a single wing 3-cycle and leaves every tip untouched. Conjugating it through the turn generators produces all **4,048** oriented wing triples. Restore at least one wrong wing per 3-cycle without disturbing any already-restored wing.
4. Simplify consecutive turns of the same axis, then replay and verify the solution from the input.

A hemisphere turn has the same parity on tips and wings, and cap turns act evenly on wing positions. Conversely the tip table, independent cap twists and all the pure wing 3-cycles cover every labeled state subject to that parity. This gives `8! × 3^8 × 24! / 2` labeled positions in a fixed frame. The constructive upper bound is **412 single detent turns**. A small shallow-state fast path is optional; the general solver does not search or time out over the full state space.

Reference: [FangShi LimCube Dino Star Plus dimensions and mechanism](https://store.tribox.com/products/detail.php?product_id=2896), [physical example](https://www.ziicube.com/image/cube/LimCube/222-Circle/FS-222-Circle-Series-04.jpg), and the pCubes `Dino Star Plus.xml` geometry and turn definitions.

## Reproduce

From the repository root:

```sh
node --test cube-lab/dino-star-plus/replay.test.mjs
python3 -m http.server 8520
# In a separate shell with Playwright installed:
node cube-lab/dino-star-plus/browser-smoke.cjs http://127.0.0.1:8520
```
