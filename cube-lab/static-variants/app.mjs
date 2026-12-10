// Browser route for shard 4/10 (k=3) static puzzles. Canvas 2D renderer with
// drag-to-turn via the public cube-lab gesture helper.
import { bindCanvasTurns, dragDirection, projectedTurnTangent, canvasHitTest } from '../canvas-turn-gesture.mjs';
import { StaticAxisPuzzle, mat3Vec, mat3Mul, rotationMatrix } from './static-engine.mjs';
import { PUZZLES, PUZZLE_BY_ID, ARCHIVE } from './puzzles.mjs';
import { PUZZLE_BY_ID as SHAPE_VARIANTS } from './shape-variants.mjs?v=1';
import { Batch2Puzzle } from './shape-frame-engine.mjs?v=1';

const params = new URLSearchParams(location.search);
const requested = params.get('puzzle');
const isShapeVariant = Object.hasOwn(SHAPE_VARIANTS, requested);
const known = isShapeVariant || Object.hasOwn(PUZZLE_BY_ID, requested);
const def = isShapeVariant ? SHAPE_VARIANTS[requested] : known ? PUZZLE_BY_ID[requested] : PUZZLES[0];
const Engine = isShapeVariant ? Batch2Puzzle : StaticAxisPuzzle;
const engine = new Engine(def);

const canvas = document.getElementById('cube-canvas');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
$('cube-dimensions').textContent = def.name;
document.title = `${def.name} · Cube Playground`;
for (const a of document.querySelectorAll('.shard-picker a')) {
  if (new URL(a.href).searchParams.get('puzzle') === def.id) a.setAttribute('aria-current', 'page');
}
$('shard-source').textContent = `Source: pCubes.zip (sha256 ${ARCHIVE.sha256.slice(0, 12)}…) entry #${def.source.index} “${def.source.path}” sha256 ${def.source.sha256.slice(0, 12)}…`;
canvas.setAttribute('aria-label', `${def.name}. Drag a piece to turn it. Drag the background or right-drag to orbit.`);

const rotX = a => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
const rotY = a => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
const HOME_VIEW = mat3Mul(rotX(0.55), rotY(-0.75));
let view = HOME_VIEW.slice();
const DIST = 5;
let cssW = 1, cssH = 1, unitPx = 1;

const history = [];
let anim = null;
let solving = false;
let solverWorker;
let currentRequest = 0;
const canSolve = !isShapeVariant && ['four-corners', 'x-block'].includes(def.id);
const solveButton = $('solve-cube');
solveButton.hidden = !canSolve;
$('simulator-only').hidden = canSolve;
let lastMove = null;
let hitTest = canvasHitTest(1, 1);

function resize() {
  const box = canvas.getBoundingClientRect();
  cssW = Math.max(1, box.width); cssH = Math.max(1, box.height);
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  unitPx = 0.42 * Math.min(cssW, cssH);
  draw();
}

const toView = p => mat3Vec(view, p);
function clip(p) {
  const v = toView(p), w = DIST - v[2];
  return [v[0] * unitPx * DIST * 2 / cssW, v[1] * unitPx * DIST * 2 / cssH, 0, w];
}
const projectScreen = p => { const [x, y, , w] = clip(p); return [(1 + x / w) * cssW / 2, (1 - y / w) * cssH / 2]; };

function partRotation(part) {
  let R = engine.rotationOf(part);
  if (anim && anim.moving.has(part)) {
    const frac = Math.min(1, (performance.now() - anim.t0) / anim.duration);
    R = mat3Mul(rotationMatrix(anim.axis, -anim.angle * (1 - frac)), R);
  }
  return R;
}

function faces() {
  const out = [];
  for (const part of engine.parts) {
    const R = partRotation(part.index);
    part.faces.forEach((f, fi) => {
      const pts = f.pts.map(p => mat3Vec(R, p));
      const c = mat3Vec(R, f.centroid), n = mat3Vec(R, f.normal);
      const vc = toView(c), vn = toView(n);
      const facing = vn[0] * -vc[0] + vn[1] * -vc[1] + vn[2] * (DIST - vc[2]);
      if (facing <= 1e-9) return;
      out.push({ part: part.index, face: fi, color: f.color, pts, centroid: c, depth: DIST - vc[2] });
    });
  }
  return out.sort((a, b) => b.depth - a.depth);
}

function draw() {
  ctx.clearRect(0, 0, cssW, cssH);
  hitTest = canvasHitTest(cssW, cssH);
  for (const f of faces()) {
    const scr = f.pts.map(projectScreen);
    ctx.beginPath(); scr.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    ctx.fillStyle = '#20252d'; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = '#0d1014'; ctx.stroke();
    if (f.color) {
      const [cx, cy] = projectScreen(f.centroid);
      ctx.beginPath();
      scr.forEach(([x, y], i) => { const px = cx + (x - cx) * 0.88, py = cy + (y - cy) * 0.88; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
      ctx.closePath(); ctx.fillStyle = f.color; ctx.fill();
    }
    hitTest.add(f.pts.map(clip), { part: f.part, face: f.face, color: f.color, point: f.centroid });
  }
}

function frame() {
  draw();
  if (anim && performance.now() - anim.t0 < anim.duration) requestAnimationFrame(frame);
  else { anim = null; draw(); }
}

function updateStatus(message) {
  const solved = engine.isSolved();
  $('cube-status').textContent = solved ? 'Solved' : 'Scrambled';
  $('moves-applied').textContent = String(history.length);
  if (message) $('status-message').textContent = message;
}

function applyMove(move, { record = true, animate = true } = {}) {
  const check = engine.check(move);
  if (!check.legal) { updateStatus(`Blocked: ${check.reason}`); return false; }
  engine.turn(move);
  lastMove = move;
  if (record) history.push(move);
  if (animate) {
    anim = { axis: engine.axes[move.axis].normal, angle: engine.angleOf(move), moving: new Set(check.moving), t0: performance.now(), duration: 160 };
    requestAnimationFrame(frame);
  } else draw();
  const deg = Math.round(engine.angleOf(move) * 180 / Math.PI);
  updateStatus(`Axis ${move.axis + 1}, layer ${move.layer}, ${deg > 0 ? '+' : ''}${deg}°`);
  return true;
}

// Choose the axis whose projected turn tangent at the grabbed point best matches the drag.
function chooseTurn(target, drag) {
  let best = null;
  for (const ax of engine.axes) {
    const layer = engine.layerOf(ax.index, target.part);
    if (layer === null) continue;
    const move = { axis: ax.index, layer, dir: 1 };
    if (!engine.check(move).legal) continue;
    const point = mat3Vec(engine.rotationOf(target.part), engine.parts[target.part].faces[target.face].centroid);
    const tangent = projectedTurnTangent(projectScreen, point, ax.normal);
    const mag = Math.hypot(...tangent);
    if (mag < 2) continue;
    const score = Math.abs(drag.dx * tangent[0] + drag.dy * tangent[1]) / (mag * Math.hypot(drag.dx, drag.dy));
    if (!best || score > best.score) best = { score, move: { ...move, dir: dragDirection(drag, tangent) }, tangent };
  }
  return best;
}

bindCanvasTurns(canvas, {
  direct: true,
  pick: (x, y) => hitTest.hit(x, y) ?? null,
  turn: (target, drag) => {
    const choice = chooseTurn(target, drag);
    if (anim || solving) return;
    if (!choice) { updateStatus('No legal turn for that drag'); return; }
    applyMove(choice.move);
  },
  orbit: (dx, dy) => { view = mat3Mul(rotX(dy * 0.008), mat3Mul(rotY(dx * 0.008), view)); draw(); },
});

$('instant').addEventListener('click', () => {
  if (solving) return;
  anim = null;
  for (let i = 0; i < 25; i++) {
    const legal = engine.legalMoves();
    if (!legal.length) break;
    applyMove(legal[Math.floor(Math.random() * legal.length)], { animate: false });
  }
  updateStatus('Scrambled with 25 random legal moves');
});
$('undo').addEventListener('click', () => {
  if (solving) return;
  const m = history.pop();
  if (!m) return;
  applyMove(StaticAxisPuzzle.inverse(m), { record: false });
  updateStatus('Undid last move');
});
$('reset').addEventListener('click', () => { if (solving) return; engine.reset(); history.length = 0; anim = null; draw(); updateStatus('Reset'); });
async function solveCurrent() {
  if (!canSolve || solving) return;
  if (anim) { updateStatus('Wait for the current turn to finish'); return; }
  if (engine.isSolved()) { updateStatus('Already solved'); return; }
  solving = true;
  const controls = [solveButton, $('instant'), $('undo'), $('reset')];
  controls.forEach(button => { button.disabled = true; });
  updateStatus('Finding a shortest solution…');
  try {
    solverWorker ??= new Worker(new URL('./static-solve-worker.mjs?v=1', import.meta.url), { type: 'module' });
    const request = ++currentRequest;
    const snapshot = engine.snapshot();
    const moves = await new Promise((resolve, reject) => {
      let timeout;
      const cleanup = () => {
        clearTimeout(timeout);
        solverWorker.removeEventListener('message', message);
        solverWorker.removeEventListener('error', failure);
      };
      const failure = () => { cleanup(); solverWorker.terminate(); solverWorker = undefined; reject(new Error('Solver worker failed')); };
      const message = event => {
        if (event.data.request !== request) return;
        cleanup();
        if (event.data.error) reject(new Error(event.data.error));
        else resolve(event.data.moves);
      };
      solverWorker.addEventListener('message', message);
      solverWorker.addEventListener('error', failure);
      timeout = setTimeout(failure, 30000);
      solverWorker.postMessage({ request, id: def.id, snapshot });
    });
    // Guard the exact state that is being shown before applying any move.
    const shadow = new StaticAxisPuzzle(def);
    shadow.restore(engine.snapshot());
    if (!Array.isArray(moves) || !moves.every(move => shadow.turn(move)) || !shadow.isSolved()) {
      throw new Error('The proposed solution did not solve this state');
    }
    for (const move of moves) {
      if (!applyMove(move)) throw new Error('A playback turn was blocked');
      await new Promise(resolve => {
        const wait = () => anim ? requestAnimationFrame(wait) : resolve();
        requestAnimationFrame(wait);
      });
    }
    updateStatus('Solved optimally in ' + moves.length + (moves.length === 1 ? ' turn' : ' turns'));
  } catch (error) {
    updateStatus('Could not solve: ' + error.message);
  } finally {
    controls.forEach(button => { button.disabled = false; });
    solving = false;
  }
}
solveButton.addEventListener('click', solveCurrent);
$('view').addEventListener('click', () => { view = HOME_VIEW.slice(); draw(); });
window.addEventListener('resize', resize);
resize();
updateStatus(requested && !known ? `Unknown puzzle “${requested}”; showing ${def.name}` : 'Ready to turn');

// Test hook (read-only helpers; used by browser-drag.test.cjs).
if (params.has('debug')) window.__shard4k3 = {
  id: def.id,
  engine,
  get lastMove() { return lastMove; },
  get animating() { return anim != null; },
  pickAt: (x, y) => hitTest.hit(x, y) ?? null,
  visibleStickers: () => faces().filter(f => f.color).map(f => ({ part: f.part, face: f.face, color: f.color, screen: projectScreen(f.centroid) })),
  tangentFor: (part, face, axis) => projectedTurnTangent(projectScreen, mat3Vec(engine.rotationOf(part), engine.parts[part].faces[face].centroid), engine.axes[axis].normal),
  chooseTurn: (part, face, dx, dy) => chooseTurn({ part, face }, { dx, dy }),
};
