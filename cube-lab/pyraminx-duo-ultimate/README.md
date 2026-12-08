# Pyraminx Duo Ultimate family

The pCubes **Ultimate**, **II**, and **III** variants share a tetrahedron with four central 120° cuts. A positive half-space carries one tip, three unmarked edge fillers and three face centers. Detents preserve the cut planes and shell, and the six unmarked fillers have the same shape and no visible orientation target. The four tips and four centers have 48 fine paint sectors, which lets the renderer track each archived color goal without treating subdivisions as separate physical pieces.

| Variant | Observable goal | Reachable paint states | Maximum optimal turns |
| --- | --- | ---: | ---: |
| Ultimate | Tip colors and oriented face centers | 8,748 | 7 |
| Duo II | Oriented face centers; tips are monochrome | 324 | 4 |
| Duo III | Tip colors and oriented face centers in the alternate paint pattern | 8,748 | 7 |

The ordinary Pyraminx Duo is untouched. For example, `U L U L U L` returns the ordinary Duo's visible tip and center colors to solved, but does not restore Ultimate's oriented center markings. II and III are included as variant links, not additional mechanism counts. The Super sculpt is not represented here.

## Solver

Enumerate the finite visible paint state space backwards from the archived target with the eight actual detent permutations. Every first discovery records a shortest reverse step. This reaches the complete dynamic state space with no depth cap, handles indistinguishable same-color subdivisions naturally, and rejects impossible imported paint. Each returned word is legally applied to the imported state and checked against its selected variant's full color pattern. No scramble history is consulted.

Drag a visible piece in the direction of the turn, or right-drag or drag the background to orbit. The manual buttons label all four axes. Import/export accepts a 48-sector paint state and variant label. **Solve** plays every turn; **Solve instantly** applies the same verified plan at once.

Sources: official pCubes XML entries for Pyraminx Duo Ultimate, Pyraminx Duo II, and Pyraminx Duo III. The tetrahedron, geometric clips, and paint-sector mapping in this implementation are generated without importing the original meshes or code.

## Reproduce

```sh
node --test cube-lab/pyraminx-duo-ultimate/replay.test.mjs
python3 -m http.server 8522
# In a separate shell with Playwright installed:
node cube-lab/pyraminx-duo-ultimate/browser-smoke.cjs http://127.0.0.1:8522
```
