import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=4';
import {minxAxes,partition,turn,dot} from './model.mjs';
const $=id=>document.getElementById(id), canvas=$('puzzle'),ctx=canvas.getContext('2d');
let mesh;
const axes = minxAxes, angle = Math.PI * 2 / 5;
let pieces,history=[],yaw=.8,pitch=.25,zoom=1,drag;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const reverseScramble = reverseButton($('scramble'), () => playback.undo());
const playback = scramblePlayback({
  trackHistory: true,
  apply(move) {
    turn(pieces, axes[move.face], angle * move.direction);
    if (move.rewinding) history.pop();
    else history.push(move);
  },
  invert: move => ({ ...move, direction: -move.direction, rewinding: true }),
  render: update,
  update: ({ historyLength, playing }) => {
    reverseScramble.disabled = !historyLength;
    $('undo').disabled = playing || !history.length;
    for (const button of $('faces').children) button.disabled = playing;
  },
  speed: () => Number($('speed').value),
});
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const eye=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],right=[Math.cos(yaw),0,-Math.sin(yaw)],up=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)];
 const scale=Math.min((w>740?w-275:w)*.65,h*(w>740?.57:.30))*zoom,project=p=>[(w>740?(w-275)/2:w/2)+dot(p,right)*scale,(w>740?h*.52:h*.30)-dot(p,up)*scale];
 const faces=pieces.map(piece=>{const [a,b,c]=piece.points,u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],len=Math.hypot(...n)||1;return {piece,light:.42+.58*Math.abs(dot(n.map(x=>x/len),[.35,.8,.49])),depth:piece.points.reduce((s,p)=>s+dot(p,eye),0)/piece.points.length}}).sort((a,b)=>a.depth-b.depth);
 for(const {piece,light} of faces){ctx.beginPath();piece.points.forEach((p,i)=>{const q=project(p);i?ctx.lineTo(...q):ctx.moveTo(...q)});ctx.closePath();const rgb=piece.color.map(x=>Math.round(255*Math.pow(x,.45)*light));ctx.fillStyle=`rgb(${rgb.join(',')})`;ctx.fill();ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.5;ctx.stroke();}
}
function update() {
  $('moves').textContent = `${history.length} ${history.length === 1 ? 'move' : 'moves'}`;
  $('state').textContent = history.length ? 'Mixed' : 'Solved';
  $('undo').disabled = playback.playing || !history.length;
  reverseScramble.disabled = !playback.historyLength;
  draw();
}
function reset() {
  playback.reset();
  pieces = partition(mesh, axes);
  history = [];
  update();
}
$('faces').replaceChildren(...axes.map((axis, face) => {
  const button = document.createElement('button');
  button.textContent = `Face ${face + 1}`;
  button.title = 'Shift-click to reverse';
  button.onclick = event => {
    playback.clear();
    const direction = event.shiftKey ? -1 : 1;
    turn(pieces, axis, angle * direction);
    history.push({ face, direction });
    playback.record({ face, direction }, false);
    update();
  };
  return button;
}));
document.querySelector('.cube-display-bar').hidden = true;
document.querySelector('.puzzle-switcher [aria-current]')?.removeAttribute('aria-current');
document.querySelector('.puzzle-switcher a[href="../megaminx/"]')?.setAttribute('aria-current', 'page');
$('reset').onclick = reset;
$('undo').onclick = () => {
  playback.clear();
  const move = history.pop();
  if (move) { playback.forgetLast(); turn(pieces, axes[move.face], -angle * move.direction); }
  update();
};
function shuffle(instant) {
  const length = Number($('scramble').dataset.length) || 20;
  playback.start(Array.from({ length }, () => ({
    face: Math.floor(Math.random() * axes.length), direction: Math.random() < .5 ? -1 : 1,
  })), instant);
}
$('scramble').onclick = () => shuffle(false);
$('instant').onclick = () => shuffle(true);
$('view').onclick = () => { yaw = .8; pitch = .25; zoom = 1; draw(); };
canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.008;pitch=clamp(pitch+(e.clientY-drag[1])*.008,-1.55,1.55);drag=[e.clientX,e.clientY];draw()};canvas.onpointerup=canvas.onpointercancel=()=>drag=null;canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);draw()};
const controls = document.querySelector('.controls');
controls.inert = canvas.inert = true;
mesh = await (await fetch('mesh.json')).json();
reset();
new ResizeObserver(draw).observe(canvas);
controls.inert = canvas.inert = false;
