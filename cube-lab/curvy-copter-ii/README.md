# Curvy Copter II

Tom van der Zanden’s deeper-cut successor is a different mechanism from
the original Curvy Copter and from Curvy Copter Plus. The
[inventor’s description](https://www.tomvanderzanden.nl/puzzle.php?puz=Curvy+Copter+II)
notes 30 additional cells and hidden edge-rotor orientations.
This simulator follows the separate pCubes `Curvy Copter II.xml`
definition (museum 1678): the procedural pillowed hull is cut by twelve
edge planes, leaving 62 exterior pieces, twelve hidden edge rotors, and
one hidden central cell. The hidden geometry participates in legality;
its orientations are not treated as visible solved colors.

Twelve edges offer 180° turns and intermediate stops based on
`acos(1/3)`. A crossing rigid piece blocks a cut. Drag a piece in the
direction of a free turn, or select the exact rotor and detent.
Snapshots record rigid poses only, with no scramble log.

## Solver

The worker restores cube shape against a native 3,017-state lookup and
shape beam, then solves that normalized position with exact geometric
sticker permutations:

1. Replay the 200 generated shape loops. The 270 exterior polygon
   labels have redundant permutation orbits; retain a 102-point
   representation by explicitly verifying generator equivariance.
2. Two independent 24-position families have pure 3-cycles.
   Conjugating verified low-support words reaches all 4,048 oriented
   triples in each. Solve the remaining orbits and both parity bits
   with a reduced stabilizer chain, then apply the short 3-cycles.
3. Replay all returned turns against the original solid cut model and
   require a restored silhouette and correct stickers.

The fast shape and loop tables are not claimed to cover every reachable
case. If they miss, the solver can continue in a slower, cancellable
legal-graph fallback with no fixed timeout. Fast paths tested on deep
imports took hundreds, not tens of thousands, of primitive turns.
Neither path depends on a recorded scramble.

```sh
node --test cube-lab/curvy-copter-ii/model.test.mjs
python -m http.server 8571
# In a second terminal with Playwright and Chromium:
BASE_URL=http://127.0.0.1:8571 node cube-lab/curvy-copter-ii/browser-smoke.cjs
```

Reproduce the normalized 200 word seed set with `node
cube-lab/curvy-copter-ii/generate-macros.mjs`.
