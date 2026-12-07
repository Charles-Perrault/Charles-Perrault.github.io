import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { createSolutionProgress } from '../solution-progress.mjs';
import { apply,home,moves,scramble as scrambleWord,solved } from './model.mjs?v=1';
import { crazyRenderer } from './renderer.mjs?v=1';

const get = id => document.getElementById(id), canvas = get('cube-canvas'), drawCrazy = crazyRenderer(canvas);
const solutionMeter = createSolutionProgress(), list = solutionPlayback(move => moves[move.id].label+(moves[move.id].direction<0?"'":''));
const actions = ['instant','scramble','solve'].map(get), speed = get('turn-speed');
const machines = [...document.querySelectorAll('[data-move]')];
const labels = Object.fromEntries(moves.filter((_,i)=>i%2===0).map(({label},i)=>[label,2*i]));
let state = home, job = null, plan = null, mode = '', status = '', preview = null, rate = 24;
const camera = {yaw:.7,pitch:.36,distance:5.6};
let pointer = null;

const undo=reverseButton(get('scramble'), () => { clearPlan(); tape.undo(); });
const tape = scramblePlayback({
  trackHistory:true,
  invert:move=>({id:move.id^1}),
  apply(move) { state=apply(state,move.id); },
  render:draw,
  preview(move,t) { preview=move==null?null:{...moves[move.id],progress:t}; },
  speed:()=>rate,
  update:view=>controls(view),
});

function draw(){drawCrazy(state,preview,camera);}
function clearPlan(){plan=null;mode='';status='';list.clear();solutionMeter.hide();}
function controls({playing=tape.playing,paused=false,historyLength=tape.historyLength,cursor=tape.cursor,total=tape.total}={}) {
  const busy=Boolean(job)||playing, atHome=solved(state);
  for (const button of actions) button.disabled=busy;
  get('solve').disabled=busy||atHome;
  get('stop').disabled=!busy;
  get('pause').hidden=!playing;
  get('pause').textContent=paused?'Resume':'Pause';
  for(const button of machines) button.disabled=busy;
  undo.disabled=busy||!historyLength;
  get('cube-status').textContent=job?'Planning':paused?'Paused':playing?(mode==='solve'?'Solving':'Turning'):atHome?'Solved':'Scrambled';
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
  const sequence=moves.map(id=>({id}));
  if(kind==='solve')plan=sequence;
  tape.start(sequence,instant,true);
}
function manual(label,inverted=false) {
  if(job||tape.playing||!Object.hasOwn(labels,label))return;
  const move=labels[label]+Number(inverted);
  play([move],'manual');
}
function scramble(instant) {
  if(job||tape.playing)return;
  play(scrambleWord(),'scramble',instant);
}
function stop() {
  job?.terminate();job=null;clearPlan();tape.clear();status='Stopped';controls();draw();
}
get('solve').onclick=()=>{
  if(job||tape.playing||solved(state))return;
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
    worker.onerror=()=>finish('Could not load the Crazy 2×2 solver.');
    worker.postMessage(state);
  }catch(error) {job=null;status=error.message;solutionMeter.hide();controls();}
};
get('scramble').onclick=()=>scramble(false);
get('instant').onclick=()=>scramble(true);
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();state=home;status='';tape.reset();draw();};
get('view').onclick=()=>{Object.assign(camera,{yaw:.7,pitch:.36,distance:5.6});draw();};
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
function clickCrazy(event){
  const rect=canvas.getBoundingClientRect(),wide=rect.width>=680;
  const aspect=rect.width/rect.height,zoom=wide?2.65:Math.min(1.9,aspect*2.5);
  const x=((event.clientX-rect.left)/rect.width*2-1+(wide?.12:0))*aspect/zoom;
  const y=(1-(event.clientY-rect.top)/rect.height*2-(wide?0:.31))/zoom;
  const {yaw,pitch,distance}=camera,cp=Math.cos(pitch);
  const look=[Math.sin(yaw)*cp,Math.sin(pitch),Math.cos(yaw)*cp];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)];
  const up=[-Math.sin(yaw)*Math.sin(pitch),cp,-Math.cos(yaw)*Math.sin(pitch)];
  const eye=look.map(v=>v*distance),ray=look.map((v,i)=>-v+right[i]*x+up[i]*y);
  let near=Infinity,chosen;
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
    if(sign*ray[axis]>=0)continue;
    const t=(sign-eye[axis])/ray[axis];
    if(t<=0||t>=near||eye.some((v,i)=>i!==axis&&Math.abs(v+t*ray[i])>1))continue;
    near=t;chosen=sign===1?'RUF'[axis]:null;
  }
  if(chosen)manual(chosen,event.shiftKey);
}
canvas.onpointerdown=event=>{
  if(event.button!==0||pointer)return;
  pointer={id:event.pointerId,x:event.clientX,y:event.clientY,downX:event.clientX,downY:event.clientY,dragged:false};
  canvas.setPointerCapture(event.pointerId);
};
canvas.onpointermove=event=>{
  if(pointer?.id!==event.pointerId)return;
  const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
  pointer.dragged ||= Math.hypot(event.clientX-pointer.downX,event.clientY-pointer.downY)>=6;
  if(!pointer.dragged)return;
  camera.yaw-=dx*.008;
  camera.pitch=Math.max(-1.56,Math.min(1.56,camera.pitch+dy*.008));
  pointer.x=event.clientX;pointer.y=event.clientY;draw();
};
canvas.onpointerup=event=>{
  if(pointer?.id!==event.pointerId)return;
  const drag=pointer.dragged||Math.hypot(event.clientX-pointer.downX,event.clientY-pointer.downY)>=6;
  pointer=null;
  if(!drag&&!job&&!tape.playing) clickCrazy(event);
};
canvas.onpointercancel=canvas.onlostpointercapture=event=>{if(pointer?.id===event.pointerId)pointer=null;};
canvas.onwheel=e=>{
  e.preventDefault();
  camera.distance=Math.max(2.65,Math.min(13,camera.distance*Math.exp(e.deltaY*.002)));
  draw();
};
new ResizeObserver(draw).observe(canvas);
controls();draw();
