import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { Barrel } from './model.mjs?v=20261206';
import { ShapeCuboid } from '../cuboid/model.mjs';
const $=id=>document.getElementById(id),canvas=$('puzzle'),submit=depthRenderer(canvas),ctx=submit ? null : canvas.getContext('2d');
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), sub=(a,b)=>a.map((v,i)=>v-b[i]), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));let model=new Barrel(),history=[],yaw=.65,pitch=.48,zoom=1,drag;
const reverseScramble = reverseButton($('scramble'), () => playback.undo());
let previewMove, previewFraction = 0;
const playback = scramblePlayback({
  trackHistory: true,
  apply: (move, direction = 1) => {
    if (!model.turn(move)) return false;
    if (direction < 0) history.pop();
    else history.push(move);
  },
  invert: move => ({...move, direction: -move.direction}), render: sync,
  preview(move, fraction) { previewMove = move; previewFraction = fraction; },
  speed: () => Number($('speed').value),
  update: ({historyLength, playing}) => { reverseScramble.disabled = playing || !historyLength; $('turn').disabled = $('undo').disabled = playing; },
});
function draw() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const width = Math.round(w * dpr), height = Math.round(h * dpr);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const eye = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = cross(eye, right);
  const room = w > 740 ? w - 275 : w;
  const size = Math.min(room * .23, h * (w > 740 ? .23 : .13)) * zoom;
  const center = [room / 2, h * (w > 740 ? .52 : .31)];
  const axis = previewMove?.axis;
  const level = previewMove && model.levels(axis)[previewMove.layer];
  const angle = previewMove ? previewMove.direction * model.factor(axis) * Math.PI / 2 * previewFraction : 0;
  const a = (axis + 1) % 3, b = (axis + 2) % 3, c = Math.cos(angle), s = Math.sin(angle);
  const vertices = [], fallback = [];
  const cameraDistance = 7;
  function clip(point) {
    const z = cameraDistance - dot(point, eye);
    return [
      (2 * center[0] / w - 1) * z + 2 * dot(point, right) * size * cameraDistance / w,
      (1 - 2 * center[1] / h) * z + 2 * dot(point, up) * size * cameraDistance / h,
      z - 2,
      z,
    ];
  }
  for (const [index, surfaces] of model.surfaces.entries()) {
    const pieceCenter = model.pieces[index].position.map(value => value / 2);
    const moving = angle && model.pieces[index].position[axis] === level;
    for (const surface of surfaces) {
      const points = surface.vertices.map(point => {
        // Leave a thin gap between pieces so their interior planes never coincide.
        const p = point.map((value, i) => pieceCenter[i] + (value - pieceCenter[i]) * .982);
        if (moving) [p[a], p[b]] = [c * p[a] - s * p[b], s * p[a] + c * p[b]];
        return p;
      });
      let normal;
      for (let i = 1; i + 1 < points.length; i++) {
        const n = cross(sub(points[i], points[0]), sub(points[i + 1], points[0]));
        const length = Math.hypot(...n);
        if (length > 1e-9) { normal = n.map(value => value / length); break; }
      }
      if (!normal) continue;
      const ink = surface.color || '#202832';
      const shade = .70 + .28 * Math.max(0, dot(normal, [-.35, .82, .45]));
      const color = [1, 3, 5].map(i => parseInt(ink.slice(i, i + 2), 16) * shade / 255);
      const projected = points.map(clip);
      if (submit) {
        for (let i = 1; i + 1 < projected.length; i++) {
          for (const p of [projected[0], projected[i], projected[i + 1]]) vertices.push(...p, ...color);
        }
      } else {
        const depth = projected.reduce((sum, p) => sum + p[3], 0) / projected.length;
        fallback.push({ projected, color, depth });
      }
    }
  }
  if (submit) { submit(vertices); return; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  for (const { projected, color } of fallback.sort((a, b) => b.depth - a.depth)) {
    ctx.beginPath();
    projected.forEach(([x, y, , z], i) => {
      const point = [(x / z + 1) * w / 2, (1 - y / z) * h / 2];
      if (i) ctx.lineTo(...point);
      else ctx.moveTo(...point);
    });
    ctx.closePath();
    ctx.fillStyle = `rgb(${color.map(value => Math.round(value * 255)).join(',')})`;
    ctx.fill();
  }
}
function sync(){const axis=+$('axis').value,levels=model.levels(axis),old=+$('layer').value;$('layer').replaceChildren(...levels.map((_,i)=>new Option(String(i+1),String(i))));$('layer').value=String(clamp(old||0,0,levels.length-1));$('undo').disabled=playback.playing||!history.length;reverseScramble.disabled=playback.playing||!playback.historyLength;$('state').textContent=model.solved?'Solved':'Scrambled';$('moves').textContent=`${history.length} ${history.length===1?'move':'moves'}`;draw()}
function turn(axis,layer,direction,record=true){if(model.turn({axis,layer,direction})){if(record){const move={axis,layer,direction};history.push(move);playback.record(move,false);}sync()}}
$('axis').onchange=sync;$('turn').onclick=e=>{playback.clear();turn(+$('axis').value,+$('layer').value,e.shiftKey?-1:1)};
function scramble(instant) {
 const count=Number($('scramble').dataset.length)||20;
 const simulation=Object.create(ShapeCuboid.prototype);simulation.dimensions=model.dimensions;simulation.pieces=model.pieces;
 const sequence=[];for(let attempts=0;sequence.length<count&&attempts<count*20;attempts++){const axis=Math.floor(Math.random()*3),move={axis,layer:Math.floor(Math.random()*simulation.levels(axis).length),direction:Math.random()<.5?-1:1};if(simulation.turn(move))sequence.push(move)}
 playback.start(sequence,instant);
}
$('scramble').onclick=()=>scramble(false);$('instant-scramble').onclick=()=>scramble(true);
$('undo').onclick=()=>{playback.clear();const m=history.pop();if(m){playback.forgetLast();turn(m.axis,m.layer,-m.direction,false)}};$('reset').onclick=()=>{playback.reset();model=new Barrel();history=[];sync()};$('view').onclick=()=>{yaw=.65;pitch=.48;zoom=1;draw()};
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
canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.008;pitch=clamp(pitch+(e.clientY-drag[1])*.008,-1.55,1.55);drag=[e.clientX,e.clientY];draw()};canvas.onpointerup=canvas.onpointercancel=()=>drag=null;canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);draw()};new ResizeObserver(draw).observe(canvas);sync();
