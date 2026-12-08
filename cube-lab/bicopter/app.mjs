import { scramblePlayback, reverseButton } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { createSolutionProgress } from '../solution-progress.mjs';
import { available, homePacked, moveLabel, scramble, snapshot, solvedPacked, stops, title, turnPacked, variant } from './model.mjs';
import { renderer } from './renderer.mjs';
const get=id=>document.getElementById(id);
const canvas=get('cube-canvas'),panel=document.querySelector('.controls');
document.title=title+' · Cube Playground';
get('cube-dimensions').textContent=title+(variant!=='base'?' · Research':'');
for(const el of [canvas,panel])el.setAttribute('aria-label',el.getAttribute('aria-label').replace('BiCopter',title));
const list=solutionPlayback(moveLabel),meter=createSolutionProgress();
let state=homePacked(),preview=null,job=null,plan=null,message='', rate=24;
const buttons=['instant','scramble'].map(get);
const manualButtons=[0,1].flatMap(axis=>stops.map((_,to)=>{
  const button=document.createElement('button');
  button.type='button';
  button.textContent=moveLabel({axis,to});
  button.onclick=()=>manual({axis,to});
  get('turns').append(button);
  return {button,axis,to};
}));
const view=renderer(canvas,panel,()=>!job&&!tape.playing,manual);
const draw=()=>view.draw(state,preview);
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true, speed:()=>rate, render:draw, update:refresh,
  invert:({axis,from,to})=>({axis,from:to,to:from}),
  apply:(move)=>{
    const next=turnPacked(state,move);
    if(!next){message='This cut is blocked by the current shape.';return false;}
    state=next;
  },
  preview:(move,fraction)=>{preview=move?{...move,fraction}:null;},
});
function clear(){plan=null;message='';list.clear();meter.hide();}
function refresh({playing=tape.playing,historyLength=tape.historyLength,cursor=tape.cursor,total=tape.total}={}){
  const busy=Boolean(job)||playing;
  for(const button of buttons)button.disabled=busy;
  const options=available(state);
  for(const {button,axis,to} of manualButtons)button.disabled=busy||!options.some(m=>m.axis===axis&&m.to===to);
  get('solve').disabled=busy||solvedPacked(state);
  get('stop').disabled=!busy;
  undo.disabled=busy||!historyLength;
  get('moves-applied').textContent=historyLength.toLocaleString();
  get('cube-status').textContent=job?'Planning':playing?plan?'Solving':'Turning':solvedPacked(state)?'Solved':'Scrambled';
  get('status-message').textContent=message||(variant!=='base'&&!playing?'Research mode: long states may be slow.':playing?'Move '+cursor+'/'+total:'Drag a sticker to turn a legal region.');
  if(plan&&total===plan.length){
    list.show(plan,cursor,{live:playing,ended:cursor===total&&!playing});
    if(playing)meter.play(cursor,total);else meter.hide();
  }
}
function play(sequence,instant=false,solution=false){
  if(!sequence.length)return;
  clear();tape.clear();
  if(solution)plan=sequence;
  tape.start(sequence,instant,true);
}
function manual(move) {
  if(!tape.playing&&!job&&available(state).some(m=>m.axis===move.axis&&m.to===move.to))play([{...move,from:state[move.axis]}]);
}
function stop(){
  job?.terminate();job=null;
  tape.stop();clear();
  refresh();draw();
}
get('solve').onclick=()=>{
  if(tape.playing||job||solvedPacked(state))return;
  clear();tape.clear();
  const worker=new Worker('./worker.mjs?variant='+variant+(variant!=='base'?'&research=1':''),{type:'module'});
  job=worker;message='Searching legal states from piece poses';meter.plan(undefined,message);refresh();
  worker.onmessage=({data})=>{
    if(job!==worker)return;
    if(data.label){message=data.label;meter.plan(undefined,message);refresh();return;}
    job=null;worker.terminate();meter.hide();
    if(data.moves?.length)play(data.moves,false,true);
    else {message=data.error??'Already solved.';refresh();}
  };
  worker.onerror=()=>{stop();message='Could not load BiCopter solver.';refresh();};
  worker.postMessage(snapshot(state));
};
get('stop').onclick=stop;
get('reset').onclick=()=>{stop();state=homePacked();tape.reset();draw();};
get('view').onclick=()=>view.reset();
get('scramble').onclick=()=>play(scramble(state,Math.min(100,Number(get('scramble').dataset.length)||18)));
get('instant').onclick=()=>play(scramble(state,18),true);
get('turn-speed').oninput=({target})=>{
  if(target.validity.valid&&target.valueAsNumber>0){
    rate=target.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';
  }
};
canvas.onkeydown=event=>{
  const axis='AB'.indexOf(event.key.toUpperCase());
  if(axis>=0&&event.key.length===1){manual({axis,to:state[axis]===1?0:1});event.preventDefault();}
};
const observer=new ResizeObserver(draw);observer.observe(canvas);observer.observe(panel);
window.addEventListener("load",()=>requestAnimationFrame(draw),{once:true});
window.addEventListener("resize",draw);
refresh();draw();
