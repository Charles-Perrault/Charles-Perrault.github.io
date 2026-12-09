// Shared interactive workbench controller for Shard 3/10 (k=2), Batch 2 static puzzle routes.
// Simulator only: supports animated & instant turns, pointer drag, undo, scramble,
// reset, and state JSON import/export. Contains NO solver.

import {
  createHomeState,
  isMoveLegal,
  legalMoveIds,
  applyMove,
  isSolvedState,
  scrambleMoveIds,
  serializeState,
  deserializeState,
} from './rigid-box-engine.mjs';
import { createShardRenderer } from './renderer.mjs';

export function mountShardPuzzleApp({
  initialPuzzle,
  statusHint = () => '',
}) {
  const get = id => document.getElementById(id);
  const canvas = get('cube-canvas');
  const puzzle = initialPuzzle;
  let state = createHomeState(puzzle);
  let history = [];
  let queue = [];
  let activeAnim = null;
  let rafId = 0;
  let lastTs = 0;
  let rate = 24;
  let statusNotice = '';
  let moveButtons = [];

  const view = createShardRenderer(canvas, {
    canInteract: () => !rafId,
    onManualMove(moveId) {
      enqueueMoves([moveId], false, true);
    },
  });

  function rebuildMoveButtons() {
    const container = get('turns');
    container.replaceChildren();
    moveButtons = puzzle.moves.map(move => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = move.label;
      btn.dataset.moveId = String(move.id);
      btn.onclick = () => enqueueMoves([move.id], false, true);
      container.append(btn);
      return { btn, id: move.id };
    });
  }

  function refreshUi() {
    const busy = Boolean(rafId);
    const solved = isSolvedState(puzzle, state);
    const legalCount = legalMoveIds(puzzle, state).length;

    get('instant').disabled = busy;
    get('scramble').disabled = busy;
    get('undo').disabled = busy || history.length === 0;
    get('stop').disabled = !busy;
    get('import-state').disabled = busy;

    for (const { btn, id } of moveButtons) {
      btn.disabled = busy || !isMoveLegal(puzzle, state, id);
    }

    get('moves-applied').textContent = String(history.length);
    get('cube-status').textContent = busy ? 'Turning' : (solved ? 'Solved' : 'Scrambled');
    const customHint = statusHint(puzzle, state, legalCount);
    get('status-message').textContent =
      statusNotice ||
      customHint ||
      `${legalCount}/${puzzle.moves.length} signed moves legal · Drag a painted sticker to turn, drag background to orbit.`;
  }

  function stopPlayback() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    queue = [];
    activeAnim = null;
    lastTs = 0;
    view.draw(state, null);
    refreshUi();
  }

  function stepAnimation(now) {
    const dt = lastTs ? Math.min(0.1, (now - lastTs) / 1000) : 0.016;
    lastTs = now;
    let budget = dt * Math.max(0.5, rate);

    while (budget > 0) {
      if (!activeAnim) {
        if (!queue.length) {
          rafId = 0;
          lastTs = 0;
          view.draw(state, null);
          refreshUi();
          return;
        }
        const item = queue.shift();
        if (!isMoveLegal(puzzle, state, item.moveId)) {
          statusNotice = `Move ${puzzle.moves[item.moveId]?.label ?? item.moveId} is blocked by bandaging.`;
          stopPlayback();
          return;
        }
        activeAnim = { moveId: item.moveId, isUndo: item.isUndo, progress: 0 };
      }

      const rem = 1 - activeAnim.progress;
      if (budget >= rem) {
        budget -= rem;
        const next = applyMove(puzzle, state, activeAnim.moveId);
        if (!next) {
          statusNotice = 'Turn blocked by bandaging.';
          stopPlayback();
          return;
        }
        state = next;
        if (activeAnim.isUndo) history.pop();
        else history.push(activeAnim.moveId);
        activeAnim = null;
      } else {
        activeAnim.progress += budget;
        budget = 0;
      }
    }

    if (activeAnim) {
      view.draw(state, { moveId: activeAnim.moveId, fraction: activeAnim.progress });
    } else {
      view.draw(state, null);
    }

    if (activeAnim || queue.length) {
      rafId = requestAnimationFrame(stepAnimation);
      refreshUi();
    } else {
      rafId = 0;
      lastTs = 0;
      refreshUi();
    }
  }

  function enqueueMoves(moveIds, instant = false, record = true, isUndo = false) {
    if (!moveIds.length || rafId) return;
    statusNotice = '';

    if (instant) {
      for (const id of moveIds) {
        const next = applyMove(puzzle, state, id);
        if (!next) {
          statusNotice = `Blocked at ${puzzle.moves[id]?.label ?? id}.`;
          break;
        }
        state = next;
        if (record) {
          if (isUndo) history.pop();
          else history.push(id);
        }
      }
      view.draw(state, null);
      refreshUi();
      return;
    }

    queue = moveIds.map(moveId => ({ moveId, isUndo }));
    lastTs = 0;
    rafId = requestAnimationFrame(stepAnimation);
    refreshUi();
  }

  get('instant').onclick = () => {
    enqueueMoves(scrambleMoveIds(puzzle, state, 20), true, true, false);
  };
  get('scramble').onclick = () => {
    const len = Math.min(200, Math.max(1, Number(get('scramble').dataset.length) || 20));
    enqueueMoves(scrambleMoveIds(puzzle, state, len), false, true, false);
  };
  get('undo').onclick = () => {
    if (rafId || !history.length) return;
    const lastId = history[history.length - 1];
    enqueueMoves([puzzle.moves[lastId].inverse], rate >= 1000, true, true);
  };
  get('stop').onclick = stopPlayback;
  get('reset').onclick = () => {
    stopPlayback();
    statusNotice = '';
    history = [];
    state = createHomeState(puzzle);
    view.draw(state, null);
    refreshUi();
  };
  get('view').onclick = () => view.resetView();

  const speedInput = get('turn-speed');
  const syncSpeed = () => {
    const val = Number(speedInput.value);
    if (Number.isFinite(val) && val > 0) {
      rate = val;
      const lbl = get('speed-rate');
      if (lbl) lbl.textContent = `${rate} turns/s`;
    }
  };
  speedInput.addEventListener('input', syncSpeed);
  speedInput.addEventListener('change', syncSpeed);

  get('export-state').onclick = () => {
    get('state-input').value = serializeState(state);
    statusNotice = 'Current pose exported to JSON.';
    refreshUi();
  };
  get('import-state').onclick = () => {
    if (rafId) return;
    try {
      state = deserializeState(puzzle, get('state-input').value);
      history = [];
      statusNotice = 'Imported pose applied.';
      view.draw(state, null);
      refreshUi();
    } catch (err) {
      statusNotice = `Invalid state JSON: ${err.message}`;
      refreshUi();
    }
  };

  rebuildMoveButtons();
  view.setPuzzle(puzzle, state);
  refreshUi();

  const ro = new ResizeObserver(() => view.draw(state, activeAnim ? { moveId: activeAnim.moveId, fraction: activeAnim.progress } : null));
  ro.observe(canvas);
  window.addEventListener('resize', () => view.draw(state, null));

  return {
    getState: () => state,
    getPuzzle: () => puzzle,
    getCamera: () => view.getCamera(),
  };
}
