# Redi Cube Plus

Matches `Puzzles/Other cubes/Mixed/Face-Vertex/Redi/Redi Cube Plus.xml` in the official pCubes archive. This is the specific pillowed mixed-cut model, not the standard Redi Cube. Eight corner caps turn by 120°; six face caps turn by 90°. The central layers do not turn. The 68 visible pieces are generated from a pillowed solid and its exact cut planes. No pCubes source or assets are required.

All completed turns are signed-coordinate rotations. The legal 28 directed generators induce permutations on 96 labeled sticker positions. The solver sifts through a Schreier stabilizer chain, using verified low-support commutators and stabilizing smaller orientation orbits first. This solves independently of scramble length, without a search depth, time, or move-count limit. A small state-only lookup avoids building the full chain for near-solved states. Every answer is replayed and checked before animation. The constructive path is not optimized for few moves, so a full scramble can require hundreds of turns or more.

Exports contain pose IDs, never a move log. The visible solved check allows same-color pieces to exchange positions within a uniform face. For example, turning an otherwise solved face cap does not make the puzzle visually unsolved.

```sh
node --test cube-lab/redi-cube-plus/model.test.mjs
python -m http.server 8571
# In another terminal with Playwright and Chromium:
BASE_URL=http://127.0.0.1:8571 node cube-lab/redi-cube-plus/browser-smoke.cjs
```
