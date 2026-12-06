import { reverseButton } from '../reverse-scramble.mjs?v=1';
import {cubeAxes,minxAxes,partition,turn,dot} from './model.mjs';
const $=id=>document.getElementById(id), canvas=$('puzzle'),ctx=canvas.getContext('2d');
const mesh=await (await fetch('mesh.json')).json();
let pieces,axes,angle,history=[],yaw=.8,pitch=.25,zoom=1,drag;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const reverseScramble = reverseButton($('scramble'), () => {
  for (let move; (move = history.pop());) turn(pieces,axes[move[0]],-angle*move[1]);
  update();
});
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const eye=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],right=[Math.cos(yaw),0,-Math.sin(yaw)],up=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)];
 const scale=Math.min((w>740?w-275:w)*.65,h*(w>740?.57:.30))*zoom,project=p=>[(w>740?(w-275)/2:w/2)+dot(p,right)*scale,(w>740?h*.52:h*.30)-dot(p,up)*scale];
 const faces=pieces.map(piece=>{const [a,b,c]=piece.points,u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],len=Math.hypot(...n)||1;return {piece,light:.42+.58*Math.abs(dot(n.map(x=>x/len),[.35,.8,.49])),depth:piece.points.reduce((s,p)=>s+dot(p,eye),0)/piece.points.length}}).sort((a,b)=>a.depth-b.depth);
 for(const {piece,light} of faces){ctx.beginPath();piece.points.forEach((p,i)=>{const q=project(p);i?ctx.lineTo(...q):ctx.moveTo(...q)});ctx.closePath();const rgb=piece.color.map(x=>Math.round(255*Math.pow(x,.45)*light));ctx.fillStyle=`rgb(${rgb.join(',')})`;ctx.fill();ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.5;ctx.stroke();}
}
function update(){ $('moves').textContent=`${history.length} ${history.length===1?'move':'moves'}`;$('state').textContent=history.length?'Mixed':'Solved';$('undo').disabled=reverseScramble.disabled=!history.length;draw(); }
function move(i,d=1,record=true){turn(pieces,axes[i],angle*d);if(record)history.push([i,d]);update();}
function reset(){axes=$('kind').value==='cube'?cubeAxes:minxAxes;angle=$('kind').value==='cube'?Math.PI/2:Math.PI*2/5;pieces=partition(mesh,axes);history=[];const names=$('kind').value==='cube'?['R','L','U','D','F','B']:axes.map((_,i)=>`Face ${i+1}`);$('faces').replaceChildren(...names.map((name,i)=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>move(i,$('reverse').checked?-1:1);return b;}));update();}
const kind = $('kind');
const nav = document.querySelector('.puzzle-switcher');
const variants = document.querySelector('.cube-display-bar');
function selectKind() {
  const minx = kind.value === 'minx';
  variants.hidden = minx;
  nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
  nav.children[minx ? 1 : 0].setAttribute('aria-current', 'page');
  document.querySelector('header h1').textContent = minx ? 'Horse Minx' : 'Horse Cube';
  window.history.replaceState(null, '', minx ? '?puzzle=minx' : location.pathname);
  reset();
}
if (new URLSearchParams(location.search).get('puzzle') === 'minx') kind.value = 'minx';
kind.onchange = selectKind;$('reset').onclick=reset;$('undo').onclick=()=>{const m=history.pop();if(m)move(m[0],-m[1],false);};$('scramble').onclick=()=>{for(let i=0;i<20;i++)move(Math.floor(Math.random()*axes.length),Math.random()<.5?-1:1);};$('view').onclick=()=>{yaw=.8;pitch=.25;zoom=1;draw();};
canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.008;pitch=clamp(pitch+(e.clientY-drag[1])*.008,-1.55,1.55);drag=[e.clientX,e.clientY];draw()};canvas.onpointerup=canvas.onpointercancel=()=>drag=null;canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);draw()};new ResizeObserver(draw).observe(canvas);selectKind();
