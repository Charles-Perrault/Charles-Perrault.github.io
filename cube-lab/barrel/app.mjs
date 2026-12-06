import { reverseButton } from '../reverse-scramble.mjs?v=1';
import { Barrel } from './model.mjs';
const $=id=>document.getElementById(id),canvas=$('puzzle'),ctx=canvas.getContext('2d');
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), sub=(a,b)=>a.map((v,i)=>v-b[i]), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));let model=new Barrel(),history=[],yaw=.65,pitch=.48,zoom=1,drag;
const reverseScramble = reverseButton($('scramble'), () => {
  for (let move; (move = history.pop());) model.turn({...move, direction:-move.direction});
  sync();
});
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const eye=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],right=[Math.cos(yaw),0,-Math.sin(yaw)],up=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)];
 const scale=Math.min((w>740?w-275:w)*.23,h*(w>740?.23:.13))*zoom, project=p=>[(w>740?(w-275)/2:w/2)+dot(p,right)*scale,(w>740?h*.52:h*.31)-dot(p,up)*scale];
 const faces=[];for(const piece of model.surfaces)for(const surface of piece){const v=surface.vertices;if(v.length<3)continue;let normal=cross(sub(v[1],v[0]),sub(v[2],v[0])),length=Math.hypot(...normal);if(length<1e-9)continue;normal=normal.map(n=>n/length);const light=dot(normal,eye);if(light<=0)continue;const center=v[0].map((_,i)=>v.reduce((sum,p)=>sum+p[i],0)/v.length);faces.push({surface,depth:dot(center,eye)});}
 faces.sort((a,b)=>a.depth-b.depth);for(const {surface} of faces){ctx.beginPath();surface.vertices.map(project).forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=surface.color||'#202832';ctx.fill();ctx.strokeStyle='#151b23';ctx.lineWidth=.7;if(!surface.outer)ctx.stroke();else {const q=surface.vertices.map(project);ctx.beginPath();ctx.moveTo(...q[0]);ctx.lineTo(...q[3]);ctx.moveTo(...q[1]);ctx.lineTo(...q[2]);if(surface.startCut){ctx.moveTo(...q[0]);ctx.lineTo(...q[1])}if(surface.endCut){ctx.moveTo(...q[3]);ctx.lineTo(...q[2])}ctx.stroke()}}
}
function sync(){const axis=+$('axis').value,levels=model.levels(axis),old=+$('layer').value;$('layer').replaceChildren(...levels.map((_,i)=>new Option(String(i+1),String(i))));$('layer').value=String(clamp(old||0,0,levels.length-1));$('undo').disabled=reverseScramble.disabled=!history.length;$('state').textContent=model.solved?'Solved':'Scrambled';$('moves').textContent=`${history.length} ${history.length===1?'move':'moves'}`;draw()}
function turn(axis,layer,direction,record=true){if(model.turn({axis,layer,direction})){if(record)history.push({axis,layer,direction});sync()}}
$('axis').onchange=sync;$('turn').onclick=()=>turn(+$('axis').value,+$('layer').value,1);$('reverse').onclick=()=>turn(+$('axis').value,+$('layer').value,-1);
$('scramble').onclick=()=>{for(let i=0;i<20;i++){const axis=Math.floor(Math.random()*3),layer=Math.floor(Math.random()*model.levels(axis).length);turn(axis,layer,Math.random()<.5?-1:1)}};
$('undo').onclick=()=>{const m=history.pop();if(m)turn(m.axis,m.layer,-m.direction,false)};$('reset').onclick=()=>{model=new Barrel();history=[];sync()};$('view').onclick=()=>{yaw=.65;pitch=.48;zoom=1;draw()};
canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.008;pitch=clamp(pitch+(e.clientY-drag[1])*.008,-1.55,1.55);drag=[e.clientX,e.clientY];draw()};canvas.onpointerup=canvas.onpointercancel=()=>drag=null;canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);draw()};new ResizeObserver(draw).observe(canvas);sync();
