import { scramblePlayback, reverseButton } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { createSolutionProgress } from '../solution-progress.mjs';
import { canTurn, home, moves, scramble, solved, turn } from './model.mjs';
import { renderer } from './renderer.mjs';
const get=id=>document.getElementById(id);
const canvas=get('cube-canvas'),panel=document.querySelector('.controls');
const list=solutionPlayback(({id})=>moves[id].label),meter=createSolutionProgress();
let state=home(),preview=null,job=null,plan=null,message='',cache=null, rate=24;
const buttons=['instant','scramble'].map(get);
const manualButtons=moves.flatMap((move,id)=>{
  if(move.kind==='axial'&&move.orientation!==1)return [];
  const button=document.createElement('button');
  button.type='button';
  button.textContent=move.label;
  button.onclick=({shiftKey})=>manual(shiftKey?move.inverse:id);
  get('turns').append(button);
  return [{button,id}];
});
const view=renderer(canvas,panel,()=>!job&&!tape.playing,manual);
const draw=()=>view.draw(state,preview);
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true, speed:()=>rate, render:draw, update:refresh,
  invert:({id})=>({id:moves[id].inverse}),
  apply:({id})=>{
    const next=turn(state,id);
    if(!next){message='This cut is blocked by the current shape.';return false;}
    state=next;cache=null;
  },
  preview:(move,fraction)=>{preview=move?{id:move.id,fraction}:null;},
});
function clear(){plan=null;message='';list.clear();meter.hide();}
function refresh({playing=tape.playing,historyLength=tape.historyLength,cursor=tape.cursor,total=tape.total}={}){
  const busy=Boolean(job)||playing;
  for(const button of buttons)button.disabled=busy;
  for(const {button,id} of manualButtons)button.disabled=busy||!canTurn(state,id);
  get('solve').disabled=busy||solved(state);
  get('import-state').disabled=busy;
  get('stop').disabled=!busy;
  undo.disabled=busy||!historyLength;
  get('moves-applied').textContent=historyLength.toLocaleString();
  get('cube-status').textContent=job?'Planning':playing?plan?'Solving':'Turning':solved(state)?'Solved':'Scrambled';
  get('status-message').textContent=message||(playing?'Move '+cursor+'/'+total:'Drag a sticker to turn a legal region.');
  if(plan&&total===plan.length){
    list.show(plan,cursor,{live:playing,ended:cursor===total&&!playing});
    if(playing)meter.play(cursor,total);else meter.hide();
  }
}
function play(ids,instant=false,solution=false){
  if(!ids.length)return;
  clear();tape.clear();
  const sequence=ids.map(id=>({id}));
  if(solution)plan=sequence;
  tape.start(sequence,instant,true);
}
function manual(id) {
  if(!tape.playing&&!job&&canTurn(state,id))play([id]);
}
function stop(){
  job?.terminate();job=null;
  tape.stop();clear();
  refresh();draw();
}
function planFrom(candidate, importing=false) {
  if(tape.playing||job)return;
  clear();tape.clear();
  const worker=new Worker('./worker.mjs',{type:'module'});
  job=worker;message=importing?'Validating imported pose':'Planning from piece poses';meter.plan(undefined,message);refresh();
  worker.onmessage=({data})=>{
    if(job!==worker)return;
    if(data.label){message=data.label;meter.plan(undefined,message);refresh();return;}
    job=null;worker.terminate();meter.hide();
    if(data.error){message=data.error;refresh();return;}
    if(importing){
      state=candidate;cache=data.moves;tape.reset();
      message='Imported pose validated';refresh();draw();
    }else if(data.moves?.length)play(data.moves,false,true);
    else {message='Already solved.';refresh();}
  };
  worker.onerror=()=>{stop();message='Could not load Mixup Triangular Prism solver.';refresh();};
  worker.postMessage(candidate);
}
get('solve').onclick=()=>{
  if(tape.playing||job||solved(state))return;
  if(cache?.length)play(cache,false,true);
  else planFrom(state);
};
get('export-state').onclick=()=>{get('state-input').value=JSON.stringify(state);};
get('import-state').onclick=()=>{
  try {planFrom(JSON.parse(get('state-input').value),true);}
  catch {message='Paste valid state JSON.';refresh();}
};
get('stop').onclick=stop;
get('reset').onclick=()=>{stop();state=home();cache=null;tape.reset();draw();};
get('view').onclick=()=>view.reset();
get('scramble').onclick=()=>play(scramble(state,Math.min(100,Number(get('scramble').dataset.length)||18)));
get('instant').onclick=()=>play(scramble(state,18),true);
get('turn-speed').oninput=({target})=>{
  if(target.validity.valid&&target.valueAsNumber>0){
    rate=target.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';
  }
};
canvas.onkeydown=event=>{
  const key=event.key.toUpperCase(), layer='UMD'.indexOf(key), side='ABC'.indexOf(key);
  if(event.key.length!==1)return;
  if(layer>=0){manual((2-layer)*5+(event.shiftKey?4:0));event.preventDefault();}
  else if(side>=0){manual(15+side*2+Number(event.shiftKey));event.preventDefault();}
};
const observer=new ResizeObserver(draw);observer.observe(canvas);observer.observe(panel);
window.addEventListener("load",()=>requestAnimationFrame(draw),{once:true});
window.addEventListener("resize",draw);
panel.querySelector(".moves-dock").addEventListener("toggle",()=>requestAnimationFrame(draw));
refresh();draw();
