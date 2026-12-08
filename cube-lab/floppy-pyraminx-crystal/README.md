# Floppy Pyraminx Crystal

The flat pentagonal prism variant by Zijian Wang in pCubes. Five diametric cuts produce ten solid wedges, split into two distinct fixed-slot orbits. Each of the ten half-layer moves rotates 180° around its horizontal axis, reversing five wedges and flipping their exposed top and bottom. This is not a scale or shape display option for Pyraminx Crystal.

The state records an exact signed slot for each wedge. Every move was verified by comparing its signed-slot action to the physical rotation of every vertex in every compatible location/orientation. A stabilizer chain covers all 3,686,400 tagged positions; no scramble history or depth limit is needed. Every solver plan is applied to the current state and verified.

From the repository root, run `node cube-lab/floppy-pyraminx-crystal/test.mjs`. It verifies 32 imported 200-turn states. The browser smoke uses Chromium and a local static server for direct dragging, scrambles, and worker solution playback on desktop and iPhone-width screens.
