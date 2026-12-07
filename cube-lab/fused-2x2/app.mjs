import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { createPieces, facesOf, formatMove, fromNotation, fuse, isSolved, toWorld, turnPieces } from './model.mjs';
import { SolutionList } from '../solution-list.mjs?v=19';
const canvas=document.getElementById('cube-canvas'), status=document.getElementById('status-message');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
if(!gl) throw new Error('WebGL 2 is required.');
const vs=`#version 300 es
in vec3 position;in vec3 ink;out vec3 color;
uniform vec3 eye,right,up,pivot;uniform float aspect,zoom,centerY,angle;uniform int axis;uniform bool moving;
void main(){vec3 p=position;if(moving){p-=pivot;float c=cos(angle),s=sin(angle);if(axis==0)p=vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);else if(axis==1)p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);else p=vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);p+=pivot;}vec3 d=p-eye;float z=-dot(d,normalize(eye));gl_Position=vec4(dot(d,right)*zoom/aspect,dot(d,up)*zoom+centerY*z,(100.1/99.9)*z-20./99.9,z);color=ink;}`;
const fs=`#version 300 es
precision highp float;in vec3 color;out vec4 outColor;void main(){outColor=vec4(color,1.);}`;
function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);for(const [name,offset] of [['position',0],['ink',12]]){const i=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,offset)}
const u=Object.fromEntries(['eye','right','up','aspect','zoom','centerY','angle','axis','moving','pivot'].map(name=>[name,gl.getUniformLocation(program,name)]));
const defaultView = {yaw: 2.24, pitch: .28, distance: 7.2};
let pieces=createPieces(), {yaw,pitch,distance}=defaultView,worker=null,rate=24;
const speed=document.getElementById("turn-speed"),pause=document.getElementById("pause"),progressBar=document.getElementById("turn-progress");
const get = id => document.getElementById(id);
const solutionMeter = createSolutionProgress();
let atHome = true;
const list = new SolutionList(get('solution-panel'), formatMove);
let listWork = null, mode = '', appliedMoves = 0;
const actions = ['instant', 'scramble', 'solve'].map(get);
const undoScramble = reverseButton(get('scramble'), () => { mode = 'undo'; listWork = null; list.clear(); tape.undo(); });
let scramblePreview = null;
const tape = scramblePlayback({
  trackHistory: true,
  apply(move) {
    turnPieces(pieces, move);
    atHome = isSolved(pieces);
    appliedMoves++;
  },
  invert: move => ({ ...move, turns: -move.turns }),
  render: draw,
  preview(move, progress) { scramblePreview = move && { ...move, progress }; },
  speed: () => rate,
  update({ historyLength, cursor, total, playing, paused }) {
    undoScramble.disabled = !historyLength || Boolean(worker) || playing;
    progressBar.hidden = mode === 'solve' || !playing || total < 2;
    if (mode === 'solve' && playing) solutionMeter.play(cursor, total);
    else if (!worker) solutionMeter.hide();
    progressBar.max = Math.max(1, total);
    progressBar.value = cursor;
    for (const button of actions) button.disabled = playing || Boolean(worker);
    get('stop').disabled = !playing && !worker;
    pause.hidden = !playing;
    pause.textContent = paused ? 'Resume' : 'Pause';
    const finished = mode === 'solve' && cursor === total && total > 0;
    get('cube-status').textContent = worker ? 'Planning' : paused ? 'Paused' :
      atHome ? 'Solved' : playing ? (mode === 'solve' ? 'Solving' : 'Turning') : 'Scrambled';
    get('solve').disabled = atHome || playing || Boolean(worker);
    for (const button of document.querySelectorAll('[data-move]')) button.disabled = playing || Boolean(worker);
    get('moves-applied').textContent = appliedMoves.toLocaleString();
    if (total) {
      status.textContent = finished ? 'Solved' : `Move ${cursor}/${total}`;
      if (listWork) {
        listWork.done = cursor;
        listWork.move = scramblePreview;
        list.update(listWork, 3, { ended: finished });
      }
    }
  },
});
const norm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const palette = [
  [.97,.96,.95], [.86,.14,.115], [.1,.67,.29],
  [.99,.77,.07], [1,.38,.08], [.12,.4,.89],
];
const oppositeFrameFaces = [3,5,4,0,2,1];
function geometry(piece, eye, moving, turn) {
  const triangles = [], lines = [];
  const normalize = vector => vector.map(value => value / Math.hypot(...vector));
  const look = normalize(eye), light = normalize([.3, .9, .7]);
  for (const face of facesOf(piece)) {
    const { points, normal, homeFace } = face;
    const globalNormal = toWorld(normal, piece.core, true);
    const n = moving ? turnNormal(globalNormal, turn.worldAxis, turn.radians) : globalNormal;
    const diffuse = n.reduce((sum, value, i) => sum + value * light[i], 0);
    const specular = Math.max(0, n.reduce((sum, value, i) => sum + value * look[i], 0)) ** 2;
    const shade = .69 + .25 * Math.max(diffuse, 0) + .06 * specular;
    const color = homeFace === null ? [.10,.12,.15] :
      palette[piece.core === 0 ? homeFace : oppositeFrameFaces[homeFace]].map(value => value * shade);
    for (let i = 1; i < points.length - 1; i++) {
      for (const p of [points[0], points[i], points[i + 1]]) triangles.push(...toWorld(p, piece.core), ...color);
    }
    for (let i = 0; i < points.length; i++) {
      for (const p of [points[i], points[(i + 1) % points.length]]) lines.push(...toWorld(p, piece.core), .025, .03, .04);
    }
  }
  return {triangles: new Float32Array(triangles), lines: new Float32Array(lines)};
}
function turnNormal(normal, axis, angle) {
  const result = [...normal], a = (axis + 1) % 3, b = (axis + 2) % 3;
  const sine = Math.sin(angle), cosine = Math.cos(angle);
  result[a] = cosine * normal[a] - sine * normal[b];
  result[b] = sine * normal[a] + cosine * normal[b];
  return result;
}
function draw() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  const cp = Math.cos(pitch);
  const eye = [distance * Math.sin(yaw) * cp, distance * Math.sin(pitch), distance * Math.cos(yaw) * cp];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  gl.uniform3fv(u.eye, eye);
  gl.uniform3fv(u.right, right);
  gl.uniform3fv(u.up, cross(norm(eye), right));
  const aspect = width / height;
  const compact = canvas.clientWidth < 680;
  gl.uniform1f(u.aspect, aspect);
  // Leave enough room for the offsets on tall screens and for controls below.
  gl.uniform1f(u.zoom, compact ? Math.min(1.82, aspect * 2.22) : 2.6);
  gl.uniform1f(u.centerY, compact ? .36 : 0);
  const activeTurn = scramblePreview;
  if (activeTurn) {
    const vector = [0,0,0];
    vector[activeTurn.axis] = 1;
    const world = toWorld(vector, activeTurn.core, true);
    activeTurn.worldAxis = world.findIndex(Boolean);
    activeTurn.radians = activeTurn.turns * world[activeTurn.worldAxis] * Math.PI / 2 * activeTurn.progress;
    gl.uniform1i(u.axis, activeTurn.worldAxis);
    gl.uniform1f(u.angle, activeTurn.radians);
    gl.uniform3fv(u.pivot, toWorld([0,0,0], activeTurn.core));
  }
  for (const piece of [...pieces, fuse]) {
    const moving = Boolean(activeTurn && piece.core === activeTurn.core && piece.cell[activeTurn.axis] === 1);
    gl.uniform1i(u.moving, Number(moving));
    const { triangles, lines } = geometry(piece, eye, moving, activeTurn);
    gl.bufferData(gl.ARRAY_BUFFER, triangles, gl.DYNAMIC_DRAW);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, triangles.length / 6);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bufferData(gl.ARRAY_BUFFER, lines, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.LINES, 0, lines.length / 6);
  }

}


function play(sequence, kind, immediate = false) {
  tape.clear();
  mode = kind;
  list.clear();
  listWork = kind === 'solve' ? { sequence, done: 0, started: true, move: sequence[0] } : null;
  tape.start(sequence, immediate);
}
function turn(core, name, inverse = false) {
  if (worker || tape.playing) return;
  play([fromNotation(core, name + (inverse ? "'" : ''))], 'manual');
}
document.querySelectorAll('[data-move]').forEach(button =>
  button.addEventListener('click', event => turn(Number(button.dataset.core), button.dataset.move, event.shiftKey)));
function scramble(instant) {
  if (tape.playing || worker) return;
  const faces = ['U','R','F'];
  let last = -1;
  const sequence = Array.from({length:Number(get('scramble').dataset.length) || 25}, () => {
    let choice;
    do { choice = Math.floor(Math.random() * 6); } while (choice === last);
    last = choice;
    const suffix = ['', '2', "'"][Math.floor(Math.random() * 3)];
    return fromNotation(Math.floor(choice/3), faces[choice%3] + suffix);
  });
  play(sequence, 'scramble', instant);
}
get('instant').onclick = () => scramble(true);
get('scramble').onclick = () => scramble(false);
get('solve').onclick = () => {
  if (tape.playing || worker || atHome) return;
  tape.clear();
  status.textContent = 'Planning solution';
  const job = new Worker('./worker.mjs', {type:'module'});
  worker = job;
  solutionMeter.plan();
  for (const button of actions) button.disabled = true;
  get('stop').disabled = false;
  get('cube-status').textContent = 'Planning';
  const finish = (message, solution) => {
    if (worker !== job) return;
    job.terminate(); worker = null;
    solutionMeter.hide();
    if (solution?.length) play(solution, 'solve');
    else {
      tape.clear();
      status.textContent = message || 'Already solved';
    }
  };
  job.onmessage = ({data}) => {
    if (worker !== job) return;
    if (data.moves || data.error) finish(data.error, data.moves);
    else solutionMeter.plan(data.fraction, data.label);
  };
  job.onerror = () => finish('Could not solve this position');
  job.postMessage(pieces);
};
function stop() {
  worker?.terminate();
  worker = null;
  tape.stop();
  progressBar.hidden = true;
  solutionMeter.hide();
  status.textContent = 'Stopped';
  draw();
}
get('stop').onclick = stop;
get('reset').onclick = () => {
  stop();
  mode = '';
  list.clear();
  listWork = null;
  atHome = true;
  appliedMoves = 0;
  pieces = createPieces();
  tape.reset();
  status.textContent = 'Ready to turn';
  draw();
};
get('view').onclick = () => { ({yaw,pitch,distance} = defaultView); draw(); };
speed.oninput = () => {
  const next = speed.valueAsNumber;
  if (!speed.validity.valid || next <= 0 || !Number.isFinite(next)) return;
  rate = next;
  get('speed-rate').textContent = `${next} ${next === 1 ? 'turn' : 'turns'}/sec`;
};
pause.onclick = () => tape.togglePause();
const rayDot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
function clickFused(event){
  const rect=canvas.getBoundingClientRect(),compact=rect.width<680;
  const aspect=rect.width/rect.height,zoom=compact?Math.min(1.82,aspect*2.22):2.6;
  const x=((event.clientX-rect.left)/rect.width*2-1)*aspect/zoom;
  const y=(1-(event.clientY-rect.top)/rect.height*2-(compact?.36:0))/zoom;
  const cp=Math.cos(pitch),look=[Math.sin(yaw)*cp,Math.sin(pitch),Math.cos(yaw)*cp];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(look,right);
  const eye=look.map(v=>v*distance),ray=look.map((v,i)=>-v+right[i]*x+up[i]*y);
  let near=Infinity,chosen;
  for(const piece of [...pieces,fuse])for(const face of facesOf(piece)){
    const n=toWorld(face.normal,piece.core,true),heading=rayDot(n,ray);
    if(heading>=-1e-10)continue;
    const points=face.points.map(p=>toWorld(p,piece.core));
    const t=(rayDot(n,points[0])-rayDot(n,eye))/heading;
    if(t<=0||t>=near||eye.some((v,i)=>{
      if(n[i])return false;
      const at=v+t*ray[i], span=points.map(p=>p[i]);
      return at<Math.min(...span)-1e-8||at>Math.max(...span)+1e-8;
    }))continue;
    near=t;
    const axis=face.normal.findIndex(v=>v>0);
    chosen=face.homeFace!==null&&axis>=0?{core:piece.core,face:'RUF'[axis]}:null;
  }
  if(chosen)turn(chosen.core,chosen.face,event.shiftKey);
}
let pointer=null;
canvas.onpointerdown=event=>{
  if(event.button!==0||pointer)return;
  pointer={id:event.pointerId,x:event.clientX,y:event.clientY,downX:event.clientX,downY:event.clientY,dragged:false};
  canvas.setPointerCapture(event.pointerId);
};
canvas.onpointermove=event=>{
  if(pointer?.id!==event.pointerId)return;
  const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
  pointer.dragged ||= Math.hypot(event.clientX-pointer.downX,event.clientY-pointer.downY)>=6;
  if(!pointer.dragged)return;
  yaw-=dx*.008;
  pitch=Math.max(-1.56,Math.min(1.56,pitch+dy*.008));
  pointer.x=event.clientX;pointer.y=event.clientY;draw();
};
canvas.onpointerup=event=>{
  if(pointer?.id!==event.pointerId)return;
  const drag=pointer.dragged||Math.hypot(event.clientX-pointer.downX,event.clientY-pointer.downY)>=6;
  pointer=null;
  if(!drag&&!worker&&!tape.playing) clickFused(event);
};
canvas.onpointercancel=canvas.onlostpointercapture=event=>{if(pointer?.id===event.pointerId)pointer=null;};
canvas.onwheel=e=>{e.preventDefault();distance=Math.max(4.1,Math.min(18,distance*Math.exp(e.deltaY*.002)));draw()};canvas.onkeydown=e=>{if(/^[RUF]$/i.test(e.key)){turn(Number(e.altKey),e.key.toUpperCase(),e.shiftKey);e.preventDefault()}};new ResizeObserver(()=>draw()).observe(canvas);tape.clear();draw();
