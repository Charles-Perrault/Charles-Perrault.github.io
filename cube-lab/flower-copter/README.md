# Flower Copter

Implements the active pCubes **Flower Copter** entry (mixed edge/vertex),
not Flower Copter Plus, the Junior spherical mechanism, Curvy Copter,
or the QiYi Four-Leaf Clover. The archive specifies a faceted, pillowed
cube, twelve edge caps, eight vertex caps, 24 removed flanking sectors,
and six transverse center crops. All 125 retained rigid solids participate
in cut tests, including 33 unstickered internal solids.

Regular edge moves are 180° and regular vertex moves are 120°. The archive's
edge jumble is arccos(1/3), about 70.53° (the complementary step is 109.47°);
vertex caps have 60° detents. A jumble can change both the visible geometry
and which other cuts are legal. Use **Manual moves → Turn size** to select
ordinary or jumbled drags. Drag the background or right-drag to orbit.
The import/export field stores nothing but the labeled rigid-piece poses.

## State-only solver

- A canonical rotation is an integer matrix over powers of three. No two
  different rotations share a search key. Source planes are rational;
  three-plane reconstruction and exact signs resolve borderline cuts.
- For ordinary states, six slot orbits use complete conjugation tables
  for 3-cycles, with parity correction. Short legal relators span the
  independent orientation kernels: rank 11 in mod 2 for edge flips,
  rank 15 in mod 3 for outer and inner corner twists. Verified generator
  invariants supply matching upper bounds. All 125 labels and poses are
  then checked by legal replay.
- For jumbled states, a ranked frontier tests exact rigid turns and can
  join the near-home table or hand off at the first verified ordinary
  state. An unlabeled solid-support meet table can bridge the last two
  moves into regular geometry: every hit is replayed on the original
  labeled state, so a hash match alone cannot authorize a move. There is an exhaustive iterative-deepening fallback and no
  configured in-page timeout; use **Stop** on unusually hard imports.
  This is not a guarantee of practical worst-case solve time.

All eight seeded 20–32-turn mixed stress cases replayed, as did four
additional cases starting with 85 ordinary turns before 20–32 mixed
turns. Some plans are short; constructive cleanup can need thousands
of turns. Three ordinary 120-turn imports also replayed. Import checks rotation format,
not reachability of arbitrary edited poses.

## Verification

- `node --test cube-lab/flower-copter/model.test.mjs`
- `node cube-lab/flower-copter/benchmark.mjs` (or add a seed to restrict it).
- `node cube-lab/flower-copter/benchmark.mjs --ordinary-first` adds a
  deep regular scramble before applying the mixed test sequence.
- With the repo served at localhost:8752 and Playwright installed:
  `CHROMIUM=/path/to/chromium node cube-lab/flower-copter/browser-smoke.cjs`.
