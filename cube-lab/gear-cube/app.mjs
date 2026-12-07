import { solutionPlayback } from '../solution-list.mjs?v=19';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { GearCube, solveGear } from './model.mjs?v=3';
import { Cube, formatTurn, scrambleMoves } from '../cube.mjs';
import { StickerIdentity, solveIdentities } from './identity-solver.mjs';
import { solveHalfTurns } from './half-solver.mjs';
import { CubeRenderer } from '../renderer.mjs?v=20';
const $ = id => document.getElementById(id), canvas = $('puzzle'), ctx = canvas.getContext('2d');
let cube = new GearCube(), renderer, identities;
const history = [];
const reverseDirection = $('reverse');
const colors = ['#f08e42','#e9574e','#f5d953','#f5f2e8','#5188e5','#43b76e'];
let yaw = .65, pitch = .48, zoom = 1, drag, solveRunning = false;
const dot = (a,b) => a.reduce((sum,v,i) => sum + v*b[i], 0);
const clamp = (n,a,b) => Math.min(b,Math.max(a,n));
function draw() {
  if (cube instanceof Cube) { renderer.draw(cube); return; }
  const w=canvas.clientWidth, h=canvas.clientHeight, dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
  const eye=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)], up=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)];
  const unit=Math.min((w>740?w-275:w)*.69/cube.size, h*(w>740?.69:.39)/cube.size)*zoom;
  const project=p=>[(w>740?(w-275)/2:w/2)+dot(p,right)*unit,(w>740?h*.52:h*.31)-dot(p,up)*unit];
  const patches=[];
  for (const piece of cube.pieces) for (const sticker of piece.stickers) {
    const n=sticker.normal, light=dot(n,eye); if(light<=0) continue;
    const axis=n.findIndex(Boolean), tangents=[0,1,2].filter(i=>i!==axis);
    const center=piece.position.map((v,i)=>i===axis?cube.size/2*n[i]:v);
    const point=(a,b)=>center.map((v,i)=>v+(i===tangents[0]?a:i===tangents[1]?b:0));
    patches.push({piece,sticker,light,depth:dot(center,eye),point,project});
  }
  patches.sort((a,b)=>a.depth-b.depth);
  const polygon=(points,fill,stroke='#101720')=>{ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}};
  for (const {piece,sticker,light,point} of patches) {
    const square=r=>[[-r,-r],[r,-r],[r,r],[-r,r]].map(([a,b])=>project(point(a,b)));
    polygon(square(.49),'#111821');
    if(piece.spindle) {
      const gear=[]; for(let i=0;i<24;i++){const angle=i*Math.PI/12+piece.gear*Math.PI/3;const radius=i%2?.30:.38;gear.push(project(point(Math.cos(angle)*radius,Math.sin(angle)*radius)));}
      polygon(gear,colors[sticker.color]);
      const angle=piece.gear*Math.PI/3;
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
    if (entry.rewinding) history.pop();
    else history.push(entry);
  },
  invert: entry => ({ ...entry, direction: -entry.direction, rewinding: true }),
  render: update,
  update({ historyLength, cursor, total, playing }) {
    update();
    if (solutionMoves && total) {
      const progress = $('progress');
      progress.hidden = !playing;
      progress.value = cursor / total;
      if (playing) $('state').textContent = `Move ${cursor}/${total}`;
      solutionList.show(solutionMoves, cursor, { ended: cursor === total });
    }
  },
  speed: () => Number($('speed').value),
});
function update(){
  reverseScramble.disabled = solveRunning || tape.playing || !tape.historyLength;
  for (const button of [instant, $('scramble'), ...document.querySelectorAll('[data-axis]')]) {
    button.disabled = solveRunning || tape.playing;
  }
  reverseDirection.closest('label').hidden = cube.size !== 3;
  reverseDirection.disabled = solveRunning || tape.playing || cube.size !== 3;
  $('solve').hidden = cube.size > 16;
 $('moves').textContent=`${history.length} ${history.length===1?'move':'moves'}`; const solved=cube instanceof Cube ? cube.isSolved() : cube.solved; $('state').textContent=solved?'Solved':'Scrambled'; $('undo').disabled=solveRunning||tape.playing||!history.length; $('solve').disabled=solveRunning||tape.playing||solved; draw(); }
function applyLarge(move){cube.apply(move);identities?.apply(move);}
function verifyPlan(source, plan) {
  const replay = source instanceof Cube ? source.clone() : new GearCube(source.size);
  if (source instanceof GearCube) replay.pieces = structuredClone(source.pieces);
  for (const move of plan) {
    if (replay instanceof Cube) {
      if (move.turns !== 2) throw Error('Solver returned a non-half-turn move.');
      replay.apply(move);
    } else replay.turn(move.axis, move.direction, move.side);
  }
  if (replay instanceof Cube ? !replay.isSolved() : !replay.solved) throw Error('Solution verification failed on the puzzle model.');
}
function turn(axis,side,direction,record=true){if(cube instanceof Cube) applyLarge({axis,layer:side > 0 ? cube.size-1 : 0,turns:2}); else cube.turn(axis,direction,side);if(record){const entry={axis,side,direction};history.push(entry);tape.record(entry,false);}update();}
document.querySelectorAll('[data-axis]').forEach(button => button.onclick = event => {
  tape.clear();
  const reverse = cube.size === 3 && (reverseDirection.checked || event.shiftKey);
  turn(+button.dataset.axis, +button.dataset.side, reverse ? -1 : 1);
});
$('undo').onclick=()=>{tape.clear();const move=history.pop();if(!move)return;tape.forgetLast();if(move.move){applyLarge(move.move);update();}else turn(move.axis,move.side,-move.direction,false);};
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
$('reset').onclick=()=>{tape.reset();cube.reset();if(identities)identities=new StickerIdentity(cube.size);history.length=0;update();};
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
      renderer.onTurn=move=>{tape.clear();const half={...move,turns:2};applyLarge(half);history.push({move:half});tape.record({move:half},false);update();};
      cube=next;identities=size<=8?new StickerIdentity(size):null;
    } else {cube=new GearCube(size);identities=null;}
    $('puzzle').hidden=size>3;$('large-puzzle').hidden=size<=3;
    reverseDirection.checked = false;
    tape.reset();history.length=0;update();
  } catch(error) { $('size').value=cube.size; $('state').textContent=error.message; }
};
const solutionList = solutionPlayback(move => move.layer === undefined
  ? `${[['L', 'R'], ['D', 'U'], ['B', 'F']][move.axis][Number(move.side > 0)]}2${cube.size === 3 && move.direction < 0 ? ' (reverse)' : ''}`
  : formatTurn(move, cube.size));
$('solve').onclick=async()=>{
  tape.clear();
  solutionList.clear();
  solveRunning=true;
  const controls=[...document.querySelectorAll('.controls button, .controls input:not(#speed):not([type=range])')];
  controls.forEach(control=>control.disabled=true);
  const progress=$('progress');
  progress.hidden=false;
  let failure;
  try {
    await new Promise(resolve => setTimeout(resolve, 0));
    const plan = cube instanceof GearCube ? solveGear(cube) : identities ? solveIdentities(identities) : solveHalfTurns(cube);
    verifyPlan(cube, plan);
    solutionMoves = plan;
    solveRunning = false;
    controls.forEach(control => control.disabled = false);
    tape.start(plan.map(move => cube instanceof Cube ? { move } : move));
    return;
  } catch (error) {
    failure = error.message;
  } finally {
    solveRunning=false;
    controls.forEach(control=>control.disabled=false);
    progress.hidden=!tape.playing;
    update();
  }
  if (failure) $('state').textContent = failure;
};
$('speed').oninput=()=>{const speed=$('speed').valueAsNumber;if(Number.isFinite(speed)&&speed>0)$('gear-rate').textContent=`${speed.toLocaleString()} turns/sec`;};
$('view').onclick=()=>{if(cube instanceof Cube)renderer.resetView();else{yaw=.65;pitch=.48;zoom=1;draw();}};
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
canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};
canvas.onpointermove=e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.008;pitch=clamp(pitch+(e.clientY-drag[1])*.008,-1.55,1.55);drag=[e.clientX,e.clientY];draw();};
canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};
canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);draw();};
new ResizeObserver(draw).observe(canvas);update();
