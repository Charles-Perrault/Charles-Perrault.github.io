import { createSolutionProgress } from '../solution-progress.mjs';
import { recordedTurns, scramblePlayback } from '../reverse-scramble.mjs?v=7';
import { solutionFrame } from './solution-playback.mjs?v=2';
import { Cuboid, faces, faceColors, snapshotSolverPieceLimit } from './model.mjs?v=6';
import { CompactShape } from './compact-shape.mjs?v=2';
import { shapeRenderer, pickShape } from './shape-renderer.mjs?v=1';
import { exportShapeState, maxShapeFileBytes, shapeWorkerSnapshot } from './shape-state-io.mjs?v=1';
import { add, cross, dot, rotate, scale } from '../pyraminx/renderer.mjs';
import { perspectiveCamera } from '../perspective-camera.mjs';

const solveProgress = createSolutionProgress();
const get = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const progress = document.querySelector('progress');
const fields = ['x', 'y', 'z'].map(get);
const names = ['X', 'Y', 'Z'];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const textures = faces.map(() => document.createElement('canvas'));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
let model, colorsDirty, drag, visible = [], rate = 24;
let solverWorker, fileWorker, planning = false, importing = false;
let imported = false, fastPlayback = false, lastDraw = -Infinity;
let yaw = .72, pitch = .52, zoom = 1, layout;
const rgb = faceColors.map(color => [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16)));
const shapeCanvas = document.createElement('canvas');
shapeCanvas.className = 'shape-graphics';
shapeCanvas.setAttribute('aria-hidden', 'true');
shapeCanvas.hidden = true;
canvas.before(shapeCanvas);
let shaped;
try { shaped = shapeRenderer(shapeCanvas, rgb); }
catch { shaped = null; }
const usingLargeShape = () => model instanceof CompactShape && model.pieceCount > snapshotSolverPieceLimit;

function updateTextures() {
  const dims = model.dimensions;
  for (const [id, { u, v }] of faces.entries()) {
    const texture = textures[id], context = texture.getContext('2d'), width = dims[u], height = dims[v];
    if (texture.width !== width) texture.width = width;
    if (texture.height !== height) texture.height = height;
    const pixels = context.createImageData(width, height);
    model.sides[id].forEach((color, index) => {
      const [red, green, blue] = rgb[color], offset = 4 * index;
      pixels.data[offset] = red;
      pixels.data[offset + 1] = green;
      pixels.data[offset + 2] = blue;
      pixels.data[offset + 3] = 255;
    });
    context.putImageData(pixels, 0, 0);
  }
  colorsDirty = false;
}

const subtract = (a,b) => add(a,scale(b,-1));
function path(points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
}

function patchPoint({origin, across, down}, x, y) {
  return layout.project(add(origin,add(scale(across,x),scale(down,y))));
}

function outline(patch) {
  const { columns, rows } = patch;
  path([[0,0], [columns,0], [columns,rows], [0,rows]].map(([x,y])=>patchPoint(patch,x,y)));
}

// Canvas image transforms are affine. A bounded mesh keeps the face texture
// aligned with its perspective quad without drawing every sticker separately.
function paintTexture(patch) {
  const { id, col, row, columns, rows } = patch;
  const divisions = 8, sx = columns/divisions, sy = rows/divisions;
  const points = Array.from({length:divisions+1},(_,y)=>
    Array.from({length:divisions+1},(_,x)=>patchPoint(patch,x*sx,y*sy)));
  const triangle = (vertices, origin, dx, dy, x, y) => {
    ctx.save();
    const center = scale(vertices.reduce(add),1/3);
    // Overlap triangle edges slightly to cover antialiasing seams.
    path(vertices.map(point=>{
      const delta = subtract(point,center);
      return add(point,scale(delta,.6/Math.max(1,Math.hypot(...delta))));
    }));
    ctx.clip();
    ctx.transform(...dx,...dy,...origin);
    ctx.drawImage(textures[id],col+x*sx,row+y*sy,sx,sy,0,0,1,1);
    ctx.restore();
  };
  ctx.save();
  outline(patch);
  ctx.clip();
  for (let y=0;y<divisions;y++) for(let x=0;x<divisions;x++) {
    const a=points[y][x], b=points[y][x+1], c=points[y+1][x], d=points[y+1][x+1];
    triangle([a,b,c],a,subtract(b,a),subtract(c,a),x,y);
    triangle([d,c,b],subtract(add(b,c),d),subtract(d,c),subtract(d,b),x,y);
  }
  ctx.restore();
}

function redraw(move, fraction = 0) {
  const { clientWidth: width, clientHeight: height } = canvas;
  if (!model || !width || !height) return;
  lastDraw = performance.now();
  const dpr = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  const dims = model instanceof CompactShape ? model.bounds().map(([lo, hi]) => (hi - lo) / 2 + 1) : model.dimensions;
  const offset = width > 700 ? 265 : 0;
  const availableWidth = width - offset;
  const availableHeight = height * (width > 700 ? .8 : .48);
  const diameter = Math.hypot(...model.dimensions);
  const unit = Math.min(availableWidth * .86, availableHeight * .86) / diameter;
  const cx = availableWidth / 2, cy = height * (width > 700 ? .54 : .33);
  layout = perspectiveCamera(yaw,pitch,diameter/2,zoom,unit,cx,cy);
  const { eye, forward } = layout;
  const patches = [];
  move = model instanceof CompactShape && move ? model.levelMoves(move) : move;
  const angle = fraction * (move ? model.factor(move.axis) * move.direction * Math.PI / 2 : 0);
  const vector = (axis, amount = 1) => [0, 1, 2].map(index => index === axis ? amount : 0);
  const twist = angle ? vector(move.axis) : null;
  const level = angle ? move.layer : -1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;
  if (model instanceof CompactShape) {
    if (!shaped?.draw(model,move,angle,{width,height,cx,cy,layout,unit,zoom,yaw,diameter})) {
      if (!shaped || model.pieceCount <= 12000) drawPieces(move, angle);
      else get('solver-note').textContent = 'Graphics were interrupted. Refresh to restore the large shape view.';
    }
    return;
  }
  if (colorsDirty) updateTextures();
  visible = [];
  for (const [id, { axis, sign, u, v }] of faces.entries()) {
    const normal = vector(axis, sign);
    const coords = (col, row) => {
      const point = scale(normal, dims[axis] / 2);
      point[u] = col - dims[u] / 2;
      point[v] = row - dims[v] / 2;
      return point;
    };
    function patch(col, row, columns, rows, turning) {
      if (!columns || !rows) return;
      const transform = point => turning ? rotate(point, twist, angle) : point;
      const origin = transform(coords(col,row)), facing = transform(normal);
      if (dot(facing,subtract(eye,origin)) <= .00001) return;
      const across = transform(vector(u)), down = transform(vector(v));
      const center = add(origin,add(scale(across,columns/2),scale(down,rows/2)));
      patches.push({ id, col, row, columns, rows, origin, across, down, facing,
        light: dot(forward,facing), depth: dot(forward,center) });
    }
    if (angle && u === move.axis) {
      patch(0, 0, level, dims[v], false);
      patch(level, 0, 1, dims[v], true);
      patch(level + 1, 0, dims[u] - level - 1, dims[v], false);
    } else if (angle && v === move.axis) {
      patch(0, 0, dims[u], level, false);
      patch(0, level, dims[u], 1, true);
      patch(0, level + 1, dims[u], dims[v] - level - 1, false);
    } else patch(0, 0, dims[u], dims[v], Boolean(angle && level === (sign > 0 ? dims[axis] - 1 : 0)));
  }
  patches.sort((a, b) => a.depth - b.depth);
  for (const patch of patches) {
    const { columns, rows, light } = patch;
    paintTexture(patch);
    outline(patch);
    ctx.fillStyle = `rgba(0,0,0,${.26 * (1 - light)})`;
    ctx.fill();
    if (unit * zoom >= 2.8) {
      ctx.strokeStyle = '#151b23';
      ctx.lineWidth = .8;
      ctx.beginPath();
      for (let x = 0; x <= columns; x++) { ctx.moveTo(...patchPoint(patch,x,0)); ctx.lineTo(...patchPoint(patch,x,rows)); }
      for (let y = 0; y <= rows; y++) { ctx.moveTo(...patchPoint(patch,0,y)); ctx.lineTo(...patchPoint(patch,columns,y)); }
      ctx.stroke();
    }
    visible.push(patch);
  }
}

function drawPieces(move, angle) {
  visible = [];
  const { eye, forward } = layout;
  const patches = [], coordinates = model.positions;
  const axisVector = [0, 1, 2].map(i => Number(i === move?.axis));
  const selectedLevel = move ? model.levels(move.axis)[move.layer] : null;
  model.forSurface(move,angle,(piece,mask) => {
    const center = coordinates.map(axis => axis[piece] / 2);
    const turning = angle && coordinates[move.axis][piece] === selectedLevel;
    const transform = p => turning ? rotate(p, axisVector, angle) : p;
    for (const [id, face] of faces.entries()) {
      const {axis, sign, u, v} = face;
      if (!(mask & (1 << id))) continue;
      const normal = [0, 1, 2].map(i => i === axis ? sign : 0);
      const facing = turning ? rotate(normal,axisVector,angle) : normal;
      const corner = center.slice(); corner[axis] += sign * .5; corner[u] -= .5; corner[v] -= .5;
      const bu = corner.slice(), bv = corner.slice(); bu[u]++; bv[v]++;
      const corners = [corner, bu, bv].map(transform);
      const [origin,b,c] = corners;
      if (dot(facing,subtract(eye,origin)) <= .00001) continue;
      patches.push({ id, origin, across: subtract(b,origin), down: subtract(c,origin), facing,
        columns: 1, rows: 1, light: dot(forward,facing), color: ((model.paint[piece] >> (3 * id)) & 7) - 1, depth: dot(forward,transform(center)) });
    }
  });
  patches.sort((a,b) => a.depth - b.depth);
  for (const patch of patches) {
    const {light,color} = patch;
    outline(patch);
    ctx.fillStyle = color < 0 ? '#20252c' : faceColors[color]; ctx.fill();
    ctx.fillStyle = `rgba(0,0,0,${.26 * (1-light)})`; ctx.fill();
    ctx.strokeStyle = '#151b23'; ctx.lineWidth = .8; ctx.stroke();
    visible.push(patch);
  }
}

function hit(x, y) {
  if (!layout) return;
  if (model instanceof CompactShape) return pickShape(model,layout,x,y);
  const {eye,ray} = layout, direction = ray(x,y);
  let closest = Infinity, target;
  for (const patch of visible) {
    const {id,origin,across,down,facing,columns,rows,piece} = patch;
    const distance = dot(subtract(origin,eye),facing) / dot(direction,facing);
    if (!Number.isFinite(distance) || distance <= 0 || distance >= closest) continue;
    const offset = subtract(add(eye,scale(direction,distance)),origin);
    const col = dot(offset,across), row = dot(offset,down);
    if (col >= 0 && col < columns && row >= 0 && row < rows) {
      closest = distance;
      target = patch.color < 0 ? undefined : {id,col,row,piece};
    }
  }
  return target;
}

const unpackMove = move => typeof move === 'number'
  ? { axis:(move>>1)&3, layer:move>>>3, direction:move&1?-1:1 } : move;
const invert = token => {
  const move=unpackMove(token);
  return { ...move, direction:-move.direction, reversing:!move.reversing };
};
const reverseScramble = recordedTurns(get('instant'), invert, moves => {
  fastPlayback = usingLargeShape() || moves.length>500;
  solutionPlaybackActive = false;
  if (fastPlayback) window.dispatchEvent(new CustomEvent('playback-rate', {detail:null}));
  tape.start(moves, false, true);
});
let previewMove = null, previewProgress = 0;
const tape = scramblePlayback({
  apply(token) {
    let move=unpackMove(token);
    if (model instanceof CompactShape) move=model.levelMoves(move);
    const deferred = fastPlayback && usingLargeShape();
    if (!model.turn(move, deferred)) return false;
    reverseScramble.record(typeof token==='number' ? token : move);
    colorsDirty = true;
  },
  invert,
  render() {
    // Explicitly instant actions still avoid repeated huge surface uploads.
    if (tape.playing && fastPlayback && model.pieceCount>70_000) return;
    if (!tape.playing || !fastPlayback || performance.now()-lastDraw>125)
      redraw(previewMove,previewProgress);
  },
  preview(move, fraction) {
    previewMove = unpackMove(move);
    previewProgress = reducedMotion.matches || fastPlayback ? 0 : fraction;
  },
  speed: () => fastPlayback ? 1_000_000 : rate,
  framePolicy: frame => solutionPlaybackActive ? solutionFrame(frame) : undefined,
  update({ cursor, total, playing }) {
    progress.hidden = !playing || total <= 1;
    progress.max = Math.max(1, total);
    progress.value = cursor;
    if (!planning) {
      if (playing && solutionPlaybackActive) solveProgress.play(cursor, total);
      else solveProgress.hide();
    }
    updateControls();
    if (playing) get('status').textContent = `Move ${cursor}/${total}`;
    else if (solutionPlaybackActive && total && cursor===total && !model.solved)
      get('status').textContent = 'The verified plan did not restore this state.';
  },
});
function updateControls() {
  const axis = Number(get('axis').value), layer = get('layer');
  layer.max = model instanceof CompactShape ? model.levels(axis).length : model.dimensions[axis];
  layer.value = clamp(layer.valueAsNumber || 1, 1, Number(layer.max));
  const degrees = 90 * model.factor(axis);
  get('turn').textContent = `Turn +${degrees}°`;
  get('reverse').textContent = `Turn −${degrees}°`;
  const busy = tape.playing || planning || importing;
  document.querySelectorAll('.controls button, .controls input, .controls select').forEach(input => {
    if (input.id !== 'speed' && input.type !== 'range') input.disabled = input.id === 'stop' ? !busy : busy;
  });
  reverseScramble.sync(busy);
  const undo=get('reverse-scramble'), undoLabel=imported ? 'Undo since import' : 'Undo scramble';
  if (undo.textContent!==undoLabel) undo.textContent=undoLabel;
  get('solve').disabled = busy || model.solved;
  if (!busy) get('status').textContent = model.solved ? 'Solved' : 'Scrambled';
}

function verifyGraphics(dimensions) {
  if (!shaped && dimensions.reduce((a,b)=>a*b,1)>12000)
    throw new RangeError('This browser needs WebGL 2 to display larger shape-shifting cuboids. Try smaller dimensions or Rectangular mode.');
}

function adoptModel(replacement, share, fromFile = false) {
  const dimensions=replacement.dimensions, wantsShape=replacement instanceof CompactShape;
  model=replacement;
  imported=fromFile;
  shapeCanvas.hidden=!wantsShape || !shaped;
  get('shape-files').hidden=!wantsShape;
  get('mode').value=wantsShape?'shape':'rectangular';
  solutionPlaybackActive=false;
  fastPlayback=false;
  tape.clear();
  reverseScramble.clear();
  fields.forEach((field,i)=>field.value=dimensions[i]);
  get('title').textContent=`${dimensions.join(' × ')} Cuboid`;
  if (share) history.replaceState(null,'',`?size=${dimensions.join('x')}&mode=${get('mode').value}`);
  colorsDirty=true;
  const note=get('solver-note');
  note.hidden=!wantsShape;
  note.textContent=fromFile
    ? 'Imported local state. Solve uses the current pose; Undo starts at the imported position.'
    : wantsShape ? 'Solve uses the current pose, not the move history.' : '';
  zoom=1;
  updateControls();
  redraw();
}

function resize(dimensions, share=true) {
  const wantsShape=get('mode').value==='shape';
  if(wantsShape)verifyGraphics(dimensions);
  adoptModel(wantsShape?new CompactShape(dimensions):new Cuboid(dimensions,true),share);
}

function stop() {
  solveProgress.hide();
  if (importing) {
    fileWorker?.terminate();
    fileWorker=null;
    importing=false;
    updateControls();
    get('status').textContent='Import canceled. Current puzzle kept.';
    return;
  }
  if (planning) {
    solverWorker.terminate();
    solverWorker = null;
    planning = false;
  }
  tape.stop();
  fastPlayback = false;
  updateControls();
  redraw();
}
let solutionPlaybackActive = false;
function play(moves, solution = false, batch = false) {
  if (moves.length && !tape.playing && !planning && !importing) {
    solutionPlaybackActive = solution;
    fastPlayback = batch && !solution;
    if (solution || fastPlayback) window.dispatchEvent(new CustomEvent('playback-rate', {detail:null}));
    tape.start(moves, false, solution || fastPlayback);
  }
}

function solve() {
  if (planning || importing || tape.playing || model.solved) return;
  tape.clear();
  const active=solverWorker ??= new Worker(new URL('./solver-worker.mjs?v=7',import.meta.url),{type:'module'});
  planning=true;
  updateControls();
  get('status').textContent='Finding a solution from the current state…';
  solveProgress.plan();
  active.onmessage=({data})=>{
    if (active!==solverWorker || !planning) return;
    if (data.status==='progress') {
      get('status').textContent=data.message;
      solveProgress.plan(data.fraction,data.message);
      return;
    }
    const moves=data.packedMoves instanceof Uint32Array ? data.packedMoves : data.moves;
    planning=false;
    updateControls();
    if (data.status==='solved' && moves?.length) {
      play(moves,true);
    } else {
      solveProgress.hide();
      get('status').textContent=data.message || 'No state-only solution was returned.';
    }
  };
  active.onerror=()=>{
    if (active!==solverWorker) return;
    stop();
    get('status').textContent='Could not start the cuboid solver.';
  };
  try {
    if (model instanceof CompactShape) {
      const {data,transfer}=shapeWorkerSnapshot(model);
      active.postMessage(data,transfer);
    } else active.postMessage(model);
  } catch (error) {
    stop();
    get('status').textContent=error.message;
  }
}

const fileInput=get('shape-file');
get('state-import').onclick=()=>fileInput.click();
fileInput.onchange=()=>{
  const file=fileInput.files?.[0];
  fileInput.value='';
  if(!file || planning || tape.playing || importing || !(model instanceof CompactShape)) return;
  if(file.size<=0 || file.size>maxShapeFileBytes){
    get('status').textContent='Choose a nonempty JSON file up to 32 MiB. Current puzzle kept.';
    return;
  }
  try {
    const active=fileWorker=new Worker(new URL('./shape-state-io.mjs?v=1&file-worker',import.meta.url),{type:'module'});
    importing=true;
    updateControls();
    get('status').textContent='Validating local cuboid state…';
    const finish=()=>{
      active.terminate();
      fileWorker=null;
      importing=false;
    };
    active.onmessage=({data})=>{
      if(active!==fileWorker)return;
      finish();
      try {
        if(data.status!=='ready')throw new Error(data.message);
        verifyGraphics(data.model.dimensions);
        // Only the app's own Worker can return this validated state.
        const replacement=Object.setPrototypeOf(data.model,CompactShape.prototype);
        adoptModel(replacement,true,true);
      } catch(error) {
        updateControls();
        get('status').textContent=error.message+' Current puzzle kept.';
      }
    };
    active.onerror=()=>{
      if(active!==fileWorker)return;
      finish();
      updateControls();
      get('status').textContent='Could not open the state file. Current puzzle kept.';
    };
    active.postMessage(file);
  } catch(error) {
    fileWorker?.terminate();fileWorker=null;importing=false;
    updateControls();
    get('status').textContent=error.message+' Current puzzle kept.';
  }
};
get('state-export').onclick=()=>{
  if(planning || tape.playing || importing || !(model instanceof CompactShape))return;
  try {
    const blob=new Blob([exportShapeState(model)],{type:'application/json'});
    const url=URL.createObjectURL(blob), link=document.createElement('a');
    link.href=url;
    link.download=`cubelab-cuboid-${model.dimensions.join('x')}.json`;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  } catch(error) {
    get('status').textContent=error.message;
  }
};

const selected = direction => ({ axis: Number(get('axis').value), layer: get('layer').valueAsNumber - 1, direction });
const manual = direction => { if (get('layer').checkValidity()) play([selected(direction)]); };
get('axis').onchange = updateControls;
get('mode').onchange = () => {
  try { resize(model.dimensions); }
  catch (error) {
    get('mode').value = model instanceof CompactShape ? 'shape' : 'rectangular';
    get('status').textContent = error.message;
  }
};
get('turn').onclick = event => manual(event.shiftKey ? -1 : 1);
get('reverse').hidden = true;
get('reverse').onclick = () => manual(-1);
get('reset').onclick = () => resize(model.dimensions, false);
get('stop').onclick = stop;
get('solve').onclick = solve;
get('scramble').onclick = () => play(model.scramble(Math.random, Number(get('scramble').dataset.length) || undefined));
get('instant').onclick = () => {
  if (usingLargeShape()) play(model.scramble(), false, true);
  else { fastPlayback=false; solutionPlaybackActive=false; tape.start(model.scramble(),true); }
};
get('dimensions').onsubmit = event => {
  event.preventDefault();
  try { resize(fields.map(field => field.valueAsNumber)); }
  catch (error) { get('status').textContent = error.message; }
};
get('speed').oninput = event => {
  const speed = event.target.valueAsNumber;
  if (!event.target.validity.valid || !Number.isFinite(speed) || speed <= 0) return;
  rate = speed;
  get('turn-rate').textContent = `${speed} ${speed === 1 ? 'turn' : 'turns'}/sec`;
};

canvas.onpointerdown = event => {
  if (event.button !== 0 && event.button !== 2) return;
  const { offsetX: x, offsetY: y } = event;
  drag = { id: event.pointerId, x, y, yaw, pitch, tile: !tape.playing && !planning && !importing && event.button === 0 ? hit(x, y) : null };
  canvas.setPointerCapture(event.pointerId);
};
canvas.onpointermove = event => {
  if (drag?.id !== event.pointerId || drag.tile) return;
  yaw = drag.yaw - (event.offsetX - drag.x) * .012;
  pitch = clamp(drag.pitch + (event.offsetY - drag.y) * .012, -1.52, 1.52);
  redraw();
};
canvas.onpointerup = event => {
  if (drag?.id !== event.pointerId) return;
  const { x, y, tile } = drag;
  drag = null;
  const shift = [event.offsetX - x, event.offsetY - y];
  if (!tile || tape.playing || planning || importing) return;
  if (Math.hypot(...shift) < 8) {
    const axis = faces[tile.id].axis, dimensions = model.dimensions;
    const layer = model instanceof CompactShape ? model.levels(axis).indexOf(tile.piece.position[axis]) : (faces[tile.id].sign > 0 ? dimensions[axis] - 1 : 0);
    play([{ axis, layer, direction: (event.shiftKey ? -1 : 1) * faces[tile.id].sign }]);
    return;
  }
  const { axis: normal, sign, u, v } = faces[tile.id], dims = model.dimensions;
  if (model instanceof CompactShape) {
    const point = tile.piece.position.map(n => n / 2); point[normal] += sign * .5;
    const choice = [u, v].map(axis => {
      const vector = [0,1,2].map(i => Number(i === axis));
      const delta = add(layout.project(rotate(point, vector, .04)), scale(layout.project(point), -1));
      const similarity = (shift[0]*delta[0] + shift[1]*delta[1]) / Math.max(.001, Math.hypot(...delta));
      return { axis, layer: model.levels(axis).indexOf(tile.piece.position[axis]), direction: Math.sign(similarity) || 1, similarity };
    }).sort((a,b) => Math.abs(b.similarity)-Math.abs(a.similarity))[0];
    get('axis').value = choice.axis; updateControls(); get('layer').value = choice.layer + 1; play([choice]); return;
  }
  const point = [];
  point[normal] = sign * dims[normal] / 2;
  point[u] = tile.col - dims[u] / 2;
  point[v] = tile.row - dims[v] / 2;
  const choice = [[u, tile.col], [v, tile.row]].map(([axis, layer]) => {
    const normal = [0, 1, 2].map(i => Number(i === axis));
    const source = layout.project(point), target = layout.project(rotate(point, normal, .04));
    const delta = add(target, scale(source, -1));
    const similarity = (shift[0] * delta[0] + shift[1] * delta[1]) / Math.max(.001, Math.hypot(...delta));
    return { axis, layer: Math.floor(layer), similarity, direction: Math.sign(similarity) || 1 };
  }).sort((a, b) => Math.abs(b.similarity) - Math.abs(a.similarity))[0];
  get('axis').value = choice.axis;
  get('layer').value = choice.layer + 1;
  play([choice]);
};
canvas.onpointercancel = () => { drag = null; };
canvas.oncontextmenu = event => event.preventDefault();
canvas.onwheel = event => {
  if (event.ctrlKey) return;
  event.preventDefault();
  zoom = clamp(zoom * Math.exp(-event.deltaY * .001), .4, 100);
  redraw();
};
new ResizeObserver(() => redraw()).observe(canvas);
const params = new URLSearchParams(location.search);
const dimensions = params.get('size')?.split('x').map(Number) ?? [3, 3, 5];
const wantsShape = params.get('mode') !== 'rectangular';
get('mode').value = wantsShape ? 'shape' : 'rectangular';
try { resize(dimensions, false); }
catch (error) {
  resize([3, 3, 5], false);
  get('status').textContent = error.message + ' Showing the default 3 × 3 × 5.';
}
