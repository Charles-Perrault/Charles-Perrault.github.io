import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { inTurningLayer, radiolarian } from './model.mjs?v=20261207-radio';
import { add, cross, dot, rotate, scale } from '../pyraminx/renderer.mjs';
const $=id=>document.getElementById(id), canvas=$('puzzle'),ctx=canvas.getContext('2d'), puzzle=radiolarian();
const palette=['#f5f2e9','#f1d64e','#ea514d','#ed9346','#55ac73','#4e91d4','#9b67d5','#e88ebb','#80d5d0','#b98762','#d9b3ee','#abbcc8','#d0d974','#db6c8d','#9ccc8c','#8baae6','#e9ba80','#76bdd0','#c9a0a0','#9c9bda'];
let yaw=.6,pitch=.45,zoom=1,drag,visible=[];
let previewMove, previewAngle = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const viewDirection = () => [Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
$('move').replaceChildren(...puzzle.moves.map((m,i)=>new Option(m.name,i)));
const initialView = viewDirection();
$('move').value = puzzle.moves.reduce((best, move, i) =>
  dot(move.normal, initialView) > dot(puzzle.moves[best].normal, initialView) ? i : best, 0);
const progress = createSolutionProgress();
let solver, solutionPlayback = false, solveStatus;
const solved = () => puzzle.state.every((value, index) => value === puzzle.home[index]);
const reverseScramble = reverseButton($('scramble'), () => { if (!solver) playback.undo(); });
function syncControls(playing, historyLength) {
  const busy = playing || Boolean(solver);
  reverseScramble.disabled = busy || !historyLength;
  $('turn').disabled = $('scramble').disabled = $('instant-scramble').disabled = busy;
  $('solve').disabled = busy || solved();
  $('stop-solve').disabled = !solver && !solutionPlayback;
}
const playback = scramblePlayback({
  trackHistory: true,
  apply: ({move, direction}) => puzzle.turn(move, direction),
  invert: entry => ({...entry, direction: -entry.direction}), render: draw,
  preview(entry, fraction) {
    previewMove = reducedMotion.matches || !fraction ? null : entry?.move;
    previewAngle = entry ? entry.direction * 2 * Math.PI / entry.move.order * fraction : 0;
  },
  speed: () => Number($('speed').value),
  update: ({cursor, total, historyLength, playing}) => {
    if (solutionPlayback) {
      if (playing) progress.play(cursor, total);
      else { solutionPlayback = false; progress.hide(); }
    }
    syncControls(playing, historyLength);
  },
});
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const controls=document.querySelector('.controls'),nav=document.querySelector('nav'),mobile=w<=700,top=nav.getBoundingClientRect().bottom+14;
 const roomWidth=mobile?w:controls.offsetLeft-12,roomHeight=Math.max(50,(mobile?controls.offsetTop:h-28)-top);
 const forward=viewDirection(),right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(forward,right);
 const lens=Math.min(roomWidth,roomHeight)*1.65*zoom,center=[roomWidth/2,top+roomHeight/2];
 const project=p=>{const k=lens/(4-dot(p,forward));return [center[0]+dot(p,right)*k,center[1]-dot(p,up)*k];};
 visible=[];
 for(const [id,s] of puzzle.stickers.entries()){
  const moving = previewMove && inTurningLayer(s, previewMove);
  const pose = point => moving ? rotate(point, previewMove.normal, previewAngle) : point;
  const normal = pose(s.normal), center = pose(s.center);
  if(4*dot(normal,forward)<=dot(center,normal))continue;
  const polygon=s.polygon.map(p=>project(pose(p))),inner=s.polygon.map(p=>project(add(scale(pose(p),.965),scale(center,.035))));
  visible.push({id,polygon,inner,face:s.face,depth:dot(center,forward)});
 }
 visible.sort((a,b)=>a.depth-b.depth);
 for (const { id, polygon, inner } of visible) {
  ctx.beginPath();polygon.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle='#121922';ctx.fill();
  ctx.beginPath();inner.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=palette[puzzle.state[id]];ctx.fill();
 }
 $('status').textContent = solveStatus ?? (solved() ? 'Solved' : 'Scrambled');
 syncControls(playback.playing, playback.historyLength);
}
function apply(direction){
  if (playback.playing || solver) return;
  solveStatus = undefined;
  playback.start([{move:puzzle.moves[Number($('move').value)],direction}], false, true);
}
$('turn').onclick=e=>apply(e.shiftKey?-1:1);
function stopSolve() {
  solver?.terminate();
  solver = undefined;
  solutionPlayback = false;
  playback.stop();
  progress.hide();
}
$('reset').onclick = () => { stopSolve(); solveStatus = undefined; playback.reset(); puzzle.reset(); draw(); };
$('stop-solve').onclick = () => { stopSolve(); solveStatus = undefined; draw(); };
$('solve').onclick = () => {
  if (solver || playback.playing || solved()) return;
  playback.clear();
  solveStatus = 'Planning solution…';
  progress.plan(0);
  const task = solver = new Worker(new URL('./solver-worker.mjs', import.meta.url), { type: 'module' });
  function fail(message) {
    if (solver !== task) return;
    stopSolve();
    solveStatus = message;
    draw();
  }
  task.onmessage = ({data}) => {
    if (solver !== task) return;
    if (data.error) return fail(data.error);
    if (!data.moves) {
      progress.plan(data.fraction, data.label);
      return;
    }
    task.terminate();
    solver = undefined;
    solveStatus = undefined;
    const moves = data.moves.map(({face, direction}) => ({move: puzzle.moves[face], direction}));
    if (moves.length) {
      playback.start(moves, false, true);
      solutionPlayback = true;
      progress.play(0, moves.length);
    } else progress.hide();
    draw();
  };
  task.onerror = () => fail('The Radiolarian solver could not start.');
  task.postMessage(puzzle.identities);
  draw();
};
function scramble(instant){if (solver || playback.playing) return; solveStatus = undefined; const count=Number($('scramble').dataset.length)||60;playback.start(Array.from({length:count},()=>({move:puzzle.moves[Math.floor(Math.random()*puzzle.moves.length)],direction:Math.random()<.5?1:-1})),instant);}
$('scramble').onclick=()=>scramble(false);$('instant-scramble').onclick=()=>scramble(true);
function point(e){const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top];}
canvas.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  switch (event.key) {
    case 'ArrowLeft': yaw += .12; break;
    case 'ArrowRight': yaw -= .12; break;
    case 'ArrowUp': pitch = Math.max(-1.55, Math.min(1.55, pitch + .12)); break;
    case 'ArrowDown': pitch = Math.max(-1.55, Math.min(1.55, pitch - .12)); break;
    case '+':
    case '=': zoom = Math.max(.45, Math.min(5, zoom * 1.25)); break;
    case '-': zoom = Math.max(.45, Math.min(5, zoom / 1.25)); break;
    default: return;
  }
  event.preventDefault();
  draw();
});
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={point:point(e),travel:0,button:e.button};};
canvas.onpointermove=e=>{if(!drag)return;const p=point(e),dx=p[0]-drag.point[0],dy=p[1]-drag.point[1];drag.travel+=Math.hypot(dx,dy);yaw+=dx*.01;pitch=Math.max(-1.55,Math.min(1.55,pitch+dy*.01));drag.point=p;draw();};
canvas.onpointerup=e=>{if(!drag)return;if(drag.travel<5){const [x,y]=point(e),hit=visible.findLast(({polygon})=>{let inside=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const [ax,ay]=polygon[i],[bx,by]=polygon[j];if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;}return inside;});if(hit&&!playback.playing){$('move').value=hit.face;apply(drag.button===2?-1:1);}}drag=null;};
canvas.oncontextmenu=e=>e.preventDefault();canvas.onlostpointercapture=()=>{drag=null;};
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.45,Math.min(5,zoom*Math.exp(-e.deltaY*.001)));draw();},{passive:false});
new ResizeObserver(draw).observe(canvas);draw();
