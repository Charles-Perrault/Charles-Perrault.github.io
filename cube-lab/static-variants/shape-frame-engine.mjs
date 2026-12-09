// Batch-2 wrapper around the unmodified batch-1 static engine.
// Only change: "solved" also accepts a whole-body reorientation by any element
// of the puzzle's own turn group (needed when that group is not a subgroup of
// the axis-aligned cube rotations, e.g. Mental Flop Junior's 45deg-rotated
// octahedral frame). Geometry, legality and turning are inherited unchanged.
import { StaticAxisPuzzle, cubeRotations } from './static-engine.mjs';

export * from './static-engine.mjs';

export class Batch2Puzzle extends StaticAxisPuzzle {
  orientationSignatures() {
    const set = new Set();
    for (const m of [...cubeRotations(), ...this.group]) set.add(this.signature(m));
    return set;
  }
}
