import { bindCanvasTurns, dragDirection } from '../canvas-turn-gesture.mjs?v=2';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { normals, home, solved, turn, scramble, capture, angles, invert, serialize, deserialize } from './model.mjs?v=1';
import { createRenderer } from './renderer.mjs?v=1';

const get=id=>document.getElementById(id),canvas=get('cube-canvas'),render=createRenderer(canvas);
const controls=['instant','scramble','solve','solve-instant','import-state','export-state'].map(get);
const speed=get('turn-speed'),meter=createSolutionProgress();
const capName=axis=>axis<12?'E'+(axis+1):'V'+(axis-11);
const name=({axis,angle})=>capName(axis)+' '+(angle*180/Math.PI).toFixed(1)+'°';
const angle=(axis,d)=>{const a=angles(axis);switch(get('detent').value){
case 'partial':return a[axis<12?(d>0?1:2):(d>0?2:3)];
case 'wide':return a[axis<12?(d>0?3:4):4];
default:return a[axis<12?0:d>0?0:1];}};
const list=solutionPlayback(name);
const layout={yaw:.58,pitch:.51,distance:5.2};
let state=home(),worker=null,solution=null,preview=null,status='',view,rate=speed.valueAsNumber;
const draw=()=>{view=render(state,preview,layout);};
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true,render:draw,speed:()=>rate,update:sync,
  framePolicy:()=>({maxMoves:1,maxCredit:2}),
  apply(move){state=turn(state,move);},
  invert,
  preview(move,fraction){preview=move?{...move,fraction,pieces:capture(state,move.axis)}:null;},
});
const buttons=[];
for(const [axis] of normals.entries()){
  const btn=document.createElement('button');
  btn.type='button';btn.textContent=capName(axis);
  btn.setAttribute('aria-label','Turn '+capName(axis));
  btn.onclick=e=>manual({axis,angle:angle(axis,e.shiftKey?-1:1)});
  get('faces').append(btn);buttons.push({btn,axis});
}
function clear(){solution=null;status='';list.clear();meter.hide();}
function sync({playing=tape.playing,paused=false,cursor=tape.cursor,total=tape.total,historyLength=tape.historyLength}={}){
  const busy=playing||Boolean(worker);
  for(const btn of controls)btn.disabled=busy;
  for(const {btn,axis} of buttons)btn.disabled=busy||!capture(state,axis);
  const complete=solved(state);
  get('solve').disabled=get('solve-instant').disabled=busy||complete;
  get('stop').disabled=!busy;
  get('pause').hidden=!playing;
  get('pause').textContent=paused?'Resume':'Pause';
  undo.disabled=busy||!historyLength;
  get('cube-status').textContent=worker?'Planning':paused?'Paused':playing?(solution?'Solving':'Turning'):complete?'Solved':'Scrambled';
  get('moves-applied').textContent=historyLength.toLocaleString();
  get('status-message').textContent=status||(playing&&total?'Move '+cursor+'/'+total:'Drag a sticker to turn · blocked layers stay put');
  if(solution&&total===solution.length){
    list.show(solution,cursor,{live:playing,ended:!playing&&cursor===total});
    if(playing)meter.play(cursor,total);else if(!worker)meter.hide();
  }
}
function play(word,{instant=false,solving=false}={}){
  clear();tape.clear();
  const moves=word;
  if(solving)solution=moves;
  tape.start(moves,instant,true);
}
function manual(move){
  if(worker||tape.playing)return;
  if(!capture(state,move.axis))return;
  play([move]);
}
const startScramble=instant=>{if(!worker&&!tape.playing)play(scramble(state,12),{instant});};
get('instant').onclick=()=>startScramble(true);
get('scramble').onclick=()=>startScramble(false);
function launch(snapshot,{instant=false,validateOnly=false}={}){
  if(worker||tape.playing||(!validateOnly&&solved(state)))return;
  clear();tape.clear();
  const job=worker=new Worker('./worker.mjs?v=1',{type:'module'});
  status=validateOnly?'Validating state':'Planning Flower Copter Plus solution';
  meter.plan(undefined,status);sync();
  const finish=message=>{job.terminate();worker=null;meter.hide();status=message;sync();};
  job.onmessage=({data})=>{
    if(worker!==job)return;
    if(data.error)finish(data.error);
    else if(data.state){state=deserialize(data.state);finish('State imported');tape.reset();draw();}
    else if(data.moves){finish('');play(data.moves,{instant,solving:true});}
    else {status=data.progress;meter.plan(data.fraction,status);sync();}
  };
  job.onerror=()=>{if(worker===job)finish('Could not load the Flower Copter Plus solver.');};
  job.postMessage({snapshot,validateOnly});
}
get('solve').onclick=()=>launch(serialize(state));
get('solve-instant').onclick=()=>launch(serialize(state),{instant:true});
get('export-state').onclick=()=>{
  get('state-json').value=JSON.stringify(serialize(state));
};
get('import-state').onclick=()=>{
  try{launch(JSON.parse(get('state-json').value),{validateOnly:true});}
  catch{status='Paste an exported Flower Copter Plus JSON state.';sync();}
};
function stop(){worker?.terminate();worker=null;clear();tape.clear();status='Stopped';sync();draw();}
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();state=home();status='';tape.reset();draw();};
get('view').onclick=()=>{Object.assign(layout,{yaw:.58,pitch:.51,distance:5.2});draw();};
speed.oninput=()=>{
  if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}
};
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
bindCanvasTurns(canvas,{
  direct:true,pick:(x,y)=>view?.pick(x,y),
  turn(hit,drag){
    const options=normals.flatMap((_,axis)=>{
      if(!capture(state,axis)?.includes(hit.piece))return [];
      const tangent=view.tangent(hit.point,{axis}),len=Math.hypot(...tangent);
      if(len<1)return [];
      return [{axis,tangent,score:Math.abs(drag.dx*tangent[0]+drag.dy*tangent[1])/len}];
    }).sort((a,b)=>b.score-a.score);
    if(options.length){
      const {axis,tangent}=options[0];
      manual({axis,angle:angle(axis,dragDirection(drag,tangent))});
    }else {status='That piece is blocked in all selectable layers.';sync();}
  },
  orbit(dx,dy){layout.yaw-=dx*.008;layout.pitch=clamp(layout.pitch+dy*.008,-1.55,1.55);draw();},
});
canvas.onwheel=e=>{e.preventDefault();layout.distance=clamp(layout.distance*Math.exp(e.deltaY*.002),3,14);draw();};
canvas.onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')layout.yaw+=e.key==='ArrowLeft'?.12:-.12;
  else if(e.key==='ArrowUp'||e.key==='ArrowDown')layout.pitch=clamp(layout.pitch+(e.key==='ArrowUp'?.12:-.12),-1.55,1.55);
  else return;
  e.preventDefault();draw();
};
new ResizeObserver(draw).observe(canvas);
sync();draw();
