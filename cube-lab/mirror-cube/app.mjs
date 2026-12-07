import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { createPieces, isSolved, projectPieces, turnPieces, minSize, maxSize, validSize } from './model.mjs?v=3';
import { Cube, scrambleMoves } from '../cube.mjs';
import { SolutionList } from '../solution-list.mjs?v=19';
const canvas=document.getElementById('cube-canvas'), status=document.getElementById('status-message');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
if(!gl) throw new Error('WebGL 2 is required.');
const vs=`#version 300 es
in vec3 position;in vec3 ink;out vec3 color;
uniform vec3 eye,right,up;uniform float aspect,zoom,centerY,angle;uniform int axis;uniform bool moving;
void main(){vec3 p=position;if(moving){float c=cos(angle),s=sin(angle);if(axis==0)p=vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);else if(axis==1)p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);else p=vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}vec3 d=p-eye;float z=-dot(d,normalize(eye));gl_Position=vec4(dot(d,right)*zoom/aspect,dot(d,up)*zoom+centerY*z,(100.1/99.9)*z-20./99.9,z);color=ink;}`;
const fs=`#version 300 es
precision highp float;in vec3 color;out vec4 outColor;void main(){outColor=vec4(color,1.);}`;
function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);for(const [name,offset] of [['position',0],['ink',12]]){const i=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,offset)}
const u=Object.fromEntries(['eye','right','up','aspect','zoom','centerY','angle','axis','moving'].map(name=>[name,gl.getUniformLocation(program,name)]));
let size = 3, pieces = createPieces(size), state = new Cube(size), yaw=.7,pitch=.35,distance=5.6,worker=null,rate=24;
const speed=document.getElementById("turn-speed"),pause=document.getElementById("pause"),progressBar=document.getElementById("turn-progress");
const get = id => document.getElementById(id);
const solutionMeter = createSolutionProgress();
let atHome = true;
const list = new SolutionList(get('solution-panel'));
let listWork = null, mode = '', appliedMoves = 0;
const actions = ['instant', 'scramble', 'solve', 'resize'].map(get);
const sizeInput = get('mirror-size'), layerInput = get('mirror-layer');
sizeInput.min = minSize; sizeInput.max = maxSize;
const undoScramble = reverseButton(get('scramble'), () => { mode = 'undo'; listWork = null; list.clear(); tape.undo(); });
let scramblePreview = null;
const tape = scramblePlayback({
  trackHistory: true,
  apply(move) {
    turnPieces(pieces, move.axis, move.layer, move.turns, size, move.endLayer);
    state.apply(move);
    atHome = isSolved(state);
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
    for (const button of [sizeInput, layerInput, ...actions]) button.disabled = playing || Boolean(worker);
    get('stop').disabled = !playing && !worker;
    pause.hidden = !playing;
    pause.textContent = paused ? 'Resume' : 'Pause';
    const finished = mode === 'solve' && cursor === total && total > 0;
    get('cube-status').textContent = worker ? 'Planning' : paused ? 'Paused' :
      atHome ? 'Solved' : playing ? (mode === 'solve' ? 'Solving' : 'Turning') : 'Scrambled';
    get('solve').disabled = atHome || playing || Boolean(worker);
    get('moves-applied').textContent = appliedMoves.toLocaleString();
    if (total) {
      status.textContent = finished ? 'Solved' : `Move ${cursor}/${total}`;
      if (listWork) {
        listWork.done = cursor;
        listWork.move = scramblePreview;
        list.update(listWork, size, { ended: finished });
      }
    }
  },
});
const norm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const light = norm([.3, .9, .7]);
let meshBuffers = allocateMeshes(pieces.length);
function allocateMeshes(count) {
  return [0, 1].map(() => ({
    triangles: new Float32Array(count * 6 * 6 * 6),
    lines: new Float32Array(count * 6 * 8 * 6),
    nt: 0, nl: 0,
  }));
}
function vertex(buffer, at, point, r, g, b) {
  buffer[at] = point[0]; buffer[at+1] = point[1]; buffer[at+2] = point[2];
  buffer[at+3] = r; buffer[at+4] = g; buffer[at+5] = b;
  return at + 6;
}
function geometry(piece, look, moving, turn, mesh) {
  for (const {points, normal, homeFace} of piece.faces) {
    const n = moving ? turnNormal(normal, turn.axis, turn.turns * turn.progress * Math.PI / 2) : normal;
    const diffuse = n[0]*light[0] + n[1]*light[1] + n[2]*light[2];
    const specular = Math.max(0, n[0]*look[0] + n[1]*look[1] + n[2]*look[2]) ** 2;
    const shade = homeFace === null ? .055 : .53 + .24 * Math.max(diffuse, 0) + .15 * specular;
    for (let i = 1; i < points.length - 1; i++) {
      for (const p of [points[0], points[i], points[i+1]]) {
        mesh.nt = vertex(mesh.triangles, mesh.nt, p, shade*.96, shade*.99, shade);
      }
    }
    for (let i = 0; i < points.length; i++) {
      mesh.nl = vertex(mesh.lines, mesh.nl, points[i], .025, .03, .04);
      mesh.nl = vertex(mesh.lines, mesh.nl, points[(i+1)%points.length], .025, .03, .04);
    }
  }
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
  gl.uniform1f(u.zoom, compact ? Math.min(1.8, aspect * 2.25) : 2.4);
  gl.uniform1f(u.centerY, compact ? .32 : 0);
  const activeTurn = scramblePreview;
  gl.uniform1i(u.axis, activeTurn?.axis ?? 0);
  gl.uniform1f(u.angle, activeTurn && rate <= 100_000 ? activeTurn.turns * Math.PI / 2 * activeTurn.progress : 0);
  for (const mesh of meshBuffers) mesh.nt = mesh.nl = 0;
  const look = norm(eye);
  for (const piece of pieces) {
    const layer = activeTurn && piece.cell[activeTurn.axis];
    const moving = Boolean(activeTurn && layer >= activeTurn.layer && layer <= (activeTurn.endLayer ?? activeTurn.layer));
    geometry(piece, look, moving, activeTurn, meshBuffers[Number(moving)]);
  }
  for (const [index, {triangles, lines, nt, nl}] of meshBuffers.entries()) {
    if (!nt) continue;
    gl.uniform1i(u.moving, index);
    gl.bufferData(gl.ARRAY_BUFFER, triangles.subarray(0, nt), gl.DYNAMIC_DRAW);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, nt / 6);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bufferData(gl.ARRAY_BUFFER, lines.subarray(0, nl), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.LINES, 0, nl / 6);
  }
}

const moves={R:[0,2,-1],L:[0,0,1],U:[1,2,-1],D:[1,0,1],F:[2,2,-1],B:[2,0,1]};
function play(sequence, kind, immediate = false) {
  tape.clear();
  mode = kind;
  list.clear();
  listWork = kind === 'solve' ? { sequence, done: 0, started: true, move: sequence[0] } : null;
  tape.start(sequence, immediate);
}
function turn(name, inverse = false) {
  if (worker || tape.playing) return;
  const [axis, side, turns] = moves[name], depth = Math.max(1, Math.min(Math.ceil(size / 2), layerInput.valueAsNumber || 1));
  const layer = side ? size - depth : depth - 1;
  play([{ axis, layer, turns: inverse ? -turns : turns }], 'manual');
}
document.querySelectorAll('[data-move]').forEach(button =>
  button.addEventListener('click', event => turn(button.dataset.move, event.shiftKey)));
function scramble(instant) {
  if (tape.playing || worker) return;
  const faces = Object.values(moves);
  const count = Number(get('scramble').dataset.length) || (size <= 3 ? 25 : size * 12);
  const sequence = size <= 3 ? Array.from({length:count}, () => {
    const [axis, side, turns] = faces[Math.floor(Math.random() * faces.length)];
    return {axis, layer:side ? size-1 : 0, turns:Math.random() < .5 ? turns : -turns};
  }) : [...scrambleMoves(size, Math.random, count)];
  play(sequence, 'scramble', instant);
}
get('instant').onclick = () => scramble(true);
get('scramble').onclick = () => scramble(false);
get('solve').onclick = () => {
  if (tape.playing || worker || atHome) return;
  tape.clear();
  status.textContent = 'Planning solution';
  const job = new Worker('./worker.mjs?v=3', {type:'module'});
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
  const {faces, orientations} = projectPieces(pieces, size);
  job.postMessage({size, faces, orientations});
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
function reset(sizeToUse = size) {
  size = sizeToUse;
  stop();
  mode = '';
  list.clear();
  listWork = null;
  atHome = true;
  appliedMoves = 0;
  pieces = createPieces(size);
  meshBuffers = allocateMeshes(pieces.length);
  state = new Cube(size);
  sizeInput.value = size;
  layerInput.max = Math.ceil(size/2);
  layerInput.value = 1;
  get('cube-dimensions').textContent = `${size}×${size} Mirror Cube`;
  get('scramble-count').textContent = `${size <= 3 ? 25 : size * 12} moves`;
  tape.reset();
  status.textContent = 'Ready to turn';
  draw();
}
get('reset').onclick = () => reset();
get('mirror-size-form').onsubmit = event => {
  event.preventDefault();
  const next = sizeInput.valueAsNumber;
  if (worker || tape.playing || !validSize(next) || next === size) return;
  reset(next);
  const url = new URL(location.href);
  if (next === 3) url.searchParams.delete('size'); else url.searchParams.set('size', next);
  history.replaceState(null, '', url);
};
get('view').onclick = () => { yaw = .7; pitch = .35; distance = 5.6; draw(); };
speed.oninput = () => {
  const next = speed.valueAsNumber;
  if (!speed.validity.valid || next <= 0 || !Number.isFinite(next)) return;
  rate = next;
  get('speed-rate').textContent = `${next} ${next === 1 ? 'turn' : 'turns'}/sec`;
};
pause.onclick = () => tape.togglePause();
let pointer=null;canvas.onpointerdown=e=>{pointer=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(!pointer)return;yaw-=(e.clientX-pointer[0])*.008;pitch+=(e.clientY-pointer[1])*.008;pointer=[e.clientX,e.clientY];draw()};canvas.onpointerup=canvas.onpointercancel=()=>{pointer=null};canvas.onwheel=e=>{e.preventDefault();distance=Math.max(2.5,Math.min(12,distance*Math.exp(e.deltaY*.002)));draw()};canvas.onkeydown=e=>{if(/^[RULDFB]$/i.test(e.key)){turn(e.key.toUpperCase(),e.shiftKey);e.preventDefault()}};new ResizeObserver(()=>draw()).observe(canvas);
const initialSize = Number(new URLSearchParams(location.search).get('size'));
reset(validSize(initialSize) ? initialSize : size);
