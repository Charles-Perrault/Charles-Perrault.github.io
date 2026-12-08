# Slice Kilominx

The [physical Slice Kilominx](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=1675)
has the twenty stickered corners of a Kilominx but **no independently
turnable face caps**. Each of six 72° central sleeves moves ten corners
in two rings; both five-corner outer caps are fixed. This matches the
official pCubes entry's middle-only axis rules and halfway cut between
the two positive corner latitudes. The grey pieces carry no colored
stickers and follow the sleeve during animation.

## State-only solver

Every move preserves the pairing between opposite corners. The
ten paired frames admit even pair permutations, an even number of
end swaps, and ten independent pair twists. The implementation
verifies a ten-turn paired 3-cycle and constructs every oriented
3-cycle by conjugation, then orders the paired frames. The difference
of two versions of the same 3-cycle transfers an orientation to
another pair. That puts all residual orientation in one pair, whose
end swap must be even and therefore already fixed. A commutator of
two orientation transfers rotates that last pair alone. The solver
checks every exact corner sticker by replay before displaying a solution.

The optional group-order check independently confirms the reachable
state count ( (10!/2) × 2⁹ × 3¹⁰ = 54,854,914,867,200 ).
No scramble history or timeout is used.

Use **Manual moves → Export state / Import state** to share a position
without any move history.

```sh
node --test cube-lab/slice-kilominx/solver.test.mjs
node cube-lab/slice-kilominx/verify-order.mjs
python -m http.server 8527
# In another shell with Playwright installed:
node cube-lab/slice-kilominx/browser-smoke.cjs
```
