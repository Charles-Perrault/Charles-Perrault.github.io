import { polygonNormal, polygonCentroid } from './math3d.mjs';
import { bandagePorts } from './bandage-ports.mjs?v=2';
import { GUNNER_PORTS } from './gunner-ports.mjs?v=hexa-ports-1';
import { createDynamicSimulator } from './dynamic-simulator.mjs';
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

const allEntries = [...GUNNER_PORTS, ...bandagePorts()];
let sim = createDynamicSimulator(GUNNER_PORTS[0].spec);
let yaw = 0.68, pitch = 0.48, zoom = 1.0;
let projectedTiles = [];
let camera = null;
let drag = null;
let playback = null;
let undoStack = [];

function addDarkBodies(sim, spec) {
  if (!/^(hexa|bandaged)-/.test(spec.id)) return;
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
  projectedTiles = buildProjectedTiles(sim, camera, active, fraction);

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
  get('undo').disabled = undoStack.length === 0 || Boolean(playback);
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
  const disabled = !opts.length || Boolean(playback);
  angleSelect.disabled = disabled;
  get('turn').disabled = disabled;
  get('reverse').disabled = disabled;
}

function animateTurn(move, recordUndo = true) {
  if (playback || !move) return;
  const prepared = sim.prepare(move, 1);
  if (!prepared) {
    statusEl.textContent = 'Blocked in current state';
    return;
  }
  const speed = Math.max(0.5, Number(speedInput.value) || 6);
  const duration = 1000 / speed;
  const start = performance.now();
  playback = { current: prepared, fraction: 0 };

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
  }
  requestAnimationFrame(step);
}

async function selectPuzzle(entryId) {
  const entry = allEntries.find(e => e.id === entryId);
  if (!entry) return;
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

puzzleSelect.onchange = () => selectPuzzle(puzzleSelect.value);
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
  const last = undoStack.pop();
  if (!last) return;
  animateTurn({ ...last, angle: Math.abs(Math.abs(last.angle) - Math.PI) < 1e-8 ? last.angle : -last.angle }, false);
};
get('reset').onclick = () => {
  if (playback) return;
  sim.reset();
  undoStack = [];
  syncControls();
  draw();
};
get('scramble').onclick = () => {
  if (playback) return;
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
  if (playback) return;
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
  if (!currentDrag.hit || playback) return;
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

  puzzleSelect.replaceChildren(...allEntries.map(e => new Option(`[${e.family}] ${e.name}`, e.id)));
  const requested = new URLSearchParams(location.search).get('puzzle');
  await selectPuzzle(allEntries.some(e => e.id === requested) ? requested : allEntries[0].id);
}

init();
