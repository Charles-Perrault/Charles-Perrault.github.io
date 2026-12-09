// Browser Controller for Cube Lab Gemini Simulator Shard 8/10 — Batch 03 (k=7).
// Serves the 3 non-overlapping Batch 03 routes (#4376 Cutter Diamond, #4484 Trajber's w/o centers,
// #4524 Pyraquarter) plus literal-only declarative XML import. Strictly simulator-only.

import { createSimulator } from './engine.mjs';
import { STATIC_PUZZLES, getStaticPuzzle } from './puzzles.mjs';
import { createPuzzleRenderer } from './renderer.mjs';

const $ = (id) => document.getElementById(id);

const canvas = $('puzzle-canvas');
const routeNav = $('route-nav');
const sourceMeta = $('source-meta');
const titleEl = $('puzzle-title');
const statusEl = $('puzzle-status');
const statusDot = $('status-dot');
const movesCountEl = $('moves-count');
const geoStatsEl = $('geometry-stats');
const statusDetailEl = $('status-detail');
const legalCountEl = $('legal-count');
const moveButtonsEl = $('move-buttons');
const btnInstant = $('btn-instant-scramble');
const btnScramble = $('btn-scramble');
const btnUndo = $('btn-undo');
const btnReset = $('btn-reset');
const btnView = $('btn-view');
const speedInput = $('turn-speed');

let simulator = null;
let animating = false;
let lastAppliedMove = null;
const moveQueue = [];

const renderer = createPuzzleRenderer(canvas, {
  canInteract: () => !animating && moveQueue.length === 0,
  onHoverChange: (hovering) => {
    canvas.classList.toggle('hover-piece', hovering && !animating);
  },
  onTurnGesture: (move) => {
    enqueueAnimatedMove(move, 'Dragged');
  },
});

function buildRouteHref(entry) {
  const inSubroute = document.body.dataset.subroute === 'true';
  return inSubroute ? `../${entry.route}` : `./${entry.route}`;
}

function renderRouteLinks(activeId) {
  routeNav.replaceChildren(
    ...STATIC_PUZZLES.map((entry) => {
      const a = document.createElement('a');
      a.className = 'route-link';
      a.href = buildRouteHref(entry);
      if (entry.id === activeId) a.setAttribute('aria-current', 'page');
      const titleSpan = document.createElement('span');
      titleSpan.textContent = entry.name;
      const idxSpan = document.createElement('span');
      idxSpan.className = 'route-idx';
      idxSpan.textContent = `#${entry.shardIndex}`;
      a.append(titleSpan, idxSpan);
      return a;
    }),
  );
}

function refreshUi(detailMsg = null) {
  if (!simulator) return;
  const def = simulator.definition;
  const solved = simulator.isSolved();
  titleEl.textContent = def.name;
  document.title = `${def.name} · Shard 8/10 Batch 03 · Cube Lab`;
  statusEl.textContent = solved ? 'Solved' : 'Scrambled';
  statusDot.classList.toggle('mixed', !solved);
  movesCountEl.textContent = String(simulator.moveCount);
  geoStatsEl.textContent = `${def.pieces.length} pieces · ${def.totalStickers} stickers · ${def.axes.length} axes`;

  const busy = animating || moveQueue.length > 0;
  btnInstant.disabled = busy;
  btnScramble.disabled = busy;
  btnUndo.disabled = busy || simulator.moveCount === 0;
  btnReset.disabled = busy;

  const legal = simulator.listLegalMoves({ includeInverse: false });
  legalCountEl.textContent = String(legal.length);
  moveButtonsEl.replaceChildren(
    ...legal.map((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.disabled = busy;
      b.textContent = m.label;
      b.title = `CW turn ${m.label} (${m.movingCount} pieces). Shift-click for CCW inverse.`;
      b.addEventListener('click', (ev) => {
        enqueueAnimatedMove({ axis: m.axis, layer: m.layer, dir: ev.shiftKey ? -1 : 1 }, 'Manual');
      });
      return b;
    }),
  );

  if (detailMsg) statusDetailEl.textContent = detailMsg;
}

function getTurnSpeed() {
  const val = Number(speedInput.value);
  return Number.isFinite(val) && val > 0 ? Math.min(120, Math.max(0.5, val)) : 14;
}

function processQueue() {
  if (animating || moveQueue.length === 0 || !simulator) return;
  const next = moveQueue.shift();
  const info = simulator.evaluateLayer(next.axis, next.layer);
  if (!info.legal) {
    moveQueue.length = 0;
    refreshUi(`Blocked cut (${info.reason})`);
    return;
  }

  animating = true;
  const movingSet = new Set(info.movingPieces);
  const signedTarget = (next.dir >= 0 ? 1 : -1) * info.angle;
  const durationMs = Math.max(30, Math.min(400, 1000 / getTurnSpeed()));
  const start = performance.now();

  function tick(now) {
    const t = Math.min(1, (now - start) / durationMs);
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    if (t < 1) {
      renderer.setPreview({
        axisNormal: info.normal,
        movingSet,
        signedAngle: signedTarget * eased,
      });
      requestAnimationFrame(tick);
      return;
    }

    renderer.setPreview(null);
    const applied = simulator.applyMove(
      { axis: next.axis, layer: next.layer, dir: next.dir },
      { recordHistory: next.recordHistory !== false },
    );
    lastAppliedMove = applied;
    animating = false;
    renderer.draw();
    if (moveQueue.length > 0) {
      movesCountEl.textContent = String(simulator.moveCount);
      processQueue();
    } else {
      refreshUi(`${next.sourceLabel}: ${applied.label}`);
    }
  }

  requestAnimationFrame(tick);
}

function enqueueAnimatedMove(move, sourceLabel = 'Turn') {
  moveQueue.push({ ...move, sourceLabel, recordHistory: true });
  refreshUi();
  processQueue();
}

function mountDefinition(def) {
  moveQueue.length = 0;
  animating = false;
  lastAppliedMove = null;
  simulator = createSimulator(def);
  renderRouteLinks(def.id);
  if (def.archivePath && def.xmlSha256) {
    sourceMeta.textContent = `Shard #${def.shardIndex} · ${def.archivePath} · sha256:${def.xmlSha256.slice(0, 16)}…`;
  } else {
    sourceMeta.textContent = 'Imported literal-only declarative XML (zero Script/DSL).';
  }
  renderer.setSimulator(simulator);
  refreshUi(`Loaded ${def.name} (${def.pieces.length} rigid pieces).`);
}

btnInstant.addEventListener('click', () => {
  if (!simulator || animating) return;
  const applied = simulator.scramble(16);
  lastAppliedMove = applied[applied.length - 1] ?? null;
  renderer.draw();
  refreshUi(`Applied ${applied.length}-move legal instant scramble.`);
});

btnScramble.addEventListener('click', () => {
  if (!simulator || animating) return;
  const shadow = createSimulator(simulator.definition);
  for (let i = 0; i < simulator.poses.length; i++) shadow.poses[i] = [...simulator.poses[i]];
  const planned = shadow.scramble(8);
  for (const m of planned) {
    moveQueue.push({ axis: m.axis, layer: m.layer, dir: m.dir, sourceLabel: 'Scramble', recordHistory: true });
  }
  refreshUi(`Animating ${planned.length}-move legal scramble…`);
  processQueue();
});

btnUndo.addEventListener('click', () => {
  if (!simulator || animating || simulator.moveCount === 0) return;
  const undone = simulator.undo();
  renderer.draw();
  refreshUi(undone ? `Undid ${undone.label}` : 'Nothing to undo.');
});

btnReset.addEventListener('click', () => {
  if (!simulator || animating) return;
  simulator.reset();
  lastAppliedMove = null;
  renderer.draw();
  refreshUi('Reset to solved state.');
});

btnView.addEventListener('click', () => {
  renderer.resetView();
  statusDetailEl.textContent = 'Camera view reset.';
});

window.__cubeLabShard08Batch03 = {
  getState: () => ({
    puzzleId: simulator?.definition.id ?? null,
    puzzleName: simulator?.definition.name ?? null,
    shardIndex: simulator?.definition.shardIndex ?? null,
    xmlSha256: simulator?.definition.xmlSha256 ?? null,
    solved: simulator?.isSolved() ?? false,
    moveCount: simulator?.moveCount ?? 0,
    legalMoveCount: simulator?.listLegalMoves().length ?? 0,
    piecesCount: simulator?.definition.pieces.length ?? 0,
    stickersCount: simulator?.definition.totalStickers ?? 0,
    lastMove: lastAppliedMove,
    animating,
  }),
  findDraggableTarget: () => renderer.findDraggableTarget(),
  findInverseDragForLastMove: () =>
    lastAppliedMove
      ? renderer.findInverseDragForMove(lastAppliedMove.axis, lastAppliedMove.layer, lastAppliedMove.dir)
      : null,
};

const initialId =
  document.body.dataset.puzzle ||
  new URL(window.location.href).searchParams.get('puzzle') ||
  STATIC_PUZZLES[0].id;

mountDefinition(getStaticPuzzle(initialId));
