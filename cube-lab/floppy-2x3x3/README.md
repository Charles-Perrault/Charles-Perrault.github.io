# Floppy Vacancy

This one catalog family covers Oskar van Deventer's three pCubes entries under `Cubic/3x3x3 variants/`:

- **Floppy 2×3×3** removes the Z− slab (18 remaining cubies).
- **Floppy 2×2×3** removes the X− and Z− slabs (12 cubies).
- **Floppy 2×2×2** removes the X−, Y−, and Z− slabs (8 cubies).

The cut directions and turn rules are identical. Any occupied slice of the original 3×3×3 lattice can turn by a multiple of 90°; the missing lattice cells travel with the pieces instead of resizing the puzzle. This is not an ordinary solid cuboid or the outside-row-only 1×3×3 Floppy Cube. All six faces of each rigid piece are colored, matching the starting grid's exposed cut colors.

The history-free solver uses 24 integer rotation frames and a stabilizer chain over 96 oriented corner, edge, center, and core positions. The requested base includes only the occupied cubies; identities and poses for the missing cubies are never assigned. Empty-slice commands are omitted from physical replay. All real cubies, including the center/core frames, are verified exactly solved. Short cases use a two-sided search prepass.

The layout chooser selects a mode at `/floppy-2x3x3/?mode=2x3x3`, `?mode=2x2x3`, or `?mode=2x2x2`. **Manual moves → Show state / Import state** uses the corresponding array of exact pose IDs, not a scramble history.

```sh
node --test cube-lab/floppy-2x3x3/{model,variants}.test.mjs
# Serve the repository root on port 8546:
node cube-lab/floppy-2x3x3/browser-smoke.cjs
```
