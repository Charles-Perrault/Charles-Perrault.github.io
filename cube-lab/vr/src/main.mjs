import {
  mat4FromAxisAngle, mat4Invert, mat4LookAt, mat4Mul, mat4Perspective, mat4TransformPoint,
  vAdd, vNorm, vScale, vSub,
} from './math3d.mjs';
import { getInitialCatalog, loadFullCatalog } from './adapters/catalog.mjs';
import { RoomSceneRenderer } from './room-scene.mjs';
import { WebXRController } from './xr-controller.mjs';
import { QuestQualityManager } from './quest-quality.mjs';

const canvas = document.getElementById('vr-canvas');
const familySelect = document.getElementById('family-select');
const puzzleSearch = document.getElementById('puzzle-search');
const puzzleSelect = document.getElementById('puzzle-select');
const catalogIndexPill = document.getElementById('catalog-index-pill');
const puzzleMetaEl = document.getElementById('puzzle-meta');
const coverageNoteEl = document.getElementById('coverage-note');
const statePillEl = document.getElementById('state-pill');
const playbackProgressEl = document.getElementById('playback-progress');
const moveCountEl = document.getElementById('move-count');
const solverContractEl = document.getElementById('solver-contract');
const statusTextEl = document.getElementById('status-text');
const xrBadgeEl = document.getElementById('xr-badge');
const qualitySelect = document.getElementById('quality-select');
const enterVrBtn = document.getElementById('enter-vr');
const turnSpeedInput = document.getElementById('turn-speed');
const turnSpeedLabel = document.getElementById('turn-speed-label');
const manualMoveSelect = document.getElementById('manual-move-select');

const btnScramble = document.getElementById('btn-scramble');
const btnSolve = document.getElementById('btn-solve');
const btnManualMove = document.getElementById('btn-manual-move');
const btnPlayPause = document.getElementById('btn-play-pause');
const btnStepBack = document.getElementById('btn-step-back');
const btnStepFwd = document.getElementById('btn-step-fwd');
const btnReset = document.getElementById('btn-reset');
const btnAutoOrbit = document.getElementById('btn-auto-orbit');
const btnResetView = document.getElementById('btn-reset-view');
const btnPrev = document.getElementById('prev-puzzle');
const btnNext = document.getElementById('next-puzzle');
const btnPrevFamily = document.getElementById('prev-family');
const btnNextFamily = document.getElementById('next-family');
const btnLoadFullCatalog = document.getElementById('btn-load-full-catalog');
const bootOverlay = document.getElementById('boot-overlay');
const bootTitleEl = document.getElementById('boot-title');
const bootDetailEl = document.getElementById('boot-detail');
const bootActionsEl = document.getElementById('boot-actions');
const bootRetryBtn = document.getElementById('boot-retry');

function showBootOverlay(title, detail, isError = false) {
  if (!bootOverlay) return;
  bootOverlay.hidden = false;
  if (bootTitleEl) bootTitleEl.textContent = title;
  if (bootDetailEl) bootDetailEl.textContent = detail;
  if (bootActionsEl) bootActionsEl.hidden = !isError;
}
function hideBootOverlay() {
  if (bootOverlay) bootOverlay.hidden = true;
}

let renderer;
try {
  renderer = new RoomSceneRenderer(canvas);
} catch (err) {
  showBootOverlay('WebGL2 Unavailable', `${err?.message || err}. Open Desktop Mode or update Quest Browser.`, true);
  throw err;
}
const qualityManager = new QuestQualityManager();
qualityManager.initFromGL(renderer.gl);
renderer.applyQualityProfile(qualityManager.getProfile());
let catalog = getInitialCatalog();
let familyCounts = new Map();
let familyNames = [];
let loadingFullCatalog = false;

function rebuildFamilySelect() {
  familyCounts = new Map();
  for (const item of catalog.items) {
    familyCounts.set(item.family, (familyCounts.get(item.family) || 0) + 1);
  }
  familyNames = Array.from(familyCounts.keys());
  familySelect.innerHTML = '';
  const SPECIAL_FILTERS = [
    { value: '__ALL__', label: catalog.dynamicLoaded ? `All RC72 Puzzles (${catalog.totalCount.toLocaleString()})` : `Quick-Boot Puzzles (${catalog.totalCount})` },
    { value: '__SOLVER_ONLY__', label: `Verified Solver-Backed (${catalog.solverBackedCount})` },
    { value: '__SIM_ONLY__', label: `Simulator-Only (${catalog.simulatorOnlyCount.toLocaleString()})` },
  ];
  for (const sf of SPECIAL_FILTERS) {
    const opt = document.createElement('option');
    opt.value = sf.value;
    opt.textContent = sf.label;
    familySelect.appendChild(opt);
  }
  for (const fname of familyNames) {
    const opt = document.createElement('option');
    opt.value = fname;
    opt.textContent = `${fname} (${familyCounts.get(fname).toLocaleString()})`;
    familySelect.appendChild(opt);
  }
  familySelect.value = activeFilter;
  coverageNoteEl.textContent = catalog.dynamicLoaded
    ? `Full RC72 Catalog: ${catalog.totalCount.toLocaleString()} selectable (${catalog.solverBackedCount} verified solver-backed: ${catalog.coreCount} core + ${catalog.liveDynamicSolverCount} live RC72; ${catalog.simulatorOnlyCount.toLocaleString()} simulator-only). ${catalog.pendingPrivateRc74Count} private RC74 routes pending separately.`
    : `Fast Quest Boot: ${catalog.totalCount} core & spatial puzzles ready now. Click "Load Full RC72 Catalog (+9,031)" on demand for all 9,043 routes.`;
  if (btnLoadFullCatalog) {
    btnLoadFullCatalog.hidden = Boolean(catalog.dynamicLoaded);
    btnLoadFullCatalog.disabled = loadingFullCatalog;
  }
}

let activeFilter = '__ALL__';
let searchQuery = '';
let filteredItems = catalog.items;
let currentFilteredIndex = 0;
let availableMoves = [];
rebuildFamilySelect();

async function ensureFullCatalog() {
  if (catalog.dynamicLoaded) return catalog;
  if (loadingFullCatalog) return catalog;
  loadingFullCatalog = true;
  if (btnLoadFullCatalog) {
    btnLoadFullCatalog.disabled = true;
    btnLoadFullCatalog.textContent = 'Loading RC72 Catalog…';
  }
  setStatus('Loading full 9,031-route RC72 catalog on demand…');
  try {
    catalog = await loadFullCatalog((msg) => setStatus(msg));
    rebuildFamilySelect();
    rebuildFilteredList(adapter?.id || 'cube-3x3');
    setStatus(`Full RC72 catalog ready: ${catalog.totalCount.toLocaleString()} puzzles (${catalog.solverBackedCount} solver-backed, ${catalog.simulatorOnlyCount.toLocaleString()} simulator-only).`);
    syncHud();
    return catalog;
  } catch (err) {
    if (btnLoadFullCatalog) {
      btnLoadFullCatalog.disabled = false;
      btnLoadFullCatalog.textContent = 'Retry Full RC72 Catalog (+9,031)';
    }
    setStatus(`Catalog load failed: ${err?.message || err}`);
    throw err;
  } finally {
    loadingFullCatalog = false;
  }
}
if (btnLoadFullCatalog) {
  btnLoadFullCatalog.addEventListener('click', () => { ensureFullCatalog().catch(() => {}); });
}
if (bootRetryBtn) {
  bootRetryBtn.addEventListener('click', () => { bootApp(); });
}

function rebuildFilteredList(preserveId = null) {
  const q = searchQuery.trim().toLowerCase();
  filteredItems = catalog.items.filter((item) => {
    if (activeFilter === '__SOLVER_ONLY__' && !item.solverSupported) return false;
    if (activeFilter === '__SIM_ONLY__' && item.solverSupported) return false;
    if (!activeFilter.startsWith('__') && item.family !== activeFilter) return false;
    if (q && !item.title.toLowerCase().includes(q) && !item.id.toLowerCase().includes(q) && !item.family.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
  if (!filteredItems.length) {
    puzzleSelect.innerHTML = '<option value="">No matching puzzles</option>';
    catalogIndexPill.textContent = '0 / 0';
    return;
  }
  const targetId = preserveId || adapter?.id;
  const foundIdx = targetId ? filteredItems.findIndex((i) => i.id === targetId) : 0;
  currentFilteredIndex = foundIdx >= 0 ? foundIdx : 0;
  renderPuzzleSelectWindow();
}

function renderPuzzleSelectWindow() {
  const total = filteredItems.length;
  if (!total) return;
  const WINDOW = 140;
  const half = Math.floor(WINDOW / 2);
  let start = Math.max(0, currentFilteredIndex - half);
  let end = Math.min(total, start + WINDOW);
  start = Math.max(0, end - WINDOW);

  const frag = document.createDocumentFragment();
  for (let i = start; i < end; i++) {
    const item = filteredItems[i];
    const opt = document.createElement('option');
    opt.value = item.id;
    const tag = item.solverSupported ? '' : ' [Sim]';
    opt.textContent = `${i + 1}. ${item.title}${tag}`;
    frag.appendChild(opt);
  }
  puzzleSelect.innerHTML = '';
  puzzleSelect.appendChild(frag);
  if (filteredItems[currentFilteredIndex]) {
    puzzleSelect.value = filteredItems[currentFilteredIndex].id;
  }
  catalogIndexPill.textContent = `${currentFilteredIndex + 1} / ${total.toLocaleString()}`;
}

function syncManualMoveSelect() {
  manualMoveSelect.innerHTML = '';
  availableMoves = adapter?.getAvailableMoves ? adapter.getAvailableMoves() : [];
  if (!availableMoves.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No legal moves';
    manualMoveSelect.appendChild(opt);
    btnManualMove.disabled = true;
    return;
  }
  const frag = document.createDocumentFragment();
  availableMoves.forEach((m, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = m.label;
    frag.appendChild(opt);
  });
  manualMoveSelect.appendChild(frag);
  btnManualMove.disabled = solving || loadingPuzzle;
}

const cam = {
  yaw: 0.36,
  pitch: 0.24,
  distance: 1.48,
  target: [0, 1.26, -0.95],
  fovY: (50 * Math.PI) / 180,
};

let adapter = null;
let turnSpeed = Number(turnSpeedInput.value) || 6;
let turnQueue = [];
let totalQueuedInBatch = 0;
let completedInBatch = 0;
let activeTurn = null;
let undoStack = [];
let paused = false;
let singleStepBudget = 0;
let autoOrbit = false;
let solving = false;
let loadingPuzzle = false;
let lastFrameTime = performance.now();
let desktopFrameCount = 0;
let lastAction = 'init';
let puzzleMeshDirty = true;
let lastHoverForMesh = -1;

function setStatus(msg) {
  statusTextEl.textContent = msg;
  renderer.setConsoleState({ status: msg });
}

function getPlaybackText() {
  const remaining = turnQueue.length + (activeTurn ? 1 : 0);
  if (solving) return 'Running state-only solver…';
  if (remaining === 0) return adapter?.isSolved() ? 'Solved · Ready' : 'Idle · Scrambled';
  const mode = paused ? 'Paused' : 'Playing';
  const curMove = activeTurn ? adapter.formatMove(activeTurn.move) : adapter.formatMove(turnQueue[0].move);
  return `${mode}: ${completedInBatch}/${totalQueuedInBatch} (next: ${curMove})`;
}

function syncHud() {
  if (!adapter) return;
  const solved = adapter.isSolved();
  const solverSupported = adapter.solverSupported !== false;
  const remaining = turnQueue.length + (activeTurn ? 1 : 0);
  const playbackText = getPlaybackText();
  statePillEl.textContent = solved ? 'Solved' : (paused ? 'Paused' : 'Scrambled');
  statePillEl.className = 'pill ' + (solved ? 'pill-solved' : 'pill-scrambled');
  playbackProgressEl.textContent = playbackText;
  moveCountEl.textContent = String(adapter.getMoveCount());
  solverContractEl.textContent = solverSupported ? adapter.solverContract : 'Simulator only (no solver)';
  solverContractEl.title = adapter.solverContract;
  puzzleMetaEl.textContent = `${adapter.title} · ${adapter.engineName}`;
  btnPlayPause.textContent = paused ? '▶ Play' : '⏸ Pause';
  btnAutoOrbit.textContent = autoOrbit ? 'Orbit: ON' : 'Auto-Orbit';
  btnSolve.textContent = solverSupported ? 'Solve' : 'No Solver';
  turnSpeedLabel.textContent = `${turnSpeed}/s`;
  turnSpeedInput.value = String(turnSpeed);

  const busy = solving || loadingPuzzle;
  btnScramble.disabled = busy;
  btnSolve.disabled = busy || solved || !solverSupported;
  btnManualMove.disabled = busy || availableMoves.length === 0;
  btnPlayPause.disabled = busy;
  btnStepBack.disabled = busy || undoStack.length === 0;
  btnStepFwd.disabled = busy || remaining === 0;
  btnReset.disabled = busy;
  puzzleSelect.disabled = busy;
  familySelect.disabled = busy;

  const scopeLabel = activeFilter === '__SOLVER_ONLY__' ? 'Solver Only' : (activeFilter === '__SIM_ONLY__' ? 'Sim Only' : 'All Catalog');
  renderer.setConsoleState({
    title: adapter.title,
    family: adapter.family,
    solverContract: adapter.solverContract,
    solverSupported,
    catalogPosition: `${currentFilteredIndex + 1} / ${filteredItems.length.toLocaleString()}`,
    scopeFilterLabel: scopeLabel,
    solved,
    paused,
    autoOrbit,
    turnSpeed,
    playbackText,
    status: statusTextEl.textContent,
  });
}

function enqueueMoves(moves, { recordUndo = true, source = 'desktop', resetBatch = true } = {}) {
  if (resetBatch) {
    totalQueuedInBatch = moves.length;
    completedInBatch = 0;
  } else {
    totalQueuedInBatch += moves.length;
  }
  for (const move of moves) {
    if (!move) continue;
    turnQueue.push({ move, recordUndo, source });
  }
}

function stepAnimations(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;

  if (!adapter) return;

  if (autoOrbit) {
    renderer.puzzleRot = mat4Mul(mat4FromAxisAngle([0, 1, 0], dt * 0.45), renderer.puzzleRot);
  }

  const canAdvance = !paused || singleStepBudget > 0;
  if (!activeTurn && turnQueue.length > 0 && canAdvance) {
    const next = turnQueue.shift();
    activeTurn = { ...next, progress: 0 };
    if (paused && singleStepBudget > 0) singleStepBudget--;
    syncHud();
  }

  if (activeTurn && (!paused || activeTurn.stepping)) {
    puzzleMeshDirty = true;
    const duration = Math.max(0.03, 1 / Math.max(1, turnSpeed));
    activeTurn.progress += dt / duration;
    if (activeTurn.progress >= 1) {
      const finished = activeTurn;
      activeTurn = null;
      try {
        adapter.applyMove(finished.move);
        if (finished.recordUndo) undoStack.push(finished.move);
        completedInBatch = Math.min(totalQueuedInBatch, completedInBatch + 1);
        lastAction = `${finished.source}:turn:${adapter.formatMove(finished.move)}`;
        syncManualMoveSelect();
      } catch (err) {
        setStatus(`Move blocked: ${err.message}`);
      }
      syncHud();
    }
  }

  if (renderer.hoveredStickerId !== lastHoverForMesh) {
    lastHoverForMesh = renderer.hoveredStickerId;
    puzzleMeshDirty = true;
  }
  if (puzzleMeshDirty) {
    renderer.updatePuzzleMesh(adapter.getRenderData(activeTurn));
    puzzleMeshDirty = false;
  }
}

async function loadPuzzleById(id) {
  let item = catalog.items.find((i) => i.id === id);
  if (!item && !catalog.dynamicLoaded) {
    await ensureFullCatalog();
    item = catalog.items.find((i) => i.id === id);
  }
  if (!item) throw new Error(`Unknown puzzle id: ${id}`);
  loadingPuzzle = true;
  turnQueue = [];
  totalQueuedInBatch = 0;
  completedInBatch = 0;
  activeTurn = null;
  undoStack = [];
  paused = false;
  singleStepBudget = 0;
  setStatus(`Loading ${item.title}${item.wave ? ` (${item.wave})` : ''}…`);
  syncHud();
  try {
    const nextAdapter = await item.create();
    adapter = nextAdapter;
    const fIdx = filteredItems.findIndex((i) => i.id === id);
    if (fIdx >= 0) {
      currentFilteredIndex = fIdx;
      renderPuzzleSelectWindow();
    } else {
      activeFilter = '__ALL__';
      searchQuery = '';
      familySelect.value = '__ALL__';
      puzzleSearch.value = '';
      rebuildFilteredList(id);
    }
    renderer.resetPuzzlePose();
    renderer.updatePuzzleMesh(adapter.getRenderData(null));
    puzzleMeshDirty = false;
    syncManualMoveSelect();
    lastAction = `load:${id}`;
    setStatus(
      adapter.solverSupported === false
        ? `Loaded ${adapter.title} (Simulator only — no verified solver). Scramble, Turn, Step, or orbit freely.`
        : `Loaded ${adapter.title}. Use Scramble, Solve, Turn, Play/Pause, Step, or orbit freely.`,
    );
  } catch (err) {
    setStatus(`Failed to load ${id}: ${err.message}`);
    throw err;
  } finally {
    loadingPuzzle = false;
    syncHud();
  }
}

async function actionScramble(source = 'desktop', count = undefined) {
  if (!adapter || solving || loadingPuzzle) return;
  turnQueue = [];
  activeTurn = null;
  paused = false;
  const moves = adapter.scramble(count);
  enqueueMoves(moves, { recordUndo: true, source, resetBatch: true });
  lastAction = `${source}:scramble:${moves.length}`;
  setStatus(`Scrambling ${adapter.title} (${moves.length} moves)…`);
  syncHud();
}

function actionManualMove(source = 'desktop', moveIndex = undefined) {
  if (!adapter || solving || loadingPuzzle) return false;
  if (!availableMoves.length) syncManualMoveSelect();
  const idx = moveIndex !== undefined ? moveIndex : Number(manualMoveSelect.value || 0);
  const chosen = availableMoves[idx] || availableMoves[0];
  if (!chosen) return false;
  paused = false;
  enqueueMoves([chosen.move], { recordUndo: true, source, resetBatch: false });
  lastAction = `${source}:manual-move:${chosen.label}`;
  setStatus(`Manual move: ${chosen.label}`);
  syncHud();
  return true;
}

async function actionSolve(source = 'desktop') {
  if (!adapter || solving || loadingPuzzle) return;
  if (adapter.solverSupported === false) {
    lastAction = `${source}:solve-unsupported`;
    setStatus(`Solver unsupported for simulator-only route '${adapter.id}' (no fake solver).`);
    syncHud();
    return;
  }
  if (adapter.isSolved()) {
    setStatus('Puzzle is already solved.');
    return;
  }
  while (activeTurn || turnQueue.length) {
    const item = activeTurn || turnQueue.shift();
    activeTurn = null;
    try { adapter.applyMove(item.move); } catch {}
  }
  solving = true;
  paused = false;
  setStatus(`Running genuine state-only solver (${adapter.solverContract})…`);
  syncHud();
  try {
    const t0 = performance.now();
    const res = await adapter.solve();
    const ms = Math.round(performance.now() - t0);
    const moves = res.moves || [];
    if (!moves.length) {
      setStatus('Already solved.');
    } else {
      enqueueMoves(moves, { recordUndo: true, source: `${source}-solve`, resetBatch: true });
      lastAction = `${source}:solve:${moves.length}:${res.backend}`;
      setStatus(`Solved via ${res.backend} in ${ms}ms (${moves.length} moves). Watching playback…`);
    }
  } catch (err) {
    lastAction = `${source}:solve-error:${err.message}`;
    setStatus(`Solver error: ${err.message}`);
  } finally {
    solving = false;
    syncHud();
  }
}

function actionTogglePlayPause(source = 'desktop') {
  if (!adapter || solving || loadingPuzzle) return;
  paused = !paused;
  if (!paused && activeTurn) activeTurn.stepping = false;
  lastAction = `${source}:${paused ? 'pause' : 'play'}`;
  setStatus(paused ? 'Playback paused. Use Step ◀ / Step ▶ or Play.' : 'Playback resumed.');
  syncHud();
}

function actionStepForward(source = 'desktop') {
  if (!adapter || solving || loadingPuzzle) return;
  if (!activeTurn && turnQueue.length === 0) return;
  paused = true;
  if (activeTurn) {
    activeTurn.stepping = true;
  } else {
    const next = turnQueue.shift();
    activeTurn = { ...next, progress: 0, stepping: true };
  }
  lastAction = `${source}:step-fwd`;
  setStatus(`Stepping forward: ${adapter.formatMove(activeTurn.move)}`);
  syncHud();
}

function actionStepBack(source = 'desktop') {
  if (!adapter || solving || loadingPuzzle || !undoStack.length) return;
  paused = true;
  const last = undoStack.pop();
  turnQueue.unshift({ move: last, recordUndo: true, source: 'step-replay' });
  totalQueuedInBatch = Math.max(totalQueuedInBatch, turnQueue.length);
  completedInBatch = Math.max(0, completedInBatch - 1);
  activeTurn = { move: adapter.invertMove(last), recordUndo: false, source: `${source}-step-back`, progress: 0, stepping: true };
  lastAction = `${source}:step-back`;
  setStatus(`Stepping back: undoing ${adapter.formatMove(last)}`);
  syncHud();
}

function actionReset(source = 'desktop') {
  if (!adapter || solving || loadingPuzzle) return;
  turnQueue = [];
  totalQueuedInBatch = 0;
  completedInBatch = 0;
  activeTurn = null;
  undoStack = [];
  paused = false;
  adapter.reset();
  renderer.updatePuzzleMesh(adapter.getRenderData(null));
  puzzleMeshDirty = false;
  syncManualMoveSelect();
  lastAction = `${source}:reset`;
  setStatus(`Reset ${adapter.title} to solved state.`);
  syncHud();
}

function actionChangeSpeed(delta, source = 'desktop') {
  turnSpeed = Math.max(1, Math.min(24, turnSpeed + delta));
  lastAction = `${source}:speed:${turnSpeed}`;
  setStatus(`Playback speed: ${turnSpeed} turns/sec.`);
  syncHud();
}

function actionToggleAutoOrbit(source = 'desktop') {
  autoOrbit = !autoOrbit;
  lastAction = `${source}:auto-orbit:${autoOrbit}`;
  setStatus(autoOrbit ? 'Auto-Orbit enabled (360° turntable viewing).' : 'Auto-Orbit paused.');
  syncHud();
}

function actionRecenter(source = 'desktop') {
  cam.yaw = 0.36;
  cam.pitch = 0.24;
  cam.distance = 1.48;
  renderer.resetPuzzlePose();
  lastAction = `${source}:recenter`;
  setStatus('View and hero puzzle recentered.');
  syncHud();
}

function jumpFamily(delta) {
  const curFamily = adapter?.family;
  const fIdx = Math.max(0, familyNames.indexOf(curFamily));
  const nextFamily = familyNames[(fIdx + delta + familyNames.length) % familyNames.length];
  activeFilter = nextFamily;
  familySelect.value = nextFamily;
  searchQuery = '';
  puzzleSearch.value = '';
  rebuildFilteredList();
  if (filteredItems[0]) loadPuzzleById(filteredItems[0].id);
}

function cycleScopeFilter(source = 'desktop') {
  const order = ['__ALL__', '__SOLVER_ONLY__', '__SIM_ONLY__'];
  const idx = order.indexOf(activeFilter);
  activeFilter = order[(idx + 1) % order.length];
  familySelect.value = activeFilter;
  searchQuery = '';
  puzzleSearch.value = '';
  rebuildFilteredList();
  lastAction = `${source}:filter:${activeFilter}`;
  if (filteredItems[0] && filteredItems[0].id !== adapter?.id) {
    loadPuzzleById(filteredItems[0].id);
  } else {
    syncHud();
  }
}

function handlePanelAction(actionId, source = 'desktop') {
  if (actionId === 'scramble') actionScramble(source);
  else if (actionId === 'solve') actionSolve(source);
  else if (actionId === 'manual-move') actionManualMove(source);
  else if (actionId === 'play-pause') actionTogglePlayPause(source);
  else if (actionId === 'step-back') actionStepBack(source);
  else if (actionId === 'step-fwd') actionStepForward(source);
  else if (actionId === 'reset') actionReset(source);
  else if (actionId === 'speed-down') actionChangeSpeed(-2, source);
  else if (actionId === 'speed-up') actionChangeSpeed(2, source);
  else if (actionId === 'auto-orbit') actionToggleAutoOrbit(source);
  else if (actionId === 'recenter') actionRecenter(source);
  else if (actionId === 'prev-family') jumpFamily(-1);
  else if (actionId === 'next-family') jumpFamily(1);
  else if (actionId === 'toggle-scope') cycleScopeFilter(source);
  else if (actionId === 'prev' && filteredItems.length) {
    const nextIdx = (currentFilteredIndex - 1 + filteredItems.length) % filteredItems.length;
    loadPuzzleById(filteredItems[nextIdx].id);
  } else if (actionId === 'next' && filteredItems.length) {
    const nextIdx = (currentFilteredIndex + 1) % filteredItems.length;
    loadPuzzleById(filteredItems[nextIdx].id);
  }
}

function handleLayerTurn(stickerId, hitWorldPos, hitLocalNormal, dragLocalDir, source = 'desktop') {
  if (!adapter || solving || loadingPuzzle) return false;
  const move = adapter.matchDrag(stickerId, hitWorldPos, hitLocalNormal, dragLocalDir);
  if (!move) return false;
  paused = false;
  enqueueMoves([move], { recordUndo: true, source, resetBatch: false });
  setStatus(`${source === 'webxr' ? 'VR' : 'Desktop'} turn: ${adapter.formatMove(move)}`);
  syncHud();
  return true;
}

const xrController = new WebXRController({
  renderer,
  qualityManager,
  onPanelAction: handlePanelAction,
  onLayerTurn: handleLayerTurn,
  onStatusChange: (msg) => setStatus(msg),
  onBeforeFrame: (time) => stepAnimations(time),
  onSessionChange: (active) => {
    if (active) {
      xrBadgeEl.textContent = 'WebXR Active';
      xrBadgeEl.className = 'badge badge-active';
      enterVrBtn.textContent = 'Exit VR';
      enterVrBtn.disabled = false;
    } else {
      refreshXRSupport();
    }
  },
});

async function refreshXRSupport() {
  if (!window.isSecureContext) {
    if (xrController.session) return;
    xrBadgeEl.textContent = 'HTTPS Required for VR';
    xrBadgeEl.className = 'badge badge-neutral';
    enterVrBtn.textContent = 'Enter VR';
    enterVrBtn.disabled = true;
    return;
  }
  const ok = await xrController.checkSupport();
  if (xrController.session) return;
  if (ok) {
    xrBadgeEl.textContent = 'WebXR Ready';
    xrBadgeEl.className = 'badge badge-ready';
    enterVrBtn.textContent = 'Enter VR';
    enterVrBtn.disabled = false;
  } else {
    xrBadgeEl.textContent = 'Desktop Parity (No XR HMD)';
    xrBadgeEl.className = 'badge badge-neutral';
    enterVrBtn.textContent = 'Enter VR';
    enterVrBtn.disabled = true;
  }
}

enterVrBtn.addEventListener('click', async () => {
  try {
    if (xrController.session) await xrController.exitVR();
    else await xrController.enterVR();
  } catch (err) {
    setStatus(`WebXR entry failed: ${err.message}`);
  }
});

function getDesktopCameraMatrices() {
  const aspect = Math.max(0.1, canvas.width / Math.max(1, canvas.height));
  const proj = mat4Perspective(cam.fovY, aspect, 0.05, 40.0);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  const eye = [
    cam.target[0] + cam.distance * cp * sy,
    cam.target[1] + cam.distance * sp,
    cam.target[2] + cam.distance * cp * cy,
  ];
  const view = mat4LookAt(eye, cam.target, [0, 1, 0]);
  return { proj, view, eye };
}

function screenToWorldRay(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
  const { proj, view, eye } = getDesktopCameraMatrices();
  const invVP = mat4Invert(mat4Mul(proj, view));
  const farPt = mat4TransformPoint(invVP, [ndcX, ndcY, 1]);
  const dir = vNorm(vSub(farPt, eye));
  return { origin: eye, dir };
}

let pointerState = null;

canvas.addEventListener('pointerdown', (ev) => {
  if (xrController.session) return;
  canvas.setPointerCapture(ev.pointerId);
  const ray = screenToWorldRay(ev.clientX, ev.clientY);

  if (ev.button === 0) {
    const btnHit = renderer.pickPanelButton(ray.origin, ray.dir);
    if (btnHit) {
      handlePanelAction(btnHit.id, 'desktop-3d-console');
      return;
    }
    const puzzleHit = renderer.pickPuzzle(ray.origin, ray.dir);
    if (puzzleHit) {
      pointerState = {
        mode: 'sticker',
        pointerId: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        hit: puzzleHit,
        triggered: false,
      };
      return;
    }
  }
  pointerState = { mode: 'orbit', pointerId: ev.pointerId, lastX: ev.clientX, lastY: ev.clientY };
});

canvas.addEventListener('pointermove', (ev) => {
  if (xrController.session) return;
  const ray = screenToWorldRay(ev.clientX, ev.clientY);

  if (!pointerState) {
    const btnHit = renderer.pickPanelButton(ray.origin, ray.dir);
    const nextBtn = btnHit ? btnHit.id : null;
    if (renderer.hoveredPanelBtn !== nextBtn) {
      renderer.hoveredPanelBtn = nextBtn;
      renderer.consoleDirty = true;
    }
    if (!btnHit) {
      const hit = renderer.pickPuzzle(ray.origin, ray.dir);
      renderer.hoveredStickerId = hit ? hit.stickerId : -1;
    } else {
      renderer.hoveredStickerId = -1;
    }
    return;
  }

  if (pointerState.mode === 'orbit') {
    const dx = ev.clientX - pointerState.lastX;
    const dy = ev.clientY - pointerState.lastY;
    pointerState.lastX = ev.clientX;
    pointerState.lastY = ev.clientY;
    cam.yaw -= dx * 0.007;
    cam.pitch = Math.max(-1.15, Math.min(1.25, cam.pitch + dy * 0.007));
  } else if (pointerState.mode === 'sticker' && !pointerState.triggered) {
    const dx = ev.clientX - pointerState.startX;
    const dy = ev.clientY - pointerState.startY;
    if (Math.hypot(dx, dy) >= 16) {
      pointerState.triggered = true;
      const curWorldPt = vAdd(ray.origin, vScale(ray.dir, pointerState.hit.worldDist));
      const worldDelta = vSub(curWorldPt, pointerState.hit.worldHit);
      const localDrag = renderer.worldDirToPuzzleLocal(worldDelta);
      handleLayerTurn(pointerState.hit.stickerId, pointerState.hit.worldHit, pointerState.hit.localNormal, localDrag, 'desktop');
    }
  }
});

const endPointer = () => { pointerState = null; };
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  cam.distance = Math.max(0.55, Math.min(3.4, cam.distance * (1 + ev.deltaY * 0.001)));
}, { passive: false });

familySelect.addEventListener('change', () => {
  activeFilter = familySelect.value;
  rebuildFilteredList();
  if (filteredItems[0] && filteredItems[0].id !== adapter?.id) {
    loadPuzzleById(filteredItems[0].id);
  } else {
    syncHud();
  }
});
puzzleSearch.addEventListener('input', () => {
  searchQuery = puzzleSearch.value;
  rebuildFilteredList();
});
puzzleSelect.addEventListener('change', () => {
  if (puzzleSelect.value) loadPuzzleById(puzzleSelect.value);
});
btnScramble.addEventListener('click', () => actionScramble('desktop'));
btnSolve.addEventListener('click', () => actionSolve('desktop'));
btnManualMove.addEventListener('click', () => actionManualMove('desktop'));
btnPlayPause.addEventListener('click', () => actionTogglePlayPause('desktop'));
btnStepBack.addEventListener('click', () => actionStepBack('desktop'));
btnStepFwd.addEventListener('click', () => actionStepForward('desktop'));
btnReset.addEventListener('click', () => actionReset('desktop'));
btnAutoOrbit.addEventListener('click', () => actionToggleAutoOrbit('desktop'));
btnResetView.addEventListener('click', () => actionRecenter('desktop'));
btnPrev.addEventListener('click', () => handlePanelAction('prev', 'desktop'));
btnNext.addEventListener('click', () => handlePanelAction('next', 'desktop'));
btnPrevFamily.addEventListener('click', () => handlePanelAction('prev-family', 'desktop'));
btnNextFamily.addEventListener('click', () => handlePanelAction('next-family', 'desktop'));
turnSpeedInput.addEventListener('input', () => {
  turnSpeed = Number(turnSpeedInput.value) || 6;
  syncHud();
});

window.addEventListener('keydown', (ev) => {
  if (ev.target.tagName === 'SELECT' || ev.target.tagName === 'INPUT') return;
  if (ev.code === 'Space') { ev.preventDefault(); actionTogglePlayPause('keyboard'); }
  else if (ev.key === 's' || ev.key === 'S') actionSolve('keyboard');
  else if (ev.key === 'x' || ev.key === 'X') actionScramble('keyboard');
  else if (ev.key === 'm' || ev.key === 'M') actionManualMove('keyboard');
  else if (ev.key === 'ArrowRight') actionStepForward('keyboard');
  else if (ev.key === 'ArrowLeft') actionStepBack('keyboard');
  else if (ev.key === 'r' || ev.key === 'R') actionRecenter('keyboard');
});

if (qualitySelect) {
  qualitySelect.addEventListener('change', () => {
    const profile = qualityManager.setMode(qualitySelect.value);
    renderer.applyQualityProfile(profile);
    if (xrController.session) xrController.syncInSessionQuality();
    resizeCanvas();
    const qTel = qualityManager.getTelemetry();
    const scaleNote = qTel.framebufferScaleStatus === 'deferred_to_next_session'
      ? `applied scale ${qTel.appliedFramebufferScale.toFixed(2)}x, next session ${qTel.nextSessionFramebufferScale.toFixed(2)}x (deferred_to_next_session)`
      : `scale ${qTel.targetFramebufferScale.toFixed(2)}x`;
    setStatus(`Quality profile: ${profile.label} (${scaleNote}).`);
    syncHud();
  });
}

function resizeCanvas() {
  const maxDpr = qualityManager.getProfile().maxDesktopDpr ?? 2;
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

let lastDesktopTs = 0;
function desktopLoop(now) {
  requestAnimationFrame(desktopLoop);
  if (xrController.session) return;
  if (lastDesktopTs > 0) qualityManager.recordFrameMs(now - lastDesktopTs, { allowAdaptation: false });
  lastDesktopTs = now;
  resizeCanvas();
  stepAnimations(now);
  const { proj, view, eye } = getDesktopCameraMatrices();
  const tWork0 = performance.now();
  renderer.clearFrame();
  renderer.renderView(proj, view, eye);
  qualityManager.recordRenderWorkMs(performance.now() - tWork0);
  desktopFrameCount++;
}

window.__CUBE_LAB_VR__ = {
  getState: () => ({
    puzzleId: adapter?.id ?? null,
    title: adapter?.title ?? null,
    family: adapter?.family ?? null,
    scopeMode: adapter?.scopeMode ?? null,
    solverSupported: adapter ? adapter.solverSupported !== false : null,
    isSolved: adapter ? adapter.isSolved() : null,
    moveCount: adapter ? adapter.getMoveCount() : 0,
    availableMoveCount: availableMoves.length,
    queueLength: turnQueue.length + (activeTurn ? 1 : 0),
    paused,
    autoOrbit,
    turnSpeed,
    solving,
    loadingPuzzle,
    xrSupported: xrController.supported,
    xrActive: Boolean(xrController.session),
    xrFrames: xrController.frameCount,
    xrViews: xrController.lastViewCount,
    desktopFrames: desktopFrameCount,
    puzzlePos: [...renderer.puzzlePos],
    puzzleScale: renderer.puzzleScale,
    xrHandPinchCount: xrController.handPinchCount,
    xrHandsDetected: xrController.handSourcesDetected,
    xrHandDropRecoveries: xrController.handDropRecoveries,
    xrHandReacquisitions: xrController.handReacquisitions,
    xrNanOrNullPosesDropped: xrController.nanOrNullPosesDropped,
    xrHeadPose6DofDeltas: xrController.headPose6DofDeltas,
    xrAppliedScale: xrController.appliedFramebufferScale,
    xrAppliedFoveation: xrController.appliedFixedFoveation,
    xrAppliedTargetHz: xrController.appliedTargetFrameRate,
    xrLastRenderWorkMs: Math.round(xrController.lastRenderWorkMs * 1000) / 1000,
    xrStuckGrabs: xrController.selectDrags.size + xrController.gripDrags.size,
    quality: qualityManager.getTelemetry(),
    renderTelemetry: renderer.getRenderTelemetry(),
    activeFilter,
    filteredCount: filteredItems.length,
    lastAction,
    status: statusTextEl.textContent,
    catalogCounts: {
      dynamicLoaded: Boolean(catalog.dynamicLoaded),
      total: catalog.totalCount,
      core: catalog.coreCount,
      mappedLegacy: catalog.mappedLegacyCount,
      liveDynamicSolver: catalog.liveDynamicSolverCount,
      solverBacked: catalog.solverBackedCount,
      simulatorOnly: catalog.simulatorOnlyCount,
      pendingPrivateRc74: catalog.pendingPrivateRc74Count,
    },
  }),
  getCatalogSummary: () => {
    const scopeCounts = {};
    const familySummary = {};
    for (const e of catalog.items) {
      scopeCounts[e.scopeMode] = (scopeCounts[e.scopeMode] || 0) + 1;
      familySummary[e.family] = (familySummary[e.family] || 0) + 1;
    }
    const seenFams = new Set();
    const sampleSimOnly = [];
    for (const e of catalog.items) {
      if (e.solverSupported || !e.wave) continue;
      if (seenFams.has(e.family)) continue;
      seenFams.add(e.family);
      sampleSimOnly.push({ id: e.id, title: e.title, family: e.family, wave: e.wave });
      if (sampleSimOnly.length >= 6) break;
    }
    return {
      total: catalog.items.length,
      uniqueIds: new Set(catalog.items.map((e) => e.id)).size,
      scopeCounts,
      familySummary,
      sampleSimOnly,
    };
  },
  setFilter: (filterVal, query = '') => {
    activeFilter = filterVal;
    searchQuery = query;
    familySelect.value = filterVal;
    puzzleSearch.value = query;
    rebuildFilteredList();
    return filteredItems.length;
  },
  ensureFullCatalog,
  loadPuzzleById,
  actionScramble,
  actionSolve,
  actionManualMove,
  actionTogglePlayPause,
  actionStepForward,
  actionStepBack,
  actionReset,
  actionToggleAutoOrbit,
  actionRecenter,
  refreshXRSupport,
  enterVR: () => xrController.enterVR(),
  exitVR: () => xrController.exitVR(),
  flushTurns: () => {
    paused = false;
    while (activeTurn || turnQueue.length) {
      const item = activeTurn || turnQueue.shift();
      activeTurn = null;
      try {
        adapter.applyMove(item.move);
        if (item.recordUndo) undoStack.push(item.move);
        completedInBatch = Math.min(totalQueuedInBatch, completedInBatch + 1);
      } catch {}
    }
    if (adapter) {
      renderer.updatePuzzleMesh(adapter.getRenderData(null));
      syncManualMoveSelect();
    }
    syncHud();
  },
  setQualityProfile: (mode) => {
    const profile = qualityManager.setMode(mode);
    if (qualitySelect) qualitySelect.value = qualityManager.requestedMode;
    renderer.applyQualityProfile(profile);
    if (xrController.session) xrController.syncInSessionQuality();
    resizeCanvas();
    syncHud();
    return qualityManager.getTelemetry();
  },
  simulateFrameTiming: (frameMs, count = 1) => {
    for (let i = 0; i < count; i++) qualityManager.recordFrameMs(frameMs, { allowAdaptation: true });
    if (xrController.session) xrController.syncInSessionQuality();
    return qualityManager.getTelemetry();
  },
  measureSyncRenderWork: (iterations = 20) => {
    const { proj, view, eye } = getDesktopCameraMatrices();
    return renderer.measureSyncRenderWorkMs(proj, view, eye, iterations);
  },
  setTurnSpeed: (v) => {
    turnSpeed = v;
    syncHud();
  },
};

let loopStarted = false;
async function bootApp() {
  showBootOverlay('Starting Cube Lab VR…', 'Loading lightweight 3×3×3 engine and checking WebXR.');
  try {
    rebuildFilteredList('cube-3x3');
    await refreshXRSupport();
    await loadPuzzleById('cube-3x3');
    hideBootOverlay();
    if (!loopStarted) {
      loopStarted = true;
      requestAnimationFrame(desktopLoop);
    }
  } catch (err) {
    showBootOverlay('Cube Lab VR failed to load', `${err?.message || err}`, true);
  }
}

window.addEventListener('error', (ev) => {
  if (!loopStarted) showBootOverlay('Cube Lab VR Error', ev?.message || 'Unexpected startup error', true);
});
window.addEventListener('unhandledrejection', (ev) => {
  if (!loopStarted) showBootOverlay('Cube Lab VR Error', String(ev?.reason?.message || ev?.reason || 'Startup promise rejected'), true);
});

bootApp();
