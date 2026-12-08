# Curvy Copter Times

Kevin Uhrik’s standalone `Curvy Copter Times.xml` in the official
pCubes archive, [museum item 7253](https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=7253).
This is not the separate “without overhang bandaging” definition. The
procedural hull uses (W=.50, A=.575, B=.05). Its independent
twelve edge and eight corner cut axes have distances (A/sqrt2) and
(2W/sqrt3), respectively, leaving 101 solid cells (92 stickered).

Each edge has its full 180° turn and all intermediate jumble detents
derived from `acos(1/3)`. Each corner independently turns 120° in
either direction. Geometry crossing a plane blocks the cut. Drag a
visible piece toward a free movement, or choose a named axis and
turn angle. The import format includes only current rigid piece poses.

The worker restores shape against its native 3,017-shape lookup and
beam, then uses 200 verified native loop words to act on 312 exterior
sticker regions. Generator-equivariant representations reduce those
to 120 points. It solves the remaining families and the coupled
parity bits with a stabilizer chain, followed by the two pure
24-position families using independently complete 4,048-entry
triple tables. Every accepted solution is checked with a legal,
full-state replay before being animated.

The fast tables are not claimed as a complete mathematical catalogue
of all reachable shapes. Their misses can fall through to slower,
cancellable legal-graph search with no fixed move-depth or time cutoff.
Nothing consults the preceding scramble.

```sh
node --test cube-lab/curvy-copter-times/model.test.mjs
node cube-lab/curvy-copter-times/generate-macros.mjs
python -m http.server 8571
# In a separate terminal with Playwright and Chromium:
BASE_URL=http://127.0.0.1:8571 node cube-lab/curvy-copter-times/browser-smoke.cjs
```
