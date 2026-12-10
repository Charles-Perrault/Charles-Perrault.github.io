// Browser Controller for Cube Lab Gemini Simulator Shard 8/10 — Batch 04 (k=7).
// Serves the 2 genuinely distinct non-overlapping Batch 04 routes (#4470 Octahedron 3x3x5 and
// #4542 Bermuda Tetrahedral 2). Strictly simulator-only.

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
const btnSolve = $('btn-solve');
const solveProgress = $('solve-progress');
let planner = null;
let replayLength = 0;
const speedInput = $('turn-speed');

let simulator = null;
let animating = false;
let lastAppliedMove = null;
const moveQueue = [];

const renderer = createPuzzleRenderer(canvas, {
  canInteract: () => !planner && !animating && moveQueue.length === 0,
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
  document.title = `${def.name} · Cube Lab`;
  statusEl.textContent = solved ? 'Solved' : 'Scrambled';
  statusDot.classList.toggle('mixed', !solved);
  movesCountEl.textContent = String(simulator.moveCount);
  geoStatsEl.textContent = `${def.pieces.length} pieces · ${def.totalStickers} stickers · ${def.axes.length} axes`;

  const busy = !!planner || animating || moveQueue.length > 0;
  if (btnSolve) {
    btnSolve.disabled = !planner && (busy || solved);
    btnSolve.textContent = planner ? 'Cancel solve' : 'Solve';
    solveProgress.hidden = !planner && !replayLength;
    if (planner) solveProgress.removeAttribute('value');
    else if (replayLength) { solveProgress.max = replayLength; solveProgress.value = replayLength - moveQueue.length; }
  }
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
  const info = simulator.evaluateLayer(next.axis, next.layer, { allowFusedMember: true });
  if (!info.legal) {
    moveQueue.length = 0;
    replayLength = 0;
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
      { axis: next.axis, layer: info.startLayer, dir: next.dir },
      { recordHistory: next.recordHistory !== false },
    );
    lastAppliedMove = applied;
    animating = false;
    renderer.draw();
    if (moveQueue.length > 0) {
      if (replayLength) solveProgress.value = replayLength - moveQueue.length;
      movesCountEl.textContent = String(simulator.moveCount);
      processQueue();
    } else {
      if (replayLength) {
        const n = replayLength;
        replayLength = 0;
        refreshUi(simulator.isSolved() ? `Solved in ${n} turns.` : 'Solution did not finish on the displayed board.');
      } else refreshUi(`${next.sourceLabel}: ${applied.label}`);
    }
  }

  requestAnimationFrame(tick);
}

function enqueueAnimatedMove(move, sourceLabel = 'Turn') {
  if (planner) return;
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
    sourceMeta.textContent = `Procedural geometry · Native legal turns`;
  } else {
    sourceMeta.textContent = 'Procedural puzzle model.';
  }
  renderer.setSimulator(simulator);
  refreshUi(`Loaded ${def.name} (${def.pieces.length} rigid pieces).`);
}


btnInstant.addEventListener('click', () => {
  if (!simulator || planner || animating) return;
  const applied = simulator.scramble(16);
  lastAppliedMove = applied[applied.length - 1] ?? null;
  renderer.draw();
  refreshUi(`Applied ${applied.length}-move legal instant scramble.`);
});

btnScramble.addEventListener('click', () => {
  if (!simulator || planner || animating) return;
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
  if (!simulator || planner || animating || simulator.moveCount === 0) return;
  const undone = simulator.undo();
  renderer.draw();
  refreshUi(undone ? `Undid ${undone.label}` : 'Nothing to undo.');
});

btnReset.addEventListener('click', () => {
  if (!simulator || planner || animating) return;
  simulator.reset();
  lastAppliedMove = null;
  renderer.draw();
  refreshUi('Reset to solved state.');
});

btnSolve?.addEventListener('click', () => {
  if (planner) {
    planner.terminate();
    planner = null;
    refreshUi('Solve canceled. The puzzle was not moved.');
    return;
  }
  if (!simulator || animating || moveQueue.length || simulator.isSolved()) return;
  const poses = simulator.snapshotPoses();
  let worker;
  try { worker = new Worker(new URL('./cuboctahedron-2x3x3-extended/solve-worker.mjs', import.meta.url), { type: 'module' }); }
  catch { refreshUi('This browser could not start the solver.'); return; }
  planner = worker;
  const fail = (msg) => {
    if (planner !== worker) return;
    worker.terminate();
    planner = null;
    refreshUi(msg);
  };
  worker.onerror = () => fail('The solver could not finish. The puzzle was not moved.');
  worker.onmessage = ({data}) => {
    if (planner !== worker) return;
    if (!data || !Array.isArray(data.moves)) { fail(data?.error || 'No legal solution found.'); return; }
    const shadow = createSimulator(simulator.definition);
    for (let i = 0; i < poses.length; i++) shadow.poses[i] = poses[i].slice();
    try {
      for (const m of data.moves) {
        if (!m || ![-1,1].includes(m.dir) || !shadow.evaluateLayer(m.axis,m.layer,{allowFusedMember:true}).legal) {
          fail('The plan contained an illegal turn. The puzzle was not moved.'); return;
        }
        shadow.applyMove(m,{recordHistory:false});
      }
      if (!shadow.isSolved() || !data.moves.length) { fail('No verified solution. The puzzle was not moved.'); return; }
    } catch { fail('Could not verify the plan. The puzzle was not moved.'); return; }
    worker.terminate();
    planner = null;
    replayLength = data.moves.length;
    moveQueue.push(...data.moves.map(m => ({...m,recordHistory:true,sourceLabel:'Solve'})));
    refreshUi(`Showing all ${replayLength} solution turns…`);
    processQueue();
  };
  worker.postMessage(poses);
  refreshUi('Planning from the current piece positions…');
});

btnView.addEventListener('click', () => {
  renderer.resetView();
  statusDetailEl.textContent = 'Camera view reset.';
});

window.__cubeLabShard08Batch04 = {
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
