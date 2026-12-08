import { bindCanvasTurns,canvasHitTest } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { add,cross,dot,scale,sub,rotateOn } from '../shape-mods/geometry.mjs';
import { axes,moves,bodyCells,bodyFaces,world,worldPalette,worldLabel as moveLabel,turn,inverse,angle,jointCenter,jointRadius,
  isSolved,createState,fromState,scramble as makeScramble,chambers } from './model.mjs';

const get=id=>document.getElementById(id), canvas=get('cube-canvas');
const workbench=get('fused-cubes-2-workbench');
const setupDock=workbench.querySelector('.setup-dock'), actionDock=workbench.querySelector('.action-dock');
const shellCorners=[-2,2].flatMap(x=>[-2,2].flatMap(y=>[-2,2].map(z=>[x,y,z])));
const mesh=bodyCells.map(cell=>({...cell,faces:bodyFaces(cell)}));
const jointPolygons=axes.flatMap((normal,axis)=>[-1,1].map(sign=>{
  const n=scale(normal,sign),a=(axis+1)%3,b=(axis+2)%3;
  const center=add(jointCenter,scale(n,jointRadius));
  const neighbor=mesh.find(({position,core})=>world(position,core).every((x,i)=>x===center[i]+n[i]*.5));
  const points=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([u,v])=>{
    const p=center.slice();p[a]+=u;p[b]+=v;return p;
  });
  return {center,normal:n,neighbor,points};
}));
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
let puzzle=createState(), worker=null, solverWorker=null, solution=null, preview=null, status='';
let yaw=.66,pitch=.38,distance=8.2,rate=24;
let picker=null,projectToScreen=null,viewRay=null;
const buttons=moves.filter(m=>m.turns===1).map(defaultMove=>{
  const base=defaultMove;
  const b=document.createElement('button'); b.type='button'; b.textContent=moveLabel(base);
  b.setAttribute('aria-label','Turn '+b.textContent+' layer');
  b.onclick=e=>{if(!worker&&!tape.playing)play([(e.shiftKey!==get('inverse-turn').checked)?inverse(base):base]);};
  get('slices').append(b); return b;
});
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true,apply:move=>turn(puzzle,move),invert:inverse,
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
    status='Planning Fused Cubes 2 solution';meter.plan(undefined,status);sync();
    const finish=(error,moves)=>{
      if(worker!==job)return;worker=null;meter.hide();
      if(moves?.length) play(moves,{solving:true,instant});else{status=error||'Already solved';sync();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(worker===job){status=data.label||'Planning Fused Cubes 2 solution';meter.plan(data.fraction,status);sync();}
    };
    job.onerror=()=>{job.terminate();solverWorker=null;finish('Could not load the Fused Cubes 2 solver.');};
    job.postMessage(puzzle);
  }catch(error){worker=null;status=error.message;meter.hide();sync();}
}
get('solve').onclick=()=>solvePuzzle(false);
get('solve-instant').onclick=()=>solvePuzzle(true);
get('export-state').onclick=()=>{get('state-json').value=JSON.stringify(puzzle.map(s=>Array.from(s)));status='State exported';sync();};
get('import-state').onclick=()=>{
  try{const imported=fromState(JSON.parse(get('state-json').value));stop();puzzle=imported;tape.reset();status='State imported';}
  catch(error){status='Import failed: '+error.message;}
  sync();draw();
};
function stop(){if(worker){worker.terminate();worker=solverWorker=null;}clear();tape.clear();status='Stopped';sync();draw();}
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();puzzle=createState();status='';tape.reset();draw();};
get('view').onclick=()=>{yaw=.66;pitch=.38;distance=8.2;draw();};
speed.oninput=()=>{if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}};
bindCanvasTurns(canvas,{
  direct:true,
  pick(x,y){
    const hit=picker?.hit(x,y);
    if(!hit)return;
    const {origin,direction}=viewRay(x,y), t=dot(sub(hit.anchor,origin),hit.normal)/dot(direction,hit.normal);
    return {...hit,anchor:add(origin,scale(direction,t))};
  },
  turn({anchor,core,position},{dx,dy}){
    if(worker||tape.playing)return;
    const pivot=world([0,0,0],core);
    let best,weight=-Infinity;
    for(const m of moves){
      if(m.core!==core||m.turns===2||position[m.axis]!==m.layer)continue;
      const n=world(axes[m.axis],core,true),d=angle(m)*.15;
      const rotateAround=t=>{
        const p=sub(anchor,pivot);
        return add(pivot,add(add(scale(p,Math.cos(t)),scale(cross(n,p),Math.sin(t))),scale(n,dot(n,p)*(1-Math.cos(t)))));
      };
      const a=projectToScreen(rotateAround(-d)),b=projectToScreen(rotateAround(d));
      const x=b[0]-a[0],y=b[1]-a[1],l=Math.hypot(x,y);
      const score=l>1?(x*dx+y*dy)/l:.15*(Math.abs(dx)>=Math.abs(dy)?dx:-dy)*m.turns;
      if(score>weight){best=m;weight=score;}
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
  let zoom=2.20, offsetY=0;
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
  const border=[.046,.052,.065],wall=[.040,.048,.064],joint=[.062,.074,.101],quad=[0,1,2,0,2,3];
  const move=preview?.move;
  const moving=cell=>!!(move&&cell&&move.core===cell.core&&cell.position[move.axis]===move.layer);
  const eye=scale(look,distance);
  for(const {center,normal,neighbor,points} of jointPolygons){
    if(neighbor&&!moving(neighbor))continue;
    if(dot(normal,sub(eye,center))>0)fill(points.map(project),quad,joint,project(center)[3]);
  }
  for(const cell of mesh){
    const {core,position,faces}=cell;
    const active=moving(cell), r=active?angle(move)*preview.fraction:0;
    const tr=(p,vector=false)=>world(active?rotateOn(p,move.axis,r):p,core,vector);
    for(const {normal,at,center,points,ink,other,fixed} of faces){
      if((other&&active===moving(other))||(fixed&&!active))continue;
      const n=tr(normal,true),p=tr(center);
      if(dot(n,sub(eye,p))<=0)continue;
      const outline=points.map(v=>project(tr(v))),depth=project(p)[3];
      fill(outline,quad,ink?border:wall,depth);
      if(!preview)picker.add(outline,{anchor:p,normal:n,core,position},quad);
      if(!ink)continue;
      const source=chambers[core].stickers[puzzle[core][at]];
      const paint=worldPalette(world(source.normal,core,true));
      const light=.71+.28*Math.max(0,dot(n,[-.3,.84,.43]));
      const rgb=[1,3,5].map(i=>parseInt(paint.slice(i,i+2),16)*light/255);
      fill(ink.map(v=>project(tr(v))),quad,rgb,depth,1);
    }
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
