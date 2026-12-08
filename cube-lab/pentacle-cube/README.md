# Pentacle Cube

Drag a disc to rotate it one 18° detent. Drag a corner to turn its layer 90°;
the four adjacent discs must align their seams first. Right-drag (or drag
the empty background) to orbit. Manual moves include disc alignment helpers.
The JSON import/export interface records a complete digital state, not move
history. It is not a photo or sticker-entry interface for a physical cube.

The mechanical reference is the [Pentacle Cube museum entry](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=6508), the [Tribox listing and demonstration](https://store.tribox.com/products/detail.php?product_id=3888), and comparison against the Pentacle entry in [pCubes](https://twistypuzzles.com/forum/viewtopic.php?t=27054). Rendering and solver are independent implementations. Each disc uses five straight offset seams within its circle. The model tracks 11 visible regions per face: 1 fixed center, 5 single-seam pieces, and 5 double-seam pieces. Layer moves transfer the aligned neighboring caps as well as moving the hidden 3×3 core. The solved test requires face colors and original disc alignment.

## State-only solver

1. Normalize the disc phases and solve the embedded 3×3 with Cube Lab's existing CubeJS. Conjugate every layer turn with the exact neighboring-disc alignments so each macro starts and ends at neutral.
2. Two separate 30-position fragment orbits remain. Generate pure 3-cycles with commutators of disc turns and conjugated disc turns. Multi-source conjugation tables reach all 24,360 ordered triples in each orbit.
3. Choose an even labeled assignment of the same-color interchangeable pieces. Route one incorrectly positioned piece home per cycle, without disturbing pieces already home. Replay the entire simplified result from the imported state and reject any move sequence that fails the final solved test.

This is a constructive solver rather than bounded scramble reversal. Plans can be long: six seeded 18-turn scrambles gave 3,645–5,129 elementary detents/layer turns after simplification. Playback groups consecutive same-direction detents on one face; the progress bar and visible turn counter are in playback groups. Instant solve executes the same legal plan without animations; it does not replace the state directly.

## Verification

Run `node --test cube-lab/pentacle-cube/model.test.mjs` from the repository root.
To test the page, run `python -m http.server 8752` from the repository root and `CHROMIUM=/path/to/chromium node cube-lab/pentacle-cube/browser-smoke.cjs` (requires Playwright).
