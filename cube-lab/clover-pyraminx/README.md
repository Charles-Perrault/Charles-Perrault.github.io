# Clover Pyraminx

This is the pillowed Reuleaux Leaf Tetrahedron mechanism: six outer quarter-turn layers, no independent tip or middle-slice moves, and four hidden corners. Its outline changes on quarter turns. The four-color shell is generated on the fly from four spherical patches, clipped along the three orthogonal axes. It does not load external geometry or textures.

The underlying state is the fixed-center 3×3 supercube model, including the center rolls that affect the physical shape. The history-free solver reuses Cube Lab's existing piece and center-orientation algorithms. It verifies the final result by replaying the plan with Clover Pyraminx's outer-turn-only move rules. Four invisible corners are still tagged internally; the solve restores those tags along with all visible pieces.

The [physical puzzle description](https://spencerparkin.github.io/twisty-puzzle-solutions/puzzle_reuleaux_leaf_tetrahedron.html) documents the 90° turns and hidden cubies; pCubes was the reference for cut placement and removed tips.

From the repository root: `node cube-lab/clover-pyraminx/test.mjs`.
