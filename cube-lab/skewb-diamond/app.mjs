import { faces, Octahedron, scrambleMoves } from '../fto/puzzle.mjs';
import { add, cross, dot, FaceRenderer, scale } from '../fto/renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';

const get = id => document.getElementById(id);
const canvas = get('cube-canvas'), controls = document.querySelector('.controls');
const meter = createSolutionProgress(), labels = solutionPlayback(({ axis, direction }) =>
  faces[axis].name + (direction > 0 ? '' : '′'));
const actions = ['instant', 'scramble', 'solve', 'reset'].map(get), speed = get('turn-speed');
const puzzle = new Octahedron(2);
const viewHome = { yaw: .65, pitch: .42, zoom: 1 };
let renderer, worker, planning = false, solution, preview = null, fraction = 0, status = '';
let { yaw, pitch, zoom } = viewHome;
let rate = speed.valueAsNumber, pointer;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const moveFor = (axis, direction) => ({ axis, layer: 1, direction });

const buttons = faces.map(({ name }, axis) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = name;
  button.setAttribute('aria-label', 'Turn ' + name + ' face');
  button.onclick = event => manual(axis, event.shiftKey ? -1 : 1);
  get('faces').append(button);
  return button;
});
const undo = reverseButton(get('scramble'), () => { clear(); tape.undo(); });
const tape = scramblePlayback({
  trackHistory: true,
  apply: ({ axis, layer, direction }) => puzzle.turn(axis, layer, direction),
  invert: move => ({ ...move, direction: -move.direction }),
  render: draw,
  speed: () => rate,
  preview(move, progress) { preview = move; fraction = progress; },
  update: sync,
});
function clear() { solution = null; status = ''; labels.clear(); meter.hide(); }
function sync({ playing = tape.playing, paused = false, cursor = tape.cursor, total = tape.total, historyLength = tape.historyLength } = {}) {
  const busy = Boolean(planning || playing || !renderer);
  for (const button of [...actions, ...buttons]) button.disabled = busy;
  get('solve').disabled = busy || puzzle.solved;
  get('stop').disabled = !planning && !playing;
  undo.disabled = busy || !historyLength;
  get('pause').hidden = !playing;
  get('pause').textContent = paused ? 'Resume' : 'Pause';
  get('cube-status').textContent = planning ? 'Planning' : paused ? 'Paused' : playing ?
    (solution ? 'Solving' : 'Turning') : puzzle.solved ? 'Solved' : 'Scrambled';
  get('moves-applied').textContent = historyLength.toLocaleString();
  if (solution && total === solution.length) {
    labels.show(solution, cursor, { live: playing, ended: !playing && cursor === total });
    if (playing) meter.play(cursor, total);
    else if (!planning) meter.hide();
  }
  get('status-message').textContent = status || (total ? 'Move ' + cursor + '/' + total : 'Ready to turn');
}
function play(sequence, { instant = false, solving = false } = {}) {
  clear();
  tape.clear();
  if (solving) solution = sequence;
  tape.start(sequence, instant, true);
}
function manual(axis, direction) {
  if (renderer && !planning && !tape.playing) play([moveFor(axis, direction)]);
}
function scramble(instant) {
  if (renderer && !planning && !tape.playing) play([...scrambleMoves(2, Math.random, false, 20)], { instant });
}
get('scramble').onclick = () => scramble(false);
get('instant').onclick = () => scramble(true);
get('solve').onclick = () => {
  if (planning || tape.playing || !renderer || puzzle.solved) return;
  clear();
  tape.clear();
  try {
    const job = worker ??= new Worker('./worker.mjs?v=1', { type: 'module' });
    planning = true;
    status = 'Planning Skewb Diamond solution';
    meter.plan(undefined, status);
    sync();
    function finish(error, result) {
      if (worker !== job || !planning) return;
      planning = false;
      meter.hide();
      if (result?.length) play(result, { solving: true });
      else { status = error || 'Already solved'; sync(); }
    }
    job.onmessage = ({ data }) => {
      if (worker !== job || !planning) return;
      if (data.moves || data.error) finish(data.error, data.moves);
      else { status = data.status; meter.plan(data.fraction, status); sync(); }
    };
    job.onerror = () => {
      finish('Could not load the Skewb Diamond solver.');
      job.terminate();
      if (worker === job) worker = undefined;
    };
    job.postMessage({ state: puzzle.state.slice() });
  } catch (error) {
    planning = false;
    status = error.message;
    meter.hide();
    sync();
  }
};
function stop() {
  if (planning) { worker?.terminate(); worker = undefined; }
  planning = false;
  clear();
  tape.clear();
  status = 'Stopped';
  sync();
  draw();
}
get('stop').onclick = stop;
get('pause').onclick = () => tape.togglePause();
get('reset').onclick = () => { stop(); puzzle.reset(); status = ''; tape.reset(); draw(); };
get('view').onclick = () => { ({ yaw, pitch, zoom } = viewHome); draw(); };
speed.oninput = () => {
  if (speed.validity.valid && speed.valueAsNumber > 0) {
    rate = speed.valueAsNumber;
    get('speed-rate').textContent = rate + (rate === 1 ? ' turn/sec' : ' turns/sec');
  }
};

function camera() {
  const width = canvas.clientWidth, height = canvas.clientHeight, mobile = width < 700;
  const forward = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)], up = cross(forward, right);
  // Workbench controls live in absolutely positioned docks. Measure the
  // actual clear region between them rather than the controls wrapper.
  const top = Math.max(...Array.from(document.querySelectorAll('.puzzle-switcher, .cube-display-bar, .setup-dock'),
    element => element.getBoundingClientRect().bottom)) + 10;
  const next = controls.querySelector('.action-dock').getBoundingClientRect().top;
  const room = mobile ? Math.max(76, next - top) : height;
  const besideSolution = mobile && Boolean(document.querySelector('.solution-panel:not([hidden])'));
  const center = mobile ? [width * (besideSolution ? .26 : .5), top + room * .5] : [width * .44, height * .5];
  const lens = Math.min(width * (mobile ? (besideSolution ? .64 : 1.2) : .68),
    room * (mobile ? 1.52 : .91)) * zoom * 1.58;
  return { width, height, forward, right, up, center, lens, eye: scale(forward, 4) };
}
function draw() {
  if (!renderer) return;
  renderer.sync(puzzle);
  renderer.draw(camera(), preview, fraction);
}
function hit(x, y, view) {
  const { eye, forward, right, up, center, lens } = view;
  const ray = add(scale(forward, -1), add(scale(right, (x - center[0]) / lens), scale(up, (center[1] - y) / lens)));
  for (const [axis, { signs }] of faces.entries()) {
    const distance = dot(eye, signs), heading = dot(ray, signs);
    if (distance <= 1 || heading >= 0) continue;
    const point = add(eye, scale(ray, (1 - distance) / heading));
    if (point.every((value, i) => value * signs[i] >= -1e-8)) return axis;
  }
  return -1;
}
canvas.onpointerdown = event => {
  if (event.button !== 0 && event.button !== 2) return;
  pointer = { x: event.clientX, y: event.clientY, downX: event.clientX, downY: event.clientY, button: event.button, id: event.pointerId };
  canvas.setPointerCapture(event.pointerId);
};
canvas.onpointermove = event => {
  if (pointer?.id !== event.pointerId) return;
  const next = [event.clientX, event.clientY];
  yaw -= (next[0] - pointer.x) * .008;
  pitch = clamp(pitch + (next[1] - pointer.y) * .008, -1.55, 1.55);
  [pointer.x, pointer.y] = next;
  draw();
};
canvas.onpointerup = event => {
  if (pointer?.id !== event.pointerId) return;
  const last = pointer;
  pointer = null;
  if (last.button !== 0 || Math.hypot(event.clientX - last.downX, event.clientY - last.downY) >= 7) return;
  const { left, top } = canvas.getBoundingClientRect();
  const axis = hit(event.clientX - left, event.clientY - top, camera());
  if (axis >= 0) manual(axis, event.shiftKey ? -1 : 1);
};
canvas.onpointercancel = canvas.onlostpointercapture = () => { pointer = null; };
canvas.oncontextmenu = event => event.preventDefault();
canvas.onwheel = event => { event.preventDefault(); zoom = clamp(zoom * Math.exp(-event.deltaY * .0017), .45, 8); draw(); };
canvas.onkeydown = event => {
  const key = event.key;
  if (/^[1-8]$/.test(key)) manual(Number(key) - 1, event.shiftKey ? -1 : 1);
  else if (key === 'ArrowLeft' || key === 'ArrowRight') yaw += key === 'ArrowLeft' ? .12 : -.12;
  else if (key === 'ArrowUp' || key === 'ArrowDown') pitch = clamp(pitch + (key === 'ArrowUp' ? .12 : -.12), -1.55, 1.55);
  else if (key === '+' || key === '=' || key === '-') zoom = clamp(zoom * (key === '-' ? .8 : 1.25), .45, 8);
  else return;
  event.preventDefault();
  draw();
};
try {
  renderer = new FaceRenderer(canvas);
  renderer.setPuzzle(puzzle);
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  observer.observe(controls);
} catch (error) {
  renderer = null;
  status = error.message;
}
sync();
draw();
