import { bindCanvasTurns, dragDirection } from '../canvas-turn-gesture.mjs?v=2';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { isSolved } from './model.mjs?v=4';
import { mirrorRenderer, sizeIssue } from './surface-renderer.mjs?v=5';
import { pickMirrorFace } from './pointer-hit.mjs?v=1';
import { Cube, scrambleMoves } from '../cube.mjs';
import { SolutionList } from '../solution-list.mjs?v=19';
const canvas=document.getElementById('cube-canvas'), status=document.getElementById('status-message');
const renderer=mirrorRenderer(canvas);
let size=3,state=new Cube(size),yaw=.7,pitch=.35,distance=5.6,worker=null,rate=24;
const speed=document.getElementById("turn-speed"),pause=document.getElementById("pause"),progressBar=document.getElementById("turn-progress");
const get = id => document.getElementById(id);
const solutionMeter = createSolutionProgress();
let atHome = true, fastQueue = false, signedRate = null;
const list = new SolutionList(get('solution-panel'));
let listWork = null, mode = '', appliedMoves = 0;
const actions = ['instant', 'scramble', 'solve', 'resize'].map(get);
const sizeInput = get('mirror-size'), layerInput = get('mirror-layer');

const undoScramble = reverseButton(get('scramble'), () => { fastQueue = false; mode = 'undo'; listWork = null; list.clear(); tape.undo(); });
let scramblePreview = null;
const tape = scramblePlayback({
  trackHistory: true,
  apply(move) {
    state.apply(move);
    appliedMoves++;
  },
  invert: move => ({ ...move, turns: move.turns === 2 ? 2 : -move.turns }),
  render: renderFrame,
  framePolicy: ({rate}) => !fastQueue && Math.abs(rate) <= 30 ? { maxMoves: 1, maxCredit: 1.99 } : undefined,
  preview(move, progress) { scramblePreview = move && { ...move, progress }; },
  speed: () => fastQueue ? Math.max(100_000,rate) : rate,
  update({ historyLength, cursor, total, playing, paused }) {
    if(!playing)atHome=isSolved(state);
    undoScramble.disabled = !historyLength || Boolean(worker) || playing;
    progressBar.hidden = mode === 'solve' || !playing || total < 2;
    if (mode === 'solve' && playing) solutionMeter.play(cursor, total);
    else if (!worker) solutionMeter.hide();
    progressBar.max = Math.max(1, total);
    progressBar.value = cursor;
    for (const button of [sizeInput, layerInput, ...actions]) button.disabled = playing || Boolean(worker);
    get('stop').disabled = !playing && !worker;
    pause.hidden = !playing;
    pause.textContent = paused ? 'Resume' : 'Pause';
    const finished = mode === 'solve' && !playing && cursor === total && total > 0;
    get('cube-status').textContent = worker ? 'Planning' : paused ? 'Paused' :
      playing ? (mode === 'solve' ? 'Solving' : 'Turning') : atHome ? 'Solved' : 'Scrambled';
    get('solve').disabled = atHome || playing || Boolean(worker);
    get('moves-applied').textContent = appliedMoves.toLocaleString();
    if (total) {
      if (!playing && cursor === total) fastQueue = false;
      status.textContent = finished ? (atHome ? 'Solved' : 'Solution did not restore the shape') : `Move ${cursor}/${total}`;
      if (listWork) {
        listWork.done = cursor;
        listWork.move = scramblePreview;
        list.update(listWork, size, { ended: finished, force: finished });
      }
    }
  },
});
let drawPending = 0;
function renderFrame() {
  cancelAnimationFrame(drawPending);
  drawPending = 0;
  const animated = !fastQueue && Math.abs(signedRate ?? rate) <= 100_000;
  renderer.draw(state, animated ? scramblePreview : null, { yaw, pitch, distance });
}
function draw() {
  if (!drawPending) drawPending = requestAnimationFrame(renderFrame);
}
window.addEventListener('playback-rate', ({ detail }) => { signedRate = detail; });
const moves={R:[0,2,-1],L:[0,0,1],U:[1,2,-1],D:[1,0,1],F:[2,2,-1],B:[2,0,1]};
function play(sequence, kind, immediate = false, heavy = false) {
  tape.clear();
  // A new scramble or solve starts forward. The slider can reverse it once running.
  if (signedRate !== null && (signedRate <= 0 || immediate && heavy)) {
    speed.dispatchEvent(new Event('input'));
  }
  fastQueue = immediate && heavy;
  mode = kind;
  list.clear();
  listWork = kind === 'solve' ? { sequence, done: 0, started: true, move: sequence[0] } : null;
  tape.start(sequence, immediate && !fastQueue, fastQueue);
}
function turn(name, inverse = false) {
  if (worker || tape.playing) return;
  const [axis, side, turns] = moves[name], depth = Math.max(1, Math.min(Math.ceil(size / 2), Math.trunc(layerInput.valueAsNumber) || 1));
  const layer = side ? size - depth : depth - 1;
  play([{ axis, layer, turns: inverse ? -turns : turns }], 'manual');
}
document.querySelectorAll('[data-move]').forEach(button =>
  button.addEventListener('click', event => turn(button.dataset.move, event.shiftKey)));
function scramble(instant) {
  if (tape.playing || worker) return;
  const faces = Object.values(moves);
  const count = Number(get('scramble').dataset.length) || (size <= 3 ? 25 : size * 12);
  const sequence = size <= 3 ? Array.from({length:count}, () => {
    const [axis, side, turns] = faces[Math.floor(Math.random() * faces.length)];
    return {axis, layer:side ? size-1 : 0, turns:Math.random() < .5 ? turns : -turns};
  }) : [...scrambleMoves(size, Math.random, count)];
  play(sequence,'scramble',instant,count*size>1_000_000);
}
get('instant').onclick = () => scramble(true);
get('scramble').onclick = () => scramble(false);
get('solve').onclick = () => {
  if (tape.playing || worker || atHome) return;
  tape.clear();
  status.textContent = 'Planning solution';
  let job;
  try{job=new Worker('./worker.mjs?v=4',{type:'module'});}
  catch(error){status.textContent='Could not start the Mirror solver: '+error.message;return;}
  worker = job;
  solutionMeter.plan();
  for (const button of actions) button.disabled = true;
  get('stop').disabled = false;
  get('cube-status').textContent = 'Planning';
  const finish = (message, solution) => {
    if (worker !== job) return;
    job.terminate(); worker = null;
    solutionMeter.hide();
    if (solution?.length) play(solution, 'solve');
    else {
      tape.clear();
      status.textContent = message || 'Already solved';
    }
  };
  job.onmessage = ({data}) => {
    if (worker !== job) return;
    if (data.moves || data.error) finish(data.error, data.moves);
    else solutionMeter.plan(data.fraction, data.label);
  };
  job.onerror = () => finish('Could not solve this position');
  try{
    const faces=state.faces.map(face=>face.slice()),orientations=state.orientations.slice();
    job.postMessage({size,faces,orientations},[...faces.map(face=>face.buffer),orientations.buffer]);
  }catch(error){finish('Could not allocate a solver snapshot. Try a smaller cube or close other tabs.');}
};
function stop() {
  worker?.terminate();
  worker = null;
  fastQueue = false;
  tape.clear();
  progressBar.hidden = true;
  solutionMeter.hide();
  status.textContent = 'Stopped';
  draw();
}
get('stop').onclick = stop;
function reset(sizeToUse=size){
  const issue=sizeIssue(sizeToUse,renderer.caps);
  if(issue){status.textContent=issue;return false;}
  let next;
  try{next=new Cube(sizeToUse);renderer.reset(sizeToUse);}
  catch(error){
    status.textContent='Could not open this size. Choose a smaller cube or free device memory. '+error.message;
    return false;
  }
  stop();size=sizeToUse;state=next;
  mode='';list.clear();listWork=null;atHome=true;appliedMoves=0;
  sizeInput.value=size;layerInput.max=Math.ceil(size/2);layerInput.value=1;
  get('cube-dimensions').textContent=`${size}×${size} Mirror Cube`;
  get('scramble-count').textContent=`${size<=3?25:size*12} moves`;
  tape.reset();
  status.textContent='Ready to turn';
  draw();return true;
}
const readSize=text=>/^\d+$/.test(text.trim())?Number(text):NaN;
get('reset').onclick=()=>reset();
get('mirror-size-form').onsubmit=event=>{
  event.preventDefault();
  if(worker||tape.playing)return;
  const next=readSize(sizeInput.value);
  if(next===size)return;
  if(!reset(next))return;
  const url=new URL(location.href);
  if(next===3)url.searchParams.delete('size');else url.searchParams.set('size',next);
  history.replaceState(null,'',url);
};
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();stop();status.textContent='Graphics memory was released by the device. Restore this tab or reload and choose a smaller cube.';
});
canvas.addEventListener('webglcontextrestored',()=>{
  status.textContent='Graphics returned. Reload to reopen the Mirror Cube.';
});
get('view').onclick = () => { yaw = .7; pitch = .35; distance = 5.6; draw(); };
speed.oninput = () => {
  const next = speed.valueAsNumber;
  if (!speed.validity.valid || next <= 0 || !Number.isFinite(next)) return;
  rate = next;
  get('speed-rate').textContent = `${next} ${next === 1 ? 'turn' : 'turns'}/sec`;
};
pause.onclick = () => tape.togglePause();
function pickMirror(event) {
  const face = pickMirrorFace(state,event,canvas,{yaw,pitch,distance});
  return face ? {face} : null;
}
bindCanvasTurns(canvas, {
  direct: true,
  pick: (_x, _y, event) => (!worker&&!tape.playing) ? pickMirror(event) : null,
  turn(target, drag, event) {
    if (!(!worker&&!tape.playing)) return;
    const inverse = (dragDirection(drag) < 0) !== event.shiftKey;
    turn(target.face, inverse);
  },
  orbit(dx, dy) {
    yaw-=dx*.008; pitch=Math.max(-1.56,Math.min(1.56,pitch+dy*.008));
    draw();
  },
});
canvas.onwheel=e=>{e.preventDefault();distance=Math.max(2.5,Math.min(12,distance*Math.exp(e.deltaY*.002)));draw()};canvas.onkeydown=e=>{if(/^[RULDFB]$/i.test(e.key)){turn(e.key.toUpperCase(),e.shiftKey);e.preventDefault()}};new ResizeObserver(()=>draw()).observe(canvas);
const requestedSize=new URLSearchParams(location.search).get('size');
reset(size);
if(requestedSize!==null&&readSize(requestedSize)!==size)reset(readSize(requestedSize));
