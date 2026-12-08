import { bindCanvasTurns, canvasHitTest, dragDirection, projectedTurnTangent } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { SuperXCube, restoreSnapshot } from './model.mjs?v=1';
import { createSolutionProgress } from '../solution-progress.mjs';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { formatTurn } from '../cube.mjs';
const $=id=>document.getElementById(id),canvas=$('puzzle'),submit=depthRenderer(canvas),ctx=submit ? null : canvas.getContext('2d');
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), sub=(a,b)=>a.map((v,i)=>v-b[i]), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));let model=new SuperXCube(),history=[],yaw=.65,pitch=.48,zoom=1,pickMap,turnScreen;
const solutionMeter = createSolutionProgress();
const solutionList = solutionPlayback(({ axis, layer, direction }) => formatTurn({ axis, layer, turns: direction }, 3));
let worker = null, solution = null, solveStatus = '';
function clearSolution() {
  solution = null;
  solveStatus = '';
  solutionList.clear();
  solutionMeter.hide();
}
const reverseScramble = reverseButton($('scramble'), () => { clearSolution(); playback.undo(); });
let previewMove, previewFraction = 0;
const playback = scramblePlayback({
  trackHistory: true,
  apply: (move, direction = 1) => {
    if (!model.turn(move)) {
      if (solution) solveStatus = 'Super X-Cube solution encountered an illegal move.';
      return false;
    }
    if (direction < 0) history.pop();
    else history.push(move);
  },
  invert: move => ({...move, direction: -move.direction}), render: sync,
  preview(move, fraction) { previewMove = move; previewFraction = fraction; },
  speed: () => Number($('turn-speed').value),
  update: ({ cursor, total, playing }) => {
    if (solution && total === solution.length) {
      solutionList.show(solution, cursor, { live: playing, ended: !playing && cursor === total });
      if (playing) {
        solveStatus = 'Applying Super X-Cube solution…';
        solutionMeter.play(cursor, total);
      } else {
        solutionMeter.hide();
        if (cursor === total && !model.solved) solveStatus = 'Super X-Cube solution did not finish solved.';
        else if (cursor === total || !solveStatus.includes('illegal')) solveStatus = '';
      }
    }
    syncControls();
  },
});
function draw() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const width = Math.round(w * dpr), height = Math.round(h * dpr);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const eye = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = cross(eye, right);
  const room = w > 740 ? w - 275 : w;
  const size = Math.min(room * (w > 740 ? .12 : .128), h * (w > 740 ? .123 : .087)) * zoom;
  const center = [room / 2, h * (w > 740 ? .52 : .31)];
  const axis = previewMove?.axis;
  const level = previewMove && model.levels(axis)[previewMove.layer];
  const angle = previewMove ? previewMove.direction * model.factor(axis) * Math.PI / 2 * previewFraction : 0;
  const a = (axis + 1) % 3, b = (axis + 2) % 3, c = Math.cos(angle), s = Math.sin(angle);
  const vertices = [], fallback = [];
  pickMap = previewMove ? null : canvasHitTest(w, h);
  const cameraDistance = 7;
  function clip(point) {
    const z = cameraDistance - dot(point, eye);
    return [
      (2 * center[0] / w - 1) * z + 2 * dot(point, right) * size * cameraDistance / w,
      (1 - 2 * center[1] / h) * z + 2 * dot(point, up) * size * cameraDistance / h,
      z - 2,
      z,
    ];
  }
  turnScreen = pickMap && (point => pickMap.screen(clip(point)));
  for (const [index, surfaces] of model.surfaces.entries()) {
    const pieceCenter = model.pieces[index].position.map(value => value / 2);
    const moving = angle && model.pieces[index].position[axis] === level;
    for (const surface of surfaces) {
      const points = surface.vertices.map(point => {
        // Leave a thin gap between pieces so their interior planes never coincide.
        const p = point.map((value, i) => pieceCenter[i] + (value - pieceCenter[i]) * .982);
        if (moving) [p[a], p[b]] = [c * p[a] - s * p[b], s * p[a] + c * p[b]];
        return p;
      });
      let normal;
      for (let i = 1; i + 1 < points.length; i++) {
        const n = cross(sub(points[i], points[0]), sub(points[i + 1], points[0]));
        const length = Math.hypot(...n);
        if (length > 1e-9) { normal = n.map(value => value / length); break; }
      }
      if (!normal) continue;
      const ink = surface.color || '#202832';
      const shade = .70 + .28 * Math.max(0, dot(normal, [-.35, .82, .45]));
      const color = [1, 3, 5].map(i => parseInt(ink.slice(i, i + 2), 16) * shade / 255);
      const projected = points.map(clip);
      if (pickMap) pickMap.add(projected, { index, anchor: points[0].map((_,i)=>points.reduce((sum,p)=>sum+p[i],0)/points.length) });
      if (submit) {
        for (let i = 1; i + 1 < projected.length; i++) {
          for (const p of [projected[0], projected[i], projected[i + 1]]) vertices.push(...p, ...color);
        }
      } else {
        const depth = projected.reduce((sum, p) => sum + p[3], 0) / projected.length;
        fallback.push({ projected, color, depth });
      }
    }
  }
  if (submit) { submit(vertices); return; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  for (const { projected, color } of fallback.sort((a, b) => b.depth - a.depth)) {
    ctx.beginPath();
    projected.forEach(([x, y, , z], i) => {
      const point = [(x / z + 1) * w / 2, (1 - y / z) * h / 2];
      if (i) ctx.lineTo(...point);
      else ctx.moveTo(...point);
    });
    ctx.closePath();
    ctx.fillStyle = `rgb(${color.map(value => Math.round(value * 255)).join(',')})`;
    ctx.fill();
  }
}
function syncControls() {
  const busy = Boolean(worker) || playback.playing;
  for (const id of ['turn', 'reverse', 'scramble', 'instant-scramble', 'import-state']) $(id).disabled = busy;
  $('undo').disabled = busy || !history.length;
  reverseScramble.disabled = busy || !playback.historyLength;
  $('solve').disabled = busy || model.solved;
  $('stop').disabled = !busy;
  $('state').textContent = solveStatus || (model.solved ? 'Solved' : 'Scrambled');
  $('moves').textContent = `${history.length} ${history.length === 1 ? 'move' : 'moves'}`;
}
function sync() {
  const axis = +$('axis').value, levels = model.levels(axis), old = +$('layer').value;
  $('layer').replaceChildren(...levels.map((_, i) => new Option(String(i + 1), String(i))));
  $('layer').value = String(clamp(old || 0, 0, levels.length - 1));
  syncControls();
  draw();
}
function turn(axis, layer, direction, record = true) {
  const move = { axis, layer, direction };
  if (!model.turn(move)) return;
  if (record) { history.push(move); playback.record(move); }
  sync();
}
function manualTurn(direction) {
  clearSolution();
  playback.clear();
  turn(+$('axis').value, +$('layer').value, direction);
}
function scramble(instant) {
  clearSolution();
  playback.start(model.scramble(Math.random, Number($('scramble').dataset.length) || 20), instant);
}
function stop() {
  cancelGesture();
  worker?.terminate();
  worker = null;
  clearSolution();
  playback.clear();
  sync();
}
$('axis').onchange = sync;
$('turn').onclick = event => manualTurn(event.shiftKey ? -1 : 1);
$('reverse').onclick = () => manualTurn(-1);
$('scramble').onclick = () => scramble(false);
$('instant-scramble').onclick = () => scramble(true);
$('undo').onclick = () => {
  clearSolution();
  playback.clear();
  const move = history.pop();
  if (move) { playback.forgetLast(); turn(move.axis, move.layer, -move.direction, false); }
};
$('reset').onclick = () => { stop(); playback.reset(); model = new SuperXCube(); history = []; sync(); };
$('stop').onclick = stop;
$('export-state').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(model.snapshot())], {type: 'application/json'}));
  link.download = 'super-x-cube-state.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
$('import-state').onclick = () => $('state-file').click();
$('state-file').onchange = async ({target}) => {
  const file = target.files[0];
  target.value = '';
  if (!file || worker || playback.playing) return;
  try {
    if (file.size > 16384) throw Error('Super X-Cube state file is too large.');
    const imported = restoreSnapshot(JSON.parse(await file.text()), new SuperXCube());
    if (worker || playback.playing) return;
    stop();
    playback.reset();
    model = imported;
    history = [];
    sync();
  } catch(error) {
    solveStatus = error.message;
    syncControls();
  }
};

$('solve').onclick = () => {
  if (worker || playback.playing || model.solved) return;
  clearSolution();
  playback.clear();
  try {
    const job = new Worker(new URL('./worker.mjs?v=1', import.meta.url), { type: 'module' });
    worker = job;
    solveStatus = 'Planning Super X-Cube solution…';
    solutionMeter.plan(undefined, solveStatus);
    const finish = error => {
      job.terminate();
      worker = null;
      solutionMeter.hide();
      if (error) solveStatus = error;
      syncControls();
    };
    job.onmessage = ({ data }) => {
      if (job !== worker) return;
      if (data.label) { solveStatus = data.label; solutionMeter.plan(data.fraction, data.label); syncControls(); return; }
      if (data.error) { finish(data.error); return; }
      finish();
      solution = data.moves;
      playback.start(solution, false, true);
    };
    job.onerror = () => { if (job === worker) finish('Could not load the Super X-Cube solver.'); };
    job.postMessage(model.snapshot());
  } catch (error) {
    worker?.terminate();
    worker = null;
    solveStatus = error.message;
    solutionMeter.hide();
  }
  syncControls();
};
$('view').onclick = () => { yaw = .65; pitch = .48; zoom = 1; draw(); };
canvas.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  switch (event.key) {
    case 'ArrowLeft': yaw += .12; break;
    case 'ArrowRight': yaw -= .12; break;
    case 'ArrowUp': pitch = clamp(pitch + .12, -1.55, 1.55); break;
    case 'ArrowDown': pitch = clamp(pitch - .12, -1.55, 1.55); break;
    case '+':
    case '=': zoom = clamp(zoom * 1.25, .5, 3); break;
    case '-': zoom = clamp(zoom / 1.25, .5, 3); break;
    default: return;
  }
  event.preventDefault();
  draw();
});
const cancelGesture = bindCanvasTurns(canvas, {
  direct: true,
  pick(x, y) {
    if (worker || playback.playing) return null;
    const hit = pickMap?.hit(x, y);
    if (!hit) return null;
    const { index, anchor } = hit;
    const axis = +$('axis').value;
    const layer = model.levels(axis).indexOf(model.pieces[index].position[axis]);
    return layer < 0 ? null : { axis, layer, tangent: projectedTurnTangent(turnScreen, anchor, [0,1,2].map(i=>Number(i===axis))) };
  },
  turn({ axis, layer, tangent }, drag) {
    if (worker || playback.playing) return;
    $('axis').value = String(axis);
    $('layer').value = String(layer);
    manualTurn(dragDirection(drag, tangent));
  },
  orbit(dx, dy) {
    yaw -= dx * .008;
    pitch = clamp(pitch + dy * .008, -1.55, 1.55);
    draw();
  },
});
canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);draw()};new ResizeObserver(draw).observe(canvas);sync();
