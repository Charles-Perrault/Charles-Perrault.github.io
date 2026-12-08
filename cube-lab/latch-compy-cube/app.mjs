import { bindCanvasTurns, dragDirection, projectedTurnTangent } from '../canvas-turn-gesture.mjs?v=2';
import { LatchCompyCube, corners, cornerName, contains, faces as stickers } from './model.mjs';
import { cut } from './geometry.mjs';
import { add, cross, dot, rotate, scale } from '../fto/renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';

const get = id => document.getElementById(id);
const canvas = get('cube-canvas'), controls = document.querySelector('.controls');
const axes = corners.map(p => scale(p, 1 / Math.sqrt(3))), turnAngle = 2 * Math.PI / 3;
const meter = createSolutionProgress(), labels = solutionPlayback(({ corner, direction }) =>
  cornerName(corner) + (direction < 0 ? '' : '′'));
const actions = ['instant', 'scramble', 'solve', 'reset'].map(get), speed = get('turn-speed');
let puzzle = new LatchCompyCube();
const ctx = canvas.getContext('2d');
let visible = [];
const viewHome = { yaw: .65, pitch: .42, zoom: 1 };
let worker, planning = false, solution, preview = null, fraction = 0, status = '';
let { yaw, pitch, zoom } = viewHome;
let rate = speed.valueAsNumber;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const moveFor = (corner, direction) => ({ corner, direction });

const buttons = axes.map((_, axis) => {
  const name = cornerName(axis);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = name;
  button.setAttribute('aria-label', 'Turn ' + name + ' corner');
  button.onclick = event => buttonTurn(axis, event.shiftKey);
  get('faces').append(button);
  return button;
});
const undo = reverseButton(get('scramble'), () => { clear(); tape.undo(); });
const tape = scramblePlayback({
  trackHistory: true,
  apply: move => puzzle.turn(move),
  invert: move => {
    const inverse={...move,direction:-move.direction};
    return puzzle.legal(inverse)?inverse:{...move,count:move.count===2?1:2};
  },
  render: draw,
  speed: () => rate,
  preview(move, progress) { preview = move; fraction = progress; },
  update: sync,
});
function clear() { solution = null; status = ''; labels.clear(); meter.hide(); }
function sync({ playing = tape.playing, paused = false, cursor = tape.cursor, total = tape.total, historyLength = tape.historyLength } = {}) {
  const busy = Boolean(planning || playing || !ctx);
  for (const button of [...actions, ...buttons]) button.disabled = busy;
  for(const [axis,button] of buttons.entries()){
    const mask=puzzle.moveMask(axis);
    button.disabled=busy||!mask;
    const label=['locked','clockwise only','counterclockwise only','either direction'][mask];
    button.title=label;
    button.setAttribute('aria-label','Turn '+cornerName(axis)+' corner: '+label);
    button.textContent=cornerName(axis)+[' ×',' ↻',' ↺',' ↔'][mask];
  }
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
  if (!ctx || planning || tape.playing) return;
  const move=moveFor(axis,direction);
  if(puzzle.legal(move))play([move]);
  else { status=cornerName(axis)+' is latched in that direction'; sync(); }
}
function buttonTurn(axis,reverse){
  const mask=puzzle.moveMask(axis);
  if(mask)manual(axis,mask===3?(reverse?1:-1):mask===1?-1:1);
}
function scramble(instant) {
  if (ctx && !planning && !tape.playing) play(puzzle.scramble(Math.random, 24), { instant });
}
get('scramble').onclick = () => scramble(false);
get('instant').onclick = () => scramble(true);
get('solve').onclick = () => {
  if (planning || tape.playing || !ctx || puzzle.solved) return;
  clear();
  tape.clear();
  try {
    const job = worker ??= new Worker('./worker.mjs?v=1', { type: 'module' });
    planning = true;
    status = 'Planning Latch Compy Cube solution';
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
      finish('Could not load the Latch Compy Cube solver.');
      job.terminate();
      if (worker === job) worker = undefined;
    };
    job.postMessage(puzzle.snapshot());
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
get('reset').onclick = () => { stop(); puzzle = new LatchCompyCube(); status = ''; tape.reset(); draw(); };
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
    room * (mobile ? 1.52 : .91)) * zoom * 1.04;
  return { width, height, forward, right, up, center, lens, eye: scale(forward, 4) };
}
const mean = ps => scale(ps.reduce(add), 1 / ps.length);
const sub = (a, b) => add(a, scale(b, -1));
// A cap intersects the cube on the triangular corner cut.
const slices = corners.map(sign => {
  const tri = [0,1,2].map(i => sign.map((x,j) => x * (i === j ? cut-2 : 1)));
  return dot(cross(sub(tri[1],tri[0]),sub(tri[2],tri[0])),sign) < 0 ? tri.reverse() : tri;
});

function projector(view) {
  const { lens, eye, forward, right, up, center } = view;
  return p => {
    const delta = sub(p, eye), q = lens / -dot(delta, forward);
    return [center[0] + q * dot(p, right), center[1] - q * dot(p, up)];
  };
}

function draw() {
  if (!ctx) return;
  const view = camera(), project = projector(view), dpr = Math.min(2, devicePixelRatio || 1);
  const pixelWidth = Math.round(view.width*dpr), pixelHeight = Math.round(view.height*dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) { canvas.width = pixelWidth; canvas.height = pixelHeight; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, view.width, view.height);
  const queue = [];
  const previewAxis = preview && axes[preview.corner];
  const angle = preview ? turnAngle * fraction * preview.direction * (preview.count??1) : 0;
  const addFace = (poly, normal, id, color, arrow) => {
    const center = mean(poly);
    if (dot(sub(view.eye, center), normal) <= 0) return;
    queue.push({ id, poly: poly.map(project), normal, center, color, arrow, depth:dot(center, view.forward) });
  };
  for (const [id, s] of puzzle.faces.entries()) {
    const moving = preview && contains(preview.corner,s);
    const transform = p => moving ? rotate(p, previewAxis, angle) : p;
    let arrow;
    if(s.latch) {
      const center=s.mark, axis=axes[corners.indexOf(s.latch.axis)];
      const vector=cross(axis,center), dir=sub(vector,scale(s.normal,dot(vector,s.normal)));
      const tangent=scale(dir,s.latch.direction/Math.hypot(...dir));
      const perp=cross(s.normal,tangent);
      const point=(u,v)=>project(transform(add(center,add(scale(tangent,u),scale(perp,v)))));
      arrow=[point(-.14,0),point(.14,0),point(.04,.07),point(.04,-.07)];
    }
    addFace(s.vertices.map(transform), transform(s.normal), s.kind === 'center' ? -1 : id, s.color, arrow);
  }
  if (preview && fraction > .001 && fraction < .999) {
    addFace(slices[preview.corner], previewAxis, -1, '#171a1f');
    addFace(slices[preview.corner].map(p => rotate(p, previewAxis, angle)), scale(previewAxis, -1), -1, '#101318');
  }
  queue.sort((a,b) => a.depth-b.depth);
  ctx.lineJoin = 'round';
  for (const { poly, color, arrow } of queue) {
    ctx.beginPath();
    for (const [i, [x,y]] of poly.entries()) i ? ctx.lineTo(x,y) : ctx.moveTo(x,y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2.7;
    ctx.strokeStyle = '#171b22';
    ctx.stroke();
    if(arrow){
      const [[x,y],[a,b],[c,d],[e,f]]=arrow;
      ctx.save(); ctx.clip(); ctx.beginPath();
      ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.lineTo(c,d);ctx.moveTo(a,b);ctx.lineTo(e,f);
      ctx.strokeStyle='#161b23';
      ctx.lineWidth=3.2;
      ctx.stroke(); ctx.restore();
    }
  }
  visible = queue;
}

function pick(x,y) {
  for (let i=visible.length-1; i>=0; i--) {
    const s = visible[i];
    let hits=false;
    for(let j=0,k=s.poly.length-1;j<s.poly.length;k=j++){
      const [a,b]=s.poly[j],[c,d]=s.poly[k];
      if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a)hits=!hits;
    }
    if(hits)return s.id<0?null:s.id;
  }
  return null;
}
function drag(id, direction) {
  const s = stickers[id], view = camera(), project = projector(view);
  let best, score = -1;
  for (const [axis, normal] of axes.entries()) if (contains(axis,s)) {
    const tangent = projectedTurnTangent(project, s.mark, normal);
    const alignment = Math.abs(dot([direction.dx,direction.dy,0], [...tangent,0])) /
      Math.max(1e-5, Math.hypot(...tangent) * Math.hypot(direction.dx,direction.dy));
    if (alignment > score) { score = alignment; best = { axis, tangent }; }
  }
  if (best) manual(best.axis, dragDirection(direction, best.tangent));
}
bindCanvasTurns(canvas, {
  direct: true,
  pick: (x,y) => planning || tape.playing ? null : pick(x,y),
  turn: drag,
  orbit(dx,dy) { yaw -= dx * .008; pitch = clamp(pitch + dy * .008, -1.55, 1.55); draw(); },
});
canvas.onwheel = event => { event.preventDefault(); zoom = clamp(zoom * Math.exp(-event.deltaY*.0017), .45, 8); draw(); };
canvas.onkeydown = event => {
  const key = event.key;
  if (/^[1-8]$/.test(key)) buttonTurn(Number(key)-1,event.shiftKey);
  else if (key === 'ArrowLeft' || key === 'ArrowRight') yaw += key === 'ArrowLeft' ? .12 : -.12;
  else if (key === 'ArrowUp' || key === 'ArrowDown') pitch = clamp(pitch + (key === 'ArrowUp' ? .12 : -.12), -1.55, 1.55);
  else if (key === '+' || key === '=' || key === '-') zoom = clamp(zoom * (key === '-' ? .8 : 1.25), .45, 8);
  else return;
  event.preventDefault();
  draw();
};
const observer = new ResizeObserver(draw);
observer.observe(canvas);
observer.observe(controls);
sync();
draw();
