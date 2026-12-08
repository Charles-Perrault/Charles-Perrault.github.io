import { bindCanvasTurns, canvasHitTest, dragDirection } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { formatTurn } from '../cube.mjs';
import { add,cross,dot,rotateOn,scale,sub } from '../shape-mods/geometry.mjs';
import { posePieces } from '../shape-mods/pose.mjs';
import { CloverState, inverse } from './model.mjs';
import { cloverGeometry } from './geometry.mjs';

const get=id=>document.getElementById(id), canvas=get('cube-canvas');
const initialGeometry=cloverGeometry(new CloverState());
const submit=depthRenderer(canvas), ctx=submit?null:canvas.getContext('2d');
const solutionMeter=createSolutionProgress();
const list=solutionPlayback(move=>formatTurn({axis:move.axis,layer:move.layer,turns:move.direction},3));
const speeds=get('turn-speed');
const actions=['instant','scramble','solve'].map(get);
const faceTurns={R:[0,2,-1],L:[0,0,1],U:[1,2,-1],D:[1,0,1],F:[2,2,-1],B:[2,0,1]};
const buttons=[...document.querySelectorAll('[data-move]')];
let model=new CloverState(), worker=null, plan=null, mode='', status='', preview=null;
let rate=24, yaw=.34,pitch=.11,distance=5.8;
let hitTest=null;
const undo=reverseButton(get('scramble'),()=>{resetSolution(); tape.undo();});
const tape=scramblePlayback({
  trackHistory:true, invert:inverse, speed:()=>rate, render:draw,
  apply(move) { if(model.turn(move)) return; status='This turn is not legal.'; return false; },
  preview(move,fraction) { preview=move&&{...move,angle:(move.direction*Math.PI/2)*fraction}; },
  update(view) { controls(view); },
});
function resetSolution() { plan=null; mode=''; status=''; list.clear(); solutionMeter.hide(); }
function asMove(label,inverted=false) {
  const [axis,layer,direction]=faceTurns[label]; return {axis,layer,direction:inverted?-direction:direction};
}
function controls({playing=tape.playing,paused=false,historyLength=tape.historyLength,cursor=tape.cursor,total=tape.total}={}) {
  const busy=Boolean(worker)||playing;
  for(const action of actions) action.disabled=busy;
  get('solve').disabled=busy||model.solved;
  get('stop').disabled=!busy;
  undo.disabled=busy||!historyLength;
  get('pause').hidden=!playing;
  get('pause').textContent=paused?'Resume':'Pause';
  for(const button of buttons) button.disabled=busy||!model.legal(asMove(button.dataset.move));
  get('cube-status').textContent=worker?'Planning':paused?'Paused':playing?(mode==='solve'?'Solving':'Turning'):model.solved?'Solved':'Scrambled';
  get('moves-applied').textContent=historyLength.toLocaleString();
  if(plan&&total===plan.length) {
    list.show(plan,cursor,{live:playing,ended:!playing&&cursor===total});
    if(playing) solutionMeter.play(cursor,total); else if(!worker) solutionMeter.hide();
  }
  get('status-message').textContent=status || (total?'Move '+cursor+'/'+total:'Ready to turn');
}
function play(moves,kind,instant=false) {
  resetSolution(); tape.clear(); mode=kind;
  if(kind==='solve') plan=moves;
  tape.start(moves,instant,true);
}
function manual(moves) {
  if(worker||tape.playing||!moves.length)return;
  const snapshot=model.snapshot(), probe=new CloverState();
  Object.assign(probe,structuredClone(snapshot));
  if(moves.every(move=>probe.turn(move))) play(moves,'manual');
}
function scramble(instant, count=25) {
  if(worker||tape.playing)return;
  const moves=[];
  for(let i=0;i<count;i++) {
    const face=Object.keys(faceTurns).filter(label=>faceTurns[label][0]!==moves.at(-1)?.axis);
    moves.push(asMove(face[Math.floor(Math.random()*face.length)],Math.random()<.5));
  }
  play(moves,'scramble',instant);
}
function stop() {
  worker?.terminate(); worker=null; resetSolution(); tape.clear();
  status='Stopped'; controls(); draw();
}
get('solve').onclick=()=>{
  if(worker||tape.playing||model.solved)return;
  resetSolution(); tape.clear();
  try {
    const job=new Worker('./worker.mjs?v=1',{type:'module'});
    worker=job; status='Planning solution'; solutionMeter.plan(undefined,status); controls();
    const finish=(error,moves)=>{
      if(worker!==job)return;
      job.terminate();worker=null;solutionMeter.hide();
      if(moves?.length) play(moves,'solve');
      else {status=error||'Already solved';controls();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error) finish(data.error,data.moves);
      else if(worker===job) {status=data.label;solutionMeter.plan(data.fraction,data.label);controls();}
    };
    job.onerror=()=>finish('Could not load the puzzle solver.');
    job.postMessage(model.snapshot());
  } catch(error) {status=error.message;worker=null;solutionMeter.hide();controls();}
};
get('scramble').onclick=()=>scramble(false, Number(get('scramble').dataset.length)||25);
get('instant').onclick=()=>scramble(true);
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();model=new CloverState();status='';tape.reset();draw();};
get('view').onclick=()=>{yaw=.34;pitch=.11;distance=5.8;draw();};
for(const button of buttons) button.onclick=e=>manual([asMove(button.dataset.move,e.shiftKey)]);
speeds.oninput=()=>{if(speeds.validity.valid&&speeds.valueAsNumber>0) {rate=speeds.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}};
canvas.onkeydown=e=>{
  const label=e.key.toUpperCase();
  if(Object.hasOwn(faceTurns,label)){manual([asMove(label,e.shiftKey)]);e.preventDefault();}
};
bindCanvasTurns(canvas,{
  direct:true,
  pick:(x,y)=>{
    const hit=hitTest?.hit(x,y);
    return !worker&&!tape.playing&&hit?.moves.length?hit:null;
  },
  turn:({moves},drag)=>{
    const rank=({tangent})=>Math.abs(drag.dx*tangent[0]+drag.dy*tangent[1])/Math.hypot(...tangent);
    const best=moves.reduce((a,b)=>rank(a)>=rank(b)?a:b);
    manual([asMove(best.label,dragDirection(drag,best.tangent)<0)]);
  },
  orbit(dx,dy){yaw-=dx*.008;pitch=Math.max(-1.55,Math.min(1.55,pitch+dy*.008));draw();}
});
canvas.onwheel=e=>{e.preventDefault();distance=Math.max(3,Math.min(14,distance*Math.exp(e.deltaY*.002)));draw();};
function draw() {
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  hitTest=canvasHitTest(w,h);
  const dpr=Math.min(devicePixelRatio||1,2);
  const width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const facing=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)], up=cross(facing,right);
  const wide=w>=680, zoom=wide?2.45:Math.min(1.8,w/h*2.25);
  const points=p=>{const z=distance-dot(p,facing);return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+(wide?0:.32*z),z-2,z];};
  const verts=[], surfaces=[];
  for(const {cell,faces} of posePieces(model,initialGeometry,undefined,preview)) for(const {points:polygon,normal,color} of faces) {
    if(dot(normal,sub(scale(facing,distance),polygon[0]))<=0) continue;
    const light=.62+.36*Math.max(0,dot(normal,[-.25,.82,.5]));
    const base=Array.isArray(color)?color:color?[.91,.93,.96]:[.065,.075,.09];
    const ink=scale(base,light), p=polygon.map(points);
    const center=scale(polygon.reduce(add,[0,0,0]),1/polygon.length);
    const from=hitTest.screen(points(center));
    const moves=color?cell.flatMap((layer,axis)=>{
      if(layer===1)return [];
      const label=(layer===2?'RUF':'LDB')[axis];
      const to=hitTest.screen(points(rotateOn(center,axis,asMove(label).direction*.10)));
      const tangent=[to[0]-from[0],to[1]-from[1]];
      return Math.hypot(...tangent)>0.5?[{label,tangent}]:[];
    }):[];
    hitTest.add(p,{moves});
    if(submit) for(let i=1;i+1<p.length;i++) for(const point of [p[0],p[i],p[i+1]]) verts.push(...point,...ink);
    else {
      const save=triangle=>surfaces.push({p:triangle,ink,z:triangle.reduce((s,q)=>s+q[3],0)/triangle.length});
      if (!color) {
        const middle=points(center);
        for(let i=0;i<p.length;i++) save([middle,p[i],p[(i+1)%p.length]]);
      } else save(p);
    }
  }
  if(submit){submit(verts);return;}
  if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  for(const {p,ink} of surfaces.sort((a,b)=>b.z-a.z)){
    ctx.beginPath();
    for(const [i,[x,y,,z]] of p.entries()) ctx[i?'lineTo':'moveTo']((1+x/z)*w/2,(1-y/z)*h/2);
    ctx.closePath();ctx.fillStyle='rgb('+ink.map(v=>Math.round(255*v)).join(',')+')';ctx.fill();
    ctx.lineWidth=.65;ctx.strokeStyle=ctx.fillStyle;ctx.stroke();
  }
}
new ResizeObserver(draw).observe(canvas);
controls();draw();
