# Hexashift

The planar hexagonal prism from Grégoire Pfennig’s pCubes entry, not the pillowed presentation. It has four regular tetrahedral axes and two 60° end layers per axis. The reference prism is cut in the alternate 60° position of the two vertical layers, returned to home, and stripped of bodies without stickers. The resulting 42 convex bodies define actual half-space legality, not a guessed puzzle silhouette.

Only the two vertical layers are turnable at home. Rotate both by 60° to make all eight layers available. With the cuts aligned, every 120° turn preserves the tetrahedral cut frame and can genuinely change the solid shape. An odd 60° move parks a layer and blocks turns about the other axes. There can be one or two parked ends, always sharing a single axis.

The solver proves this rule by checking 72 universal blocking witnesses. Each witness is a slot that straddles a prohibited plane for every possible occupying member and allowed orientation. Thus up to two same-axis 60° corrections return any reachable state to the all-cuts-aligned subgroup. Four pure three-piece move sequences, complete oriented triple tables, and paired twists then construct the solution from its state, without timeout or scramble-history input. The solver replays exact physical moves including the parked finishing turns. The plans are constructive, not optimal; some long random states need about 1,500 moves.

From repo root, run `node cube-lab/hexashift/test.mjs` (18 imported 200-turn replays, lock proof, and orbit checks). The browser smoke additionally verifies direct dragging, an actual unlock and tilted re-lock, worker solve/playback, and desktop/mobile WebGL rendering.
