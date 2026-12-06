import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=2';
import { Barrel } from './model.mjs?v=20261206';
import { ShapeCuboid } from '../cuboid/model.mjs';
const $=id=>document.getElementById(id),canvas=$('puzzle'),ctx=canvas.getContext('2d');
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), sub=(a,b)=>a.map((v,i)=>v-b[i]), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));let model=new Barrel(),history=[],yaw=.65,pitch=.48,zoom=1,drag;
const reverseScramble = reverseButton($('scramble'), () => playback.undo());
let previewMove, previewFraction = 0;
const playback = scramblePlayback({
  apply: (move, direction = 1) => {
    if (!model.turn(move)) return false;
    if (direction < 0) history.pop();
    else history.push(move);
  },
  invert: move => ({...move, direction: -move.direction}), render: sync,
  preview(move, fraction) { previewMove = move; previewFraction = fraction; },
  speed: () => Number($('speed').value),
  update: ({cursor, playing}) => { reverseScramble.disabled = playing || !cursor; $('turn').disabled = $('undo').disabled = playing; },
});
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const eye=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],right=[Math.cos(yaw),0,-Math.sin(yaw)],up=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)];
 const scale=Math.min((w>740?w-275:w)*.23,h*(w>740?.23:.13))*zoom, project=p=>[(w>740?(w-275)/2:w/2)+dot(p,right)*scale,(w>740?h*.52:h*.31)-dot(p,up)*scale];
 const axis=previewMove?.axis, level=previewMove && model.levels(axis)[previewMove.layer];
 const angle=previewMove ? previewMove.direction*model.factor(axis)*Math.PI/2*previewFraction : 0;
 const a=(axis+1)%3,b=(axis+2)%3,c=Math.cos(angle),s=Math.sin(angle);
 const rotate=point=>{const p=point.slice();p[a]=c*point[a]-s*point[b];p[b]=s*point[a]+c*point[b];return p;};
 const faces=[];for(const [index,piece] of model.surfaces.entries())for(const original of piece){const surface=angle&&model.pieces[index].position[axis]===level?{...original,vertices:original.vertices.map(rotate)}:original;const v=surface.vertices;if(v.length<3)continue;let normal=[0,0,0];for(let i=1;i<v.length-1;i++){normal=cross(sub(v[i],v[0]),sub(v[i+1],v[0]));if(Math.hypot(...normal)>1e-9)break}let length=Math.hypot(...normal);if(length<1e-9)continue;normal=normal.map(n=>n/length);const light=dot(normal,eye);if(light<=0)continue;const center=v[0].map((_,i)=>v.reduce((sum,p)=>sum+p[i],0)/v.length);faces.push({surface,depth:dot(center,eye),shade:Math.max(0,dot(normal,[-.35,.82,.45]))});}
 faces.sort((a,b)=>a.depth-b.depth);for(const {surface,shade} of faces){ctx.beginPath();surface.vertices.map(project).forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=surface.color||'#202832';ctx.fill();ctx.fillStyle=`rgba(0,0,0,${.28-shade*.22})`;ctx.fill();ctx.strokeStyle='#151b23';ctx.lineWidth=.7;if(surface.outer) {const q=surface.vertices.map(project);ctx.beginPath();ctx.moveTo(...q[0]);ctx.lineTo(...q[3]);ctx.moveTo(...q[1]);ctx.lineTo(...q[2]);if(surface.startCut){ctx.moveTo(...q[0]);ctx.lineTo(...q[1])}if(surface.endCut){ctx.moveTo(...q[3]);ctx.lineTo(...q[2])}ctx.stroke()}}
}
function sync(){const axis=+$('axis').value,levels=model.levels(axis),old=+$('layer').value;$('layer').replaceChildren(...levels.map((_,i)=>new Option(String(i+1),String(i))));$('layer').value=String(clamp(old||0,0,levels.length-1));$('undo').disabled=playback.playing||!history.length;reverseScramble.disabled=playback.playing||!playback.cursor;$('state').textContent=model.solved?'Solved':'Scrambled';$('moves').textContent=`${history.length} ${history.length===1?'move':'moves'}`;draw()}
function turn(axis,layer,direction,record=true){if(model.turn({axis,layer,direction})){if(record)history.push({axis,layer,direction});sync()}}
$('axis').onchange=sync;$('turn').onclick=e=>{playback.clear();turn(+$('axis').value,+$('layer').value,e.shiftKey?-1:1)};
function scramble(instant) {
 const count=Number($('scramble').dataset.length)||20;
 const simulation=Object.create(ShapeCuboid.prototype);simulation.dimensions=model.dimensions;simulation.pieces=model.pieces;
 const sequence=[];for(let attempts=0;sequence.length<count&&attempts<count*20;attempts++){const axis=Math.floor(Math.random()*3),move={axis,layer:Math.floor(Math.random()*simulation.levels(axis).length),direction:Math.random()<.5?-1:1};if(simulation.turn(move))sequence.push(move)}
 playback.start(sequence,instant);
}
$('scramble').onclick=()=>scramble(false);$('instant-scramble').onclick=()=>scramble(true);
$('undo').onclick=()=>{playback.clear();const m=history.pop();if(m)turn(m.axis,m.layer,-m.direction,false)};$('reset').onclick=()=>{playback.clear();model=new Barrel();history=[];sync()};$('view').onclick=()=>{yaw=.65;pitch=.48;zoom=1;draw()};
canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.008;pitch=clamp(pitch+(e.clientY-drag[1])*.008,-1.55,1.55);drag=[e.clientX,e.clientY];draw()};canvas.onpointerup=canvas.onpointercancel=()=>drag=null;canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);draw()};new ResizeObserver(draw).observe(canvas);sync();
