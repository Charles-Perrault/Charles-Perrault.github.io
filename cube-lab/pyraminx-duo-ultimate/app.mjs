import { bindCanvasTurns, canvasHitTest } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import {add,cross,dot,scale,sub} from '../shape-mods/geometry.mjs';
import {axes,corners,moves,parts,tiles,palette,label as moveLabel,affected,rotate,angle as moveAngle,turn,
  isSolved,createState,fromState,scramble as makeScramble,variantNames} from './model.mjs';

const get=id=>document.getElementById(id), canvas=get('cube-canvas');
const workbench=get('duo-ultimate-workbench');
const variant=workbench.dataset.variant||'ultimate', name=variantNames[variant];
get('cube-dimensions').textContent=name;
canvas.setAttribute('aria-label',name+'. Drag a piece to turn. Right-drag or drag the background to orbit.');
get('solve').setAttribute('aria-label','Solve '+name);
workbench.querySelector('[data-mode="'+variant+'"]').setAttribute('aria-current','page');
const setupDock=workbench.querySelector('.setup-dock'), actionDock=workbench.querySelector('.action-dock');
const shellCorners=corners;
const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
const meter=createSolutionProgress(), list=solutionPlayback(moveLabel);
const actions=['instant','scramble','solve','solve-instant','import-state','export-state'].map(get), speed=get('turn-speed');
let puzzle=createState(variant), worker=null, solverWorker=null, solution=null, preview=null, status='';
let yaw=1.01,pitch=.16,distance=4.9,rate=24;
let picker=null, projectToScreen=null,viewRay=null;
const buttons=moves.filter((_,id)=>id%2===0).map(defaultMove=>{
  const base=defaultMove;
  const b=document.createElement('button'); b.type='button'; b.textContent=moveLabel(base);
  b.setAttribute('aria-label','Turn '+b.textContent+' layer');
  b.onclick=e=>{if(!worker&&!tape.playing)play([{...base,direction:base.direction*((e.shiftKey!==get('inverse-turn').checked)?-1:1)}]);};
  get('slices').append(b); return b;
});
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true,apply:move=>{const next=turn(puzzle,move);if(!next)return false;puzzle=next;return true;},invert:m=>({...m,direction:-m.direction}),
  render:draw,speed:()=>rate,
  preview(move,fraction) { preview=move&&{move,fraction}; },
  update:sync,
});
function clear(){solution=null;status='';list.clear();meter.hide();}
function sync({playing=tape.playing,paused=false,cursor=tape.cursor,total=tape.total,historyLength=tape.historyLength}={}) {
  const busy=Boolean(worker)||playing;
  for(const b of [...actions,...buttons]) b.disabled=busy;
  get('solve').disabled=get('solve-instant').disabled=busy||isSolved(puzzle,variant);
  get('stop').disabled=!busy;
  undo.disabled=busy||!historyLength;
  get('pause').hidden=!playing;get('pause').textContent=paused?'Resume':'Pause';
  get('cube-status').textContent=worker?'Planning':paused?'Paused':playing?(solution?'Solving':'Turning'):isSolved(puzzle,variant)?'Solved':'Scrambled';
  get('moves-applied').textContent=historyLength.toLocaleString();
  if(solution&&total===solution.length) {
    list.show(solution,cursor,{live:playing,ended:!playing&&cursor===total});
    if(playing) meter.play(cursor,total); else if(!worker) meter.hide();
  }
  get('status-message').textContent=status||(total?'Move '+cursor+'/'+total:'Ready to turn');
}
function play(moves,{instant=false,solving=false}={}) {
  clear();tape.clear();if(solving)solution=moves;
  tape.start(moves,instant,true);
}
function scramble(instant) {
  if(!worker&&!tape.playing) play(makeScramble(puzzle,variant,Number(get('scramble').dataset.length)||18),{instant});
}
get('scramble').onclick=()=>scramble(false);
get('instant').onclick=()=>scramble(true);
function solvePuzzle(instant){
  if(worker||tape.playing||isSolved(puzzle,variant))return;
  clear();tape.clear();
  try{
    const job=solverWorker??=new Worker(new URL('./worker.mjs?v=1',import.meta.url),{type:'module'});worker=job;
    status='Planning '+name+' solution';meter.plan(undefined,status);sync();
    const finish=(error,moves)=>{
      if(worker!==job)return;worker=null;meter.hide();
      if(moves?.length) play(moves,{solving:true,instant});else{status=error||'Already solved';sync();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(worker===job){status=data.label||'Planning '+name+' solution';meter.plan(data.fraction,status);sync();}
    };
    job.onerror=()=>{job.terminate();solverWorker=null;finish('Could not load the Pyraminx Duo solver.');};
    job.postMessage({puzzle,variant});
  }catch(error){worker=null;status=error.message;meter.hide();sync();}
}
get('solve').onclick=()=>solvePuzzle(false);
get('solve-instant').onclick=()=>solvePuzzle(true);
get('export-state').onclick=()=>{get('state-json').value=JSON.stringify({variant,paint:Array.from(puzzle)});status='State exported';sync();};
get('import-state').onclick=()=>{
  try{const raw=JSON.parse(get('state-json').value);
    if(raw.variant&&raw.variant!==variant)throw RangeError('Open the matching Duo variant before importing this paint state.');
    const imported=fromState(raw.paint??raw,variant);stop();puzzle=imported;tape.reset();status='State imported';}
  catch(error){status='Import failed: '+error.message;}
  sync();draw();
};
function stop(){if(worker){worker.terminate();worker=solverWorker=null;}clear();tape.clear();status='Stopped';sync();draw();}
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();puzzle=createState(variant);status='';tape.reset();draw();};
get('view').onclick=()=>{yaw=1.01;pitch=.16;distance=4.9;draw();};
speed.oninput=()=>{if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}};
bindCanvasTurns(canvas,{
  direct:true,
  pick(x,y){
    const hit=picker?.hit(x,y);
    if(!hit)return;
    const {origin,direction}=viewRay(x,y), t=dot(sub(hit.anchor,origin),hit.normal)/dot(direction,hit.normal);
    return {...hit,anchor:add(origin,scale(direction,t))};
  },
  turn({anchor,mask},{dx,dy}){
    if(worker||tape.playing)return;
    let best=null, weight=-Infinity;
    for(const move of moves){
      if(!affected(mask,move.axis))continue;
      const n=axes[move.axis],a=moveAngle(move)*.12;
      const from=projectToScreen(rotate(anchor,n,-a)),to=projectToScreen(rotate(anchor,n,a));
      const x=to[0]-from[0], y=to[1]-from[1], d=Math.hypot(x,y);
      if(d<1){
        // Almost exactly on the face axis: a horizontal drag still gives
        // a deterministic turn instead of swallowing the gesture.
        const score=.2*dx*move.direction;
        if(score>weight){weight=score;best=move;}
        continue;
      }
      const score=(x*dx+y*dy)/d;
      if(score>weight){weight=score;best=move;}
    }
    if(best)play([best]);
  },
  orbit(dx,dy){yaw-=dx*.008;pitch=clamp(pitch+dy*.008,-1.55,1.55);draw();}
});
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onwheel=e=>{e.preventDefault();distance=clamp(distance*Math.exp(e.deltaY*.002),3,14);draw();};
canvas.onkeydown=e=>{
  const key=e.key;
  if(key==='ArrowLeft'||key==='ArrowRight') yaw+=key==='ArrowLeft'?.12:-.12;
  else if(key==='ArrowUp'||key==='ArrowDown') pitch=clamp(pitch+(key==='ArrowUp'?.12:-.12),-1.55,1.55);
  else if(key==='+'||key==='='||key==='-') distance=clamp(distance*(key==='-'?1.12:.89),3,14);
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
  let zoom=2.55, offsetY=0;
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
  const shadow=[.033,.039,.050], skin=[.082,.097,.124], depths=new Map();
  const moving=mask=>preview&&affected(mask,preview.move.axis);
  const getTransform=mask=>moving(mask)
    ?p=>rotate(p,axes[preview.move.axis],moveAngle(preview.move)*preview.fraction)
    :p=>p;
  function emit(points,ink,depth,layer=0){
    const outline=points.map(project),indices=[];
    for(let i=1;i+1<points.length;i++)indices.push(0,i,i+1);
    fill(outline,indices,ink,depth,layer);
    return outline;
  }
  for(const {mask,faces} of parts){
    const tr=getTransform(mask);
    for(const {points,normal,anchor,color} of faces){
      const n=tr(normal),c=tr(anchor);
      if(dot(n,sub(scale(look,distance),c))<=0)continue;
      const depth=project(c)[3],outline=emit(points.map(tr),color?skin:shadow,depth);
      if(color)depths.set(mask+'|'+(color-1),depth);
      if(!preview)picker.add(outline,{mask,anchor:c,normal:n});
    }
  }
  for(const [i,{mask,f,v,normal}] of tiles.entries()){
    const depth=depths.get(mask+'|'+f);
    if(depth===undefined)continue;
    const tr=getTransform(mask),n=tr(normal),light=.71+.28*Math.max(0,dot(n,[-.3,.84,.43]));
    const paint=[1,3,5].map(o=>parseInt(palette[puzzle[i]].slice(o,o+2),16)*light/255);
    emit(v.map(p=>add(tr(p),scale(n,.003))),paint,depth,1);
  }
  if(submit){submit(packed);return;}
  if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.lineWidth=1/dpr;ctx.lineJoin='round';
  for(const {polygon,paint} of fallback.sort((a,b)=>b.z-a.z||a.layer-b.layer)){
    ctx.beginPath();for(const [i,[x,y,,z]] of polygon.entries())ctx[i?'lineTo':'moveTo']((1+x/z)*w/2,(1-y/z)*h/2);
    ctx.closePath();
    ctx.strokeStyle=ctx.fillStyle='rgb('+paint.map(v=>Math.round(255*v)).join(',')+')';
    // Cover the 2D rasterizer's hairline cracks between adjacent paint sectors.
    ctx.stroke();ctx.fill();
  }
}
const sizeObserver=new ResizeObserver(draw);
for(const element of [canvas,setupDock,actionDock]) sizeObserver.observe(element);
sync();draw();
