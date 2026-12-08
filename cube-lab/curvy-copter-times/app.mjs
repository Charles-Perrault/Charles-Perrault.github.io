import { bindCanvasTurns, canvasHitTest, projectedTurnTangent } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { axes, pieces, home, angle, cut, phases, phase, turn, moves, inverse, read, write, label } from './model.mjs';
import { solved } from './solver.mjs';
import { rotation, times, apply } from './geometry.mjs';
function planScramble(initial,length){
  let q=initial, sequence=[];
  for(let i=0;i<length;i++){
    const options=moves(q).filter(m=>m.axis!==sequence.at(-1)?.axis);
    if(!options.length)break;
    const move=options[Math.floor(Math.random()*options.length)];
    sequence.push(move);q=turn(q,move);
  }
  return sequence;
}
import { createSolutionProgress } from '../solution-progress.mjs';
import { solutionPlayback } from '../solution-list.mjs?v=19';
const palette={gray:'#8995a9',blue:'#477fe7',yellow:'#eee24b',white:'#f1f1e8',purple:'#ad61e1',red:'#df4952',green:'#45ba6c',orange:'#f28c42'};
const $=id=>document.getElementById(id),canvas=$('puzzle'),submit=depthRenderer(canvas),ctx=submit ? null : canvas.getContext('2d');
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), sub=(a,b)=>a.map((v,i)=>v-b[i]), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));let model=home(),history=[],yaw=.65,pitch=.48,zoom=1,pickMap,turnScreen;
const solutionMeter = createSolutionProgress();
const solutionList = solutionPlayback(label);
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
    const after=turn(model,move);
    if(!after){
      if (solution) solveStatus = 'Curvy Copter Times solution encountered an illegal move.';
      return false;
    }
    model=after;
    if (direction < 0) history.pop();
    else history.push(move);
  },
  invert:inverse, render: sync,
  preview(move, fraction) { previewMove = move; previewFraction = fraction; },
  speed: () => Number($('turn-speed').value),
  update: ({ cursor, total, playing }) => {
    if (solution && total === solution.length) {
      solutionList.show(solution, cursor, { live: playing, ended: !playing && cursor === total });
      if (playing) {
        solveStatus = 'Applying Curvy Copter Times solution…';
        solutionMeter.play(cursor, total);
      } else {
        solutionMeter.hide();
        if (cursor === total && !solved(model)) solveStatus = 'Curvy Copter Times solution did not finish solved.';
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
  const size = Math.min(room * (w > 740 ? .47 : .54), h * (w > 740 ? .40 : .26)) * zoom;
  const center = [room / 2, h * (w > 740 ? .52 : .31)];
  const active = previewMove ? new Set(cut(model,previewMove.axis)) : null;
  const spin = previewMove ? rotation(axes[previewMove.axis].normal,angle(previewMove)*previewFraction) : null;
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
  for(const [index,{faces,center:pieceCenter}] of pieces.entries()){
    const pose=active?.has(index)?times(spin,model[index]):model[index];
    for(const surface of faces){
      const points=surface.v.map(point=>apply(pose,point.map((value,i)=>pieceCenter[i]+(value-pieceCenter[i])*.991)));
      let normal;
      for (let i = 1; i + 1 < points.length; i++) {
        const n = cross(sub(points[i], points[0]), sub(points[i + 1], points[0]));
        const length = Math.hypot(...n);
        if (length > 1e-9) { normal = n.map(value => value / length); break; }
      }
      if (!normal) continue;
      const ink = palette[surface.color] || '#202832';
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
  for (const id of ['scramble', 'instant-scramble', 'import-state']) $(id).disabled = busy;
  $('turn').disabled=busy||!$('angle').options.length;
  $('undo').disabled = busy || !history.length;
  reverseScramble.disabled = busy || !playback.historyLength;
  $('solve').disabled = busy || solved(model);
  $('stop').disabled = !busy;
  $('state').textContent = solveStatus || (solved(model) ? 'Solved' : 'Scrambled');
  $('moves').textContent = `${history.length} ${history.length === 1 ? 'move' : 'moves'}`;
}
function sync() {
  const previous=$('angle').value,axis=+$('axis').value;
  const vertex=axes[axis].kind==='vertex';
  const stop=m=>vertex?angle(m):phases[m.to];
  const available=moves(model).filter(m=>m.axis===axis).sort((a,b)=>stop(a)-stop(b));
  $('angle').replaceChildren(...available.map(m=>new Option(Math.round(stop(m)*180/Math.PI)+'°',String(m.to))));
  if(available.some(m=>m.to===+previous))$('angle').value=previous;
  $('axis-state').textContent=available.length?(vertex?'120° vertex turn':'Current stop: '+Math.round(phases[phase(model,axis)]*180/Math.PI)+'°'):'This axis is blocked.';
  syncControls();draw();
}
for(const [i,a] of axes.entries())$('axis').append(new Option((a.kind==='vertex'?'Corner ':'Edge ')+a.name,String(i)));
function manualMove(move,record=true) {
  const after=turn(model,move);
  if(after){
    model=after;
    if(record){history.push(move);playback.record(move);}
  }else solveStatus='That cut is blocked by another band.';
  sync();
}
function manualTurn() {
  clearSolution();playback.clear();
  const axis=+$('axis').value;
  manualMove({axis,from:phase(model,axis),to:+$('angle').value});
}
function scramble(instant) {
  clearSolution();
  playback.start(planScramble(model,Number($('scramble').dataset.length)||24),instant);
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
$('angle').onchange = syncControls;
$('turn').onclick=manualTurn;
$('scramble').onclick = () => scramble(false);
$('instant-scramble').onclick = () => scramble(true);
$('undo').onclick = () => {
  clearSolution();
  playback.clear();
  const move = history.pop();
  if (move) { playback.forgetLast(); manualMove(inverse(move),false); }
};
$('reset').onclick = () => { stop(); playback.reset(); model = home(); history = []; sync(); };
$('stop').onclick = stop;
$('export-state').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(write(model))], {type: 'application/json'}));
  link.download = 'curvy-copter-times-state.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
$('import-state').onclick = () => $('state-file').click();
$('state-file').onchange = async ({target}) => {
  const file = target.files[0];
  target.value = '';
  if (!file || worker || playback.playing) return;
  try {
    if (file.size > 65536) throw Error('Curvy Copter Times state file is too large.');
    const imported = read(JSON.parse(await file.text()));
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
  if (worker || playback.playing || solved(model)) return;
  clearSolution();
  playback.clear();
  try {
    const job = new Worker(new URL('./worker.mjs?v=1', import.meta.url), { type: 'module' });
    worker = job;
    solveStatus = 'Planning Curvy Copter Times solution…';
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
      if(data.label){solveStatus=data.label;solutionMeter.plan(data.fraction,data.label);syncControls();return;}
      if (data.error) { finish(data.error); return; }
      finish();
      solution = data.moves;
      playback.start(solution, false, true);
    };
    job.onerror = () => { if (job === worker) finish('Could not load the Curvy Copter Times solver.'); };
    job.postMessage(write(model));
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
    const {index,anchor}=hit;
    const candidates=[];
    for(const m of moves(model)){
      if(!cut(model,m.axis).includes(index))continue;
      const tangent=projectedTurnTangent(turnScreen,anchor,axes[m.axis].normal);
      candidates.push({...m,tangent});
    }
    return candidates.length?candidates:null;
  },
  turn(candidates,drag) {
    if(worker||playback.playing)return;
    const score=({tangent:t,...m})=>Math.sign(angle(m))*(t[0]*drag.dx+t[1]*drag.dy)/(Math.hypot(...t)||1);
    candidates.sort((a,b)=>score(b)-score(a)||Math.abs(angle(a))-Math.abs(angle(b)));
    const {axis,from,to}=candidates[0];
    $('axis').value=String(axis);
    clearSolution();playback.clear();
    manualMove({axis,from,to});
  },
  orbit(dx, dy) {
    yaw -= dx * .008;
    pitch = clamp(pitch + dy * .008, -1.55, 1.55);
    draw();
  },
});
canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);draw()};new ResizeObserver(draw).observe(canvas);sync();
