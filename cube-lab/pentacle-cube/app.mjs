import { bindCanvasTurns, dragDirection } from '../canvas-turn-gesture.mjs?v=2';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { faces, faceNames, dot, offset, home, solved, unlocked, alignFor, alignment, turn, scramble } from './model.mjs?v=1';
import { createRenderer } from './renderer.mjs?v=1';

const get=id=>document.getElementById(id),canvas=get('cube-canvas'),render=createRenderer(canvas);
const controls=['instant','scramble','solve','solve-instant','import-state','export-state'].map(get);
const speed=get('turn-speed'),meter=createSolutionProgress();
const list=solutionPlayback(({kind,face,direction,amount=1})=>
  faceNames[face]+(kind==='disc'?'°':'')+(amount>1?String(amount):'')+(direction<0?'′':''));
const layout={yaw:.58,pitch:.51,distance:5.4};
let state=home(),worker=null,solution=null,preview=null,status='',view,rate=speed.valueAsNumber;
const compact=word=>{
  const out=[];
  for(const m of word) {
    const last=out.at(-1);
    if(m.kind==='disc'&&last?.kind===m.kind&&last.face===m.face&&last.direction===m.direction)last.amount++;
    else out.push({...m,amount:1});
  }
  return out;
};
const draw=()=>{view=render(state,preview,layout);};
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true,render:draw,speed:()=>rate,update:sync,
  framePolicy:()=>({maxMoves:1,maxCredit:2}),
  apply(move){for(let i=0;i<(move.amount??1);i++)state=turn(state,move);},
  invert:move=>({...move,direction:-move.direction}),
  preview(move,fraction){preview=move?{...move,amount:move.amount??1,fraction}:null;},
});
const buttons=[];
for(const [id,kind] of [['faces','layer'],['discs','disc'],['align','align']]){
  for(const [face,name] of [...faceNames].entries()){
    const btn=document.createElement('button');btn.type='button';btn.textContent=name;
    btn.setAttribute('aria-label',kind+' '+name);
    btn.onclick=e=>{
      if(kind==='align'){
        const changes=alignFor(state,face);
        if(changes.length)play(changes);
        return;
      }
      manual(kind,face,e.shiftKey?-1:1);
    };
    get(id).append(btn);buttons.push({btn,kind,face});
  }
}
function clear(){solution=null;status='';list.clear();meter.hide();}
function sync({playing=tape.playing,paused=false,cursor=tape.cursor,total=tape.total,historyLength=tape.historyLength}={}){
  const busy=playing||Boolean(worker);
  for(const btn of controls)btn.disabled=busy;
  for(const {btn,kind,face} of buttons){
    const ready=unlocked(state,face);
    btn.disabled=busy||(kind==='layer'&&!ready)||(kind==='align'&&ready);
    if(kind==='layer')btn.title=ready?'Layer is free':'Align the four neighboring discs first';
  }
  const complete=solved(state);
  get('solve').disabled=get('solve-instant').disabled=busy||complete;
  get('stop').disabled=!busy;
  get('pause').hidden=!playing;
  get('pause').textContent=paused?'Resume':'Pause';
  undo.disabled=busy||!historyLength;
  get('cube-status').textContent=worker?'Planning':paused?'Paused':playing?(solution?'Solving':'Turning'):complete?'Solved':'Scrambled';
  get('moves-applied').textContent=historyLength.toLocaleString();
  const legal=[...faceNames].filter((_,f)=>unlocked(state,f)).join(' ');
  get('status-message').textContent=status||(playing&&total?'Move '+cursor+'/'+total:'Free layers: '+(legal||'none')+' · drag a disc to align');
  if(solution&&total===solution.length){
    list.show(solution,cursor,{live:playing,ended:!playing&&cursor===total});
    if(playing)meter.play(cursor,total);else if(!worker)meter.hide();
  }
}
function play(word,{instant=false,solving=false}={}){
  clear();tape.clear();
  const moves=compact(word);
  if(solving)solution=moves;
  tape.start(moves,instant,true);
}
function manual(kind,face,direction){
  if(worker||tape.playing)return;
  if(kind==='layer'&&!unlocked(state,face)){
    const need=[...faceNames].filter((_,g)=>alignment[face][g]>=0&&alignment[face][g]!==state.phase[g]).join(', ');
    status=faceNames[face]+' is locked. Align disc'+(need.includes(',')?'s ':' ')+need+'.';sync();return;
  }
  play([{kind,face,direction}]);
}
const startScramble=instant=>{if(!worker&&!tape.playing)play(scramble(state),{instant});};
get('instant').onclick=()=>startScramble(true);
get('scramble').onclick=()=>startScramble(false);
function launch(snapshot,{instant=false,validateOnly=false}={}){
  if(worker||tape.playing||(!validateOnly&&solved(state)))return;
  clear();tape.clear();
  const job=worker=new Worker('./worker.mjs?v=1',{type:'module'});
  status=validateOnly?'Validating state':'Planning Pentacle solution';
  meter.plan(0,status);sync();
  const finish=message=>{job.terminate();worker=null;meter.hide();status=message;sync();};
  job.onmessage=({data})=>{
    if(worker!==job)return;
    if(data.error)finish(data.error);
    else if(data.state){state=data.state;finish('State imported');tape.reset();draw();}
    else if(data.moves){finish('');play(data.moves,{instant,solving:true});}
    else {status=data.progress;meter.plan(data.fraction,status);sync();}
  };
  job.onerror=()=>{if(worker===job)finish('Could not load the Pentacle solver.');};
  job.postMessage({snapshot,validateOnly});
}
get('solve').onclick=()=>launch(state);
get('solve-instant').onclick=()=>launch(state,{instant:true});
get('export-state').onclick=()=>{
  get('state-json').value=JSON.stringify(Object.fromEntries(Object.entries(state).map(([k,v])=>[k,Array.from(v)])));
};
get('import-state').onclick=()=>{
  try{launch(JSON.parse(get('state-json').value),{validateOnly:true});}
  catch{status='Paste an exported Pentacle JSON state.';sync();}
};
function stop(){worker?.terminate();worker=null;clear();tape.clear();status='Stopped';sync();draw();}
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();state=home();status='';tape.reset();draw();};
get('view').onclick=()=>{Object.assign(layout,{yaw:.58,pitch:.51,distance:5.4});draw();};
speed.oninput=()=>{
  if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}
};
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
bindCanvasTurns(canvas,{
  direct:true,pick:(x,y)=>view?.pick(x,y),
  turn(hit,drag){
    if(hit.type==='disc'){
      manual('disc',hit.face,dragDirection(drag,view.tangent(hit.point,hit.face)));
      return;
    }
    const options=faces.flatMap(({normal},f)=>{
      if(dot(normal,hit.point)<offset+1e-7)return [];
      const tangent=view.tangent(hit.point,f),len=Math.hypot(...tangent);
      if(len<1)return [];
      return [{face:f,tangent,score:Math.abs(drag.dx*tangent[0]+drag.dy*tangent[1])/len}];
    }).sort((a,b)=>b.score-a.score);
    if(options.length)manual('layer',options[0].face,dragDirection(drag,options[0].tangent));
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
