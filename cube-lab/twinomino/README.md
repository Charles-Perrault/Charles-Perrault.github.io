# Twinomino

Independently reconstructed from the pCubes
`Puzzles/Cubic/Multi-core/Twinomino.xml` definition by madartilect.
The enclosure is a 3×3×3 except for its missing front-right column.
Two of the four legal axes rotate square sections by 90° at their
centered pivots. The other two pivot one unit off center and turn
closer rectangular sections by 180°. The different pivots matter:
the latter turns carry pieces and stickers around the inside of the
notch, unlike a full cube's ordinary D or R face turn.

The four cuts are rigid and continuously separate moving and stationary
volumes. The fixed core column is rendered without exposed internal seams.
The exact sticker action includes the notch's orange and blue inner walls;
it does not infer sticker orientation solely from the piece center.

The constructive solver uses verified isolated cycles and paired twists.
The complete catalogs contain 168 edge triples, 2,160 oriented corner
triples, and 90 paired corner twists. The nine edges have constrained
orientation, while the ten corners have total twist zero. The two
permutation parities can be chosen independently. A separate closed
stabilizer verifies the full group of 10! × 9! × 3⁹ labeled states. The
history-free solver has a constructive 712-turn bound and verifies
the entire replay. A 4,000-turn fresh import, including 2,024 offset
turns, solved in 198 legal moves.

Run `node --test cube-lab/twinomino/replay.test.mjs` for the geometry,
exact group and deep replay tests. From a served checkout,
`CHROMIUM=/path/to/chromium node cube-lab/twinomino/browser-smoke.cjs`
tests the actual square and offset drags, orbit, history-free imports
and animated/instant playback at desktop and both mobile widths.
