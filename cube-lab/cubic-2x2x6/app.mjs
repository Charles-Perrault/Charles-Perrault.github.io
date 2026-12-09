import { bindCanvasTurns } from '../canvas-turn-gesture.mjs?v=2';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { puzzleSpec, createPuzzleSimulator } from './puzzles.mjs';
import { createPuzzleRenderer } from './renderer.mjs';

const $ = id => document.getElementById(id);
const canvas = $('puzzle');
const renderer = createPuzzleRenderer(canvas);

const DEFAULT_CAMERA = Object.freeze({ yaw: 0.68, pitch: 0.42, distance: 3.1 });
const camera = { ...DEFAULT_CAMERA };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

let activeSpec = null;
let simulator = null;
let history = [];
let preview = null;
let lastFrameView = null;
let statusNotice = '';

const reverseScrambleBtn = reverseButton($('scramble'), () => {
  statusNotice = '';
  playback.undo();
});

const playback = scramblePlayback({
  trackHistory: true,
  apply(move) {
    const ok = simulator.turn(move);
    if (!ok) {
      statusNotice = `Blocked move: ${move.label}`;
      return false;
    }
    if (move.rewinding) {
      history.pop();
      window.dispatchEvent(new CustomEvent('playground-move-count', { detail: { delta: -1 } }));
    } else {
      history.push(move);
      window.dispatchEvent(new CustomEvent('playground-move-count', { detail: { delta: 1 } }));
    }
    return true;
  },
  invert: move => ({ ...simulator.inverseMove(move), rewinding: true }),
  preview(move, progress) {
    preview = move ? { move, progress } : null;
  },
  render: refreshView,
  update({ historyLength, playing }) {
    reverseScrambleBtn.disabled = !historyLength;
    $('undo').disabled = playing || history.length === 0;
    for (const btn of $('faces').children) btn.disabled = playing;
  },
  speed: () => Math.max(0.1, Number($('speed').value) || 18),
});

function rebuildMoveButtons() {
  const container = $('faces');
  const legal = simulator.legalMoves();
  const primary = legal.filter(m => m.steps > 0 && !(m.order === 4 && m.steps === 2));
  container.replaceChildren(...primary.map(mv => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = mv.label;
    btn.dataset.moveLabel = mv.label;
    btn.title = mv.order === 2 ? 'Half-turn (180°)' : 'Click for +90° right-hand turn, Shift+click for -90° inverse';
    btn.disabled = playback.playing;
    btn.onclick = event => {
      if (playback.playing) return;
      executeManualMove(event.shiftKey ? simulator.inverseMove(mv) : mv);
    };
    return btn;
  }));
}

function refreshView() {
  if (!simulator) return;
  lastFrameView = renderer.render(simulator, camera, preview);
  if (!playback.playing) {
    rebuildMoveButtons();
    if (activeSpec) {
      $('puzzle-detail').textContent =
        `${activeSpec.expectedTotalParts} parts (${activeSpec.expectedPaintedParts} painted) · ${simulator.legalMoves().length} legal moves in current state.`;
    }
  }
  const solved = simulator.isSolved();
  $('state').textContent = statusNotice || (solved ? 'Solved' : 'Mixed');
  $('moves').textContent = `${history.length} ${history.length === 1 ? 'move' : 'moves'}`;
  $('undo').disabled = playback.playing || history.length === 0;
  reverseScrambleBtn.disabled = !playback.historyLength;
}

function initPuzzle() {
  const spec = activeSpec = puzzleSpec;
  playback.reset();
  simulator = createPuzzleSimulator();
  history = [];
  preview = null;
  statusNotice = '';
  $('puzzle-title').textContent = spec.name;
  document.title = `${spec.name} · Cube Lab`;
  $('source-meta').textContent =
    `Designed by ${spec.inventor}.`;
  window.dispatchEvent(new CustomEvent('playground-move-count', { detail: { reset: true, delta: 0 } }));
  refreshView();
}

function executeManualMove(move) {
  if (!move || playback.playing) return;
  statusNotice = '';
  playback.clear();
  if (!simulator.turn(move)) {
    statusNotice = `Blocked by bandage (${move.label ?? move})`;
    refreshView();
    return;
  }
  history.push(move);
  playback.record(move, false);
  window.dispatchEvent(new CustomEvent('playground-move-count', { detail: { delta: 1 } }));
  refreshView();
}

$('reset').onclick = () => {
  if (!simulator) return;
  playback.reset();
  simulator.reset();
  history = [];
  preview = null;
  statusNotice = '';
  window.dispatchEvent(new CustomEvent('playground-move-count', { detail: { reset: true, delta: 0 } }));
  refreshView();
};

$('undo').onclick = () => {
  if (playback.playing || !history.length) return;
  statusNotice = '';
  playback.clear();
  const last = history.pop();
  if (last) {
    playback.forgetLast();
    simulator.turn(simulator.inverseMove(last));
    window.dispatchEvent(new CustomEvent('playground-move-count', { detail: { delta: -1 } }));
  }
  refreshView();
};

function runScramble(instant) {
  if (!simulator || playback.playing) return;
  statusNotice = '';
  const length = Number($('scramble').dataset.length) || 20;
  const plan = simulator.scramble(length);
  if (!plan.length) return;
  playback.start(plan, instant);
}

$('scramble').onclick = () => runScramble(false);
$('instant').onclick = () => runScramble(true);
$('view').onclick = () => {
  Object.assign(camera, DEFAULT_CAMERA);
  refreshView();
};

bindCanvasTurns(canvas, {
  direct: true,
  pick(x, y) {
    if (playback.playing || !lastFrameView) return null;
    return lastFrameView.pick(x, y);
  },
  orbit(dx, dy) {
    camera.yaw -= dx * 0.008;
    camera.pitch = clamp(camera.pitch + dy * 0.008, -1.48, 1.48);
    refreshView();
  },
  turn(hitTarget, swipe) {
    if (playback.playing || !lastFrameView) return;
    const outcome = lastFrameView.resolveSwipeMove(hitTarget, swipe);
    if (!outcome) return;
    if (outcome.blocked) {
      statusNotice = outcome.move ? `Blocked by bandage (${outcome.move.label})` : 'Cut is blocked in current shape';
      refreshView();
      return;
    }
    executeManualMove(outcome.move);
  },
});

canvas.addEventListener('wheel', event => {
  event.preventDefault();
  camera.distance = clamp(camera.distance * Math.exp(event.deltaY * 0.001), 1.6, 7.5);
  refreshView();
}, { passive: false });

window.addEventListener('playback-rate', ({ detail }) => {
  if (typeof detail === 'number' && Number.isFinite(detail) && detail > 0) {
    $('speed').value = String(detail);
  }
});

window.__cubic226Sim = {
  get slug() { return activeSpec?.slug ?? null; },
  get puzzleName() { return activeSpec?.name ?? null; },
  get shardIndex() { return activeSpec?.shardIndex ?? null; },
  get sourceXmlSha256() { return activeSpec?.sourceXmlSha256 ?? null; },
  get moveCount() { return history.length; },
  get lastMoveLabel() { return history.at(-1)?.label ?? null; },
  get isSolved() { return simulator?.isSolved() ?? false; },
  get isHomePose() { return simulator?.isHomePose() ?? false; },
  get legalMoveLabels() { return simulator?.legalMoves().map(m => m.label) ?? []; },
  get statusText() { return $('state').textContent; },
};

initPuzzle();
new ResizeObserver(() => refreshView()).observe(canvas);
