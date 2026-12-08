# Dogic Ultimate

Ben Streeter's [Dogic Ultimate](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=4864)
combines the Dogic's vertex action with the deeper Icosamate action.
The exact pCubes cuts lie at the median plane and circumradius divided
by √5 on every icosahedral vertex axis. An outer vertex cap and the
adjacent middle belt turn independently by 72°. Their compound turn
is a hemisphere. The opposite median half is the corresponding
hemisphere at the opposite vertex, not a separate extra rule.

The six-axis-pair geometry is generated from the icosahedron. The
paint is the archived twelve-vertex scheme: a vertex's color extends
over its five incident kites. The additional vertex trim is cut into
actual neutral grip facets alongside the painted areas. These neutral
patches look identical and carry no labels in state files. Each of the
sixty independently moving colored sectors and each of the twenty
three-color deep pieces is tracked in the exact painted state.

## Solver

The sixty sectors have even permutation. The twenty three-color
pieces have even permutation and conserved orientation sum. The
planner verifies an isolated ten-turn 3-cycle in each family, then
constructs all oriented triples by conjugation. Two cycles differing
in one frame transfer a twist without moving the deep pieces.
The replay checks all 120 painted labels from the original JSON
position. It needs no scramble history or timeout.

Use **Manual moves → Export state / Import state** to transfer a position.

```sh
node --test cube-lab/dogic-ultimate/solver.test.mjs
node cube-lab/dogic-ultimate/verify-order.mjs
python -m http.server 8527
# In another shell with Playwright installed:
node cube-lab/dogic-ultimate/browser-smoke.cjs
```
