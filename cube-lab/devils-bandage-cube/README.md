# Devil’s Bandage Cube

The CuberGirl’s exact pCubes bandage pattern, in the solved reference frame: **D–DR, U–UL, F–UF, B–DB, and R–FR**. These are all center-to-edge dominoes, unlike the corner-to-edge dominoes of Bandaged 3 or the core block of Fused Clock. The solved position permits only **B**. Other faces and some middle slices become legal as the bands move.

Drag a visible sticker along its selected layer; a blocked move leaves the cube unchanged. Right-drag or drag the background to orbit. Manual buttons cover all outer and middle layers and disable the blocked ones. The five solid bands are drawn without a sticker gap between the fused center and edge. Import/export uses 54 sticker IDs, including center orientation, and does not save or use the turn history.

## Complete state-only solver

1. Identify the six centers’ rigid orientation. In that fixed frame, exhaust the **384** legal bandage layouts. A middle turn is legal only when both parallel outer layers are legal; its normalized action is the opposite turn on both outer layers plus a whole-cube reorientation. In the fixed frame E and S are each legal at 64 layouts. Thus the fixed-center graph also covers the normalized effect of real middle turns.
2. Restore the bandage layout by reversing a word from its graph node. Every non-tree graph edge yields a legal return loop by closing it with the two BFS paths. There are **666** distinct nonidentity loop permutations; they all preserve even corner and even free-edge permutation parity.
3. Derive and verify a pure corner insertion and a pure edge insertion from these legal returns. Conjugate them through the return loops to cover **3,024** oriented corner triples and **560** oriented edge triples. Complete coverage lets the solver fix corners without disturbing edges, then fix edges without disturbing corners. Two final cycles handle a pair of in-place twists or flips without losing a previously placed temporary buffer.
4. Translate the result to the imported center frame. Replay every turn legally and verify all stickers and bands are solved relative to that frame.

The coupled cube reaches **2,730,555,762,278,400** normalized labeled states. The mathematically constructive upper bound is **1,527** face turns, counting a half turn as one. A shallow lookup can shorten nearby states but is not used as the complete solver.

Source: official pCubes `Devil's Bandage Cube.xml` entry and [The CuberGirl’s reference video](https://www.youtube.com/watch?v=OgUIExM_xZs). The geometry and solver use Cube Lab components; no original pCubes assets or code are included.

## Reproduce

```sh
node --test cube-lab/devils-bandage-cube/replay.test.mjs
python3 -m http.server 8523
# In another shell with Playwright installed:
node cube-lab/devils-bandage-cube/browser-smoke.cjs http://127.0.0.1:8523
```
