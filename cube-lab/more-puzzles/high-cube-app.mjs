import { projectedStickerAt, projectedTurn } from './high-cube-pointer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { highCube, stickerIndex } from './high-cube.mjs?v=4';
import { drawVolume } from './high-cube-volume.mjs?v=2';
import { createZonotopeView, drawZonotopeFallback } from './high-cube-zonotope.mjs';
import { createHypercubeAtlas } from './hypercube-atlas.mjs';
import { solutionPlayback } from '../solution-list.mjs?v=19';
const solveProgress = createSolutionProgress();
const $ = id => document.getElementById(id), names = ['X', 'Y', 'Z', 'W', 'V', 'U', 'T', 'S', 'R', 'Q'];
const colors = ['#f3f1ea', '#e9c73e', '#d54b49', '#f08e39', '#3da363', '#4486ce', '#9058ce', '#ed85b7', '#72d5cb', '#a67650', '#d6a8f1', '#99a8b8', '#a7d573', '#e8b577', '#75a0ed', '#e8919c', '#bdb563', '#69b49e', '#b987dd', '#f1b9dd'];
const requestedDimensions = Number(new URLSearchParams(location.search).get('dimensions'));
const dimensions = Number.isInteger(requestedDimensions) && requestedDimensions >= 5 && requestedDimensions <= 10 ? requestedDimensions : 5;
let cube, slices = [], faces = [], yaw = .7, pitch = .5, zoom = 1, tilt = 0, frame = 0, revision = 0;
let solver, solution, planningStatus, atlas;
let drawProjection, projectionView;
try { drawProjection = createZonotopeView($('projection'), colors); }
catch (error) { console.warn(error); }
for (let axis = 0; axis < dimensions; axis++) {
  for (const [i,sign] of ['+', '−'].entries()) $('projection-focus').add(new Option(sign + names[axis], 2*axis+i));
  if (axis >= 3) $('projection-axis').add(new Option('X ↔ ' + names[axis], axis));
}
$('projection-axis').value = dimensions-1;
const solutionList = solutionPlayback(({ move, direction }) => move.name + (direction < 0 ? '′' : ''));
const progress = $('progress');
const solved = () => cube?.state.every((value, id) => value === cube.home[id]);
$('title').textContent = `${dimensions}D Cube`;
document.title = `${dimensions}D Cube · Cube Playground`;
const reverseScramble = reverseButton($('scramble'), () => {
  clearSolution();
  playback.undo();
});
const playback = scramblePlayback({
  trackHistory: true,
  apply: ({move, direction}) => { cube.turn(move, direction); revision++; },
  invert: entry => ({...entry, direction: -entry.direction}), render,
  speed: () => Number($('speed').value),
  update({ historyLength, playing, cursor, total }) {
    syncControls(historyLength, playing);
    progress.hidden = !playing || !total;
    progress.max = Math.max(1, total);
    progress.value = cursor;
    $('solve-progress').textContent = solution && total ? `Move ${cursor}/${total}` : '';
    if (!solver) {
      if (solution && playing) solveProgress.play(cursor, total);
      else solveProgress.hide();
    }
    if (solution && total) solutionList.show(solution, cursor, { ended: cursor === total });
  },
});
function syncControls(historyLength = playback.historyLength, playing = playback.playing) {
  const busy = playing || Boolean(solver);
  if (cube && $('view-mode').value === 'atlas') atlas?.update(cube,revision,!busy);
  reverseScramble.disabled = busy || !historyLength;
  for (const id of ['turn', 'scramble', 'instant-scramble']) $(id).disabled = busy;
  $('solve').hidden = !cube;
  $('solve').disabled = busy || !cube || solved();
  $('stop').disabled = !busy;
}
function clearSolution() {
  solution = null;
  solutionList.clear();
  $('solve-progress').textContent = '';
}
function cancelSolver() {
  solveProgress.hide();
  solver?.terminate();
  solver = null;
}
function render() {
  const projection = $('view-mode').value === 'projection', atlasMode = $('view-mode').value === 'atlas';
  $('projection-stage').hidden = !projection; $('faces').hidden = projection || atlasMode;
  $('status').textContent = solver ? planningStatus : solved() ? 'Solved' : 'Scrambled';
  if(atlasMode){
    atlas ??= createHypercubeAtlas(document.querySelector('main'),dimensions,colors,{turn(wanted,direction){
      if(playback.playing||solver)return false;
      const index=cube.moves.findIndex(({a,b,c,layer})=>a===wanted.a&&b===wanted.b&&c===wanted.c&&layer===wanted.layer);
      if(index<0)return false;
      $('move').value=index;performTurn(direction);return true;
    }});
    atlas.toggle(true);
    atlas.update(cube,revision,!playback.playing&&!solver);
    return;
  }
  atlas?.toggle(false);
  if (projection) {
    const focus = Number($('projection-focus').value);
    const options = {
      yaw, pitch, zoom, tilt, focus,
      axis: Number($('projection-axis').value), explode: Number($('projection-spread').value)/70,
      cut: Number($('projection-cut').value)/100, interior: $('projection-wire').checked,
    };
    $('projection').hidden = !drawProjection;
    $('projection-fallback').hidden = !!drawProjection;
    let count = drawProjection?.(cube, revision, options);
    if (count == null) {
      $('projection').hidden = true;
      $('projection-fallback').hidden = false;
      count = drawZonotopeFallback($('projection-fallback'), cube, colors, options);
    }
    const total = focus < 0 ? cube.state.length : cube.state.length / (2*dimensions);
    const note = focus < 0 ? `${2*dimensions} facets · ${cube.moves.length.toLocaleString()} turn options`
      : `Facet ${$('projection-focus').selectedOptions[0].textContent}`;
    projectionView = options;
    $('projection-stickers').textContent = `${total.toLocaleString()} stickers`;
    $('projection-details').textContent = count < total ? `${note} · ${count.toLocaleString()} plotted` : note;
    return;
  }
  for (const { cell, canvas, axes, hint, title } of faces) {
    const mode = $('view-mode').value, volume = mode !== '2d', active = volume ? axes.slice(-3) : axes.slice(-2);
    canvas.classList.toggle('volume', volume);
    canvas.setAttribute('aria-label', `${title.textContent} face, ${active.map(a => names[a]).join(', ')} ${volume ? 'volume' : 'slice'}`);
    hint.textContent = volume ? `${active.map(a => names[a]).join(' · ')} volume` : `${names[active[0]]} → · ${names[active[1]]} ↓`;
    if (volume) { drawVolume(canvas, cube, cell, active, slices, Number($('depth').value), yaw, pitch, zoom, colors, mode === 'nested'); continue; }
    const ctx = canvas.getContext('2d'), size = canvas.width, step = size / cube.n, coords = slices.slice();
    ctx.fillStyle = '#111923'; ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < cube.n; y++) for (let x = 0; x < cube.n; x++) {
      coords[active[0]] = x; coords[active[1]] = y;
      ctx.fillStyle = colors[cube.state[stickerIndex(cube.n, dimensions, cell, coords)]];
      ctx.fillRect(x * step + 1, y * step + 1, step - 2, step - 2);
    }
  }
}
function resize(n) {
  try { cube = highCube(n, dimensions); } catch (error) { $('status').textContent = error.message; return false; }
  cancelSolver();
  clearSolution();
  $('solve').title = n > 3 ? 'Searches the current stickers. Best for light scrambles.' : 'Solve the current sticker state.';
  playback.reset(); $('faces').replaceChildren(); $('size').value = n; $('depth').max = n; $('depth').value = n;
  slices = Array(dimensions).fill(Math.floor((n - 1) / 2));
  $('slices').replaceChildren(...names.slice(0, dimensions).map((name, axis) => {
    const label = document.createElement('label'); label.textContent = name;
    const input = document.createElement('input'); input.type = 'number'; input.min = 1; input.max = n; input.step = 1; input.value = slices[axis] + 1;
    input.setAttribute('aria-label', `${name} slice`);
    input.oninput = () => { if (input.validity.valid && input.value) { slices[axis] = Number(input.value) - 1; render(); } };
    label.append(input); return label;
  }));
  faces = Array.from({ length: 2 * dimensions }, (_, cell) => {
    const axis = cell >> 1, axes = Array.from({ length: dimensions }, (_, i) => i).filter(i => i !== axis);
    const section = document.createElement('section'); section.className = 'face';
    const title = document.createElement('h2'); title.textContent = `${cell % 2 ? '−' : '+'}${names[axis]}`;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 300;
    const hint = document.createElement('p');
    let pointer = null;
    canvas.onpointerdown = e => { if ($('view-mode').value === '2d') return; pointer = [e.clientX,e.clientY]; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = e => { if (!pointer) return; yaw += (e.clientX-pointer[0])*.01; pitch = Math.max(-1.5,Math.min(1.5,pitch+(e.clientY-pointer[1])*.01)); pointer=[e.clientX,e.clientY]; render(); };
    canvas.onpointerup = canvas.onpointercancel = () => { pointer = null; };
    canvas.onwheel = e => { if ($('view-mode').value === '2d') return; e.preventDefault(); zoom=Math.max(.5,Math.min(2,zoom*Math.exp(-e.deltaY*.001))); render(); };
    section.append(title, canvas, hint); $('faces').append(section); return { cell, canvas, axes, hint, title };
  });
  $('move').replaceChildren(...cube.moves.map((move, i) => new Option(move.name, i)));
  history.replaceState(null, '', `?dimensions=${dimensions}&layers=${n}`); render();
  return true;
}
$('view-mode').onchange = () => {
  const mode = $('view-mode').value;
  $('view-help').textContent = {
    atlas: 'Select a facet to inspect a cubical slice. Drag its square sticker grid to turn its outer layer.',
    projection: 'Drag a sticker to turn · Drag the background to orbit · Shift-drag to rotate the projection plane.',
    '2d': 'Each face shows a 2D slice. Change the coordinate values to inspect the other slices.',
    '3d': 'Each face shows three axes. The other coordinates select a slice.',
    nested: 'Tiles within each 3D block show the remaining coordinates of that face.',
  }[mode];
  $('projection-controls').hidden = mode !== 'projection';
  $('slices').hidden = mode === 'atlas' || mode === 'projection' || (dimensions < 7 && mode === 'nested');
  $('depth-control').hidden = mode === 'atlas' || mode === 'projection' || mode === '2d';
  render();
};
for (const id of ['projection-spread', 'projection-cut', 'projection-wire']) $(id).oninput = redraw;
$('projection-focus').onchange = () => { zoom = 1; redraw(); };
$('projection-axis').onchange = () => { tilt = 0; redraw(); };
let projectionPointer = null;
const projectionStage = $('projection-stage');
projectionStage.onpointerdown = e => {
  if(projectionPointer || !e.isPrimary || (e.button!==0 && e.button!==2))return;
  const fallback=$('projection').hidden, canvas=$(fallback?'projection-fallback':'projection');
  const box=canvas.getBoundingClientRect();
  const target=e.button===0&&!e.shiftKey&&!solver&&!playback.playing&&projectionView&&e.target===canvas ?
    projectedStickerAt(cube,projectionView,box.width,box.height,e.clientX-box.left,e.clientY-box.top,fallback,devicePixelRatio||1):null;
  projectionPointer={id:e.pointerId,x:e.clientX,y:e.clientY,target,shift:e.shiftKey};
  projectionStage.setPointerCapture(e.pointerId);
};
function redraw() {
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(); });
}
projectionStage.onpointermove = e => {
  if (projectionPointer?.id!==e.pointerId || projectionPointer.target) return;
  const dx = (e.clientX - projectionPointer.x) * .01, dy = (e.clientY - projectionPointer.y) * .01;
  if (projectionPointer.shift) tilt += dx;
  else { yaw += dx; pitch = Math.max(-1.5, Math.min(1.5, pitch + dy)); }
  projectionPointer.x=e.clientX;projectionPointer.y=e.clientY;
  redraw();
};
projectionStage.onpointerup = e => {
  if(projectionPointer?.id!==e.pointerId)return;
  const {x,y,target}=projectionPointer;
  projectionPointer=null;
  const dx=e.clientX-x,dy=e.clientY-y;
  if(!target||solver||playback.playing||Math.hypot(dx,dy)<10)return;
  const turn=projectedTurn(cube,target,dx,dy);
  if(!turn)return;
  const id=cube.moves.findIndex(({a,b,c,layer})=>a===turn.a&&b===turn.b&&c===turn.c&&layer===turn.layer);
  if(id<0)return;
  $('move').value=id;performTurn(turn.direction);
};
projectionStage.onpointercancel = projectionStage.onlostpointercapture = e => {
  if(projectionPointer?.id===e.pointerId)projectionPointer=null;
};
$('projection-stage').onwheel = e => { e.preventDefault(); zoom=Math.max(.35,Math.min(12,zoom*Math.exp(-e.deltaY*.001))); redraw(); };
$('view').onclick = () => {
  atlas?.reset();
  yaw = .7; pitch = .5; zoom = 1; tilt = 0;
  $('projection-focus').value = -1; $('projection-cut').value = 0; $('projection-spread').value = 24;
  render();
};
window.addEventListener('resize', redraw);
$('depth').oninput = () => { if ($('depth').validity.valid && $('depth').value) render(); };
$('resize').onsubmit = event => { event.preventDefault(); resize(Number($('size').value)); };
function performTurn(direction) {
  clearSolution();
  playback.clear();
  const entry = { move: cube.moves[Number($('move').value)], direction };
  cube.turn(entry.move, entry.direction);
  revision++;
  playback.record(entry);
  render();
}
$('turn').onclick = event => performTurn(event.shiftKey ? -1 : 1);
function scramble(instant) {
  clearSolution();
  const count = Number($('scramble').dataset.length) || 20 * cube.n;
  playback.start(Array.from({length: count}, () => ({move: cube.moves[Math.floor(Math.random() * cube.moves.length)], direction: Math.random() < .5 ? 1 : -1})), instant);
}
$('scramble').onclick = () => scramble(false);
$('instant-scramble').onclick = () => scramble(true);
$('reset').onclick = () => {
  cancelSolver();
  clearSolution();
  cube.state.set(cube.home);
  revision++;
  playback.reset();
  render();
};
$('stop').onclick = () => {
  cancelSolver();
  playback.stop();
  render();
  $('status').textContent = 'Stopped';
};
$('solve').onclick = () => {
  if (solver || playback.playing || solved()) return;
  clearSolution();
  playback.clear();
  const finish = message => {
    cancelSolver();
    progress.hidden = true;
    syncControls();
    $('status').textContent = message;
  };
  try {
    const worker = new Worker(new URL('./high-cube-solver-worker.mjs?v=4', import.meta.url), { type: 'module' });
    solver = worker;
    planningStatus = 'Planning solution…';
    solveProgress.plan();
    worker.onmessage = ({ data }) => {
      if (worker !== solver) return;
      if (data.status) {
        solveProgress.plan(data.fraction, data.status);
        planningStatus = data.status;
        $('status').textContent = planningStatus;
        return;
      }
      if (data.error) { finish(data.error); return; }
      cancelSolver();
      if (!data.plan.length) { finish('Solved'); return; }
      solution = data.plan.map(({ index, direction }) => ({ move: cube.moves[index], direction }));
      playback.start(solution, false, true);
    };
    worker.onerror = () => { if (worker === solver) finish('Could not load the solver.'); };
    const state = cube.state.slice();
    worker.postMessage({ dimensions, n: cube.n, state }, [state.buffer]);
    syncControls();
    progress.removeAttribute('value');
    progress.hidden = false;
    $('status').textContent = planningStatus;
  } catch {
    finish('Could not start the solver.');
  }
};
const n = Number(new URLSearchParams(location.search).get('layers'));
const loaded = resize(Number.isSafeInteger(n) && n >= 2 ? n : 2);
if (!loaded) { const message = $('status').textContent; resize(2); $('view-mode').onchange(); $('status').textContent = message; }
else $('view-mode').onchange();
