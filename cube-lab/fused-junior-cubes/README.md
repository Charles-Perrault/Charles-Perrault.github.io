# Fused Junior Cubes

Based on Steve Marshall's design and the official pCubes entry
`Puzzles/Cubic/Multi-core/Fused Junior Cubes.xml`. The original has a physically
smaller 3×3 coupled to a larger 2×2 by a fixed black joint. Their exterior cube
widths are in a 3:4 ratio. The joint replaces the near corner of the larger 2×2
and the near 2×2×2 octant of the 3×3. The only turns are three outer faces on
each chamber, in quarter-turn increments. Drag on either far face to turn it.

A cut leaves the other chamber and the whole joint on its stationary side.
Rotation preserves the coordinate perpendicular to the cut at every angle,
so these six cuts commute across chambers without interpenetration. The
fixed-octant 3×3 sticker action is isomorphic to one component of Cube Lab's
Fused 3×3×3, verified generator by generator under a sticker-index adapter.
The 2×2 action is the anchored pocket cube. They share a complete state-only
solver with a replayed upper bound of 716 turns under the face turn metric
(including half-turns as one). It never uses the user's turn history.

The two factors have 170,659,735,142,400 and 3,674,160 labeled states,
respectively. The product, 627,031,172,470,800,384,000, is neither the equal
two-3×3 product nor the Fused Cubes 2 group with movable 3×3 middle slices.
This is a different move graph, not a resize or repaint of those entries.

Run `node --test cube-lab/fused-junior-cubes/replay.test.mjs` from the repository
root. The test independently closes both permutation groups, proves all
physical cuts, and checks legal replay of fresh imported states including
a 4,000-turn state solved in 226 turns. While serving the repository root,
run `CHROMIUM=/path/to/chromium node cube-lab/fused-junior-cubes/browser-smoke.cjs http://127.0.0.1:8529`
to test direct drag, history-free import and animated/instant solve in Chromium.
