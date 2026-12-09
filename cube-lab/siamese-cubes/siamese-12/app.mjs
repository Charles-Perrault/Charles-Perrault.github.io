import { defaultPuzzle } from './model.mjs';
import { mountShardPuzzleApp } from '../shared/workbench-ui.mjs';

mountShardPuzzleApp({
  initialPuzzle: defaultPuzzle,
  statusHint(_puzzle, _state, legalCount) {
    return `${legalCount}/8 signed quarter-turns legal across the 2×2×3 fused column · Drag any outer face sticker to turn.`;
  },
});
