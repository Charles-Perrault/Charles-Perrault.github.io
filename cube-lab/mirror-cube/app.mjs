import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { isSolved, surfaceCount } from './model.mjs?v=4';
import { mirrorRenderer, sizeIssue } from './surface-renderer.mjs?v=4';
import { pickMirrorFace } from './pointer-hit.mjs?v=1';
import { Cube, scrambleMoves } from '../cube.mjs';
import { SolutionList } from '../solution-list.mjs?v=19';
const canvas=document.getElementById('cube-canvas'), status=document.getElementById('status-message');
const renderer=mirrorRenderer(canvas);
let size=3,state=new Cube(size),yaw=.7,pitch=.35,distance=5.6,worker=null,rate=24;
const speed=document.getElementById("turn-speed"),pause=document.getElementById("pause"),progressBar=document.getElementById("turn-progress");
const get = id => document.getElementById(id);
const solutionMeter = createSolutionProgress();
let atHome = true, fastQueue = false;
const list = new SolutionList(get('solution-panel'));
let listWork = null, mode = '', appliedMoves = 0;
const actions = ['instant', 'scramble', 'solve', 'resize'].map(get);
const sizeInput = get('mirror-size'), layerInput = get('mirror-layer');

const undoScramble = reverseButton(get('scramble'), () => { mode = 'undo'; listWork = null; list.clear(); tape.undo(); });
let scramblePreview = null;
const tape = scramblePlayback({
  trackHistory: true,
  apply(move) {
    state.apply(move);
    appliedMoves++;
  },
  invert: move => ({ ...move, turns: -move.turns }),
  render: draw,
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
    const finished = mode === 'solve' && cursor === total && total > 0;
    get('cube-status').textContent = worker ? 'Planning' : paused ? 'Paused' :
      playing ? (mode === 'solve' ? 'Solving' : 'Turning') : atHome ? 'Solved' : 'Scrambled';
    get('solve').disabled = atHome || playing || Boolean(worker);
    get('moves-applied').textContent = appliedMoves.toLocaleString();
    if (!playing && cursor===total) fastQueue=false;
    if (total) {
      status.textContent=finished?'Solved':fastQueue&&mode==='solve'
        ? `Applying solution in batches · ${cursor.toLocaleString()}/${total.toLocaleString()}`
        : `Move ${cursor}/${total}`;
      if (listWork) {
        listWork.done = cursor;
        listWork.move = scramblePreview;
        list.update(listWork, size, { ended: finished });
      }
    }
  },
});
let lastRenderedState=null,lastRevision=-1,drawPending=0,lastDrawTime=-Infinity;
function draw(){
  if(drawPending)return;
  drawPending=requestAnimationFrame(()=>{
    drawPending=0;
    // On a very dense surface, render exact completed turns without filling
    // the GPU queue with intermediate poses. Drag/orbit still redraws normally.
    const large=surfaceCount(size)*36>1_500_000;
    const preview=!fastQueue&&rate<=100_000&&!large?scramblePreview:null;
    if(fastQueue&&tape.playing&&(large||performance.now()-lastDrawTime<140))return;
    if(large&&tape.playing&&state===lastRenderedState&&state.revision===lastRevision)return;
    lastDrawTime=performance.now();
    renderer.draw(state,preview,{yaw,pitch,distance});
    lastRenderedState=state;lastRevision=state.revision;
  });
}
const moves={R:[0,2,-1],L:[0,0,1],U:[1,2,-1],D:[1,0,1],F:[2,2,-1],B:[2,0,1]};
function play(sequence, kind, immediate = false, heavy = false) {
  tape.clear();
  const batch=immediate&&heavy || kind==='solve'&&sequence.length>1500;
  if(batch)window.dispatchEvent(new CustomEvent('playback-rate',{detail:null}));
  mode = kind;
  list.clear();
  listWork = kind === 'solve' ? { sequence, done: 0, started: true, move: sequence[0] } : null;
  tape.start(sequence,immediate&&!batch,batch);
  fastQueue=batch;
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
let pointer=null;
canvas.onpointerdown=event=>{
  if(event.button!==0||pointer)return;
  pointer={id:event.pointerId,x:event.clientX,y:event.clientY,downX:event.clientX,downY:event.clientY,dragged:false};
  canvas.setPointerCapture(event.pointerId);
};
canvas.onpointermove=event=>{
  if(pointer?.id!==event.pointerId)return;
  pointer.dragged ||= Math.hypot(event.clientX-pointer.downX,event.clientY-pointer.downY)>=6;
  if(!pointer.dragged)return;
  yaw-=(event.clientX-pointer.x)*.008;
  pitch=Math.max(-1.56,Math.min(1.56,pitch+(event.clientY-pointer.y)*.008));
  pointer.x=event.clientX;pointer.y=event.clientY;draw();
};
canvas.onpointerup=event=>{
  if(pointer?.id!==event.pointerId)return;
  const drag=pointer.dragged||Math.hypot(event.clientX-pointer.downX,event.clientY-pointer.downY)>=6;
  pointer=null;
  if(!drag&&!worker&&!tape.playing){
    const face=pickMirrorFace(state,event,canvas,{yaw,pitch,distance});
    if(face)turn(face,event.shiftKey);
  }
};
canvas.onpointercancel=canvas.onlostpointercapture=event=>{if(pointer?.id===event.pointerId)pointer=null;};
canvas.onwheel=e=>{e.preventDefault();distance=Math.max(2.5,Math.min(12,distance*Math.exp(e.deltaY*.002)));draw()};canvas.onkeydown=e=>{if(/^[RULDFB]$/i.test(e.key)){turn(e.key.toUpperCase(),e.shiftKey);e.preventDefault()}};new ResizeObserver(()=>draw()).observe(canvas);
const requestedSize=new URLSearchParams(location.search).get('size');
reset(size);
if(requestedSize!==null&&readSize(requestedSize)!==size)reset(readSize(requestedSize));
