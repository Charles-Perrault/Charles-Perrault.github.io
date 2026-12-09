// Interactive Browser Runtime Controller — Cube Lab Gemini Simulator Shard 7/10 Batch 3 ([3507, 4091))
// Pure runtime module: zero solver, zero Script/DSL evaluation, zero test-harness code.

import { PolyhedralSimulator } from './polyhedral-engine.mjs';
import { PUZZLE_DEFINITIONS, getCompiledPuzzle } from './puzzles.mjs';
import { createPolyhedralViewport } from './renderer.mjs';

const canvas = document.getElementById('cube-canvas');
const puzzleSelect = document.getElementById('puzzle-select');
const puzzleTitle = document.getElementById('puzzle-title');
const puzzleMeta = document.getElementById('puzzle-meta');
const pinnedSourceInfo = document.getElementById('pinned-source-info');
const geometryInfo = document.getElementById('geometry-info');
const cubeStatus = document.getElementById('cube-status');
const movesAppliedEl = document.getElementById('moves-applied');
const statusMessage = document.getElementById('status-message');
const legalCountEl = document.getElementById('legal-count');
const faceButtonsEl = document.getElementById('face-buttons');
const turnSpeedInput = document.getElementById('turn-speed');

const btnResetView = document.getElementById('reset-view');
const btnInstantScramble = document.getElementById('instant-scramble');
const btnAnimateScramble = document.getElementById('animate-scramble');
const btnUndo = document.getElementById('undo-move');
const btnReset = document.getElementById('reset-puzzle');

let sim = null;
let animQueue = [];
let activeTurn = null;
let turnsPerSec = 8;

const viewport = createPolyhedralViewport(canvas, {
  canInteract: () => !activeTurn && animQueue.length === 0,
  onDragMove(hit, dx, dy) {
    if (!sim || activeTurn || animQueue.length > 0) return;
    const choice = viewport.resolveBestDragMove(hit, dx, dy);
    if (!choice) return;
    enqueueAnimatedMove(choice.moveId);
  },
});

function formatDegreeSummary(counts) {
  const names = { 3: '3-gon', 4: '4-gon', 5: '5-gon', 6: '6-gon', 7: '7-gon', 8: '8-gon' };
  return Object.keys(counts)
    .map(Number)
    .sort((a, b) => a - b)
    .map(k => `${counts[k]} ${names[k] || `${k}-gon`}${counts[k] === 1 ? '' : 's'}`)
    .join(', ');
}

function populateSelect() {
  puzzleSelect.innerHTML = '';
  for (const def of PUZZLE_DEFINITIONS) {
    const opt = document.createElement('option');
    opt.value = def.id;
    opt.textContent = def.name;
    puzzleSelect.appendChild(opt);
  }
}

function updateMoveButtons() {
  faceButtonsEl.innerHTML = '';
  if (!sim) return;
  const legalSet = new Set(sim.legalMoves());
  legalCountEl.textContent = `(${legalSet.size}/${sim.model.moves.length})`;

  for (const move of sim.model.moves) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = move.shortLabel;
    btn.title = `${move.label} · order ${move.order}`;
    btn.disabled = !legalSet.has(move.id) || Boolean(activeTurn) || animQueue.length > 0;
    btn.addEventListener('click', ev => {
      if (activeTurn || animQueue.length > 0) return;
      const targetId = ev.shiftKey ? move.inverse : move.id;
      enqueueAnimatedMove(targetId);
    });
    faceButtonsEl.appendChild(btn);
  }
}

function updateHud(msg = null) {
  if (!sim) return;
  const solved = sim.isSolved();
  const home = sim.isHome();
  cubeStatus.dataset.solved = String(solved);
  cubeStatus.textContent = solved ? 'Solved' : 'Scrambled';
  movesAppliedEl.textContent = String(sim.history.length);
  btnUndo.disabled = sim.history.length === 0 || Boolean(activeTurn) || animQueue.length > 0;

  if (msg !== null) {
    statusMessage.textContent = msg;
  } else if (solved && !home) {
    statusMessage.textContent = 'Native plane & surface solved (non-home whole-body pose)';
  } else if (solved) {
    statusMessage.textContent = 'Home & native solved';
  } else {
    statusMessage.textContent = 'Scrambled';
  }

  const m = sim.model;
  geometryInfo.textContent =
    `True convex polygons: ${formatDegreeSummary(m.faceDegreeCounts)} ` +
    `(stickers: ${formatDegreeSummary(m.stickerDegreeCounts)}) · ` +
    `Display triangles: ${viewport.getLastDisplayTriangleCount()} · ` +
    `Group |G|=${m.group.length} (${m.solvedStateCount} solved orientations)`;
}

function loadCompiledModel(model, updateUrl = true) {
  animQueue = [];
  activeTurn = null;
  sim = new PolyhedralSimulator(model);

  puzzleTitle.textContent = model.name;
  puzzleMeta.textContent =
    `${model.parts.length} pieces ` +
    `(${model.exteriorPartCount} exterior, ${model.stickerCount} stickers, ${model.colorCount} colors) · ` +
    `${model.moves.length} signed moves`;
  pinnedSourceInfo.textContent = 'Simulator only';
  document.title = `${model.name} · Cube Lab`;

  if ([...puzzleSelect.options].some(o => o.value === model.id)) {
    puzzleSelect.value = model.id;
  }

  if (updateUrl && globalThis.history?.replaceState) {
    const url = new URL(globalThis.location.href);
    url.searchParams.set('puzzle', model.id);
    globalThis.history.replaceState(null, '', url);
  }

  viewport.resetCamera();
  viewport.render(sim.model, sim.state, null);
  updateMoveButtons();
  updateHud('Ready to turn');
}

function startNextQueuedTurn() {
  if (activeTurn || animQueue.length === 0 || !sim) return;
  const moveId = animQueue.shift();
  const check = sim.inspectMove(moveId);
  if (!check.legal) {
    animQueue = [];
    updateMoveButtons();
    updateHud(`Blocked move: ${check.reason}`);
    return;
  }
  const move = sim.model.moves[moveId];
  activeTurn = {
    moveId,
    move,
    axisNormal: sim.model.axes[move.axisId].normal,
    movingMask: check.movingMask,
    startMs: performance.now(),
    durationMs: Math.max(18, (Math.abs(move.angle) / (2 * Math.PI)) * (1000 / Math.max(0.5, turnsPerSec)) * 3),
  };
  updateMoveButtons();
  requestAnimationFrame(tickAnimation);
}

function tickAnimation(nowMs) {
  if (!activeTurn || !sim) return;
  const t = Math.min(1, (nowMs - activeTurn.startMs) / activeTurn.durationMs);
  const eased = 1 - Math.pow(1 - t, 3);
  if (t < 1) {
    viewport.render(sim.model, sim.state, {
      axisNormal: activeTurn.axisNormal,
      movingMask: activeTurn.movingMask,
      angle: activeTurn.move.angle * eased,
    });
    requestAnimationFrame(tickAnimation);
    return;
  }

  const finishedMove = sim.applyMove(activeTurn.moveId, { record: true });
  activeTurn = null;
  viewport.render(sim.model, sim.state, null);

  if (animQueue.length > 0) {
    startNextQueuedTurn();
  } else {
    updateMoveButtons();
    updateHud(`Turned ${finishedMove.shortLabel}`);
  }
}

function enqueueAnimatedMove(moveId) {
  animQueue.push(moveId);
  startNextQueuedTurn();
}

puzzleSelect.addEventListener('change', () => {
  loadCompiledModel(getCompiledPuzzle(puzzleSelect.value), true);
});

btnResetView.addEventListener('click', () => {
  viewport.resetCamera();
  if (sim) viewport.render(sim.model, sim.state, null);
});

btnInstantScramble.addEventListener('click', () => {
  if (!sim || activeTurn || animQueue.length > 0) return;
  sim.scramble(24);
  viewport.render(sim.model, sim.state, null);
  updateMoveButtons();
  updateHud('Scrambled (24 random legal moves)');
});

btnAnimateScramble.addEventListener('click', () => {
  if (!sim || activeTurn || animQueue.length > 0) return;
  const probe = new PolyhedralSimulator(sim.model);
  probe.importJSON(sim.exportJSON());
  const seq = probe.scramble(12);
  for (const m of seq) animQueue.push(m);
  startNextQueuedTurn();
});

btnUndo.addEventListener('click', () => {
  if (!sim || activeTurn || animQueue.length > 0) return;
  const inv = sim.undo();
  if (!inv) return;
  viewport.render(sim.model, sim.state, null);
  updateMoveButtons();
  updateHud(`Undid via ${inv.shortLabel}`);
});

btnReset.addEventListener('click', () => {
  if (!sim) return;
  animQueue = [];
  activeTurn = null;
  sim.reset();
  viewport.render(sim.model, sim.state, null);
  updateMoveButtons();
  updateHud('Reset to home state');
});

turnSpeedInput.addEventListener('input', () => {
  const v = Number(turnSpeedInput.value);
  if (Number.isFinite(v) && v >= 0.5) turnsPerSec = Math.min(200, v);
});

globalThis.addEventListener('resize', () => {
  if (sim && !activeTurn) {
    viewport.render(sim.model, sim.state, null);
    updateHud(null);
  }
});

populateSelect();
const initialQueryId = new URLSearchParams(globalThis.location.search).get('puzzle');
loadCompiledModel(getCompiledPuzzle(initialQueryId), false);

export const runtimeController = Object.freeze({
  getActiveSimulator: () => sim,
  getViewport: () => viewport,
});
