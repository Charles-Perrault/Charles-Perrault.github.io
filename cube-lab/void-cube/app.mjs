import { bindCanvasTurns, dragDirection } from '../canvas-turn-gesture.mjs?v=1';
import { formatTurn, parseMoves } from '../cube.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { createSolutionProgress } from '../solution-progress.mjs';
import { applyMove, home, inverseMove, isSolved, scrambleMoves } from './model.mjs?v=1';
import { voidRenderer } from './renderer.mjs?v=2';

const get = id => document.getElementById(id), canvas = get('cube-canvas'), drawVoid = voidRenderer(canvas);
const solutionMeter = createSolutionProgress(), list = solutionPlayback(move => formatTurn(move,3));
const actions = ['instant','scramble','solve'].map(get), speed = get('turn-speed');
const machines = [...document.querySelectorAll('[data-move]')];
const labels = Object.fromEntries('URFDLBMES'.split('').map(label => [label,parseMoves('MES'.includes(label)?'1'+label:label,3)[0]]));
let state = home, job = null, plan = null, mode = '', status = '', preview = null, rate = 24;
const camera = {yaw:.7,pitch:.29,distance:5.4};


const undo=reverseButton(get('scramble'), () => { clearPlan(); tape.undo(); });
const tape = scramblePlayback({
  trackHistory:true,
  invert:inverseMove,
  apply(move) { state=applyMove(state,move); },
  render:draw,
  preview(move,t) { preview=move&&{...move,angle:move.turns*Math.PI/2*t}; },
  speed:()=>rate,
  update:view=>controls(view),
});

function draw(){drawVoid(state,preview,camera);}
function clearPlan(){plan=null;mode='';status='';list.clear();solutionMeter.hide();}
function controls({playing=tape.playing,paused=false,historyLength=tape.historyLength,cursor=tape.cursor,total=tape.total}={}) {
  const busy=Boolean(job)||playing, solved=isSolved(state);
  for (const button of actions) button.disabled=busy;
  get('solve').disabled=busy||solved;
  get('stop').disabled=!busy;
  get('pause').hidden=!playing;
  get('pause').textContent=paused?'Resume':'Pause';
  for(const button of machines) button.disabled=busy;
  undo.disabled=busy||!historyLength;
  get('cube-status').textContent=job?'Planning':paused?'Paused':playing?(mode==='solve'?'Solving':'Turning'):solved?'Solved':'Scrambled';
  get('moves-applied').textContent=historyLength.toLocaleString();
  get('status-message').textContent=status||(total?'Move '+cursor+'/'+total:'Ready to turn');
  const progress=get('turn-progress');
  progress.hidden=mode==='solve'||!playing||total<2;
  progress.max=Math.max(1,total);progress.value=cursor;
  if(plan&&total===plan.length) {
    list.show(plan,cursor,{live:playing,ended:!playing&&cursor===total});
    if(playing) solutionMeter.play(cursor,total);
    else if(!job) solutionMeter.hide();
  }
}
function play(moves, kind, instant=false) {
  clearPlan(); tape.clear(); mode=kind;
  if(kind==='solve')plan=moves;
  tape.start(moves,instant,true);
}
function manual(label, inverted) {
  if(job||tape.playing||!Object.hasOwn(labels,label))return;
  const move=labels[label];
  play([inverted?inverseMove(move):move],'manual');
}
function scramble(instant) {
  if(job||tape.playing)return;
  play(scrambleMoves(),'scramble',instant);
}
function stop() {
  job?.terminate();job=null;clearPlan();tape.clear();status='Stopped';controls();draw();
}
get('solve').onclick=()=>{
  if(job||tape.playing||isSolved(state))return;
  clearPlan();tape.clear();
  try {
    const worker=new Worker('./worker.mjs?v=1',{type:'module'});
    job=worker;status='Planning solution';solutionMeter.plan(undefined,status);controls();
    const finish=(error,moves)=>{
      if(job!==worker)return;
      worker.terminate();job=null;solutionMeter.hide();
      if(moves?.length)play(moves,'solve');
      else {status=error||'Already solved';controls();}
    };
    worker.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(job===worker) {status=data.label;solutionMeter.plan(data.fraction,data.label);controls();}
    };
    worker.onerror=()=>finish('Could not load the Void Cube solver.');
    worker.postMessage(state.slice());
  }catch(error) {job=null;status=error.message;solutionMeter.hide();controls();}
};
get('scramble').onclick=()=>scramble(false);
get('instant').onclick=()=>scramble(true);
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();state=home;status='';tape.reset();draw();};
get('view').onclick=()=>{Object.assign(camera,{yaw:.7,pitch:.29,distance:5.4});draw();};
for(const b of machines)b.onclick=e=>manual(b.dataset.move,e.shiftKey);
speed.oninput=()=>{if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}};
canvas.onkeydown=e=>{
  const label=e.key.toUpperCase();
  if(Object.hasOwn(labels,label)){manual(label,e.shiftKey);e.preventDefault();return;}
  if(e.key.startsWith('Arrow')){
    camera.yaw += ({ArrowLeft:.12,ArrowRight:-.12}[e.key]??0);
    camera.pitch=Math.max(-1.56,Math.min(1.56,camera.pitch+({ArrowUp:-.12,ArrowDown:.12}[e.key]??0)));
    draw();e.preventDefault();
  }
};
function canvasTurn(hit,inverse) {
  if(hit!=null)manual(hit,inverse);
}
bindCanvasTurns(canvas,{
  pick:(x,y)=>drawVoid.pick(x,y),
  turn:(hit,drag)=>canvasTurn(hit,dragDirection(drag)<0),
  tap:(hit,event)=>canvasTurn(hit,event.shiftKey),
  orbit(dx,dy){camera.yaw-=dx*.008;camera.pitch=Math.max(-1.55,Math.min(1.55,camera.pitch+dy*.008));draw();}
});
canvas.onwheel=e=>{
  e.preventDefault();
  camera.distance=Math.max(2.65,Math.min(13,camera.distance*Math.exp(e.deltaY*.002)));
  draw();
};
new ResizeObserver(draw).observe(canvas);
controls();draw();
