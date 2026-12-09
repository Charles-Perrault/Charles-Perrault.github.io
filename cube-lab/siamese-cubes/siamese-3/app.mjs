import { defaultPuzzle } from './model.mjs';
import { mountShardPuzzleApp } from '../shared/workbench-ui.mjs';

mountShardPuzzleApp({
  initialPuzzle: defaultPuzzle,
  statusHint(_puzzle, _state, legalCount) {
    return `${legalCount}/16 signed quarter-turns legal (outer + middle X/Y slices around the 1×1×3 bridge) · Drag any painted sticker to turn.`;
  },
});
