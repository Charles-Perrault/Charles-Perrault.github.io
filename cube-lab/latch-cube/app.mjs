import { bindCanvasTurns, canvasHitTest, dragDirection } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { add, cross, dot, scale, sub } from '../shape-mods/geometry.mjs';
import { faceCoordinates } from '../cube.mjs';
import { applyQuarter, arrowAt, arrowMask, faceNames, home, isSolved, legalQuarters, scramble, undoQuarter } from './model.mjs?v=1';

const get = id => document.getElementById(id);
const canvas = get('cube-canvas');
const submit = depthRenderer(canvas), ctx = submit ? null : canvas.getContext('2d');
const meter = createSolutionProgress(), list = solutionPlayback(({ face, direction }) => faceNames[face] + (direction < 0 ? '′' : ''));
const actions = ['instant', 'scramble', 'solve', 'solve-instant', 'import-state'].map(get);
const speed = get('turn-speed');
const palette = [[.31,.37,.45],[.67,.10,.12],[.12,.29,.65],[.94,.94,.89],[.96,.78,.25],[.91,.52,.16]];
const stickers = Array.from({ length: 54 }, (_, index) => {
  const face = Math.floor(index / 9), sticker = index % 9;
  const { row, col, normal } = faceCoordinates[face];
  const r = Math.floor(sticker / 3) - 1, c = sticker % 3 - 1;
  return { face, sticker, row, col, normal, r, c, position: add(add(normal, scale(row, r)), scale(col, c)) };
});
let state = home(), worker = null, solution = null, preview = null, status = '';
let yaw = .66, pitch = .43, distance = 5.7, rate = 24, hitTest;
const buttons = Array.from(faceNames).flatMap((name, face) => [1, -1].map(direction => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = name + (direction < 0 ? '′' : '');
  button.setAttribute('aria-label', name + (direction < 0 ? ' counterclockwise' : ' clockwise'));
  button.onclick = () => manualTurn(face, direction);
  get('faces').append(button);
  return { button, face, direction };
}));
const undo = reverseButton(get('scramble'), () => { clear(); tape.undo(); });
const expanded = move => move.reverse ? undoQuarter(state, move.face, move.direction) : [move.direction];
const tape = scramblePlayback({
  trackHistory: true, render: draw, speed: () => rate, update: sync,
  framePolicy: () => ({ maxMoves: 1, maxCredit: 2 }),
  apply(move) {
    for (const direction of expanded(move)) state = applyQuarter(state, move.face, direction);
  },
  invert: move => ({ ...move, reverse: true }),
  preview(move, fraction) {
    if (!move) { preview = null; return; }
    const directions = expanded(move);
    preview = { face: move.face, angle: -directions[0] * directions.length * fraction * Math.PI / 2 };
  },
});

function clear() { status = ''; solution = null; list.clear(); meter.hide(); }
function sync({ playing = tape.playing, paused = false, cursor = tape.cursor, total = tape.total, historyLength = tape.historyLength } = {}) {
  const busy = Boolean(worker) || playing;
  for (const b of actions) b.disabled = busy;
  const legal = legalQuarters(state);
  for (const { button, face, direction } of buttons) {
    button.disabled = busy || !legal.some(m => m.face === face && m.direction === direction);
  }
  get('solve').disabled = get('solve-instant').disabled = busy || isSolved(state);
  get('stop').disabled = !busy;
  get('pause').hidden = !playing;
  get('pause').textContent = paused ? 'Resume' : 'Pause';
  undo.disabled = busy || !historyLength;
  get('cube-status').textContent = worker ? 'Planning' : paused ? 'Paused' : playing ? (solution ? 'Solving' : 'Turning') : isSolved(state) ? 'Solved' : 'Scrambled';
  get('moves-applied').textContent = historyLength.toLocaleString();
  get('status-message').textContent = status || (total ? 'Move ' + cursor + '/' + total : 'Drag a face to turn');
  if (solution && total === solution.length) {
    list.show(solution, cursor, { live: playing, ended: !playing && cursor === total });
    if (playing) meter.play(cursor, total);
    else if (!worker) meter.hide();
  }
}
function play(moves, { instant = false, solving = false } = {}) {
  clear(); tape.clear();
  if (solving) solution = moves;
  tape.start(moves, instant, true);
}
function manualTurn(face, direction) {
  if (worker || tape.playing) return;
  if (legalQuarters(state).some(m => m.face === face && m.direction === direction)) play([{ face, direction }]);
  else {
    const mask = arrowMask(state, face);
    status = faceNames[face] + (mask === 3 ? ' is locked by opposing arrows.' : mask === 1 ? ' can only turn clockwise.' : ' can only turn counterclockwise.');
    sync();
  }
}
const startScramble = instant => { if (!worker && !tape.playing) play(scramble(state, Number(get('scramble').dataset.length) || 50), { instant }); };
get('instant').onclick = () => startScramble(true);
get('scramble').onclick = () => startScramble(false);
function launch(snapshot, { instant = false, validateOnly = false } = {}) {
  if (worker || tape.playing || (!validateOnly && isSolved(state))) return;
  clear(); tape.clear();
  const job = new Worker('./worker.mjs?v=1', { type: 'module' }); worker = job;
  status = validateOnly ? 'Validating imported state' : 'Planning Latch Cube solution';
  meter.plan(0, status); sync();
  const finish = message => { job.terminate(); worker = null; meter.hide(); status = message; sync(); };
  job.onmessage = ({ data }) => {
    if (worker !== job) return;
    if (data.error) finish(data.error);
    else if (data.valid) {
      job.terminate(); worker = null; meter.hide();
      state = Uint8Array.from(snapshot); status = 'State imported';
      tape.reset(); draw();
    } else if (data.moves) {
      job.terminate(); worker = null; meter.hide();
      play(data.moves, { solving: true, instant });
    } else {
      status = data.progress; meter.plan(data.fraction, status); sync();
    }
  };
  job.onerror = () => { if (worker === job) finish('Could not load the Latch Cube solver.'); };
  job.postMessage({ state: snapshot, validateOnly });
}
get('solve').onclick = () => launch(state);
get('solve-instant').onclick = () => launch(state, { instant: true });
get('export-state').onclick = () => { get('state-json').value = JSON.stringify(Array.from(state)); };
get('import-state').onclick = () => {
  try { launch(JSON.parse(get('state-json').value), { validateOnly: true }); }
  catch { status = 'Enter a JSON array of 54 sticker IDs.'; sync(); }
};
function stop() { worker?.terminate(); worker = null; clear(); tape.clear(); status = 'Stopped'; sync(); draw(); }
get('stop').onclick = stop;
get('pause').onclick = () => tape.togglePause();
get('reset').onclick = () => { stop(); state = home(); status = ''; tape.reset(); draw(); };
get('view').onclick = () => { yaw = .66; pitch = .43; distance = 5.7; draw(); };
speed.oninput = () => {
  if (speed.validity.valid && speed.valueAsNumber > 0) {
    rate = speed.valueAsNumber; get('speed-rate').textContent = rate + ' turns/sec';
  }
};

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
bindCanvasTurns(canvas, {
  direct: true,
  pick: (x,y) => hitTest?.hit(x,y),
  turn: (hit,drag) => manualTurn(hit.face, dragDirection(drag, hit.tangent)),
  orbit(dx,dy) { yaw -= dx * .008; pitch = clamp(pitch + dy * .008, -1.55, 1.55); draw(); },
});
canvas.onwheel = e => { e.preventDefault(); distance = clamp(distance * Math.exp(e.deltaY * .002), 3, 14); draw(); };
canvas.onkeydown = e => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') yaw += e.key === 'ArrowLeft' ? .12 : -.12;
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') pitch = clamp(pitch + (e.key === 'ArrowUp' ? .12 : -.12), -1.55, 1.55);
  else if ('+=-'.includes(e.key) && e.key.length === 1) distance = clamp(distance * (e.key === '-' ? 1.12 : .89), 3, 14);
  else return;
  e.preventDefault(); draw();
};

const rotate = (v, axis, angle) => add(add(scale(v, Math.cos(angle)), scale(cross(axis, v), Math.sin(angle))), scale(axis, dot(axis, v) * (1 - Math.cos(angle))));
const square = side => [[-side,-side],[side,-side],[side,side],[-side,side]];
// Convex shaft and head separately; the depth renderer triangulates each polygon.
const arrowShaft = [[-.21,-.045],[.07,-.045],[.07,.045],[-.21,.045]];
const arrowHead = [[.045,-.125],[.235,0],[.045,.125]];
function draw() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  hitTest = canvasHitTest(w, h);
  const dpr = Math.min(devicePixelRatio || 1, 2), width = Math.round(w*dpr), height = Math.round(h*dpr);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const look = [Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), Math.cos(yaw)*Math.cos(pitch)];
  const right = [Math.cos(yaw),0,-Math.sin(yaw)], up = cross(look,right), wide = w >= 680;
  const zoom = wide ? 2.65 : Math.min(1.85, w/h*2.35);
  const eye = scale(look, distance);
  const project = p => {
    const z = distance - dot(p,look);
    return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+(wide ? 0 : .32*z),z-2,z];
  };
  const axis = preview && faceCoordinates[preview.face].normal;
  const packed = [], fallback = [], black = [.025,.034,.046];
  const queue = (points, ink) => {
    const polygon = points.map(project);
    if (submit) for (let i = 1; i+1 < polygon.length; i++) {
      for (const p of [polygon[0],polygon[i],polygon[i+1]]) packed.push(...p,...ink);
    } else fallback.push({ polygon, ink, depth: polygon.reduce((a,p) => a+p[3],0) / polygon.length });
  };
  for (const [id, {face,sticker,row,col,normal,r,c,position}] of stickers.entries()) {
    const active = axis && dot(position, axis) === 1;
    const transform = p => active ? rotate(p,axis,preview.angle) : p;
    const mid = scale(add(position,scale(normal,.5)),2/3), n = transform(normal);
    if (dot(n,sub(eye,transform(mid))) <= 0) continue;
    const polygon = (local,z) => local.map(([x,y]) => transform(add(add(add(mid,scale(col,x)),scale(row,y)),scale(normal,z))));
    const backing = polygon(square(1/3),0);
    const [sx,sy] = hitTest.screen(project(mid));
    const [tx,ty] = hitTest.screen(project(rotate(mid,normal,-.22)));
    hitTest.add(backing.map(project),{ face, tangent:[tx-sx,ty-sy] });
    queue(backing,black);
    const light = .74 + .25*Math.max(0,dot(n,[-.3,.84,.43]));
    queue(polygon(square(.302),.006), palette[Math.floor(state[id]/9)].map(x => x*light));
    const mark = arrowAt(state,face,sticker);
    if (mark) {
      const direction = mark === 1 ? 1 : -1, dx = -r * direction, dy = c * direction;
      const orient = proto => proto.map(([x,y]) => [x*dx-y*dy,x*dy+y*dx]);
      const ink = mark === 1 ? [.97,.97,.94] : black;
      queue(polygon(orient(arrowShaft),.011),ink);
      queue(polygon(orient(arrowHead),.011),ink);
    }
  }
  if (axis) {
    const { row, col } = faceCoordinates[preview.face];
    for (const side of [-1,1]) {
      let points = square(1).map(([x,y]) => add(add(scale(row,y),scale(col,x)),scale(axis,1/3+side*.002)));
      if (side > 0) points = points.map(p => rotate(p,axis,preview.angle));
      const toward = scale(axis,-side);
      if (dot(toward,sub(eye,points[0])) > 0) queue(points,black);
    }
  }
  if (submit) { submit(packed); return; }
  if (!ctx) return;
  ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
  for (const { polygon, ink } of fallback.sort((a,b) => b.depth-a.depth)) {
    ctx.beginPath();
    polygon.forEach((p,i) => ctx[i ? 'lineTo' : 'moveTo'](...hitTest.screen(p)));
    ctx.closePath(); ctx.fillStyle = 'rgb(' + ink.map(v => Math.round(255*v)).join(',') + ')'; ctx.fill();
  }
}
new ResizeObserver(draw).observe(canvas);
sync(); draw();
