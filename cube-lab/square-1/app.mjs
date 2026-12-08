import { createSolutionProgress } from '../solution-progress.mjs';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { recordedTurns, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { Square1, readRing, sideColors, step, validOrder } from './puzzle.mjs?v=6';
import { depthRenderer } from './depth-renderer.mjs?v=2';
import { maxSolvedOrder } from './square-solver.mjs?v=4';

const solveProgress = createSolutionProgress();
const find = id => document.getElementById(id);
const canvas = find('puzzle');
const controls = document.querySelector('.controls');
const drawDepth = depthRenderer(canvas);
const ctx = drawDepth ? null : canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const requestedOrder = Number(params.get('order'));
const variant = validOrder(requestedOrder) ? requestedOrder : params.has('square3') ? 3 : params.has('square2') ? 2 : 1;
const split = variant === 2;
const moveHistory = [];
const initialLayers = Number(new URLSearchParams(location.hash.slice(1)).get('layers'));
const validLayers = n => Number.isSafeInteger(n) && n >= 2;
let model = new Square1(split, validLayers(initialLayers) && validOrder(variant, initialLayers) ? initialLayers : 3, variant);
if (variant !== 1) {
  for (const element of [document.querySelector('title'), document.querySelector('h1')]) {
    element.textContent = element.textContent.replace('Square-1', `Square-${variant}`);
  }
  for (const element of [canvas, controls]) {
    element.setAttribute('aria-label', element.getAttribute('aria-label').replace('Square-1', `Square-${variant}`));
  }
  find('square1-link').removeAttribute('aria-current');
  (find(`square${variant}-link`) ?? find('squaren-link')).setAttribute('aria-current', 'page');
}
const pointers = new Map();
const getTop = find('top'), getBottom = find('bottom'), speed = find('speed');
const order = find('order');
order.value = variant;
const generatedOrder = variant > 4;
find('order-note').textContent = !generatedOrder ? '' : variant > maxSolvedOrder
  ? 'Generated geometry. One-slice scrambles from solved have a direct solution; deeper positions use a bounded solver.'
  : 'Generated geometry. One-slice scrambles from solved have a direct solution; deeper positions can need scramble history.';
const lightCount = find('light-scramble-count');
if (generatedOrder) lightCount.value = '1';
const layers = find('layers'), selectedLayer = find('layer'), amount = find('amount');
const progress = find('progress');
const animationLimit = 100_000;
const countFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const plus = (a, b) => a.map((value, i) => value + b[i]);
const times = (a, value) => a.map(x => x * value);
const minus = (a, b) => a.map((value, i) => value - b[i]);
const mean = points => times(points.reduce(plus), 1 / points.length);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const polar = (angle, radius) => [Math.cos(angle) * radius, Math.sin(angle) * radius];
const edgeStart = -Math.PI / 2;
const black = '#101720';
const gap = 0.025;
const fixedCorners = Array.from({ length: 4 }, (_, i) => polar(edgeStart + step + i * Math.PI / 2, Math.SQRT2));
let yaw = 0.62, pitch = 0.49, zoom = 1, projected = [], gesture;
let rate = speed.valueAsNumber, applied = 0, planning = false, worker;
const busy = () => planning || tape.playing;

function syncLayerControls() {
  const useStack = model.ringCount > 2;
  layers.value = model.layers;
  const hint = document.querySelector('.hint');
  if (hint) hint.textContent = model.hasMiddle ?
    'Drag a layer to turn · Drag the right middle band to slice · Drag the backdrop to orbit' :
    'Drag a layer to turn · Press / to slice · Drag the backdrop to orbit';
  const sliceGesture = model.hasMiddle ? ' Drag the right middle band to slice when it lines up.' : '';
  canvas.setAttribute('aria-label', `Square-${variant}. Drag a layer to turn or drag the backdrop to orbit.${sliceGesture} Press U or D to turn a layer, or slash to flip the right half. Use Shift to reverse a keyboard turn.`);
  for (const field of ['top-field', 'bottom-field']) find(field).hidden = useStack;
  for (const field of ['layer-field', 'amount-field']) find(field).hidden = !useStack;
  for (const input of [getTop, getBottom, amount]) {
    input.min = 1 - model.slots / 2;
    input.max = model.slots / 2;
    input.value = input === amount ? 1 : 0;
  }
  selectedLayer.replaceChildren();
  if (!useStack) return;
  const choices = document.createDocumentFragment();
  for (let i = 0; i < model.ringCount; i++) {
    const number = 1 + i + Number(model.hasMiddle && i >= model.ringCount / 2);
    choices.append(new Option(String(number), String(i)));
  }
  selectedLayer.append(choices);
}

function radiusAt(slot, increment) {
  const quarter = Math.PI / 2;
  const phase = ((slot * increment - step) % quarter + quarter) % quarter;
  return 1 / Math.cos(phase - Math.PI / 4);
}

function rotateLayer([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [c * x - s * z, y, s * x + c * z];
}

function rotateSlice([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [x, c * y - s * z, s * y + c * z];
}

function clipHalf(points, sign) {
  const result = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length];
    if (p[0] * sign > 0) result.push(p);
    if (p[0] * q[0] < 0) result.push([0, (p[1] * q[0] - q[1] * p[0]) / (q[0] - p[0])]);
  }
  return result;
}

const middle = [-1, 1].map(sign => {
  const polygon = clipHalf(fixedCorners, sign);
  const walls = polygon.map((p, index) => {
    const q = polygon[(index + 1) % polygon.length];
    if (p[0] === 0 && q[0] === 0) return null;
    const centerAngle = Math.atan2(p[1] + q[1], p[0] + q[0]);
    const side = (Math.round((centerAngle - (edgeStart + step * 2.5)) / (Math.PI / 2)) + 4) % 4;
    return sideColors[side];
  });
  return { polygon, walls, rightHalf: sign > 0 };
});

function meshes(move, fraction) {
  const faces = [];
  const prism = (polygon, bottom, top, caps, walls, turn, layer, hideSeam = false) => {
    const a = polygon.map(([x, z]) => turn([x, bottom, z])), b = polygon.map(([x, z]) => turn([x, top, z]));
    if (layer == null) {
      for (const [points, color] of [[a, caps[0]], [b.slice().reverse(), caps[1]]]) {
        const center = mean(points);
        for (let i = 0; i < points.length; i++) faces.push({ points: [center, points[i], points[(i + 1) % points.length]], color, layer, cap: true });
      }
    } else faces.push({ points: a, color: caps[0], layer }, { points: b.slice().reverse(), color: caps[1], layer });
    for (let i = 0; i < polygon.length; i++) {
      if (hideSeam && walls[i] == null) continue;
      const j = (i + 1) % polygon.length;
      faces.push({ points: [a[i], b[i], b[j], a[j]], color: walls[i], layer });
    }
  };
  const increment = 2 * Math.PI / model.slots;
  const equator = model.hasMiddle ? (model.layers === 3 ? 0.27 : 1 / model.layers) : 0;
  const height = 2 * (1 - equator) / model.ringCount;
  const half = model.slots / 2;
  for (const [layer, ring] of model.rings.entries()) {
    const upper = layer < model.ringCount / 2;
    const edge = upper ? 1 - layer * height : -1 + (model.ringCount - 1 - layer) * height;
    const low = upper ? edge - height : edge, high = upper ? edge : edge + height;
    const turnSteps = move?.turns?.[layer] ?? (layer === 0 ? move?.top : layer === model.ringCount - 1 ? -move?.bottom : 0);
    for (const { id, start, width } of readRing(ring)) {
      const piece = model.pieces[id], angle = edgeStart + start * increment;
      const flipped = piece.layer !== layer;
      const outline = [[0, 0], polar(angle, radiusAt(piece.start + (flipped ? width : 0), increment))];
      // Only unsplit corners have an extra vertex where their two side colors meet.
      if (piece.sides.length === 2) {
        const quarter = model.slots / 4, corner = quarter / 3;
        const localStart = piece.start % quarter;
        const cornerOffset = flipped ? width - (corner - localStart) : corner - localStart;
        outline.push(polar(angle + cornerOffset * increment, Math.SQRT2));
      }
      outline.push(polar(angle + width * increment, radiusAt(piece.start + (flipped ? 0 : width), increment)));
      const sides = flipped ? piece.sides.slice().reverse() : piece.sides;
      const turn = point => {
        if (move?.slash && start < half) return rotateSlice(point, Math.PI * fraction);
        if (!move?.slash && turnSteps) return rotateLayer(point, turnSteps * increment * fraction);
        return point;
      };
      prism(outline, low, high, layer === 0 ? [null, piece.color] : layer === model.ringCount - 1 ? [piece.color, null] : [null, null],
        [null, ...sides, null], turn, layer);
    }
  }
  if (model.hasMiddle) for (const { polygon, walls, rightHalf } of middle) {
    const turn = point => rightHalf ? rotateSlice(point, (Number(model.flipped) + (move?.slash ? fraction : 0)) * Math.PI) : point;
    const seam = Math.min(gap, equator / 8);
    prism(polygon, -equator + seam, equator - seam, [null, null], walls, turn, null, !move?.slash);
  }
  return faces;
}

function camera() {
  const width = canvas.clientWidth, height = canvas.clientHeight, mobile = width <= 740;
  const forward = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = cross(forward, right);
  const base = canvas.getBoundingClientRect().top;
  const roomTop = mobile ? Math.max(100, ...Array.from(
    document.querySelectorAll('.puzzle-switcher, .cube-display-bar, .lab-setup'),
    element => element.getBoundingClientRect().bottom - base + 8)) : 0;
  const room = mobile ? Math.max(42, controls.getBoundingClientRect().top - base - roomTop) : height;
  const lens = Math.min(width * (mobile ? 0.9 : 0.55), room * (mobile ? 1.1 : 0.75)) * zoom * 1.36;
  const center = [width * (mobile ? 0.5 : 0.42), mobile ? roomTop + room / 2 : height / 2];
  return {
    width, height, forward, eye: times(forward, 5),
    project(point) {
      const scale = lens / (5 - dot(point, forward));
      return [center[0] + dot(point, right) * scale, center[1] - dot(point, up) * scale];
    },
  };
}

function path(points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.closePath();
}

function draw(move, fraction = 0) {
  const { width, height, project, eye, forward } = camera();
  const density = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
  }
  ctx?.setTransform(density, 0, 0, density, 0, 0);
  ctx?.clearRect(0, 0, width, height);
  projected = [];
  const vertices = [];
  const closed = !move && model.solved;
  const triangles = (points, color, uv = points.map(() => [-1, -1])) => {
    const clip = points.map((point, i) => {
      const [x, y] = project(point);
      const w = 5 - dot(point, forward);
      return [(2 * x / width - 1) * w, (1 - 2 * y / height) * w, w - 2, w, ...color, ...uv[i]];
    });
    for (let i = 1; i < clip.length - 1; i++) vertices.push(...clip[0], ...clip[i], ...clip[i + 1]);
  };
  for (const { points, color, layer, cap } of meshes(move, fraction)) {
    if (closed && !color) continue;
    const [a, b, c] = points;
    const normal = cross(minus(b, a), minus(c, a));
    if (dot(normal, minus(eye, a)) <= 0) continue;
    const center = mean(points), length = Math.hypot(...normal);
    const inset = color ? points.map(point => plus(times(point, 0.92), times(center, 0.08))) : null;
    const plasticLight = Math.max(0, dot(normal, [-0.2, 0.8, 0.56]) / length);
    const shade = 0.07 + 0.25 * (1 - plasticLight);
    projected.push({
      depth: dot(center, forward), polygon: points.map(project), center, layer, color, cap,
      slice: layer == null && center[0] > .02,
      sticker: inset?.map(project), shade, plasticLight,
    });
    if (drawDepth) {
      const light = 32 + 30 * plasticLight;
      if (inset) {
        const edge = minus(b, a), axis = times(edge, 1 / Math.hypot(...edge));
        const across = cross(times(normal, 1 / length), axis);
        const planar = points.map(point => [dot(minus(point, a), axis), dot(minus(point, a), across)]);
        const low = [0, 1].map(i => Math.min(...planar.map(p => p[i])));
        const size = [0, 1].map(i => Math.max(...planar.map(p => p[i])) - low[i]);
        const uv = drawDepth.mask(planar.map(p => p.map((n, i) => size[i] ? (n - low[i]) / size[i] : 0)));
        const tint = [8, 12, 22];
        const rgb = color.slice(1).match(/../g).map((value, i) => (parseInt(value, 16) * (1 - shade) + tint[i] * shade) / 255);
        if (uv) triangles(points, rgb, uv);
        else {
          triangles(points, [16, 23, 32].map(c => c / 255));
          const offset = times(normal, 0.002 / length);
          triangles(inset.map(point => plus(point, offset)), rgb);
        }
      } else triangles(points, [light, light + 3, light + 8].map(c => c / 255));
    }
  }
  projected.sort((a, b) => a.depth - b.depth);
  if (drawDepth) {
    drawDepth(vertices);
    return;
  }
  for (const face of projected) {
    path(face.polygon);
    const light = Math.round(32 + 30 * face.plasticLight);
    ctx.fillStyle = face.sticker ? black : `rgb(${light}, ${light + 3}, ${light + 8})`;
    ctx.strokeStyle = black;
    ctx.lineWidth = 0.7;
    ctx.fill();
    if (!face.cap) ctx.stroke();
    if (!face.sticker) continue;
    path(face.sticker);
    ctx.fillStyle = face.color;
    ctx.fill();
    ctx.fillStyle = `rgba(8, 12, 22, ${face.shade})`;
    ctx.fill();
  }
}

function invert(move) {
  return {
    ...move,
    ...(move.turns ? { turns: move.turns.map(turn => -turn) }
      : move.slash ? {} : { top: -move.top, bottom: -move.bottom }),
    reversing: !move.reversing,
  };
}
const solutionList = solutionPlayback(move =>
  move.slash ? '/' : move.turns ? `(${move.turns.join(', ')})` : `(${move.top}, ${move.bottom})`);
let solutionMoves = null;
const reverseScramble = recordedTurns(find('instant'), invert, sequence => play(sequence, 'Reversing scramble', true));
let previewMove = null, previewProgress = 0, playbackMessage;
const tape = scramblePlayback({
  apply,
  invert,
  render: () => draw(previewMove, previewProgress),
  preview(move, fraction) {
    previewMove = move;
    previewProgress = rate > animationLimit ? 0 : fraction;
  },
  speed: () => rate,
  update({ cursor, total, playing }) {
    progress.hidden = !playing || total <= 1;
    progress.max = Math.max(1, total);
    progress.value = cursor;
    update(playing ? playbackMessage : undefined);
    if (solutionMoves) solutionList.show(solutionMoves, cursor, { ended: cursor === total });
    if (!planning) {
      if (solutionMoves && playing) solveProgress.play(cursor, total);
      else solveProgress.hide();
    }
    if (playing) find('moves').textContent = `Move ${cursor}/${total}`;
  },
});
function update(message) {
  reverseScramble.sync(busy());
  find('state').textContent = message ?? (model.solved ? 'Solved' : 'Scrambled');
  find('moves').textContent = `${applied.toLocaleString()} ${applied === 1 ? 'move' : 'moves'}`;
  find('slice-status').textContent = model.canSlash ? 'Slice ready' : 'Turn the layers to line up the slice';
  for (const id of ['turn', 'instant', 'animate', 'layers', 'order']) find(id).disabled = busy();
  getTop.disabled = getBottom.disabled = busy() || model.ringCount > 2;
  selectedLayer.disabled = amount.disabled = busy() || model.ringCount === 2;
  find('slash').disabled = busy() || !model.canSlash;
  find('light-scramble').disabled = busy();
  find('solve').disabled = busy() || model.solved;
  find('stop').disabled = !busy();
}

function apply(move) {
  const changed = move.slash ? model.slash() : move.turns ? model.turnLayers(move.turns) : model.turn(move.top, move.bottom);
  if (changed && (move.slash || move.turns?.some(Boolean) || move.top || move.bottom)) {
    applied++;
    reverseScramble.record(move);
    if (variant >= 5 && variant <= maxSolvedOrder) moveHistory.push(move);
    if (model.solved) moveHistory.length = 0;
  }
}

function stop(message) {
  solveProgress.hide();
  tape.stop();
  if (planning) {
    worker.terminate();
    worker = undefined;
    planning = false;
  }
  progress.hidden = true;
  update(message);
  draw();
}

function play(moves, message, forward = false, solution = false) {
  if (busy() || !moves.length) return;
  tape.clear();
  solutionMoves = solution ? moves : null;
  solutionList.clear();
  playbackMessage = message;
  progress.setAttribute('aria-label', 'Turn progress');
  tape.start(moves, false, forward);
}

function solve() {
  if (busy() || model.solved) return;
  tape.clear();
  const active = worker ??= new Worker(new URL('./worker.mjs?v=9', import.meta.url), { type: 'module' });
  planning = true;
  progress.removeAttribute('value');
  progress.hidden = false;
  progress.setAttribute('aria-label', 'Planning progress');
  update('Planning solution…');
  solveProgress.plan();
  active.onmessage = ({ data }) => {
    if (worker !== active || !planning) return;
    if (data.status) {
      solveProgress.plan(data.fraction, data.status);
      find('state').textContent = `Planning · ${data.status}`;
      return;
    }
    if (data.error) return stop(data.error);
    planning = false;
    const moves = data.stages.flatMap(({ name, moves }) => moves.map(move => ({ ...move, stage: name })));
    if (moves.length) play(moves, moves[0].stage, false, true);
    else stop();
  };
  active.onerror = () => { if (worker === active) stop('Could not load the solver'); };
  active.postMessage({ rings: model.rings, flipped: model.flipped, layers: model.layers, variant, history: moveHistory });
}

function turn(top, bottom) {
  if (top || bottom) play([{ top, bottom }], `Turning (${top}, ${bottom})`);
}

function turnLayer(layer, steps) {
  if (!steps) return;
  const turns = Array(model.ringCount).fill(0);
  turns[layer] = steps;
  play([{ turns }], 'Turning layer');
}

function slash() {
  if (!busy() && model.canSlash) play([{ slash: true }], 'Turning the right half');
}

function scramble(animated, length) {
  if (busy()) return;
  const moves = model.planScramble(length ?? (Number(find('animate').dataset.length) || (variant > 3 ? 300 : 12)));
  if (animated) play(moves, 'Scrambling');
  else { solutionMoves = null; solutionList.clear(); tape.start(moves, true); }
}

find('turn-form').onsubmit = event => {
  event.preventDefault();
  if (model.ringCount === 2) turn(getTop.valueAsNumber, getBottom.valueAsNumber);
  else turnLayer(Number(selectedLayer.value), amount.valueAsNumber);
};
order.onchange = () => {
  const next = order.valueAsNumber;
  if (!validOrder(next, model.layers)) { order.value = variant; find('order-note').textContent = 'That order and layer count exceed the geometry limit.'; return; }
  const query = next === 1 ? '' : next <= 3 ? `?square${next}` : `?order=${next}`;
  location.href = `${location.pathname}${query}${location.hash}`;
};
layers.onchange = () => {
  const next = layers.valueAsNumber;
  if (!validLayers(next) || !validOrder(variant, next)) {
    layers.value = model.layers;
    return;
  }
  model = new Square1(split, next, variant);
  moveHistory.length = 0;
  tape.clear();
  reverseScramble.clear();
  applied = 0;
  syncLayerControls();
  history.replaceState(null, '', next === 3 ? location.pathname + location.search : `#layers=${next}`);
  update();
  draw();
};
find('slash').onclick = slash;
find('stop').onclick = () => stop('Stopped');
find('instant').onclick = () => scramble(false);
find('animate').onclick = () => scramble(true);
find('light-scramble').onclick = () => {
  if (lightCount.reportValidity()) scramble(true, lightCount.valueAsNumber);
};
find('solve').onclick = solve;
find('reset').onclick = () => { tape.clear(); model.reset(); reverseScramble.clear(); moveHistory.length = 0; applied = 0; stop(); };
find('view').onclick = () => { yaw = 0.62; pitch = 0.49; zoom = 1; if (!tape.playing) draw(); };
speed.oninput = () => {
  const next = speed.valueAsNumber;
  if (speed.validity.valid && next > 0 && Number.isFinite(next)) {
    if (next > animationLimit && rate <= animationLimit && tape.playing) draw();
    rate = next;
    const formatted = next < 0.01 || next >= 1e7 ? next.toExponential(2) : countFormat.format(next);
    find('speed-rate').textContent = `${formatted} ${next === 1 ? 'turn' : 'turns'}/sec`;
  } else find('speed-rate').textContent = 'Enter a positive speed';
};

function position(event) {
  const { left, top } = canvas.getBoundingClientRect();
  return [event.clientX - left, event.clientY - top];
}

function pick([x, y]) {
  for (let i = projected.length - 1; i >= 0; i--) {
    const { polygon } = projected[i];
    let inside = false;
    for (const [j, [a, b]] of polygon.entries()) {
      const [c, d] = polygon[(j + 1) % polygon.length];
      if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) inside = !inside;
    }
    if (inside) return projected[i];
  }
  return null;
}

canvas.addEventListener('contextmenu', event => event.preventDefault());
canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 && event.button !== 2) return;
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(event.pointerId);
  const point = position(event);
  pointers.set(event.pointerId, point);
  gesture = pointers.size === 1
    ? { id: event.pointerId, start: point, part: !busy() && event.button === 0 ? pick(point) : null } : null;
});
canvas.addEventListener('pointermove', event => {
  const prior = pointers.get(event.pointerId);
  if (!prior) return;
  const next = position(event), other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
  pointers.set(event.pointerId, next);
  if (other) {
    zoom = clamp(zoom * Math.hypot(...minus(next, other)) / Math.max(1, Math.hypot(...minus(prior, other))), 0.45, 16);
  } else if (gesture?.part?.layer == null && !gesture?.part?.slice) {
    yaw -= (next[0] - prior[0]) * 0.008;
    pitch = clamp(pitch + (next[1] - prior[1]) * 0.008, -1.56, 1.56);
  }
  if (!tape.playing) draw();
});

function release(event) {
  pointers.delete(event.pointerId);
  if (gesture?.id !== event.pointerId) return;
  const { start, part } = gesture;
  gesture = null;
  if (event.type !== 'pointerup' || !part || busy()) return;
  const drag = minus(position(event), start), distance = Math.hypot(...drag);
  if (part.slice) {
    if (distance >= 9) {
      if (model.canSlash) slash();
      else update('Slice blocked. Line up all layers first.');
    }
    return;
  }
  if (part.layer == null) return;
  if (distance < 9) { turnLayer(part.layer, event.shiftKey ? -1 : 1); return; }
  const { project } = camera();
  const tangent = minus(project(rotateLayer(part.center, 0.02)), project(rotateLayer(part.center, -0.02)));
  const aligned = dot(drag, tangent);
  const dragUnits = distance / 50;
  const steps = generatedOrder ? Math.round(clamp(dragUnits, 1, 5) * model.slots / 12) : clamp(Math.round(dragUnits), 1, 5);
  const amount = steps * (aligned < 0 ? -1 : 1);
  turnLayer(part.layer, amount);
}
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, release);
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  zoom = clamp(zoom * Math.exp(-event.deltaY * 0.0017), 0.45, 16);
  if (!tape.playing) draw();
}, { passive: false });
canvas.addEventListener('keydown', event => {
  const amount = event.shiftKey ? -1 : 1;
  switch (event.key.toLowerCase()) {
    case 'u': turnLayer(0, amount); break;
    case 'd': turnLayer(model.ringCount - 1, -amount); break;
    case '/': slash(); break;
    case 'arrowleft': yaw += 0.14; break;
    case 'arrowright': yaw -= 0.14; break;
    case 'arrowup': pitch = clamp(pitch + 0.14, -1.56, 1.56); break;
    case 'arrowdown': pitch = clamp(pitch - 0.14, -1.56, 1.56); break;
    default: return;
  }
  event.preventDefault();
  if (!tape.playing) draw();
});

const observer = new ResizeObserver(() => { if (!tape.playing) draw(); });
observer.observe(canvas);
observer.observe(controls);
syncLayerControls();
update();
draw();
