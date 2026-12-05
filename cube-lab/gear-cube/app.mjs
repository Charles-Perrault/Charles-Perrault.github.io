import { GearCube } from './model.mjs';
const $ = id => document.getElementById(id), canvas = $('puzzle'), ctx = canvas.getContext('2d');
const cube = new GearCube(), history = [];
const colors = ['#f08e42','#e9574e','#f5d953','#f5f2e8','#5188e5','#43b76e'];
let yaw = .65, pitch = .48, zoom = 1, drag;
const dot = (a,b) => a.reduce((sum,v,i) => sum + v*b[i], 0);
const clamp = (n,a,b) => Math.min(b,Math.max(a,n));
function draw() {
  const w=canvas.clientWidth, h=canvas.clientHeight, dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
  const eye=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)], up=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)];
  const unit=Math.min((w>740?w-275:w)*.23, h*(w>740?.23:.13))*zoom;
  const project=p=>[(w>740?(w-275)/2:w/2)+dot(p,right)*unit,(w>740?h*.52:h*.31)-dot(p,up)*unit];
  const patches=[];
  for (const piece of cube.pieces) for (const sticker of piece.stickers) {
    const n=sticker.normal, light=dot(n,eye); if(light<=0) continue;
    const axis=n.findIndex(Boolean), tangents=[0,1,2].filter(i=>i!==axis);
    const center=piece.position.map((v,i)=>i===axis?1.5*n[i]:v);
    const point=(a,b)=>center.map((v,i)=>v+(i===tangents[0]?a:i===tangents[1]?b:0));
    patches.push({piece,sticker,light,depth:dot(center,eye),point,project});
  }
  patches.sort((a,b)=>a.depth-b.depth);
  const polygon=(points,fill,stroke='#101720')=>{ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}};
  for (const {piece,sticker,light,point} of patches) {
    const square=r=>[[-r,-r],[r,-r],[r,r],[-r,r]].map(([a,b])=>project(point(a,b)));
    polygon(square(.49),'#111821'); polygon(square(.43),colors[sticker.color]);
    if(piece.spindle) {
      const gear=[]; for(let i=0;i<24;i++){const angle=i*Math.PI/12+piece.gear*Math.PI/3;const radius=i%2?.30:.38;gear.push(project(point(Math.cos(angle)*radius,Math.sin(angle)*radius)));}
      polygon(gear,'#26303a');
      const angle=piece.gear*Math.PI/3;
      const mark=[[0,-.065],[.27,0],[0,.065]].map(([a,b])=>project(point(a*Math.cos(angle)-b*Math.sin(angle),a*Math.sin(angle)+b*Math.cos(angle))));
      polygon(mark,colors[sticker.color],null);
    }
    polygon(square(.43),`rgba(0,0,0,${.18*(1-light)})`,null);
  }
}
function update(){ $('moves').textContent=`${history.length} ${history.length===1?'move':'moves'}`; $('state').textContent=cube.solved?'Solved':'Scrambled'; $('undo').disabled=!history.length; draw(); }
function turn(axis,side,direction,record=true){cube.turn(axis,direction,side);if(record)history.push({axis,side,direction});update();}
document.querySelectorAll('[data-axis]').forEach(button=>button.onclick=()=>turn(+button.dataset.axis,+button.dataset.side,$('reverse').checked?-1:1));
$('undo').onclick=()=>{const move=history.pop();if(move)turn(move.axis,move.side,-move.direction,false);};
$('scramble').onclick=()=>{for(let i=0;i<20;i++)turn(Math.floor(Math.random()*3),Math.random()<.5?-1:1,Math.random()<.5?-1:1);};
$('reset').onclick=()=>{cube.reset();history.length=0;update();};
$('view').onclick=()=>{yaw=.65;pitch=.48;zoom=1;draw();};
canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};
canvas.onpointermove=e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.008;pitch=clamp(pitch+(e.clientY-drag[1])*.008,-1.55,1.55);drag=[e.clientX,e.clientY];draw();};
canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};
canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);draw();};
new ResizeObserver(draw).observe(canvas);update();
