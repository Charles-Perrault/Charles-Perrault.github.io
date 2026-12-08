# Pentultimate Master Fused

This is the archived **Pentultimate Master Fused**, not a free twelve-axis
Master Pentultimate. A 0.08-circumradius plane passes below each active
face. Only the three adjacent 72° face cuts specified in pCubes are
available. The common region behind the three cuts stays rigid. We use
that region as the reference frame, equivalent to carrying the axes with
archival layer zero. Only the portions outside that fused body have all
twelve fine splitting planes. Art is generated from the dodecahedron
geometry; no pCubes assets are required.

There are 192 labelled surface patches: 57 are fused into the invariant
region, and 135 lie on 16 moving corners, 18 moving edges, 42 moving
wings, and nine moving centers. Within each family permutations are even.
Corners have a conserved total twist and edges have even flip parity.

The state-only solver places corners, then edges, then wings, then centers.
It constructs all oriented three-cycles of the corners, edges and centers
by conjugation of validated fixed words. A 54-turn macro swaps two wing
pairs while preserving settled corners and edges; all conjugates are
available, including the pairings used to eliminate long permutation
cycles. The turn list is simplified with exact order-five cancellations,
then replayed against the original labeled stickers. No scramble history
or search timeout is used. Full solutions typically run to several
thousand 72° turns rather than aiming for optimal move count.

Use **Manual moves → Export state / Import state** to exchange positions
without history.

```sh
node --test cube-lab/pentultimate-master-fused/solver.test.mjs
node cube-lab/pentultimate-master-fused/verify-order.mjs # optional; factorization check ~1 minute
python -m http.server 8527
# In another shell with Playwright installed:
node cube-lab/pentultimate-master-fused/browser-smoke.cjs
```
