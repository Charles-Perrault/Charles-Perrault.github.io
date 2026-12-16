import { canSolveBandage } from './bandaged-solver-scope.mjs?v=2';
import { polygonNormal, polygonCentroid } from './math3d.mjs';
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

const octoloidFamily = [octoloid1Port, ...octoloidVariants];
const allEntries = [...GUNNER_PORTS, trajberPort, comboctahedronPort, hexagramOctahedronPort, kCubePort, lighthouseCubePort, meltyDPort, mystruncatedCubePort, stickeredTripodPort, triamondPort, pyraminxWithHexagonsPort, spikyDinoPort, quadstarPort, tetragramPort, octicPort, rotocrystalPort, pebbleZockPort, pentanglePort, ufoFtoPort, tetrasectPort, voidPentagonalPrismPort, triaxePort, qboidPort, tetragonPort, mysticPuzzle5Port, voidCuboctahedronPort, voidMastermorphixPort, sloppyCubePort, scaliumPort, ...octoloidFamily, ...bandagePorts()];
let sim = createDynamicSimulator(GUNNER_PORTS[0].spec);
let yaw = 0.68, pitch = 0.48, zoom = 1.0;
let projectedTiles = [];
let camera = null;
let drag = null;
let playback = null;
let undoStack = [];
const solveButton = get('solve');
const solveStatus = get('solve-status');
const solveIds = new Set(allEntries.filter(canSolveBandage).map(e => e.id));
let solving = false;

function requestSolution(id, snapshot) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./bandaged-solve-worker.mjs?v=2', import.meta.url), { type: 'module' });
    const finish = callback => value => {
      clearTimeout(timer);
      worker.terminate();
      callback(value);
    };
    const fail = finish(reject);
    const timer = setTimeout(() => fail(new Error('Search budget exhausted')), 20000);
    worker.onmessage = finish(event => resolve(event.data.moves));
    worker.onerror = fail;
    worker.onmessageerror = fail;
    worker.postMessage({ id, snapshot });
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
    const moves = await requestSolution(puzzleSelect.value, snapshot);
    if (!moves?.length) {
      solveStatus.textContent = 'No verified solution found.';
      return;
    }
    for (const [i, move] of moves.entries()) {
      const legal = sim.legalMoves().find(m => m.axisNo === move.axisNo &&
        m.layer === move.layer && Math.abs(m.angle - move.angle) < 1e-5);
      if (!legal) throw new Error('Replay diverged');
      solveStatus.textContent = 'Playing move ' + (i+1) + ' of ' + moves.length;
      if (!await new Promise(resolve => animateTurn(legal, true, resolve))) throw new Error('Replay blocked');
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

function syncControls() {
  solveButton.hidden = !solveIds.has(puzzleSelect.value);
  solveButton.disabled = solving || Boolean(playback);
  puzzleSelect.disabled = solving || Boolean(playback);
  get('reset').disabled = solving || Boolean(playback);
  get('scramble').disabled = solving || Boolean(playback);
  const legal = sim.legalMoves();
  const prevIdx = Number(moveSelect.value) || 0;
  moveSelect.replaceChildren(...sim.moves.map((m, i) => {
    const opts = sim.options(m);
    const tag = opts.length === 0 ? ' [blocked]' : opts[0].turnWithAxes ? ' [moves axes]' : '';
    return new Option(`${m.name}${tag}`, i);
  }));
  if (prevIdx >= 0 && prevIdx < sim.moves.length) moveSelect.value = prevIdx;
  syncAngles();

  const solved = sim.isSolved();
  const jumbled = sim.isJumbled();
  statusEl.textContent = solved ? 'Solved' : jumbled ? 'Active / State-changed' : 'Scrambled';
  metaEl.textContent = `${sim.spec.family} · ${sim.parts.length} parts · ${sim.axes.length} axes · ${legal.length} legal stops`;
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

async function selectPuzzle(entryId) {
  const entry = allEntries.find(e => e.id === entryId);
  if (!entry || solving || playback) return;
  solveStatus.textContent = '';
  let spec = entry.spec;
  if (!spec && entry.url) {
    const res = await fetch(entry.url);
    spec = await res.json();
    entry.spec = spec;
  }
  sim = createDynamicSimulator(spec);
  addDarkBodies(sim, spec);
  get('puzzle-title').textContent = entry.name; document.title = entry.name + ' | Cube Lab'; puzzleSelect.value = entry.id;
  undoStack = [];
  syncControls();
  draw();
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
  syncControls();
  draw();
};
get('scramble').onclick = () => {
  if (playback || solving) return;
  solveStatus.textContent = '';
  for (let i = 0; i < 15; i++) {
    const legal = sim.legalMoves();
    if (!legal.length) break;
    const pick = legal[Math.floor(Math.random() * legal.length)];
    sim.turn(pick, 1);
    undoStack.push(pick);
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
  familyOptions.append(...octoloidFamily.map(e => new Option(e.name, e.id)));
  puzzleSelect.replaceChildren(...allEntries.flatMap(e => {
    if (e === octoloid1Port) return [familyOptions];
    if (octoloidVariants.includes(e)) return [];
    return [new Option(`[${e.family}] ${e.name}`, e.id)];
  }));
  const requested = new URLSearchParams(location.search).get('puzzle');
  await selectPuzzle(allEntries.some(e => e.id === requested) ? requested : allEntries[0].id);
}

init();
