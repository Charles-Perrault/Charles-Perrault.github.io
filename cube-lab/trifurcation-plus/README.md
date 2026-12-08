# Trifurcation Plus

Independent implementation of the pCubes **Trifurcation Plus** archive
entry, based on El_Cubitero's [spherical fragmentation variant](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=7649).
The archive’s 24 axes and signed ±62.799°/±148.600° turns are shared
with Trifurcation. The Plus is mechanically different: the two selective
fragmentation planes are carried through all 24 reference orientations.
They add 48 independently movable pieces to the 69 base solids. A
regression test gives a legal turn that separates two fragments still
glued together on the base puzzle.

The tessellated spherical render is visual only. Turn legality uses the
actual solid sphere and active planar halfspaces, not pixel samples or
mesh vertices. Extrema come from the sphere, one-plane circles,
two-plane sphere intersections, and three-plane vertices. Near-zero
constraints are resolved by exact algebraic signs. Piece rotations
reuse the base's lossless canonical Q(√2) matrices, so candidate keys
do not merge different poses.

Drag a sticker toward the nearest legal turn. The Manual moves panel
chooses the detent and lists available cuts. Import/export saves rotation
state without history. It validates pose format; it cannot certify the
reachability of arbitrary edited arrays.

The state-only worker uses admissible per-piece and denominator lower
bounds, ranked beam search, a near-home table, and a cancellable exact
fallback. The complete result is replayed through the exact solid model.
All eight imported 20–32-turn stress seeds passed (11–22 solution turns;
each scramble used 12–16 distinct cuts). No hard in-app depth or time
limit is configured, but the worst-case solving time can be high.

## Verification

From the repo root, run `node --test cube-lab/trifurcation-plus/model.test.mjs`.
Run `node cube-lab/trifurcation-plus/benchmark.mjs` for the deeper battery.
For browser tests, serve the repository (e.g., `python -m http.server 8752`)
and run `CHROMIUM=/path/to/chromium node cube-lab/trifurcation-plus/browser-smoke.cjs`
with Playwright installed.
