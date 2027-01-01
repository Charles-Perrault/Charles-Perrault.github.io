import { RC58_NEW_PORTS } from './rc58-new-ports.mjs';
import { RC67_OVERLAY_PORTS } from './rc67-overlay-ports.mjs?v=9132';
import { RC68_STAGE21_STAGE3_OVERLAY_PORTS } from './rc68-stage21-stage3-overlay-ports.mjs?v=9138';
import { RC69_V8_VERIFIED_OVERLAY_PORTS } from './rc69-v8-verified-overlay-ports.mjs?v=9199';
import { RC70_V8_B0C_OVERLAY_PORTS } from './rc70-v8-b0c-overlay-ports.mjs?v=9200';
import { rc58Admitted } from '../../rc58-novel-policy.mjs';
import { includeAuditedRoute } from '../../rc54-catalog-policy.mjs';
import { canSolveBandage } from './bandaged-solver-scope.mjs?v=2';
import { getV3SolverScopeMode } from './v3-state-solver-scope.mjs?v=rc74-batch2-1347';
import { polygonNormal, polygonCentroid, wrapPi } from './math3d.mjs';
import { bandagePorts } from './bandage-ports.mjs?v=2';
import { trajberPort } from './trajber-port.mjs';
import { comboctahedronPort } from './comboctahedron-port.mjs';
import { hexagramOctahedronPort } from './hexagram-octahedron-port.mjs';
import { kCubePort } from './k-cube-port.mjs';
import { lighthouseCubePort } from './lighthouse-cube-port.mjs';
import { meltyDPort } from './melty-d-port.mjs';
import { mystruncatedCubePort } from './mystruncated-cube-port.mjs';
import { stickeredTripodPort } from './stickered-tripod-port.mjs';
import { triamondPort } from './triamond-port.mjs';
import { pyraminxWithHexagonsPort } from './pyraminx-with-hexagons-port.mjs';
import { spikyDinoPort } from './spiky-dino-port.mjs';
import { quadstarPort } from './quadstar-port.mjs';
import { tetragramPort } from './tetragram-port.mjs';
import { octicPort } from './octic-port.mjs';
import { rotocrystalPort } from './rotocrystal-port.mjs';
import { pebbleZockPort } from './pebble-zock-port.mjs';
import { pentanglePort } from './pentangle-port.mjs';
import { ufoFtoPort } from './ufo-fto-port.mjs';
import { tetrasectPort } from './tetrasect-port.mjs';
import { voidPentagonalPrismPort } from './void-pentagonal-prism-port.mjs';
import { triaxePort } from './triaxe-port.mjs';
import { qboidPort } from './qboid-1x2x3-port.mjs';
import { tetragonPort } from './tetragon-port.mjs';
import { mysticPuzzle5Port } from './mystic-puzzle-5-port.mjs';
import { voidCuboctahedronPort } from './void-cuboctahedron-port.mjs';
import { voidMastermorphixPort } from './void-mastermorphix-port.mjs';
import { sloppyCubePort } from './sloppy-cube-port.mjs';
import { scaliumPort } from './scalium-port.mjs';
import { octoloid1Port } from './octoloid-1-port.mjs';
import { octoloidVariants } from './octoloid-variants.mjs';
import { GUNNER_PORTS } from './gunner-ports.mjs?v=hexa-ports-1';
import { rcCatalogBySection } from './rc-catalog-data.mjs';

const RC_WAVE_LOADERS = {
  'RC-1': () => import('./rc1-ports.mjs').then(m => m.RC1_PORTS),
  'RC-2': () => import('./rc2-ports.mjs').then(m => m.RC2_PORTS),
  'RC-3': () => import('./rc3-ports.mjs').then(m => m.RC3_PORTS),
  'RC-4': () => import('./rc4-ports.mjs').then(m => m.RC4_PORTS),
  'RC-5': () => import('./rc5-ports.mjs').then(m => m.RC5_PORTS),
  'RC-6': () => import('./rc6-ports.mjs').then(m => m.RC6_PORTS),
  'RC-7': () => import('./rc7-ports.mjs').then(m => m.RC7_PORTS),
  'RC-8': () => import('./rc8-ports.mjs').then(m => m.RC8_PORTS),
  'RC-9': () => import('./rc9-ports.mjs').then(m => m.RC9_PORTS),
  'RC-10': () => import('./rc10-ports.mjs').then(m => m.RC10_PORTS),
  'RC-11': () => import('./rc11-ports.mjs').then(m => m.RC11_PORTS),
  'RC-12': () => import('./rc12-ports.mjs').then(m => m.RC12_PORTS),
  'RC-13': () => import('./rc13-ports.mjs').then(m => m.RC13_PORTS),
  'RC-14': () => import('./rc14-ports.mjs').then(m => m.RC14_PORTS),
  'RC-15': () => import('./rc15-ports.mjs').then(m => m.RC15_PORTS),
  'RC-16': () => import('./rc16-ports.mjs').then(m => m.RC16_PORTS),
  'RC-17': () => import('./rc17-ports.mjs').then(m => m.RC17_PORTS),
  'RC-18': () => import('./rc18-ports.mjs').then(m => m.RC18_PORTS),
  'RC-19': () => import('./rc19-ports.mjs').then(m => m.RC19_PORTS),
  'RC-20': () => import('./rc20-ports.mjs').then(m => m.RC20_PORTS),
  'RC-21': () => import('./rc21-ports.mjs').then(m => m.RC21_PORTS),
  'RC-22': () => import('./rc22-ports.mjs').then(m => m.RC22_PORTS),
  'RC-23': () => import('./rc23-ports.mjs').then(m => m.RC23_PORTS),
  'RC-24': () => import('./rc24-ports.mjs').then(m => m.RC24_PORTS),
  'RC-25': () => import('./rc25-ports.mjs').then(m => m.RC25_PORTS),
  'RC-26': () => import('./rc26-ports.mjs').then(m => m.RC26_PORTS),
  'RC-27': () => import('./rc27-ports.mjs').then(m => m.RC27_PORTS),
  'RC-28': () => import('./rc28-ports.mjs').then(m => m.RC28_PORTS),
  'RC-29': () => import('./rc29-ports.mjs').then(m => m.RC29_PORTS),
  'RC-30': () => import('./rc30-ports.mjs').then(m => m.RC30_PORTS),
  'RC-31': () => import('./rc31-ports.mjs').then(m => m.RC31_PORTS),
  'RC-32': () => import('./rc32-ports.mjs').then(m => m.RC32_PORTS),
  'RC-33': () => import('./rc33-ports.mjs').then(m => m.RC33_PORTS),
  'RC-34': () => import('./rc34-ports.mjs').then(m => m.RC34_PORTS),
  'RC-35': () => import('./rc35-ports.mjs').then(m => m.RC35_PORTS),
  'RC-36': () => import('./rc36-ports.mjs').then(m => m.RC36_PORTS),
  'RC-37': () => import('./rc37-ports.mjs').then(m => m.RC37_PORTS),
  'RC-38': () => import('./rc38-ports.mjs').then(m => m.RC38_PORTS),
  'RC-39': () => import('./rc39-ports.mjs').then(m => m.RC39_PORTS),
  'RC-40': () => import('./rc40-ports.mjs').then(m => m.RC40_PORTS),
  'RC-41': () => import('./rc41-ports.mjs').then(m => m.RC41_PORTS),
  'RC-42': () => import('./rc42-ports.mjs').then(m => m.RC42_PORTS),
  'RC-43': () => import('./rc43-ports.mjs').then(m => m.RC43_PORTS),
  'RC-44': () => import('./rc44-ports.mjs').then(m => m.RC44_PORTS),
  'RC-45': () => import('./rc45-ports.mjs').then(m => m.RC45_PORTS),
  'RC-46': () => import('./rc46-ports.mjs').then(m => m.RC46_PORTS),
  'RC-47': () => import('./rc47-ports.mjs').then(m => m.RC47_PORTS),
  'RC-48': () => import('./rc48-ports.mjs').then(m => m.RC48_PORTS),
  'RC-49': () => import('./rc49-ports.mjs').then(m => m.RC49_PORTS),
  'RC-50': () => import('./rc50-ports.mjs').then(m => m.RC50_PORTS),
  'RC-51': () => import('./rc51-ports.mjs').then(m => m.RC51_PORTS),
  'RC-52': () => import('./rc52-ports.mjs').then(m => m.RC52_PORTS),
  'RC-53': () => import('./rc53-ports.mjs').then(m => m.RC53_PORTS),
};
const rcWaveCache = new Map();
const RC_STUB_ENTRIES = Object.values(rcCatalogBySection).flat().map(([id, name, desc, _aliases, shard, zipPath, wave]) => ({
  id,
  slug: id,
  name,
  title: name,
  family: desc.match(/piece (.+?) twisty puzzle\./)?.[1] || 'Twisty Puzzle',
  shard,
  zipPath,
  rcWave: wave,
  hasSolver: false,
  simulatorOnly: true,
  spec: null,
}));
import { createDynamicSimulator } from './dynamic-simulator.mjs?v=tetragram-port-1';
import { buildProjectedTiles, createCameraBasis, handleCanvasDragTurn, pickTileAt } from './viewport-controller.mjs?v=hexa-ports-1';

const get = id => document.getElementById(id);
const canvas = get('puzzle');
const ctx = canvas.getContext('2d');
const puzzleSelect = get('puzzle-select');
const moveSelect = get('move-select');
const angleSelect = get('angle-select');
const speedInput = get('speed');
const statusEl = get('status');
const metaEl = get('meta');
const historyEl = get('history');

const defaultColors = ['#e94549', '#f08e39', '#4882d8', '#42ad68', '#e9d24c', '#f5f1e7', '#9058ce', '#ed85b7'];
const colorAt = (sim, idx) => sim.palette?.[idx] ?? defaultColors[idx] ?? `hsl(${(idx * 137.508) % 360}, 58%, 55%)`;

const familyOf = entry => {
  const f = entry?.family || entry?.spec?.family || '';
  return (f && String(f) !== 'undefined') ? String(f) : 'Twisty Puzzle';
};
const octoloidFamily = [octoloid1Port, ...octoloidVariants];
const allEntries = [...GUNNER_PORTS, trajberPort, comboctahedronPort, hexagramOctahedronPort, kCubePort, lighthouseCubePort, meltyDPort, mystruncatedCubePort, stickeredTripodPort, triamondPort, pyraminxWithHexagonsPort, spikyDinoPort, quadstarPort, tetragramPort, octicPort, rotocrystalPort, pebbleZockPort, pentanglePort, ufoFtoPort, tetrasectPort, voidPentagonalPrismPort, triaxePort, qboidPort, tetragonPort, mysticPuzzle5Port, voidCuboctahedronPort, voidMastermorphixPort, sloppyCubePort, scaliumPort, ...octoloidFamily, ...bandagePorts(), ...RC_STUB_ENTRIES, ...RC58_NEW_PORTS].filter(e => !RC67_OVERLAY_PORTS.some(r => r.id === e.id) && !RC68_STAGE21_STAGE3_OVERLAY_PORTS.some(r => r.id === e.id) && !RC69_V8_VERIFIED_OVERLAY_PORTS.some(r => r.id === e.id) && !RC70_V8_B0C_OVERLAY_PORTS.some(r => r.id === e.id)).concat(RC67_OVERLAY_PORTS, RC68_STAGE21_STAGE3_OVERLAY_PORTS, RC69_V8_VERIFIED_OVERLAY_PORTS, RC70_V8_B0C_OVERLAY_PORTS);
let currentRawSpec = GUNNER_PORTS[0].spec;
let sim = createDynamicSimulator(currentRawSpec);
let yaw = 0.68, pitch = 0.48, zoom = 1.0;
let projectedTiles = [];
let camera = null;
let drag = null;
let playback = null;
let undoStack = [];
const solveButton = get('solve');
const solveStatus = get('solve-status');
const legacySolveIds = new Set(allEntries.filter(canSolveBandage).map(e => e.id));
const solverScopeModeOf = id => legacySolveIds.has(id) ? 'legacy-bandaged3' : getV3SolverScopeMode(id);
const solveIds = new Set(allEntries.filter(e => Boolean(solverScopeModeOf(e.id))).map(e => e.id));
let solving = false;

function resolveLegalReplayMove(s, move) {
  const wantW = wrapPi(move.angle);
  const bm = s.moves.find(m => m.axisNo === move.axisNo && m.layer === move.layer);
  if (bm) {
    const opt = s.options(bm).find(c => Math.abs(wrapPi(c.angle - wantW)) < 1e-4);
    if (opt) return opt;
  }
  return s.legalMoves().find(m => m.axisNo === move.axisNo && m.layer === move.layer && Math.abs(wrapPi(m.angle - wantW)) < 1e-4) ?? null;
}

let sharedSolveWorker = null;
let lastSolveTelemetry = null;

function getSharedSolveWorker() {
  if (!sharedSolveWorker) {
    sharedSolveWorker = new Worker(new URL('./bandaged-solve-worker.mjs?v=rc74-batch2-1347', import.meta.url), { type: 'module' });
  }
  return sharedSolveWorker;
}

function resetSharedSolveWorker() {
  if (sharedSolveWorker) {
    sharedSolveWorker.terminate();
    sharedSolveWorker = null;
  }
}

function requestSolution(id, snapshot, rawSpec, onProgress = null) {
  return new Promise((resolve, reject) => {
    const worker = getSharedSolveWorker();
    const progressMessages = [];
    const cleanup = () => {
      clearTimeout(timer);
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
    };
    const fail = err => {
      cleanup();
      resetSharedSolveWorker();
      reject(err);
    };
    const timer = setTimeout(() => fail(new Error('Search budget exhausted')), 30000);
    worker.onmessage = event => {
      const msg = event?.data;
      if (msg && msg.type === 'progress') {
        progressMessages.push(msg);
        if (onProgress) onProgress(msg);
        return;
      }
      cleanup();
      resolve({ ...msg, progressMessages });
    };
    worker.onerror = err => fail(new Error(err?.message || 'Worker error'));
    worker.onmessageerror = () => fail(new Error('Worker message error'));
    const payload = rawSpec !== undefined ? { id, snapshot, rawSpec } : { id, snapshot };
    worker.postMessage(payload);
  });
}

solveButton.onclick = async () => {
  if (solving || playback || !solveIds.has(puzzleSelect.value)) return;
  if (sim.isSolved()) {
    solveStatus.textContent = 'Already solved.';
    return;
  }
  solving = true;
  solveStatus.textContent = 'Finding a solution…';
  syncControls();
  try {
    const snapshot = {
      framePose: Array.from(sim.getFramePose()),
      partPoses: sim.getPartPoses().map(p => Array.from(p)),
    };
    const isLegacy = legacySolveIds.has(puzzleSelect.value);
    const solData = await requestSolution(puzzleSelect.value, snapshot, isLegacy ? undefined : currentRawSpec, prog => {
      if (prog?.detail) solveStatus.textContent = prog.detail;
    });
    lastSolveTelemetry = {
      id: puzzleSelect.value,
      lane: solData?.lane ?? null,
      batch: solData?.batch ?? null,
      mode: solData?.mode ?? null,
      movesCount: solData?.moves?.length ?? 0,
      solverCacheHit: Boolean(solData?.solverCacheHit),
      stabilizerCacheHit: Boolean(solData?.stabilizerCacheHit),
      buildMs: solData?.buildMs ?? null,
      solveMs: solData?.solveMs ?? null,
      progressEventsEmitted: solData?.progressEventsEmitted ?? 0,
      progressMessages: solData?.progressMessages ?? [],
      stabilizerCacheStats: solData?.stabilizerCacheStats ?? null,
    };
    if (!solData || solData.ok === false || solData.error) {
      const errMsg = solData?.error || 'Worker contract failure';
      solveStatus.textContent = 'Solver worker error: ' + errMsg;
      console.error('[solver-worker]', errMsg);
      return;
    }
    const moves = solData.moves;
    if (!moves?.length) {
      solveStatus.textContent = solverScopeModeOf(puzzleSelect.value) === 'v3-bounded-regular-subgroup'
        ? 'Outside bounded regular-subgroup solver scope (deep jumbling declined).'
        : 'No verified solution found.';
      return;
    }
    if (moves.length <= 40) {
      for (const [i, move] of moves.entries()) {
        const legal = resolveLegalReplayMove(sim, move);
        if (!legal) throw new Error('Replay diverged');
        solveStatus.textContent = 'Playing move ' + (i + 1) + ' of ' + moves.length;
        if (!await new Promise(resolve => animateTurn(legal, true, resolve))) throw new Error('Replay blocked');
      }
    } else {
      const batchSize = Math.max(2, Math.ceil(moves.length / 36));
      for (let i = 0; i < moves.length; i += batchSize) {
        const end = Math.min(moves.length, i + batchSize);
        for (let j = i; j < end; j++) {
          const legal = resolveLegalReplayMove(sim, moves[j]);
          if (!legal) throw new Error('Replay diverged');
          const prepared = sim.prepare(legal, 1);
          if (!prepared) throw new Error('Replay blocked');
          sim.turn(prepared, 1);
          undoStack.push(prepared);
        }
        solveStatus.textContent = 'Playing move ' + end + ' of ' + moves.length;
        syncControls();
        draw();
        await new Promise(resolve => requestAnimationFrame(() => resolve()));
      }
    }
    solveStatus.textContent = sim.isSolved() ? 'Solved in ' + moves.length + ' moves.' : 'Replay did not solve this state.';
  } catch {
    solveStatus.textContent = 'Could not complete the solve.';
  } finally {
    solving = false;
    syncControls();
  }
};


function addDarkBodies(sim, spec) {
  if (!spec.showCutFaces && !/^(hexa|bandaged)-/.test(spec.id)) return;
  sim.hideHomeCutFaces = spec.hideHomeCutFaces === true;
  sim.bodyTiles = sim.parts.flatMap((part, index) => part.visible
    ? part.faces.filter(f => f.color < 0).map(f => ({
      id: -1, part: index, polygon: f.polygon,
      normal: f.normal ?? polygonNormal(f.polygon), center: polygonCentroid(f.polygon),
    }))
    : []);
}
function drawPath(polygons) {
  ctx.beginPath();
  for (const poly of polygons) {
    if (!poly.length) continue;
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    ctx.closePath();
  }
}

function draw() {
  const w = canvas.clientWidth || 800;
  const h = canvas.clientHeight || 600;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  camera = createCameraBasis(yaw, pitch, zoom, w, h);
  const active = playback?.current ?? null;
  const fraction = playback?.fraction ?? 0;
  const drawSim = sim.hideHomeCutFaces && !active && !sim.isJumbled()
    ? { ...sim, bodyTiles: null } : sim;
  projectedTiles = buildProjectedTiles(drawSim, camera, active, fraction);

  for (const entry of projectedTiles) {
    drawPath(entry.screen);
    ctx.fillStyle = entry.id < 0 ? 'rgb(' + [46, 52, 63].map(c => Math.round(c * (1 - entry.shade))).join(',') + ')' : '#14191f';
    ctx.fill();
    if (entry.id < 0) continue;
    drawPath(entry.sticker);
    ctx.fillStyle = colorAt(sim, sim.state[entry.id]);
    ctx.fill();
    ctx.fillStyle = `rgba(4, 10, 20, ${entry.shade})`;
    ctx.fill();
  }
}

function syncControls(preferFirstLegal = false) {
  solveButton.hidden = !solveIds.has(puzzleSelect.value);
  solveButton.disabled = solving || Boolean(playback);
  puzzleSelect.disabled = solving || Boolean(playback);
  get('reset').disabled = solving || Boolean(playback);
  get('scramble').disabled = solving || Boolean(playback);
  const legal = sim.legalMoves();
  const prevIdx = Number(moveSelect.value) || 0;
  let firstLegalIdx = -1;
  moveSelect.replaceChildren(...sim.moves.map((m, i) => {
    const opts = sim.options(m);
    if (firstLegalIdx < 0 && opts.length > 0) firstLegalIdx = i;
    const tag = opts.length === 0 ? ' [blocked]' : opts[0].turnWithAxes ? ' [moves axes]' : '';
    return new Option(`${m.name}${tag}`, i);
  }));
  if (preferFirstLegal && firstLegalIdx >= 0) {
    moveSelect.value = firstLegalIdx;
  } else if (prevIdx >= 0 && prevIdx < sim.moves.length) {
    moveSelect.value = prevIdx;
  }
  syncAngles();

  const solved = sim.isSolved();
  const jumbled = sim.isJumbled();
  statusEl.textContent = solved ? 'Solved' : jumbled ? 'Active / State-changed' : 'Scrambled';
  const fam = familyOf({ spec: sim.spec });
  metaEl.textContent = `${fam} · ${sim.parts.length} parts · ${sim.axes.length} axes · ${legal.length} legal stops`;
  get('undo').disabled = undoStack.length === 0 || solving || Boolean(playback);
  historyEl.textContent = `Moves: ${undoStack.length}`;
}

function syncAngles() {
  const m = sim.moves[Number(moveSelect.value)];
  const opts = m ? sim.options(m) : [];
  angleSelect.replaceChildren(...opts.map((o, i) => {
    const deg = Math.round((o.angle * 1800) / Math.PI) / 10;
    return new Option(`${deg > 0 ? '+' : ''}${deg}°`, i);
  }));
  if (!opts.length) angleSelect.add(new Option('Blocked', -1));
  const disabled = !opts.length || solving || Boolean(playback);
  angleSelect.disabled = disabled;
  get('turn').disabled = disabled;
  get('reverse').disabled = disabled;
}

function animateTurn(move, recordUndo = true, complete = null) {
  if (playback || !move || (solving && !complete)) { complete?.(false); return; }
  const prepared = sim.prepare(move, 1);
  if (!prepared) {
    statusEl.textContent = 'Blocked in current state';
    complete?.(false);
    return;
  }
  const speed = Math.max(0.5, Number(speedInput.value) || 6);
  const duration = 1000 / speed;
  const start = performance.now();
  if (!solving) solveStatus.textContent = '';
  playback = { current: prepared, fraction: 0 };
  syncControls();

  function step(now) {
    const raw = Math.min(1, (now - start) / duration);
    playback.fraction = raw * raw * (3 - 2 * raw);
    draw();
    if (raw < 1) {
      requestAnimationFrame(step);
      return;
    }
    playback = null;
    sim.turn(prepared, 1);
    if (recordUndo) undoStack.push(prepared);
    syncControls();
    draw();
    complete?.(true);
  }
  requestAnimationFrame(step);
}

let loadedPuzzleId = null;

async function selectPuzzle(entryId) {
  const entry = allEntries.find(e => e.id === entryId);
  if (!entry || solving || playback) return;
  loadedPuzzleId = null;
  solveStatus.textContent = '';
  let spec = entry.spec;
  if (!spec && entry.rcWave && RC_WAVE_LOADERS[entry.rcWave]) {
    if (!rcWaveCache.has(entry.rcWave)) rcWaveCache.set(entry.rcWave, RC_WAVE_LOADERS[entry.rcWave]());
    const wavePorts = await rcWaveCache.get(entry.rcWave);
    const found = wavePorts.find(p => p.id === entry.id);
    if (found) {
      spec = found.spec;
      entry.spec = spec;
      entry.family = found.family || entry.family;
    }
  }
  if (!spec && entry.url) {
    const res = await fetch(entry.url);
    spec = await res.json();
    entry.spec = spec;
  }
  currentRawSpec = spec;
  sim = createDynamicSimulator(spec);
  addDarkBodies(sim, spec);
  get('puzzle-title').textContent = entry.name; document.title = entry.name + ' | Cube Lab'; puzzleSelect.value = entry.id;
  undoStack = [];
  syncControls(true);
  draw();
  loadedPuzzleId = entry.id;
}

puzzleSelect.onchange = () => {
  const url = new URL(location.href);
  if (octoloidFamily.some(e => e.id === puzzleSelect.value || e.id === url.searchParams.get('puzzle'))) {
    url.searchParams.set('puzzle', puzzleSelect.value);
    history.replaceState(null, '', url);
  }
  selectPuzzle(puzzleSelect.value);
};
moveSelect.onchange = syncAngles;
get('turn').onclick = () => {
  const m = sim.moves[Number(moveSelect.value)];
  const opts = m ? sim.options(m) : [];
  const chosen = opts[Number(angleSelect.value)] ?? sim.prepare(m, 1);
  if (chosen) animateTurn(chosen);
};
get('reverse').onclick = () => {
  const m = sim.moves[Number(moveSelect.value)];
  const prep = m ? sim.prepare(m, -1) : null;
  if (prep) animateTurn(prep);
};
get('undo').onclick = () => {
  if (solving || playback) return;
  const last = undoStack.pop();
  if (!last) return;
  animateTurn({ ...last, angle: Math.abs(Math.abs(last.angle) - Math.PI) < 1e-8 ? last.angle : -last.angle }, false);
};
get('reset').onclick = () => {
  if (playback || solving) return;
  solveStatus.textContent = '';
  sim.reset();
  undoStack = [];
  syncControls(true);
  draw();
};
get('scramble').onclick = () => {
  if (playback || solving) return;
  solveStatus.textContent = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    const startLen = undoStack.length;
    for (let i = 0; i < 15; i++) {
      const legal = sim.legalMoves();
      if (!legal.length) break;
      const pick = legal[Math.floor(Math.random() * legal.length)];
      sim.turn(pick, 1);
      undoStack.push(pick);
    }
    if (!sim.isSolved() || startLen > 0) break;
    sim.reset();
    undoStack = [];
  }
  syncControls();
  draw();
};

const eventPt = e => {
  const r = canvas.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};

canvas.onpointerdown = e => {
  if (playback || solving) return;
  canvas.setPointerCapture(e.pointerId);
  const pt = eventPt(e);
  const hit = e.button === 0 ? pickTileAt(projectedTiles, pt[0], pt[1]) : null;
  drag = { start: pt, last: pt, hit };
};

canvas.onpointermove = e => {
  if (!drag || drag.hit) return;
  const pt = eventPt(e);
  yaw += (pt[0] - drag.last[0]) * 0.01;
  pitch = Math.max(-1.55, Math.min(1.55, pitch + (pt[1] - drag.last[1]) * 0.01));
  drag.last = pt;
  draw();
};

canvas.onpointerup = e => {
  if (!drag) return;
  const up = eventPt(e);
  const currentDrag = drag;
  drag = null;
  if (!currentDrag.hit || playback || solving) return;
  const result = handleCanvasDragTurn(sim, projectedTiles, camera, currentDrag.start, up, e.shiftKey);
  if (result?.move) {
    const idx = sim.moves.findIndex(m => m.axisNo === result.move.axisNo && m.layer === result.move.layer);
    if (idx >= 0) {
      moveSelect.value = idx;
      syncAngles();
    }
    animateTurn(result.move);
  } else {
    statusEl.textContent = 'Move blocked or no matching cut on sticker';
  }
};

canvas.addEventListener('wheel', e => {
  e.preventDefault();
  zoom = Math.max(0.4, Math.min(10, zoom * Math.exp(-e.deltaY * 0.001)));
  draw();
}, { passive: false });

new ResizeObserver(draw).observe(canvas);

async function init() {

  const familyOptions = document.createElement('optgroup');
  familyOptions.label = 'Octoloid';
  const visible = e => e.family === 'pCubes source' ? rc58Admitted.has(e.id) : includeAuditedRoute('dynamic-ports/?puzzle=' + e.id);
  familyOptions.append(...octoloidFamily.filter(visible).map(e => new Option(e.name, e.id)));
  puzzleSelect.replaceChildren(...allEntries.flatMap(e => {
    if (e === octoloid1Port) return familyOptions.children.length ? [familyOptions] : [];
    if (octoloidVariants.includes(e) || !visible(e)) return [];
    return [new Option(`[${familyOf(e)}] ${e.name}`, e.id)];
  }));
  const requested = new URLSearchParams(location.search).get('puzzle');
  const direct = allEntries.find(e => e.id === requested);
  if (direct && !visible(direct)) {
    const archived = new Option(direct.name + ' (archived route)', direct.id);
    archived.disabled = true;
    puzzleSelect.append(archived);
  }
  await selectPuzzle((direct ?? allEntries.find(visible)).id);
  window.__cubeLabDynamic = {
    entryCount: allEntries.length, solverScopeCount: solveIds.size, solverScopeMode: () => solverScopeModeOf(puzzleSelect.value), solveButtonHidden: () => solveButton.hidden,
    renderedTiles: () => projectedTiles.length,
    loadedPuzzleId: () => loadedPuzzleId,
    lastSolveTelemetry: () => lastSolveTelemetry,
    findLegalDragPoints() {
      if (!sim || !camera) return null;
      const r = canvas.getBoundingClientRect();
      const vis = projectedTiles.filter(t => t.id >= 0);
      let fallback = null;
      for (let i = vis.length - 1; i >= 0; i--) {
        const c2d = camera.project(vis[i].center);
        const sx = r.left + c2d[0], sy = r.top + c2d[1];
        if (c2d[0] < 8 || c2d[0] > r.width - 8 || c2d[1] < 8 || c2d[1] > r.height - 8) continue;
        if (sx < 4 || sx > window.innerWidth - 4 || sy < 4 || sy > window.innerHeight - 4) continue;
        for (const [dx, dy] of [[42, 0], [0, 42], [-42, 0], [0, -42]]) {
          const res = handleCanvasDragTurn(sim, projectedTiles, camera, c2d, [c2d[0] + dx, c2d[1] + dy], false);
          if (res?.move) {
            const pts = { sx, sy, ex: sx + dx, ey: sy + dy };
            if (!fallback) fallback = pts;
            sim.turn(res.move, 1);
            const changed = !sim.isSolved();
            const invAngle = Math.abs(Math.abs(res.move.angle) - Math.PI) < 1e-7 ? res.move.angle : -res.move.angle;
            sim.turn({ axisNo: res.move.axisNo, layers: res.move.movingLayers, angle: invAngle }, 1);
            if (changed) return pts;
          }
        }
      }
      return fallback;
    },
  };
}

init();
