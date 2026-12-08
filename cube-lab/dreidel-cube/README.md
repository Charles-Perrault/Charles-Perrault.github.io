# Dreidel Cube

This is a state-based simulator for Guan Yang’s 3×3×3 Dreidel Cube. It has six 90° outer face moves and eight 60° corner-cap moves. Drag a colored sticker in the turn direction; right-drag or drag empty space to orbit. The manual buttons name the rotating face or corner.

The simulator uses flat cuts rather than reproducing the curved seams and internal mechanisms of the physical puzzle. It constructs the two alternating corner-cap partitions separately. The result is 58 visible pieces: six face centers, 36 two-color edge pieces, and 16 three-color corner pieces. A 60° cap turn makes the model non-box-shaped. At the aligned 60° and 90° stops the solver checks that no reachable individual piece pose straddles a turn plane, so it can use the entire signed move set. Arbitrary angles are preview frames, not playable mechanical detents.

## Solver

- Input: the current 58 piece-pose matrices, optionally imported as JSON, never scramble history. Unmarked center spins are irrelevant to the solved color state.
- The solver computes each representative piece's pose orbit under the real geometry, associates each other piece to its home in that orbit, and builds the 144-point action of the 28 signed turns. It explicitly rejects any generated pose that blocks a modeled cut.
- A small state-only lookup handles nearby states. Otherwise the existing Cube Lab Schreier–Sims implementation builds a stabilizer chain. Sifting the input through the chain returns a word in the original legal turns. This is a constructive fallback for every reachable state, not capped whole-state search.
- Each result is simplified along the same turn axis, legally replayed, and checked against solved before it reaches the UI. The plan is not optimized for move count. Deep scrambles can give thousands of moves, and the first group build in a worker takes several seconds. **Solve** animates the entire sequence; **Solve instantly** applies it without animation. Both show the move list. Stop cancels planning or playback.

References: [Spencer Parkin’s physical Dreidel Cube solve](https://spencerparkin.github.io/twisty-puzzle-solutions/puzzle_dreidel_cube.html); [Dreidel Cube construction patent](https://patents.google.com/patent/ES2935559B2/en); the pCubes catalog's Dreidel 3x3x3 detents. No external puzzle code or assets are included.

## Reproduce

From the repository root:

```sh
node --test cube-lab/dreidel-cube/{model,solver}.test.mjs
python3 -m http.server 8518
# In a separate shell, with Playwright installed:
node cube-lab/dreidel-cube/browser-smoke.cjs http://127.0.0.1:8518
```

The browser smoke test exercises three viewport widths, real click/drag/orbit gestures, import/export with an empty turn tape, full animated solve for a single move, and an instant solve from a 30-turn scramble.
