import { dragDirection } from '../canvas-turn-gesture.mjs?v=1';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { createSolutionProgress } from '../solution-progress.mjs';
import { home, moves, solved, turn } from './model.mjs?v=1';
import { chooseScramble } from './solver.mjs?v=1';
import { floppyRenderer } from './renderer.mjs?v=2';
import { canSuperTurn, classicPose, isFlat, superHome, superInverse, superMoves, superSolved, superTurn } from './super-model.mjs?v=1';
import { chooseSuperScramble } from './super-solver.mjs?v=1';


const get = id => document.getElementById(id), canvas = get('cube-canvas'), drawFloppy = floppyRenderer(canvas);
const solutionMeter = createSolutionProgress(), list = solutionPlayback(({id}) => superMode ? superMoves[id].notation : moves[id].label+'2');
const actions = ['instant','scramble','solve'].map(get), speed = get('turn-speed');
let machines = [];
const labels = Object.fromEntries(moves.map(({label},i)=>[label,i]));
const modeInput=get('floppy-mode');
let superMode=new URLSearchParams(location.search).get('mode')==='super';
let state = superMode?superHome:home, job = null, plan = null, mode = '', status = '', preview = null, rate = 24;
const camera = {yaw:.7,pitch:.64,distance:4.7};
let pointer = null, pickMap;
const atGoal=()=>superMode?superSolved(state):solved(state);

const undo=reverseButton(get('scramble'), () => { clearPlan(); tape.undo(); });
const tape = scramblePlayback({
  trackHistory:true,
  invert:({id})=>({id:superMode?superInverse(id):id}),
  apply(move) { state=superMode?superTurn(state,move.id):turn(state,move.id); },
  render:draw,
  preview(move,t) {
    if(!move){preview=null;return;}
    const {side,amount,sign}=superMode?superMoves[move.id]:{side:move.id,amount:2,sign:moves[move.id].sign};
    preview={move:side,angle:-sign*amount*Math.PI/2*t};
  },
  speed:()=>rate,
  update:view=>controls(view),
});

function draw(){pickMap=drawFloppy(superMode?state:classicPose(state),preview,camera,superMode);}
function clearPlan(){plan=null;mode='';status='';list.clear();solutionMeter.hide();}
function controls({playing=tape.playing,paused=false,historyLength=tape.historyLength,cursor=tape.cursor,total=tape.total}={}) {
  const busy=Boolean(job)||playing, atHome=atGoal();
  for (const button of actions) button.disabled=busy;
  get('solve').disabled=busy||atHome;
  get('stop').disabled=!busy;
  get('pause').hidden=!playing;
  get('pause').textContent=paused?'Resume':'Pause';
  modeInput.disabled=busy;
  for(const button of machines) {
    const blocked=superMode&&!canSuperTurn(state,Number(button.dataset.id));
    button.disabled=busy||blocked;
    button.title=blocked?'Blocked: this side has no corner attached':'';
  }
  undo.disabled=busy||!historyLength;
  get('cube-status').textContent=job?'Planning':paused?'Paused':playing?(mode==='solve'?'Solving':'Turning'):atHome?'Solved':'Scrambled';
  get('moves-applied').textContent=historyLength.toLocaleString();
  get('status-message').textContent=status||(total?'Move '+cursor+'/'+total:superMode&&!isFlat(state)?'Shape shifted · sides without corners are locked':'Drag a piece to turn');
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
  const sequence=moves.map(id=>({id}));
  if(kind==='solve')plan=sequence;
  tape.start(sequence,instant,true);
}
function manual(id) {
  if(job||tape.playing)return;
  if(superMode&&!canSuperTurn(state,id)){
    status='Blocked: this side has no corner attached';controls();return;
  }
  play([id],'manual');
}
function renderMode(){
  modeInput.value=superMode?'super':'classic';
  get('cube-dimensions').textContent=(superMode?'Super Floppy':'Floppy Cube')+' · 1×3×3';
  const scrambleMeta=get('scramble-meta');
  if(scrambleMeta)scrambleMeta.textContent=superMode?'24 legal turns':'Random position';
  get('floppy-hint').textContent=(superMode?'Quarter turns change the shape. An edge without corners is locked. ':'Classic only turns 180°. ')+
    'Drag a piece to turn. Drag the backdrop or right-drag to orbit.';
  machines=(superMode?superMoves:moves.map((m,id)=>({...m,id,notation:m.label+'2'}))).map(m=>{
    const b=document.createElement('button');
    b.type='button';b.dataset.id=m.id;b.textContent=m.notation;b.onclick=()=>manual(m.id);
    return b;
  });
  get('faces').replaceChildren(...machines);
}
modeInput.onchange=()=>{
  stop();superMode=modeInput.value==='super';state=superMode?superHome:home;
  const url=new URL(location.href);
  if(superMode)url.searchParams.set('mode','super');else url.searchParams.delete('mode');
  history.replaceState(null,'',url);status='';renderMode();tape.reset();draw();
};
function scramble(instant) {
  if(job||tape.playing)return;
  play(superMode?chooseSuperScramble(state,Math.random,instant?24:Number(get('scramble').dataset.length)||24):chooseScramble(),'scramble',instant);
}
function stop() {
  pointer=null;job?.terminate();job=null;clearPlan();tape.clear();status='Stopped';controls();draw();
}
get('solve').onclick=()=>{
  if(job||tape.playing||atGoal())return;
  clearPlan();tape.clear();
  try {
    const worker=new Worker('./worker.mjs?v=2',{type:'module'});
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
    worker.onerror=()=>finish('Could not load the Floppy Cube solver.');
    worker.postMessage({state,superMode});
  }catch(error) {job=null;status=error.message;solutionMeter.hide();controls();}
};
get('scramble').onclick=()=>scramble(false);
get('instant').onclick=()=>scramble(true);
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();state=superMode?superHome:home;status='';tape.reset();draw();};
get('view').onclick=()=>{Object.assign(camera,{yaw:.7,pitch:.64,distance:4.7});draw();};
speed.oninput=()=>{if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}};
canvas.onkeydown=e=>{
  const label=e.key.toUpperCase();
  if(Object.hasOwn(labels,label)){const id=labels[label];manual(superMode?3*id+Number(e.shiftKey):id);e.preventDefault();return;}
  if(e.key.startsWith('Arrow')){
    camera.yaw += ({ArrowLeft:.12,ArrowRight:-.12}[e.key]??0);
    camera.pitch=Math.max(-1.56,Math.min(1.56,camera.pitch+({ArrowUp:-.12,ArrowDown:.12}[e.key]??0)));
    draw();e.preventDefault();
  }
};
canvas.onpointerdown=e=>{
  if(pointer || !e.isPrimary || (e.button!==0&&e.button!==2))return;
  const box=canvas.getBoundingClientRect();
  const candidates=e.button===0&&!job&&!tape.playing?
    pickMap?.hit(e.clientX-box.left,e.clientY-box.top):null;
  pointer={id:e.pointerId, start:[e.clientX,e.clientY], last:[e.clientX,e.clientY], candidates};
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if(pointer?.id!==e.pointerId||pointer.candidates?.length)return;
  camera.yaw-=(e.clientX-pointer.last[0])*.008;
  camera.pitch=Math.max(-1.56,Math.min(1.56,camera.pitch+(e.clientY-pointer.last[1])*.008));
  pointer.last=[e.clientX,e.clientY];draw();
};
canvas.onpointerup=e=>{
  if(pointer?.id!==e.pointerId)return;
  const {candidates,start}=pointer;
  pointer=null;
  if(!candidates?.length)return;
  const dx=e.clientX-start[0],dy=e.clientY-start[1];
  if(Math.hypot(dx,dy)<8)return;
  const alignment=({tangent:[x,y]})=>Math.abs(dx*x+dy*y)/(Math.hypot(x,y)||1);
  const pick=[...candidates].sort((a,b)=>Number(b.legal)-Number(a.legal)||alignment(b)-alignment(a))[0];
  if(!superMode){manual(pick.id);return;}
  const inverse=dragDirection({dx,dy},pick.tangent)<0;
  manual(3*pick.id+Number(inverse!==e.shiftKey));
};
canvas.onpointercancel=canvas.onlostpointercapture=()=>{pointer=null;};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onwheel=e=>{
  e.preventDefault();
  camera.distance=Math.max(2.65,Math.min(13,camera.distance*Math.exp(e.deltaY*.002)));
  draw();
};
new ResizeObserver(draw).observe(canvas);
renderMode();controls();draw();
