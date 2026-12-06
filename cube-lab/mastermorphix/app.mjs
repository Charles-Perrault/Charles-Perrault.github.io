import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=2';
import { createPieces, turnPieces } from './model.mjs';
import { formatTurn } from '../cube.mjs';
import { SolutionList } from '../solution-list.mjs?v=18';
const canvas=document.getElementById('cube-canvas'), status=document.getElementById('status-message');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
if(!gl) throw new Error('WebGL 2 is required.');
const vs=`#version 300 es
in vec3 position;in vec3 ink;out vec3 color;
uniform vec3 eye,right,up;uniform float aspect,zoom,angle;uniform int axis;uniform bool moving;
void main(){vec3 p=position;if(moving){float c=cos(angle),s=sin(angle);if(axis==0)p=vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);else if(axis==1)p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);else p=vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}p=vec3((p.x-p.z)*.7071068,(p.x+p.y+p.z)*.5773503,(p.x-2.*p.y+p.z)*.4082483)*.8;vec3 d=p-eye;float z=-dot(d,normalize(eye));gl_Position=vec4(dot(d,right)*zoom/aspect,dot(d,up)*zoom,(100.1/99.9)*z-20./99.9,z);color=ink;}`;
const fs=`#version 300 es
precision highp float;in vec3 color;out vec4 outColor;void main(){outColor=vec4(color,1.);}`;
function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);for(const [name,offset] of [['position',0],['ink',12]]){const i=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,offset)}
const u=Object.fromEntries(['eye','right','up','aspect','zoom','angle','axis','moving'].map(name=>[name,gl.getUniformLocation(program,name)]));
let pieces=createPieces(),yaw=.7,pitch=.35,distance=5.2,animation=null,history=[],queue=[],worker=null,solving=false,paused=false,rate=24,total=0,completed=0;
const speed=document.getElementById("turn-speed"),pause=document.getElementById("pause"),progressBar=document.getElementById("turn-progress");
const get = id => document.getElementById(id);
const list = new SolutionList(get('solution-panel'));
let listWork = null, scrambling = false, appliedMoves = 0;
const actions = ['instant', 'scramble', 'solve'].map(get);
const undoScramble = reverseButton(get('scramble'), () => tape.undo());
let scramblePreview = null;
const tape = scramblePlayback({
  apply(move, direction = 1) {
    turnPieces(pieces, move.axis, move.layer, move.turns);
    if (direction < 0) history.pop();
    else history.push(formatTurn(move, 3));
    appliedMoves++;
  },
  invert: move => ({ ...move, turns: -move.turns }),
  render: draw,
  preview(move, progress) { scramblePreview = move && { ...move, progress }; },
  speed: () => rate,
  update({ cursor, total, playing }) {
    undoScramble.disabled = !cursor || Boolean(animation || worker || tape.playing);
    progressBar.hidden = !playing;
    progressBar.max = Math.max(1, total);
    progressBar.value = cursor;
    if (playing) status.textContent = `Move ${cursor}/${total}`;
    updateControls();
  },
});
function updateControls() {
  const busy = Boolean(animation || worker);
  for (const button of actions) button.disabled = busy;
  get('stop').disabled = !busy;
  pause.hidden = !animation || !(solving || scrambling);
  get('cube-status').textContent = worker ? 'Planning' : paused ? 'Paused'
    : solving ? 'Solving' : scrambling ? 'Scrambling' : history.length ? 'Scrambled' : 'Solved';
  get('moves-applied').textContent = appliedMoves.toLocaleString();
}
const norm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function geometry(piece){const triangles=[],lines=[];for(const face of piece.faces){const add=(array,p,color)=>array.push(...p,...color);for(let i=1;i<face.points.length-1;i++)for(const p of [face.points[0],face.points[i],face.points[i+1]])add(triangles,p,face.color);for(let i=0;i<face.points.length;i++)for(const p of [face.points[i],face.points[(i+1)%face.points.length]])add(lines,p,[.025,.03,.04]);}return {triangles:new Float32Array(triangles),lines:new Float32Array(lines)}}
let frame = 0;
function requestDraw() {
  if (!frame) frame = requestAnimationFrame(now => { frame = 0; draw(now); });
}

function advance(now) {
  if (!animation || paused) return;
  let credit = animation.progress + Math.min(Math.max(0, now - animation.last), 100) * rate / 1000;
  let applied = 0;
  while (animation && credit >= 1) {
    turnPieces(pieces, animation.axis, animation.layer, animation.turns);
    history.push(formatTurn(animation, 3));
    const next = queue.shift();
    animation = next ? { ...next, progress: 0, last: now } : null;
    credit--;
    applied++;
  }
  appliedMoves += applied;
  if (solving || scrambling) {
    completed += applied;
    progressBar.value = completed;
  }
  if (listWork) {
    listWork.done = completed;
    listWork.move = animation;
    list.update(listWork, 3, {snap: rate > 100_000, ended: !animation, force: !animation});
  }
  if (applied) get('moves-applied').textContent = appliedMoves.toLocaleString();
  if (animation) {
    animation.progress = credit;
    animation.last = now;
    if ((solving || scrambling) && applied) status.textContent = `Move ${completed + 1}/${total} · ${formatTurn(animation, 3)}`;
  } else {
    status.textContent = solving ? 'Solved' : scrambling ? 'Scramble complete' : 'Ready to turn';
    if (solving) history = [];
    solving = scrambling = false;
    updateControls();
    pause.hidden = true;
    progressBar.hidden = true;
  }
}

function draw(now = performance.now()) {
  advance(now);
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
  gl.uniform1f(u.aspect, width / height);
  gl.uniform1f(u.zoom, width < 680 ? 1.8 : 2.4);
  const activeTurn = animation ?? scramblePreview;
  gl.uniform1i(u.axis, activeTurn?.axis ?? 0);
  gl.uniform1f(u.angle, activeTurn && rate <= 100_000 ? activeTurn.turns * Math.PI / 2 * activeTurn.progress : 0);
  for (const piece of pieces) {
    gl.uniform1i(u.moving, Number(activeTurn && piece.cell[activeTurn.axis] === activeTurn.layer));
    const { triangles, lines } = geometry(piece);
    gl.bufferData(gl.ARRAY_BUFFER, triangles, gl.DYNAMIC_DRAW);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, triangles.length / 6);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bufferData(gl.ARRAY_BUFFER, lines, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.LINES, 0, lines.length / 6);
  }
  if (animation && !paused) requestDraw();
}

const moves={R:[0,2,-1],L:[0,0,1],U:[1,2,-1],D:[1,0,1],F:[2,2,-1],B:[2,0,1]};
function startMove(move) {
  animation = { ...move, progress: 0, last: performance.now() };
  status.textContent = solving || scrambling ? `Move 1/${total} · ${formatTurn(move, 3)}` : `Turning ${formatTurn(move, 3)}`;
  updateControls();
  requestDraw();
}
function turn(name,inverse=false){if(animation||worker||solving||tape.playing)return;tape.clear();list.clear();listWork=null;const [axis,layer,turns]=moves[name];startMove({axis,layer,turns:inverse?-turns:turns})}
document.querySelectorAll('[data-move]').forEach(button=>button.addEventListener('click',event=>turn(button.dataset.move,event.shiftKey)));
function play(sequence, solve = false) {
  if (!sequence.length) return;
  list.clear();
  listWork = solve ? {sequence, done:0, started:true, move:sequence[0]} : null;
  queue = sequence.slice(1);
  solving = solve;
  scrambling = !solve;
  paused = false;
  completed = 0;
  total = sequence.length;
  progressBar.max = total;
  progressBar.value = 0;
  progressBar.hidden = false;
  pause.textContent = 'Pause';
  if (listWork) list.update(listWork, 3, {force:true});
  startMove(sequence[0]);
}
function scramble(instant) {
  if (animation || worker) return;
  const faces = Object.values(moves);
  const sequence = Array.from({length:Number(get('scramble').dataset.length) || 25}, () => {
    const [axis, layer, turns] = faces[Math.floor(Math.random() * faces.length)];
    return {axis, layer, turns:Math.random() < .5 ? turns : -turns};
  });
  list.clear(); listWork = null;
  tape.start(sequence, instant);
}
get('instant').onclick = () => scramble(true);
get('scramble').onclick = () => scramble(false);
get('solve').onclick = () => {
  if (animation || worker) return;
  tape.clear();
  status.textContent = 'Planning solution';
  const job = new Worker('./worker.mjs?v=4', {type:'module'});
  worker = job;
  progressBar.hidden = false;
  progressBar.removeAttribute('value');
  updateControls();
  const finish = (message, solution) => {
    if (worker !== job) return;
    job.terminate(); worker = null;
    progressBar.hidden = true;
    if (solution?.length) play(solution, true);
    else {
      if (!message) history = [];
      status.textContent = message || 'Already solved';
      updateControls();
    }
  };
  job.onmessage = ({data}) => finish(data.error, data.moves);
  job.onerror = () => finish('Could not solve this position');
  job.postMessage(history);
};
function stop() {
  worker?.terminate(); worker = null;
  queue = []; animation = null; solving = scrambling = paused = false;
  list.clear(); listWork = null;
  progressBar.hidden = true;
  status.textContent = 'Stopped';
  updateControls(); draw();
}
get('stop').onclick = () => { if (tape.playing) { tape.stop(); draw(); } else stop(); };
get('reset').onclick = () => {
  tape.clear(); history = []; appliedMoves = 0; pieces = createPieces();
  stop(); status.textContent = 'Ready to turn';
};
get('view').onclick = () => { yaw = .7; pitch = .35; distance = 5.2; draw(); };
speed.oninput = () => {
  const next = speed.valueAsNumber;
  if (!speed.validity.valid || next <= 0 || !Number.isFinite(next)) return;
  advance(performance.now());
  rate = next;
  document.getElementById('speed-rate').textContent = `${next} ${next === 1 ? 'turn' : 'turns'}/sec`;
};
pause.onclick = () => {
  if (!solving && !scrambling) return;
  if (!paused) advance(performance.now());
  if (!animation) return;
  paused = !paused;
  pause.textContent = paused ? 'Resume' : 'Pause';
  status.textContent = paused ? 'Playback paused' : `Move ${completed + 1}/${total}`;
  updateControls();
  if (!paused) {
    animation.last = performance.now();
    requestDraw();
  }
};
let pointer=null;canvas.onpointerdown=e=>{pointer=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(!pointer)return;yaw-=(e.clientX-pointer[0])*.008;pitch+=(e.clientY-pointer[1])*.008;pointer=[e.clientX,e.clientY];draw()};canvas.onpointerup=canvas.onpointercancel=()=>{pointer=null};canvas.onwheel=e=>{e.preventDefault();distance=Math.max(2.5,Math.min(12,distance*Math.exp(e.deltaY*.002)));draw()};canvas.onkeydown=e=>{if(/^[RULDFB]$/i.test(e.key)){turn(e.key.toUpperCase(),e.shiftKey);e.preventDefault()}};new ResizeObserver(()=>draw()).observe(canvas);draw();
