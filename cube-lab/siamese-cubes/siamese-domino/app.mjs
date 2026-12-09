import { defaultPuzzle } from './model.mjs';
import { mountShardPuzzleApp } from '../shared/workbench-ui.mjs';

mountShardPuzzleApp({
  initialPuzzle: defaultPuzzle,
  statusHint(_puzzle, _state, legalCount) {
    return `${legalCount}/12 signed 180° half-turns legal across the 2×1×2 fused Domino bridge · Drag any painted sticker to flip its slice.`;
  },
});
