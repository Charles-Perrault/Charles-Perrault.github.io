# Variable-order Mirror Cube

The model accepts exact integer orders at least 2 whose six-face sticker
count is an exactly representable JavaScript integer. There is no fixed puzzle
order such as 12. The browser still cannot allocate or draw unlimited state.

The UI checks WebGL's MAX_TEXTURE_SIZE for the six exact integer-texture faces;
estimates 80 bytes per surface sticker for active and replacement state,
texture data, worker copies and a reduction plan; and avoids starting
allocations over a conservative per-tab budget. That budget is 32 MiB per GiB
of the browser's coarse device-memory hint, between 24 and 256 MiB, with a
2 GiB hint when the API is absent. It is an estimate, not a guarantee of free
memory. It also checks WebGL draw-address range and reports failed allocations
or lost graphics contexts. A rejected resize keeps the currently loaded puzzle.

Actual play stores only six exact sticker arrays and derives every surface
box from its live sticker colors, which encode the thickness of each of its
outer sides. Symmetric internal cuts supply the remaining dimensions. WebGL
instancing draws those exact boxes without allocating cubie objects or
rebuilding/uploading a triangle mesh on each frame. Very dense surfaces draw
exact committed positions, skipping intermediate rotation poses to avoid
flooding the graphics queue. Solver paths over 1,500 moves automatically replay
in interruptible batches with UI progress. For very dense cubes, rapid
playback keeps the viewport still until the final or stopped state,
while the progress indicator updates. No solve relies on move history.

The state-only reduction solves the sticker projection and restores the
original frame. Representative large regression snapshots include orders
13, 20, 24, 32 and 100. Planning and move counts can still grow sharply with
size or scramble complexity; the verified examples are not a promise that
every order or state will fit every device.
