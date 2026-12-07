import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { add, axes, colors, createState, cross, dot, inLayer, isSolved, namedMove, rotate, scale, scramble, stickers, sub, turn, vertices } from './model.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';

const get = id => document.getElementById(id);
const canvas = get('cube-canvas'), controls = document.querySelector('.controls');
const meter = createSolutionProgress(), labels = solutionPlayback(namedMove);
const actions = ['instant', 'scramble', 'solve', 'solve-instant', 'reset'].map(get), speed = get('turn-speed');
let state = createState();
const viewHome = { yaw: .65, pitch: .42, zoom: 1 };
let renderer, context, worker, planning = false, solution, preview = null, fraction = 0, status = '';
let { yaw, pitch, zoom } = viewHome;
let rate = speed.valueAsNumber, pointer;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const buttons = [false,true].flatMap(tip => axes.map((name, axis) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = (tip ? 't' : '') + name;
  button.setAttribute('aria-label', 'Turn ' + name + (tip ? ' tip' : ' cap'));
  button.onclick = event => manual(axis, tip, event.shiftKey);
  get(tip ? 'tips' : 'faces').append(button);
  return button;
}));
const undo = reverseButton(get('scramble'), () => { clear(); tape.undo(); });
const tape = scramblePlayback({
  trackHistory: true,
  apply: move => turn(state, move),
  invert: move => ({ ...move, direction: -move.direction }),
  render: draw,
  speed: () => rate,
  preview(move, progress) { preview = move; fraction = progress; },
  update: sync,
});
function clear() { solution = null; status = ''; labels.clear(); meter.hide(); }
function sync({ playing = tape.playing, paused = false, cursor = tape.cursor, total = tape.total, historyLength = tape.historyLength } = {}) {
  const busy = Boolean(planning || playing || (!renderer && !context));
  for (const button of [...actions, ...buttons]) button.disabled = busy;
  get('solve').disabled = get('solve-instant').disabled = busy || isSolved(state);
  get('stop').disabled = !planning && !playing;
  undo.disabled = busy || !historyLength;
  get('pause').hidden = !playing;
  get('pause').textContent = paused ? 'Resume' : 'Pause';
  get('cube-status').textContent = planning ? 'Planning' : paused ? 'Paused' : playing ?
    (solution ? 'Solving' : 'Turning') : isSolved(state) ? 'Solved' : 'Scrambled';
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
function manual(axis, tip, shift) {
  const inverse = Boolean(shift) !== get('invert').checked;
  if ((renderer || context) && !planning && !tape.playing) play([{ axis, tip, direction: inverse ? -1 : 1 }]);
}
function scramblePuzzle(instant) {
  if ((renderer || context) && !planning && !tape.playing) play([...scramble(Math.random, Math.max(1, Number(get(instant ? 'instant' : 'scramble').dataset.length) || 40))], { instant });
}
get('scramble').onclick = () => scramblePuzzle(false);
get('instant').onclick = () => scramblePuzzle(true);
function solvePuzzle(instant) {
  if (planning || tape.playing || (!renderer && !context) || isSolved(state)) return;
  clear();
  tape.clear();
  try {
    const job = worker ??= new Worker('./worker.mjs?v=1', { type: 'module' });
    planning = true;
    status = 'Planning Corner-turning Octahedron solution';
    meter.plan(undefined, status);
    sync();
    function finish(error, result) {
      if (worker !== job || !planning) return;
      planning = false;
      meter.hide();
      if (result?.length) play(result, { solving: true, instant });
      else { status = error || 'Already solved'; sync(); }
    }
    job.onmessage = ({ data }) => {
      if (worker !== job || !planning) return;
      if (data.moves || data.error) finish(data.error, data.moves);
      else { status = data.status; meter.plan(data.fraction, status); sync(); }
    };
    job.onerror = () => {
      finish('Could not load the Corner-turning Octahedron solver.');
      job.terminate();
      if (worker === job) worker = undefined;
    };
    job.postMessage({ state: state.slice() });
  } catch (error) {
    planning = false;
    status = error.message;
    meter.hide();
    sync();
  }
}
get('solve').onclick = () => solvePuzzle(false);
get('solve-instant').onclick = () => solvePuzzle(true);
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
get('reset').onclick = () => { stop(); state = createState(); status = ''; tape.reset(); draw(); };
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
  const lens = Math.min(width * (mobile ? (besideSolution ? .70 : 1.37) : .79),
    room * (mobile ? 1.60 : 1.02)) * zoom * 1.58;
  return { width, height, forward, right, up, center, lens, eye: scale(forward, 4) };
}
function fan(points, ink, packed) {
  for (let i = 1; i < points.length - 1; i++) {
    for (const p of [points[0], points[i], points[i + 1]]) packed.push(...p, ...ink);
  }
}
function draw() {
  if (!renderer && !context) return;
  const { width, height, forward, right, up, center, lens, eye } = camera();
  if (!width || !height) return;
  const density = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(width * density), h = Math.round(height * density);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const project = p => {
    const z = 4 - dot(p, forward);
    return [(2 * center[0] / width - 1) * z + 2 * lens / width * dot(p, right),
      (1 - 2 * center[1] / height) * z + 2 * lens / height * dot(p, up), z - 2, z];
  };
  const angle = preview ? -preview.direction * fraction * Math.PI / 2 : 0;
  const axis = preview && vertices[preview.axis];
  const packed = [], fallback = [];
  for (const [slot, sticker] of stickers.entries()) {
    const {normal, polygon} = sticker;
    const moving = axis && inLayer(sticker, preview);
    const moved = v => moving ? rotate(v, axis, angle) : v;
    const n = moved(normal), points = polygon.map(moved);
    if (dot(n, sub(eye, points[0])) <= 0) continue;
    const centroid = scale(points.reduce(add, [0, 0, 0]), 1 / points.length);
    const light = .7 + .29 * Math.max(0, dot(n, [-.3, .84, .43]));
    const color = colors[state[slot]];
    const ink = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) * light / 255);
    const outline = points.map(project);
    const face = points.map(p => project(add(add(centroid, scale(sub(p, centroid), .944)), scale(n, .006))));
    for (const [shape, paint] of [[outline, [.035, .044, .055]], [face, ink]]) {
      if (renderer) fan(shape, paint, packed);
      else fallback.push({ shape, paint, depth: shape.reduce((sum, p) => sum + p[3], 0) / shape.length });
    }
  }
  if (renderer) { renderer(packed); return; }
  context.setTransform(density, 0, 0, density, 0, 0);
  context.clearRect(0, 0, width, height);
  for (const { shape, paint } of fallback.sort((a, b) => b.depth - a.depth)) {
    context.beginPath();
    shape.forEach(([x, y,, z], i) => context[i ? 'lineTo' : 'moveTo']((1 + x / z) * width / 2, (1 - y / z) * height / 2));
    context.closePath();
    context.fillStyle = 'rgb(' + paint.map(v => Math.round(v * 255)).join(',') + ')';
    context.fill();
  }
}
function hit(x, y, view) {
  const { eye, forward, right, up, center, lens } = view;
  const ray = add(scale(forward, -1), add(scale(right, (x - center[0]) / lens), scale(up, (center[1] - y) / lens)));
  let near = Infinity, selected;
  for (const sticker of stickers) {
    const {normal, polygon: [a,b,c]} = sticker;
    const heading=dot(ray,normal);
    if(heading>=0)continue;
    const t=dot(sub(a,eye),normal)/heading;
    if(t<0||t>=near)continue;
    const d=sub(add(eye,scale(ray,t)),a), u=sub(b,a), v=sub(c,a);
    const uu=dot(u,u), vv=dot(v,v), uv=dot(u,v), ud=dot(u,d), vd=dot(v,d);
    const det=uu*vv-uv*uv, p=(vv*ud-uv*vd)/det, q=(uu*vd-uv*ud)/det;
    if(p<0||q<0||p+q>1)continue;
    near=t;
    selected=sticker;
  }
  return selected;
}
function options(sticker) {
  if (sticker.kind !== 'edge') return [{axis:sticker.vertex,tip:sticker.kind==='tip'}];
  return axes.flatMap((_,axis)=>inLayer(sticker,{axis,tip:false})?[{axis,tip:false}]:[]);
}
function screenPoint(p,view) {
  const z=4-dot(p,view.forward);
  return [view.center[0]+view.lens*dot(p,view.right)/z,view.center[1]-view.lens*dot(p,view.up)/z];
}
canvas.onpointerdown = event => {
  if (event.button !== 0 && event.button !== 2) return;
  const view=camera(), {left,top}=canvas.getBoundingClientRect();
  const selected=event.button===0?hit(event.clientX-left,event.clientY-top,view):null;
  pointer={x:event.clientX,y:event.clientY,downX:event.clientX,downY:event.clientY,
    button:event.button,id:event.pointerId,selected,view};
  canvas.setPointerCapture(event.pointerId);
};
canvas.onpointermove = event => {
  if (pointer?.id !== event.pointerId || pointer.selected) return;
  const next=[event.clientX,event.clientY];
  yaw-=(next[0]-pointer.x)*.008;
  pitch=clamp(pitch+(next[1]-pointer.y)*.008,-1.55,1.55);
  [pointer.x,pointer.y]=next;
  draw();
};
canvas.onpointerup = event => {
  if (pointer?.id !== event.pointerId) return;
  const {selected,view,downX,downY}=pointer;
  pointer=null;
  if (!selected) return;
  const choices=options(selected), dx=event.clientX-downX, dy=event.clientY-downY;
  if(Math.hypot(dx,dy)<7){
    if(choices.length===1)manual(choices[0].axis,choices[0].tip,event.shiftKey);
    return;
  }
  const before=screenPoint(selected.centroid,view);
  let best=-1, candidate, reverse;
  for(const move of choices){
    const after=screenPoint(rotate(selected.centroid,vertices[move.axis],-.1),view);
    const x=after[0]-before[0], y=after[1]-before[1];
    const strength=(dx*x+dy*y)/(Math.hypot(dx,dy)*Math.hypot(x,y)||1);
    if(Math.abs(strength)>best){best=Math.abs(strength);candidate=move;reverse=strength<0;}
  }
  if(candidate&&best>.17)manual(candidate.axis,candidate.tip,reverse!==event.shiftKey);
};
canvas.onpointercancel = canvas.onlostpointercapture = () => { pointer = null; };
canvas.oncontextmenu = event => event.preventDefault();
canvas.onwheel = event => { event.preventDefault(); zoom = clamp(zoom * Math.exp(-event.deltaY * .0017), .45, 8); draw(); };
canvas.onkeydown = event => {
  const key = event.key;
  if (axes.includes(key.toUpperCase())) manual(axes.indexOf(key.toUpperCase()), event.altKey, event.shiftKey);
  else if (key === 'ArrowLeft' || key === 'ArrowRight') yaw += key === 'ArrowLeft' ? .12 : -.12;
  else if (key === 'ArrowUp' || key === 'ArrowDown') pitch = clamp(pitch + (key === 'ArrowUp' ? .12 : -.12), -1.55, 1.55);
  else if (key === '+' || key === '=' || key === '-') zoom = clamp(zoom * (key === '-' ? .8 : 1.25), .45, 8);
  else return;
  event.preventDefault();
  draw();
};
try {
  renderer = depthRenderer(canvas);
  context = renderer ? null : canvas.getContext('2d');
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  observer.observe(controls);
} catch (error) {
  renderer = null;
  status = error.message;
}
sync();
draw();
