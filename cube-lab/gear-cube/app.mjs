import { createSolutionProgress } from '../solution-progress.mjs';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=6';
import { GearCube, gearTurnMotion } from './model.mjs?v=4';
import { cross, rotate } from '../pyraminx/renderer.mjs';
import { perspectiveCamera } from '../perspective-camera.mjs';
import { Cube, formatTurn, scrambleMoves } from '../cube.mjs';
import { trackHalfTurns } from './orbit-solver.mjs';
import { CubeRenderer } from '../renderer.mjs?v=20';
const solveProgress = createSolutionProgress();
const $ = id => document.getElementById(id), canvas = $('puzzle'), ctx = canvas.getContext('2d');
let cube = new GearCube(), renderer, identities;
const reverseDirection = $('reverse');
const colors = ['#f08e42','#e9574e','#f5d953','#f5f2e8','#5188e5','#43b76e'];
let yaw = .72, pitch = .52, zoom = 1, drag, solveRunning = false;
let solverWorker;
let previewMove, previewProgress = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const dot = (a,b) => a.reduce((sum,v,i) => sum + v*b[i], 0);
const clamp = (n,a,b) => Math.min(b,Math.max(a,n));
function smallCamera() {
  const w=canvas.clientWidth, h=canvas.clientHeight;
  const unit=Math.min((w>740?w-275:w)*.69/cube.size, h*(w>740?.69:.39)/cube.size);
  return perspectiveCamera(yaw,pitch,cube.size*Math.sqrt(3)/2,zoom,unit,
    (w>740?w-275:w)/2,h*(w>740?.52:.31));
}
function draw() {
  if (cube instanceof Cube) {
    const move = previewMove?.move;
    renderer.draw(cube, move && previewMove.rewinding ? { ...move, turns: -move.turns } : move, previewProgress);
    return;
  }
  const w=canvas.clientWidth, h=canvas.clientHeight, dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
  const {eye,forward,project}=smallCamera();
  const patches=[];
  for (const piece of cube.pieces) {
    const motion = previewMove && gearTurnMotion(piece, cube.size, previewMove);
    const angle = (motion?.quarters ?? 0) * Math.PI / 2 * previewProgress;
    const axisVector = [0, 1, 2].map(axis => Number(axis === previewMove?.axis));
    const pose = point => angle ? rotate(point, axisVector, angle) : point;
    const gearAngle = (piece.gear + (motion?.gearSteps ?? 0) * previewProgress) * Math.PI / 3;
    for (const sticker of piece.stickers) {
      const n=sticker.normal, normal=pose(n);
      const axis=n.findIndex(Boolean), tangents=[0,1,2].filter(i=>i!==axis);
      const center=piece.position.map((v,i)=>i===axis?cube.size/2*n[i]:v);
      const posedCenter=pose(center);
      if(dot(normal,eye)<=dot(normal,posedCenter)) continue;
      const light=dot(normal,forward);
      const aVector = piece.spindle ?? [0,1,2].map(i=>Number(i===tangents[0]));
      const bVector = piece.spindle ? cross(n, aVector) : [0,1,2].map(i=>Number(i===tangents[1]));
      const point=(a,b)=>pose(center.map((v,i)=>v+a*aVector[i]+b*bVector[i]));
      patches.push({piece,sticker,light,depth:dot(posedCenter,forward),point,gearAngle});
    }
  }
  patches.sort((a,b)=>a.depth-b.depth);
  const polygon=(points,fill,stroke='#101720')=>{ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}};
  for (const {piece,sticker,light,point,gearAngle} of patches) {
    const square=r=>[[-r,-r],[r,-r],[r,r],[-r,r]].map(([a,b])=>project(point(a,b)));
    polygon(square(.49),'#111821');
    if(piece.spindle) {
      const gear=[]; for(let i=0;i<24;i++){const angle=i*Math.PI/12+gearAngle;const radius=i%2?.30:.38;gear.push(project(point(Math.cos(angle)*radius,Math.sin(angle)*radius)));}
      polygon(gear,colors[sticker.color]);
      const angle=gearAngle;
      const mark=[[0,-.065],[.27,0],[0,.065]].map(([a,b])=>project(point(a*Math.cos(angle)-b*Math.sin(angle),a*Math.sin(angle)+b*Math.cos(angle))));
      polygon(mark,'#26303a',null);
    } else polygon(square(.43),colors[sticker.color]);
    polygon(square(.43),`rgba(0,0,0,${.18*(1-light)})`,null);
  }
}
const instant = document.createElement('button');
instant.type = 'button';
instant.id = 'instant';
instant.textContent = 'Instant scramble';
$('scramble').before(instant);
const reverseScramble = reverseButton($('scramble'), () => { solutionMoves = null; tape.undo(); });
let solutionMoves = null;
const tape = scramblePlayback({
  trackHistory: true,
  apply(entry) {
    if (entry.move) applyLarge(entry.move);
    else cube.turn(entry.axis, entry.direction, entry.side);
  },
  invert: entry => ({ ...entry, direction: -entry.direction, rewinding: true }),
  preview(entry, fraction) {
    previewMove = reducedMotion.matches || !fraction ? null : entry;
    previewProgress = fraction;
  },
  render: draw,
  update({ cursor, total, playing }) {
    update(false);
    const percent = $('solve-percent');
    const progress = $('progress');
    percent.hidden = true;
    const hasSolution = Boolean(solutionMoves && total);
    if (!solveRunning) {
      progress.hidden = !hasSolution || !playing;
      if (solutionMoves && playing) solveProgress.play(cursor, total);
      else solveProgress.hide();
    }
    if (solutionMoves && total) {
      percent.textContent = `${Math.floor(100 * cursor / total)}% of solution`;
      progress.value = cursor / total;
      if (playing) $('state').textContent = `Move ${cursor}/${total}`;
      solutionList.show(solutionMoves, cursor, { ended: cursor === total });
    }
  },
  speed: () => Number($('speed').value),
});
function update(render = true){
  reverseScramble.disabled = solveRunning || tape.playing || !tape.historyLength;
  for (const button of [instant, $('scramble'), ...document.querySelectorAll('[data-axis]')]) {
    button.disabled = solveRunning || tape.playing;
  }
  reverseDirection.closest('label').hidden = cube.size !== 3;
  reverseDirection.disabled = solveRunning || tape.playing || cube.size !== 3;
  $('size').disabled = solveRunning || tape.playing;
  const count = tape.historyLength;
  const solved = cube instanceof Cube ? cube.isSolved() : cube.solved;
  $('moves').textContent = `${count} ${count === 1 ? 'move' : 'moves'}`;
  $('state').textContent = solveRunning ? 'Planning solution…' : solved ? 'Solved' : 'Scrambled';
  $('undo').disabled = solveRunning || tape.playing || !count;
  $('solve').disabled = !solveRunning && (tape.playing || solved);
  $('solve').textContent = solveRunning ? 'Stop search' : 'Solve';
  $('solve').toggleAttribute('data-stop-search', solveRunning);
  if (render) draw();
}
function applyLarge(move){cube.apply(move);identities?.apply(move);}
function playTurn(entry) {
  solutionMoves = null;
  solutionList.clear();
  tape.start([entry], false, true);
}
document.querySelectorAll('[data-axis]').forEach(button => button.onclick = event => {
  const reverse = cube.size === 3 && (reverseDirection.checked || event.shiftKey);
  const axis = Number(button.dataset.axis), side = Number(button.dataset.side);
  playTurn(cube instanceof Cube ? { move: { axis, layer: side > 0 ? cube.size - 1 : 0, turns: 2 } }
    : { axis, side, direction: reverse ? -1 : 1 });
});
$('undo').onclick=()=>{solutionMoves=null;solutionList.clear();tape.undo(1);};
function shuffle(immediate) {
  const moves = Array.from(scrambleMoves(cube.size, Math.random, Number($('scramble').dataset.length) || undefined), move =>
    cube instanceof Cube ? { move: { ...move, turns: 2 } }
      : { axis: move.axis, side: move.layer === 0 ? -1 : 1, direction: Math.sign(move.turns) });
  solutionMoves = null;
  solutionList.clear();
  tape.start(moves, immediate);
}
$('scramble').onclick = () => shuffle(false);
instant.onclick = () => shuffle(true);
$('reset').onclick=()=>{cancelSolve();solutionMoves=null;solutionList.clear();tape.reset();cube.reset();if(identities)identities=trackHalfTurns(cube.size);update();};
$('size').onchange=()=>{
  tape.clear();
  const size=Number($('size').value);
  if(!Number.isSafeInteger(size)||size<2){$('size').value=cube.size;return;}
  try {
    if(size>3){
      renderer ??= new CubeRenderer($('large-puzzle'));
      renderer.halfTurns = true;
      if(size>renderer.maxSize) throw new RangeError(`This device supports up to ${renderer.maxSize} layers.`);
      const next=new Cube(size);
      renderer.canTurn=()=>!solveRunning&&!tape.playing;
      renderer.onTurn=move=>playTurn({move:{...move,turns:2}});
      cube=next;identities=trackHalfTurns(size);
    } else {cube=new GearCube(size);identities=null;}
    $('puzzle').hidden=size>3;$('large-puzzle').hidden=size<=3;
    reverseDirection.checked = false;
    solutionMoves=null;solutionList.clear();tape.reset();update();
  } catch(error) { $('size').value=cube.size; $('state').textContent=error.message; }
};
const solutionList = solutionPlayback(move => move.layer === undefined
  ? `${[['L', 'R'], ['D', 'U'], ['B', 'F']][move.axis][Number(move.side > 0)]}2${cube.size === 3 && move.direction < 0 ? ' (reverse)' : ''}`
  : formatTurn(move, cube.size));
function cancelSolve() {
  if (!solveRunning) return;
  solveProgress.hide();
  solverWorker?.terminate();
  solverWorker = null;
  solveRunning = false;
  $('progress').hidden = true;
  update();
}
const cubeSnapshot = ({ size, faces, orientations }) => ({ size, faces, orientations });
$('solve').onclick=()=>{
  if (solveRunning) { cancelSolve(); return; }
  tape.clear();
  solutionList.clear();
  solutionMoves = null;
  const active = solverWorker ??= new Worker(new URL('./solver-worker.mjs?v=3', import.meta.url), { type: 'module' });
  function receive({ plan, error }) {
    if (active !== solverWorker || !solveRunning) return;
    solveRunning = false;
    $('progress').hidden = true;
    update();
    try {
      if (error) throw new Error(error);
      solutionMoves = plan;
      tape.start(plan.map(move => cube instanceof Cube ? { move } : move));
    } catch (failure) {
      solveProgress.hide();
      $('state').textContent = failure.message;
    }
  }
  active.onmessage = ({ data }) => receive(data);
  active.onerror = () => { receive({ error: 'Could not start the Gear Cube solver.' }); active.terminate(); if (solverWorker === active) solverWorker = null; };
  solveRunning = true;
  solveProgress.plan();
  $('progress').removeAttribute('value');
  $('progress').hidden = false;
  update();
  active.postMessage(cube instanceof GearCube
    ? { gear: true, cube: { size: cube.size, pieces: cube.pieces } }
    : { cube: cubeSnapshot(cube), tracker: cubeSnapshot(identities) });
};
$('speed').oninput=()=>{const speed=$('speed').valueAsNumber;if(Number.isFinite(speed)&&speed>0)$('gear-rate').textContent=`${speed.toLocaleString()} turns/sec`;};
$('view').onclick=()=>{if(cube instanceof Cube)renderer.resetView();else{yaw=.72;pitch=.52;zoom=1;draw();}};
canvas.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  switch (event.key) {
    case 'ArrowLeft': yaw += .12; break;
    case 'ArrowRight': yaw -= .12; break;
    case 'ArrowUp': pitch = clamp(pitch + .12, -1.55, 1.55); break;
    case 'ArrowDown': pitch = clamp(pitch - .12, -1.55, 1.55); break;
    case '+':
    case '=': zoom = clamp(zoom * 1.25, .5, 3); break;
    case '-': zoom = clamp(zoom / 1.25, .5, 3); break;
    default: return;
  }
  event.preventDefault();
  draw();
});
function pickFace(event) {
  const rect=canvas.getBoundingClientRect(), {eye,project,ray}=smallCamera();
  const sight=ray(event.clientX-rect.left,event.clientY-rect.top), limit=cube.size/2;
  let hit;
  for(let axis=0;axis<3;axis++){
    const side=Math.sign(eye[axis]);
    if(Math.abs(eye[axis])<=limit || sight[axis]*side>=0)continue;
    const t=(side*limit-eye[axis])/sight[axis];
    const p=eye.map((v,i)=>v+t*sight[i]);
    if(p.some(v=>Math.abs(v)>limit+1e-6)||t>=(hit?.t??Infinity))continue;
    hit={axis,side,t,p};
  }
  if(!hit)return null;
  return [0,1,2].flatMap(axis=>{
    const coordinate=hit.p[axis], outside=Math.abs(coordinate)>=limit-1&&Math.abs(coordinate)>1e-6;
    if(axis!==hit.axis&&!outside)return [];
    const side=axis===hit.axis?hit.side:Math.sign(coordinate);
    const axisVector=[0,1,2].map(i=>Number(i===axis));
    let point=hit.p;
    // On a face's exact center there is no tangent; use a point above it.
    if(axis===hit.axis&&Math.hypot(...point.filter((_,i)=>i!==axis))<.08)
      point=point.map((v,i)=>v+Number(i===(axis+1)%3)*.35);
    const start=project(point), next=project(rotate(point,axisVector,side*.12));
    return [{axis,side,tangent:[next[0]-start[0],next[1]-start[1]]}];
  });
}
canvas.onpointerdown=event=>{
  if(drag||!event.isPrimary||![0,2].includes(event.button))return;
  const x=event.clientX,y=event.clientY;
  drag={id:event.pointerId,x,y,start:[x,y],hits:event.button===0&&!solveRunning&&!tape.playing?pickFace(event):null};
  canvas.setPointerCapture(event.pointerId);
};
canvas.onpointermove=event=>{
  if(drag?.id!==event.pointerId||drag.hits?.length)return;
  yaw-=(event.clientX-drag.x)*.008;
  pitch=clamp(pitch+(event.clientY-drag.y)*.008,-1.55,1.55);
  drag.x=event.clientX;drag.y=event.clientY;draw();
};
canvas.onpointerup=event=>{
  if(drag?.id!==event.pointerId)return;
  const {hits,start}=drag;drag=null;
  if(!hits?.length||solveRunning||tape.playing)return;
  const dx=event.clientX-start[0],dy=event.clientY-start[1];
  if(Math.hypot(dx,dy)<9)return;
  let best, travel=0;
  for(const hit of hits){
    const [x,y]=hit.tangent, score=(dx*x+dy*y)/(Math.hypot(x,y)||1);
    if(Math.abs(score)>Math.abs(travel)){best=hit;travel=score;}
  }
  if(!best||Math.abs(travel)<5)return;
  const reverse=reverseDirection.checked||event.shiftKey;
  playTurn({axis:best.axis,side:best.side,direction:Math.sign(travel)*(reverse?-1:1)});
};
canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null;};
canvas.oncontextmenu=event=>event.preventDefault();
canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);draw();};
new ResizeObserver(draw).observe(canvas);update();
