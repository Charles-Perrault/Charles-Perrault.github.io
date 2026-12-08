import { bindCanvasTurns, dragDirection, projectedTurnTangent } from '../canvas-turn-gesture.mjs?v=2';
import { Rediminx, axes, geometries } from './model.mjs';
import { add, cross, dot, rotate, scale } from '../fto/renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';

const get = id => document.getElementById(id);
const canvas = get('cube-canvas'), controls = document.querySelector('.controls');
const kind=location.pathname.includes('rediminx-master')?'master':'ordinary';
const title=kind==='master'?'Rediminx Master':'Rediminx';
const {surfaces:stickers, contains, poseName, triangles, cuts}=geometries[kind];
const menu=get('turn-layer'), turnAngle=2*Math.PI/3;
if(kind==='ordinary')menu.closest('.speed-row').hidden=true;
const turnLayer=()=>menu.value;
const meter = createSolutionProgress(), labels = solutionPlayback(({axis,layer,direction}) =>
  'V'+(axis+1)+(layer==='inner'?' i':layer==='wide'?' w':'')+(direction < 0 ? '' : '′'));
const actions = ['instant', 'scramble', 'solve', 'reset'].map(get), speed = get('turn-speed');
let puzzle = new Rediminx({kind});
const ctx = canvas.getContext('2d');
let visible = [];
const viewHome = { yaw: .65, pitch: .42, zoom: 1 };
let worker, planning = false, solution, preview = null, fraction = 0, status = '';
let { yaw, pitch, zoom } = viewHome;
let rate = speed.valueAsNumber;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const moveFor = (axis,direction) => ({axis,direction,layer:turnLayer()});

const buttons = axes.map((_, axis) => {
  const name = poseName(axis);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'V'+(axis+1);
  button.title=name;
  button.setAttribute('aria-label', 'Turn ' + name + ' corner');
  button.onclick = event => manual(axis, event.shiftKey ? 1 : -1);
  get('faces').append(button);
  return button;
});
const undo = reverseButton(get('scramble'), () => { clear(); tape.undo(); });
const tape = scramblePlayback({
  trackHistory: true,
  apply: move => puzzle.turn(move),
  invert: move => ({ ...move, direction: -move.direction }),
  render: draw,
  speed: () => rate,
  preview(move, progress) { preview = move; fraction = progress; },
  update: sync,
});
function clear() { solution = null; status = ''; labels.clear(); meter.hide(); }
function sync({ playing = tape.playing, paused = false, cursor = tape.cursor, total = tape.total, historyLength = tape.historyLength } = {}) {
  const busy = Boolean(planning || playing || !ctx);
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
  if (ctx && !planning && !tape.playing) play([moveFor(axis, direction)]);
}
function scramble(instant) {
  if (ctx && !planning && !tape.playing) play(puzzle.scramble(Math.random, 34), { instant });
}
get('scramble').onclick = () => scramble(false);
get('instant').onclick = () => scramble(true);
get('solve').onclick = () => {
  if (planning || tape.playing || !ctx || puzzle.solved) return;
  clear();
  tape.clear();
  try {
    const job = worker ??= new Worker(new URL('./worker.mjs?v=1',import.meta.url), { type: 'module' });
    planning = true;
    status = 'Planning '+title+' solution';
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
      finish('Could not load the Rediminx solver.');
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
get('reset').onclick = () => { stop(); puzzle = new Rediminx({kind}); status = ''; tape.reset(); draw(); };
get('import-state').onchange=async event=>{
  const file=event.target.files?.[0];
  try{
    if(!file||planning||tape.playing)return;
    const snapshot=JSON.parse(await file.text());
    if(snapshot?.kind!==kind)throw Error('That file uses a different Rediminx puzzle.');
    const next=new Rediminx(snapshot);
    stop(); puzzle=next; tape.reset();
    status='Imported state; no move history';
    sync();draw();
  }catch(error){status=error.message;sync();}
  finally{event.target.value='';}
};
get('export-state').onclick=()=>{
  const blob=new Blob([JSON.stringify(puzzle.snapshot())],{type:'application/json'});
  const url=URL.createObjectURL(blob), link=document.createElement('a');
  link.href=url;link.download=kind==='master'?'rediminx-master.json':'rediminx.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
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
    room * (mobile ? 1.52 : .91)) * zoom * 1.35;
  return { width, height, forward, right, up, center, lens, eye: scale(forward, 4) };
}
const mean = ps => scale(ps.reduce(add), 1 / ps.length);
const sub = (a, b) => add(a, scale(b, -1));
function section(axis,height){
  const points=[];
  for(const {polygon} of triangles)for(const [i,p] of polygon.entries()){
    const q=polygon[(i+1)%polygon.length], a=dot(axis,p)-height, b=dot(axis,q)-height;
    if(a*b>=0)continue;
    const v=add(p,scale(sub(q,p),a/(a-b)));
    if(!points.some(w=>Math.hypot(...sub(v,w))<1e-7))points.push(v);
  }
  const ref=Math.abs(axis[0])>.8?[0,1,0]:[1,0,0], f=cross(axis,ref), h=cross(axis,f);
  return points.sort((a,b)=>Math.atan2(dot(a,h),dot(a,f))-Math.atan2(dot(b,h),dot(b,f)));
}
const sections=axes.map(a=>cuts.map(h=>section(a,h)));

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
  const previewAxis = preview && axes[preview.axis];
  const angle = preview ? turnAngle * fraction * preview.direction : 0;
  const addFace = (poly, normal, id, color, lines) => {
    const center = mean(poly);
    if (dot(sub(view.eye, center), normal) <= 0) return;
    queue.push({ id, poly: poly.map(project), normal, center, color, lines, depth:dot(center, view.forward) });
  };
  for (const [id, s] of puzzle.faces.entries()) {
    const moving = preview && contains(preview,s);
    const transform = p => moving ? rotate(p, previewAxis, angle) : p;
    addFace(s.vertices.map(transform), transform(s.normal), s.moving ? id : -1, s.color, s.lines);
  }
  if (preview && fraction > .001 && fraction < .999) {
    const [a,b]=sections[preview.axis], n=previewAxis, neg=scale(n,-1);
    const layers=preview.layer==='inner'?[[a,n],[b,neg]]:[[preview.layer==='outer'&&b?b:a,n]];
    for(const [poly,normal] of layers){
      addFace(poly,normal,-1,'#171a1f');
      addFace(poly.map(p=>rotate(p,n,angle)),scale(normal,-1),-1,'#101318');
    }
  }
  queue.sort((a,b) => a.depth-b.depth);
  ctx.lineJoin = 'round';
  for (const { poly, color, lines } of queue) {
    ctx.beginPath();
    for (const [i, [x,y]] of poly.entries()) i ? ctx.lineTo(x,y) : ctx.moveTo(x,y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if(!lines)continue;
    ctx.strokeStyle=color; ctx.lineWidth=.7; ctx.stroke();
    ctx.beginPath();
    for(const [i,[x,y]] of poly.entries())if(lines[i]){
      ctx.moveTo(x,y);ctx.lineTo(...poly[(i+1)%poly.length]);
    }
    ctx.lineWidth=view.width<700?1.45:2.5;
    ctx.strokeStyle='#171b22';ctx.stroke();
  }
  visible = queue;
}

function pick(x,y) {
  for (let i=visible.length-1; i>=0; i--) {
    const s = visible[i];
    const side = s.poly.map(([a,b], j) => {
      const [c,d] = s.poly[(j+1)%s.poly.length];
      return (c-a)*(y-b) - (d-b)*(x-a);
    });
    if (side.every(p => p >= -1e-7) || side.every(p => p <= 1e-7)) return s.id < 0 ? null : s.id;
  }
  return null;
}
function drag(id, direction) {
  const s = stickers[id], view = camera(), project = projector(view);
  let best, score = -1;
  for (const [axis, normal] of axes.entries()) if (contains({axis,layer:turnLayer()},s)) {
    const tangent = projectedTurnTangent(project, mean(s.vertices), normal);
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
  if (/^[1-8]$/.test(key)) manual(Number(key) - 1, event.shiftKey ? 1 : -1);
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
