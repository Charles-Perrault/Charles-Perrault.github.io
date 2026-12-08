import { bindCanvasTurns,canvasHitTest } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import {add,cross,dot,scale,sub} from '../shape-mods/geometry.mjs';
import {H,HUB,moves,label as moveLabel,spin,selects,turn,inverse,home,isSolved,fromState,scramble as makeScramble,
  armInk,hubInk} from './model.mjs';
import {armGeometry,hubGeometry} from './geometry.mjs';

const get=id=>document.getElementById(id), canvas=get('cube-canvas');
const workbench=get('siamese-domino-workbench');
const setupDock=workbench.querySelector('.setup-dock'), actionDock=workbench.querySelector('.action-dock');
const display=([x,y,z])=>[x,z,-y],source=([x,y,z])=>[x,-z,y];
const shellCorners=[-4.05,4.05].flatMap(x=>[-H,H].flatMap(y=>[-4.05,4.05].map(z=>[x,y,z])));
const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
const meter=createSolutionProgress(), list=solutionPlayback(moveLabel);
const toggleMoves=get('toggle-solution');
function showSolutionToggle(open){
  const panel=actionDock.querySelector('.solution-panel');
  if(panel)panel.classList.toggle('fused-visible-on-mobile',open);
  toggleMoves.setAttribute('aria-expanded',String(open));
  toggleMoves.textContent=open?'Hide solution moves':'Show solution moves';
}
toggleMoves.onclick=()=>showSolutionToggle(toggleMoves.getAttribute('aria-expanded')!=='true');
const actions=['instant','scramble','solve','solve-instant','import-state','export-state'].map(get), speed=get('turn-speed');
let puzzle=home(), worker=null, solverWorker=null, solution=null, preview=null, status='';
let yaw=.49,pitch=.68,distance=8.9,rate=24;
let picker=null,projectToScreen=null,viewRay=null;
const buttons=moves.filter(m=>m.direction<0).map(defaultMove=>{
  const base=defaultMove;
  const b=document.createElement('button'); b.type='button'; b.textContent=moveLabel(base);
  b.setAttribute('aria-label','Turn '+b.textContent+' layer');
  b.onclick=e=>{if(!worker&&!tape.playing)play([(e.shiftKey!==get('inverse-turn').checked)?inverse(base):base]);};
  get('slices').append(b); return b;
});
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true,apply:move=>{const next=turn(puzzle,move);if(!next)return false;puzzle=next;return true;},invert:inverse,
  render:draw,speed:()=>rate,
  preview(move,fraction) { preview=move&&{move,fraction}; },
  update:sync,
});
function clear(){solution=null;status='';list.clear();meter.hide();showSolutionToggle(false);toggleMoves.hidden=true;}
function sync({playing=tape.playing,paused=false,cursor=tape.cursor,total=tape.total,historyLength=tape.historyLength}={}) {
  const busy=Boolean(worker)||playing;
  for(const b of [...actions,...buttons]) b.disabled=busy;
  get('solve').disabled=get('solve-instant').disabled=busy||isSolved(puzzle);
  get('stop').disabled=!busy;
  undo.disabled=busy||!historyLength;
  get('pause').hidden=!playing;get('pause').textContent=paused?'Resume':'Pause';
  get('cube-status').textContent=worker?'Planning':paused?'Paused':playing?(solution?'Solving':'Turning'):isSolved(puzzle)?'Solved':'Scrambled';
  get('moves-applied').textContent=historyLength.toLocaleString();
  if(solution&&total===solution.length) {
    list.show(solution,cursor,{live:playing,ended:!playing&&cursor===total});
    toggleMoves.hidden=false;
    if(playing) meter.play(cursor,total); else if(!worker) meter.hide();
  }
  const step=solution&&playing?solution.at(cursor):null;
  get('status-message').textContent=status||(total?'Move '+cursor+'/'+total+(step?' · '+moveLabel(step):''):'Ready to turn');
}
function play(moves,{instant=false,solving=false}={}) {
  clear();tape.clear();if(solving)solution=moves;
  tape.start(moves,instant,true);
}
function scramble(instant) {
  if(!worker&&!tape.playing) play(makeScramble(puzzle,Number(get('scramble').dataset.length)||35),{instant});
}
get('scramble').onclick=()=>scramble(false);
get('instant').onclick=()=>scramble(true);
function solvePuzzle(instant){
  if(worker||tape.playing||isSolved(puzzle))return;
  clear();tape.clear();
  try{
    const job=solverWorker??=new Worker('./worker.mjs?v=1',{type:'module'});worker=job;
    status='Planning Siamese 2×3×3 Fully Functional solution';meter.plan(undefined,status);sync();
    const finish=(error,moves)=>{
      if(worker!==job)return;worker=null;meter.hide();
      if(moves?.length) play(moves,{solving:true,instant});else{status=error||'Already solved';sync();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(worker===job){status=data.label||'Planning Siamese 2×3×3 Fully Functional solution';meter.plan(data.fraction,status);sync();}
    };
    job.onerror=()=>{job.terminate();solverWorker=null;finish('Could not load the Siamese 2×3×3 Fully Functional solver.');};
    job.postMessage(puzzle);
  }catch(error){worker=null;status=error.message;meter.hide();sync();}
}
get('solve').onclick=()=>solvePuzzle(false);
get('solve-instant').onclick=()=>solvePuzzle(true);
get('export-state').onclick=()=>{get('state-json').value=JSON.stringify(Array.from(puzzle));status='State exported';sync();};
get('import-state').onclick=()=>{
  try{const imported=fromState(JSON.parse(get('state-json').value));stop();puzzle=imported;tape.reset();status='State imported';}
  catch(error){status='Import failed: '+error.message;}
  sync();draw();
};
function stop(){if(worker){worker.terminate();worker=solverWorker=null;}clear();tape.clear();status='Stopped';sync();draw();}
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();puzzle=home();status='';tape.reset();draw();};
get('view').onclick=()=>{yaw=.49;pitch=.68;distance=8.9;draw();};
speed.oninput=()=>{if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}};
bindCanvasTurns(canvas,{
  direct:true,
  pick(x,y){
    const hit=picker?.hit(x,y);
    if(!hit)return;
    const {origin,direction}=viewRay(x,y), t=dot(sub(hit.anchor,origin),hit.normal)/dot(direction,hit.normal);
    return {...hit,anchor:add(origin,scale(direction,t))};
  },
  turn({anchor,id},{dx,dy}){
    if(worker||tape.playing)return;
    let best,weight=-Infinity;
    for(const m of moves){
      if(!selects(id,m))continue;
      const a=projectToScreen(display(spin(source(anchor),m,-.14)));
      const b=projectToScreen(display(spin(source(anchor),m,.14)));
      const x=b[0]-a[0],y=b[1]-a[1],l=Math.hypot(x,y);
      const score=l>1?(x*dx+y*dy)/l:.15*(Math.abs(dx)>=Math.abs(dy)?dx:-dy)*m.direction;
      if(score>weight){best=m;weight=score;}
    }
    if(best)play([best]);
  },
  orbit(dx,dy){yaw-=dx*.008;pitch=clamp(pitch+dy*.008,-1.55,1.55);draw();}
});
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onwheel=e=>{e.preventDefault();distance=clamp(distance*Math.exp(e.deltaY*.002),6,22);draw();};
canvas.onkeydown=e=>{
  const key=e.key;
  if(key==='ArrowLeft'||key==='ArrowRight') yaw+=key==='ArrowLeft'?.12:-.12;
  else if(key==='ArrowUp'||key==='ArrowDown') pitch=clamp(pitch+(key==='ArrowUp'?.12:-.12),-1.55,1.55);
  else if(key==='+'||key==='='||key==='-') distance=clamp(distance*(key==='-'?1.12:.89),6,22);
  else return;
  e.preventDefault();draw();
};
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const dpr=Math.min(devicePixelRatio||1,2),width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)], up=cross(look,right), wide=w>=680;
  let zoom=1.20, offsetY=0;
  if(!wide){
    const canvasTop=canvas.getBoundingClientRect().top;
    const top=setupDock.getBoundingClientRect().bottom-canvasTop+8;
    const bottom=actionDock.getBoundingClientRect().top-canvasTop-10;
    const extents=shellCorners.map(p=>dot(p,up)/(distance-dot(p,look)));
    const lo=Math.min(...extents),hi=Math.max(...extents);
    zoom=Math.min(1.9,w/h*2.52,Math.max(55,bottom-top)*2/(h*(hi-lo)));
    offsetY=1-(top+Math.max(55,bottom-top)/2)*2/h-(hi+lo)*zoom/2;
  }
  const project=p=>{const z=distance-dot(p,look);return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+offsetY*z,z-2,z];};
  projectToScreen=p=>{const [x,y,,z]=project(p);return [(1+x/z)*w/2,(1-y/z)*h/2];};
  viewRay=(x,y)=>({
    origin:scale(look,distance),
    direction:add(scale(look,-1),add(scale(right,(2*x/w-1)*w/(zoom*h)),scale(up,(1-2*y/h-offsetY)/zoom))),
  });
  picker=canvasHitTest(w,h);
  const packed=[], fallback=[];
  const paintDepth=vertices=>vertices.reduce((sum,p)=>sum+p[3],0)/vertices.length;
  function fill(vertices, indices, color, z, layer=0){
    if(submit){for(const i of indices)packed.push(...vertices[i],...color);}
    else fallback.push({polygon:vertices,paint:color,z:z??paintDepth(vertices),layer});
  }
  const border=[.047,.053,.068],wall=[.043,.051,.067],eye=scale(look,distance);
  const move=preview?.move, moving=id=>!!(move&&selects(id,move));
  const tr=(p,id,vector=false)=>display(moving(id)?spin(p,move,preview.fraction,vector):p);
  const tone=(ink,n)=>{
    const light=.73+.26*Math.max(0,dot(n,[-.3,.84,.43]));
    return [1,3,5].map(i=>parseInt(ink.slice(i,i+2),16)*light/255);
  };
  const emit=(points,{id,n,center},color,depth,layer=0)=>{
    const outline=points.map(p=>project(tr(p,id))),indices=[];
    for(let i=1;i+1<outline.length;i++)indices.push(0,i,i+1);
    fill(outline,indices,color,depth,layer);return outline;
  };
  for(const {faces} of armGeometry)for(const face of faces){
    const {id,axis,n,center,points,neighbor,ink}=face;
    if(neighbor!==undefined&&moving(id)===moving(neighbor))continue;
    const normal=tr(n,id,true),anchor=tr(center,id);
    if(dot(normal,sub(eye,anchor))<=0)continue;
    const depth=project(anchor)[3],outline=emit(points,face,ink?border:wall,depth);
    if(!preview)picker.add(outline,{anchor,normal,id});
    if(ink)emit(ink,face,tone(armInk(puzzle,id,axis),normal),depth,1);
  }
  for(const face of hubGeometry){
    const {id,n,center,points,painted,wall:isWall,internal}=face;
    if(internal&&(!move||move.axis<HUB))continue;
    const normal=tr(n,id,true),anchor=tr(center,id);
    if(dot(normal,sub(eye,anchor))<=0)continue;
    const depth=project(anchor)[3],outline=emit(points,face,painted?tone(hubInk(puzzle,id,isWall),normal):wall,depth);
    if(!preview)picker.add(outline,{anchor,normal,id});
  }
  if(submit){submit(packed);return;}
  if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  for(const {polygon,paint} of fallback.sort((a,b)=>b.z-a.z||a.layer-b.layer)){
    ctx.beginPath();for(const [i,[x,y,,z]] of polygon.entries())ctx[i?'lineTo':'moveTo']((1+x/z)*w/2,(1-y/z)*h/2);
    ctx.closePath();ctx.fillStyle='rgb('+paint.map(v=>Math.round(255*v)).join(',')+')';ctx.fill();
  }
}
const sizeObserver=new ResizeObserver(draw);
for(const element of [canvas,setupDock,actionDock]) sizeObserver.observe(element);
sync();draw();
