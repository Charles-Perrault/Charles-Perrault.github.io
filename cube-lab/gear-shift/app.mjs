import {depthRenderer} from '../curvy-copter-plus/depth-renderer.mjs';
import {add,cross,dot,rotate,scale} from '../curvy-copter-plus/puzzle.mjs';
import {reverseButton,scramblePlayback} from '../reverse-scramble.mjs?v=5';
import {solutionPlayback} from '../solution-list.mjs?v=19';
import {createSolutionProgress} from '../solution-progress.mjs';
import {affected,apply,axes,corners,createState,faces,formatMove,invert,isSolved,
  planScramble,spinAction,splitAction} from './model.mjs';
import {meshes} from './geometry.mjs';

const get=id=>document.getElementById(id), canvas=get('cube-canvas');
const submit=depthRenderer(canvas), ctx=submit?null:canvas.getContext('2d');
const meter=createSolutionProgress(), list=solutionPlayback(formatMove);
const actions=['instant','scramble','solve'].map(get), speed=get('turn-speed');
const splitControls=[...document.querySelectorAll('[data-split]')];
const [minusBank,plusBank]=[get('spin-negative'),get('spin-positive')];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const landing=[.65,.37,5.8];
let puzzle=createState(), worker=null, solution=null, preview=null, status='', rate=8;
let [yaw,pitch,distance]=landing, pointer=null, targets=[];
let activeCount=0;
const axisLabel=()=>puzzle.split===null?'Closed · all gears linked':
  axes[puzzle.split]+' split · two gear banks';
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true,
  apply(move){
    try{puzzle=apply(puzzle,move);activeCount+=Number(move.kind==='spin');}
    catch(error){status=error.message;return false;}
  },
  invert, render:draw, speed:()=>rate,
  preview(move,fraction){preview=move&&{move,fraction};},
  update:sync,
});

function clear(){solution=null;status='';list.clear();meter.hide();}
function sync({playing=tape.playing,paused=false,cursor=tape.cursor,total=tape.total,historyLength=tape.historyLength}={}){
  const busy=Boolean(worker)||playing;
  for(const button of actions)button.disabled=busy;
  get('solve').disabled=busy||isSolved(puzzle);
  get('stop').disabled=!busy;
  undo.disabled=busy||!historyLength;
  get('pause').hidden=!playing;
  get('pause').textContent=paused?'Resume':'Pause';
  for(const button of splitControls){
    const axis=button.dataset.split==='closed'?null:Number(button.dataset.split);
    button.disabled=busy||axis===puzzle.split;
    button.setAttribute('aria-pressed',String(axis===puzzle.split));
  }
  const bank=sign=>Object.keys(faces).find(f=>faces[f].axis===puzzle.split&&faces[f].side===sign);
  minusBank.textContent=puzzle.split===null?'All +1':bank(-1)+' +1';
  plusBank.textContent=puzzle.split===null?'All −1':bank(1)+' +1';
  minusBank.disabled=plusBank.disabled=busy;
  get('cube-status').textContent=worker?'Planning':paused?'Paused':playing?(solution?'Solving':'Turning'):
    isSolved(puzzle)?'Solved':puzzle.split===null?'Scrambled':'Split '+axes[puzzle.split];
  get('moves-applied').textContent=activeCount.toLocaleString();
  if(solution&&total===solution.length){
    list.show(solution,cursor,{live:playing,ended:!playing&&cursor===total});
    if(playing)meter.play(cursor,total);else if(!worker)meter.hide();
  }
  get('status-message').textContent=status||(playing&&total?'Move '+cursor+'/'+total:axisLabel());
}
function play(moves,{instant=false,solving=false}={}){
  clear();tape.clear();if(solving)solution=moves;
  tape.start(moves,instant,true);
}
for(const button of splitControls)button.onclick=()=>{
  if(worker||tape.playing)return;
  const next=button.dataset.split==='closed'?null:Number(button.dataset.split);
  if(next===puzzle.split)return;
  const changes=[];
  if(puzzle.split!==null)changes.push(splitAction(puzzle.split,null));
  if(next!==null)changes.push(splitAction(null,next));
  play(changes);
};
function spin(side,ticks){
  if(worker||tape.playing)return;
  play([spinAction(puzzle.split,puzzle.split===null?0:side,ticks)]);
}
minusBank.onclick=event=>spin(-1,event.shiftKey?-1:1);
plusBank.onclick=event=>spin(1,(puzzle.split===null?-1:1)*(event.shiftKey?-1:1));

function scramble(instant){
  if(worker||tape.playing)return;
  play(planScramble(puzzle,Number(get('scramble').dataset.length)||8),{instant});
}
get('instant').onclick=()=>scramble(true);
get('scramble').onclick=()=>scramble(false);
get('solve').onclick=()=>{
  if(worker||tape.playing||isSolved(puzzle))return;
  clear();tape.clear();
  try{
    const job=new Worker('./worker.mjs',{type:'module'});worker=job;
    meter.plan();status='Planning Gear Shift solution';sync();
    const finish=(error,moves)=>{
      if(worker!==job)return;job.terminate();worker=null;meter.hide();
      if(moves?.length)play(moves,{solving:true});else{status=error||'Already solved';sync();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(worker===job){status=data.label;meter.plan(data.fraction,data.label);sync();}
    };
    job.onerror=()=>finish('Could not load the Gear Shift solver.');
    job.postMessage(puzzle);
  }catch(error){worker=null;status=error.message;meter.hide();sync();}
};
function stop(){worker?.terminate();worker=null;clear();tape.clear();status='Stopped';sync();draw();}
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();puzzle=createState();activeCount=0;status='';tape.reset();draw();};
get('view').onclick=()=>{[yaw,pitch,distance]=landing;draw();};
speed.oninput=()=>{if(speed.validity.valid&&speed.valueAsNumber>0){
  rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';
}};
const local=e=>{const rect=canvas.getBoundingClientRect();return [e.clientX-rect.left,e.clientY-rect.top];};
function hitGear(x,y){
  let winner,depth=Infinity;
  for(const {polygon:[a,b,c],corner,d} of targets){
    const cross2=(u,v)=> (v[0]-u[0])*(y-u[1])-(v[1]-u[1])*(x-u[0]);
    const w=[cross2(a,b),cross2(b,c),cross2(c,a)];
    if((w.every(v=>v>=0)||w.every(v=>v<=0))&&d<depth){winner=corner;depth=d;}
  }
  return winner;
}
canvas.onpointerdown=e=>{
  if(e.button!==0)return;
  const [x,y]=local(e), wantsSpin=e.shiftKey||e.pointerType==='touch';
  const corner=wantsSpin&&!worker&&!tape.playing?hitGear(x,y):undefined;
  pointer={x,y,startX:x,startY:y,corner};
  canvas.setPointerCapture(e.pointerId);
  if(corner!==undefined)document.querySelector('main').dataset.turning='';
};
canvas.onpointermove=e=>{
  if(!pointer)return;
  const [x,y]=local(e);
  if(pointer.corner===undefined){
    yaw-=(x-pointer.x)*.008;pitch=clamp(pitch+(y-pointer.y)*.008,-1.55,1.55);draw();
  }
  pointer.x=x;pointer.y=y;
};
function clearPointer(){pointer=null;delete document.querySelector('main').dataset.turning;}
canvas.onpointercancel=clearPointer;
canvas.onpointerup=e=>{
  if(pointer?.corner!==undefined&&!worker&&!tape.playing){
    const [x,y]=local(e), dx=x-pointer.startX,dy=y-pointer.startY;
    if(Math.hypot(dx,dy)>=8){
      const dir=Math.abs(dx)>=Math.abs(dy)?Math.sign(dx):-Math.sign(dy);
      const gear=corners[pointer.corner], ticks=clamp(Math.round(Math.hypot(dx,dy)/30),1,20);
      spin(puzzle.split===null?0:gear.signs[puzzle.split],dir*ticks*gear.direction);
    }
  }
  clearPointer();
};
canvas.onwheel=e=>{e.preventDefault();distance=clamp(distance*Math.exp(e.deltaY*.002),3.6,16);draw();};
canvas.onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')yaw+=e.key==='ArrowLeft'?.12:-.12;
  else if(e.key==='ArrowUp'||e.key==='ArrowDown')pitch=clamp(pitch+(e.key==='ArrowUp'?.12:-.12),-1.55,1.55);
  else if(['+','=','-'].includes(e.key))distance=clamp(distance*(e.key==='-'?1.1:.9),3.6,16);
  else return;
  e.preventDefault();draw();
};

const sub=(a,b)=>add(a,scale(b,-1));
const average=pts=>scale(pts.reduce(add,[0,0,0]),1/pts.length);
const gap=.34;
function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const dpr=Math.min(devicePixelRatio||1,2), width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(look,right),wide=w>=680;
  const topEdge=canvas.getBoundingClientRect().top;
  const dock=(document.querySelector('.moves-dock')?.getBoundingClientRect().top??h*.44)-topEdge;
  const tools=(speed.closest('.setup-dock')?.getBoundingClientRect().bottom??h*.18)-topEdge;
  const top=clamp(tools,0,h*.29)+8,bottom=clamp(dock-10,top+82,h*.63);
  const zoom=wide?2.25:Math.min(w/h*2.2,(bottom-top)/h*3.05);
  const vertical=wide?0:1-(top+bottom)/h;
  const camera=scale(look,distance);
  const project=p=>{const z=distance-dot(p,look);return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+vertical*z,z-2,z];};
  const screen=([x,y,,z])=>[(1+x/z)*w/2,(1-y/z)*h/2];
  const packed=[], paint=[], pick=[];
  const {move,fraction}=preview??{};
  const splitting=move?.kind==='split';
  const splitAxis=splitting?(move.to??move.from):puzzle.split;
  const splitScale=splitting?(move.to===null?1-fraction:fraction):1;
  const separation=gap*splitScale;
  function emit(vertices,normal,ink,corner){
    const mid=average(vertices), view=sub(camera,mid);
    if(normal&&dot(normal,view)<=0&&corner!==undefined)return;
    const light=normal? .72+.24*Math.max(0,dot(normal,[-.36,.83,.51])) : .83;
    const color=ink.map(x=>x*light);
    const pts=vertices.map(project), d=pts.reduce((sum,p)=>sum+p[3],0)/3;
    if(submit)for(const p of pts)packed.push(...p,...color);
    else paint.push({points:pts.map(screen),color,d});
    if(corner!==undefined)pick.push({polygon:pts.map(screen),corner,d});
  }
  // A dark telescoping axle remains visible between the split banks.
  if(splitAxis!==null&&separation>.01){
    const b=(splitAxis+1)%3,c=(splitAxis+2)%3;
    const square=[[-1,-1],[-1,1],[1,1],[1,-1]];
    const point=(t,j)=>{const p=[0,0,0];p[splitAxis]=t;p[b]=square[j][0]*.22;p[c]=square[j][1]*.22;return p;};
    for(let j=0;j<4;j++){
      const n=(j+1)%4, s=separation+.48;
      const q=[point(-s,j),point(s,j),point(s,n),point(-s,n)];
      emit(q.slice(0,3),null,[.19,.22,.27]);emit([q[0],q[2],q[3]],null,[.19,.22,.27]);
    }
  }
  // The fixed support is tucked under the geared shells, rather than a cube
  // that would accidentally turn with one of them.
  for(const normal of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
    const axis=normal.findIndex(Boolean),i=(axis+1)%3,j=(axis+2)%3;
    const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
      const p=scale(normal,.73);p[i]=.73*a;p[j]=.73*b;return p;
    });
    if(dot(normal,sub(camera,average(pts)))>0){
      emit(pts.slice(0,3),normal,[.055,.07,.092]);emit([pts[0],pts[2],pts[3]],normal,[.055,.07,.092]);
    }
  }
  for(const [corner,gear] of corners.entries()){
    const moving=move?.kind==='spin'&&affected(puzzle,move,corner);
    const angle=2*Math.PI*(puzzle.phases[corner]+(moving?move.ticks*gear.direction*fraction:0))/gear.teeth;
    const offset=[0,0,0];
    if(splitAxis!==null)offset[splitAxis]=separation*gear.signs[splitAxis];
    for(const {vertices,normal,ink,sticker} of meshes[corner]){
      const n=rotate(normal,gear.axis,angle);
      const at=vertices.map(p=>add(rotate(p,gear.axis,angle),offset));
      emit(at,n,ink,sticker?corner:undefined);
    }
  }
  targets=pick;
  if(submit){submit(packed);return;}
  if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  for(const {points,color} of paint.sort((a,b)=>b.d-a.d)){
    ctx.fillStyle='rgb('+color.map(x=>Math.round(255*x)).join(',')+')';
    ctx.beginPath();ctx.moveTo(...points[0]);points.slice(1).forEach(p=>ctx.lineTo(...p));ctx.closePath();ctx.fill();
  }
}
new ResizeObserver(draw).observe(canvas);
document.addEventListener('DOMContentLoaded',()=>requestAnimationFrame(draw));
document.querySelector('.moves-dock').addEventListener('toggle',draw);
tape.clear();draw();
