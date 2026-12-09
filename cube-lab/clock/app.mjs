import { createSolutionProgress } from '../solution-progress.mjs';
import { currentPlaybackRate } from '../playback-controls.mjs';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import {
  dialHours, isSolved, scramble, turn, genericTurn, genericDialHours, gearVector, genericVector,
  largeClockPins, turnRectangles,
} from './puzzle.mjs?v=4';
import { createDialView, createProjectionMarkers, dialViewPoint, paintDialView } from './dial-view.mjs?v=direct-drag-1';

const solveProgress = createSolutionProgress();
const get = id => document.getElementById(id);
const progress = document.querySelector('progress');
let size = 3, state = new Int32Array(14);
const names = ['upper left', 'upper right', 'lower left', 'lower right'];
const boards = [];
let pins = 0, selection = 0, rate = 24, playback;
const speedFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const viewport = get('clock-viewport'), scene = get('clock-scene'), object = get('clock-object');
let yaw = -22, pitch = 12, drag, ignoreClick = false;
let zoom = 1, panX = 0, panY = 0;
let layout;
let dialFrame, solverWorker;

function paintLargeFaces() {
  if (size <= 20) return;
  const bounds = viewport.getBoundingClientRect();
  const textureScale = scene.clientWidth * zoom * devicePixelRatio * 1.5;
  boards.forEach(({ dialView }, side) => {
    paintDialView(dialView, bounds, textureScale, layout, size, side, state, pins);
  });
}

function scheduleDialPaint() {
  if (size <= 20 || dialFrame) return;
  dialFrame = requestAnimationFrame(() => {
    dialFrame = 0;
    paintLargeFaces();
    if (object.getAnimations().some(animation => animation.playState === 'running')) scheduleDialPaint();
  });
}

new ResizeObserver(scheduleDialPaint).observe(viewport);

function buildCase() {
  // Flatten the perimeter gradually as the grid grows toward the corners.
  const radius = size <= 3 ? 50 : Math.max(10, 135 / size);
  const far = 100 - radius;
  const inset = Math.max(5, 69 / size);
  const spacing = (100 - 2 * inset) / (size - 1);
  const wheelInset = radius * (1 - Math.SQRT1_2);
  const wheelWidth = size <= 3 ? 16 : 12;
  layout = { inset, spacing, wheelInset, wheelWidth };
  object.style.setProperty('--case-radius', `${radius}%`);
  object.querySelectorAll('.clock-wall, .clock-gear').forEach(part => part.remove());
  const centers = [[far, radius], [far, far], [radius, far], [radius, radius]];
  const outline = centers.flatMap(([x, y], corner) => Array.from({ length: 13 }, (_, step) => {
    const angle = (corner - 1 + step / 12) * Math.PI / 2;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  }));
  const walls = outline.flatMap(([x, y], index) => {
    const [nextX, nextY] = outline[(index + 1) % outline.length];
    const dx = nextX - x, dy = nextY - y;
    if (Math.hypot(dx, dy) < .01) return [];
    const wall = document.createElement('div');
    wall.className = 'clock-wall';
    wall.setAttribute('aria-hidden', 'true');
    wall.style.left = `${x + dx / 2}%`;
    wall.style.top = `${y + dy / 2}%`;
    wall.style.width = `calc(${Math.hypot(dx, dy)}% + 1px)`;
    wall.style.setProperty('--edge-angle', `${Math.atan2(dy, dx)}rad`);
    return wall;
  });
  const gears = names.map((_, corner) => {
    const gear = document.createElement('div');
    gear.className = 'clock-gear';
    gear.setAttribute('aria-hidden', 'true');
    gear.style.width = `${wheelWidth}%`;
    positionWheel(gear, corner);
    for (let tooth = 0; tooth < 24; tooth++) {
      const grip = document.createElement('span');
      const angle = tooth * Math.PI / 12;
      grip.style.left = `${50 + 50 * Math.sin(angle)}%`;
      grip.style.top = `${50 - 50 * Math.cos(angle)}%`;
      grip.style.setProperty('--angle', `${angle}rad`);
      gear.append(grip);
    }
    return gear;
  });
  object.prepend(...walls, ...gears);
}

function positionWheel(element, corner) {
  const { wheelInset } = layout;
  element.style.left = `${corner & 1 ? 100 - wheelInset : wheelInset}%`;
  element.style.top = `${corner & 2 ? 100 - wheelInset : wheelInset}%`;
}

function zoomBy(factor, x, y) {
  const next = Math.max(1, Math.min(Math.max(8, size), zoom * factor));
  const bounds = scene.getBoundingClientRect();
  const ratio = next / zoom;
  const centerX = bounds.left + bounds.width / 2 - panX;
  const centerY = bounds.top + bounds.height / 2 - panY;
  panX = next === 1 ? 0 : panX * ratio + (x === undefined ? 0 : (x - centerX) * (1 - ratio));
  panY = next === 1 ? 0 : panY * ratio + (y === undefined ? 0 : (y - centerY) * (1 - ratio));
  zoom = next;
  scene.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
  get('zoom-out').disabled = zoom === 1;
  get('zoom-in').disabled = zoom === Math.max(8, size);
  scheduleDialPaint();
}

viewport.addEventListener('wheel', event => {
  if (event.ctrlKey || event.target.closest('.view-controls')) return;
  event.preventDefault();
  const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1);
  zoomBy(Math.exp(-Math.max(-120, Math.min(120, delta)) * .0035), event.clientX, event.clientY);
}, { passive: false });
get('zoom-out').onclick = () => zoomBy(1 / 1.5);
get('zoom-in').onclick = () => zoomBy(1.5);

function orient(nextYaw, nextPitch, animate = false) {
  yaw = nextYaw;
  pitch = nextPitch;
  object.classList.toggle('flipping', animate);
  object.style.setProperty('--yaw', `${yaw}deg`);
  object.style.setProperty('--pitch', `${pitch}deg`);
  const back = Math.cos(yaw * Math.PI / 180) < 0;
  get('front').inert = back;
  get('back').inert = !back;
  scheduleDialPaint();
}

function showSide(back) {
  const target = back ? 158 : -22;
  orient(target + 360 * Math.round((yaw - target) / 360), 12, true);
}

function wheelIndex(side, corner) {
  const width=size-1, physical=side?corner^1:corner;
  return (physical>>1)*width*(width-1)+(physical&1)*(width-1);
}

function dialGesture(event) {
  if (event.button !== 0 || playback || tape.playing || solverWorker || event.target.closest('.pin')) return null;
  const body=event.target.closest('.clock-body');
  if (!body || body.inert) return null;
  const side=Number(body.id==='back'), projection=boards[side]?.projection;
  const start=dialViewPoint(projection,event.clientX,event.clientY);
  if (!start) return null;
  const wheel=event.target.closest('.wheel');
  if (wheel) {
    const corner=Number(wheel.dataset.corner);
    const inset=layout.wheelInset/100;
    const center=[corner&1?1-inset:inset,corner&2?1-inset:inset];
    return {side,corner,projection,start,center,sign:1,radius:layout.wheelWidth/200};
  }
  const col=Math.round((start[0]*100-layout.inset)/layout.spacing);
  const row=Math.round((start[1]*100-layout.inset)/layout.spacing);
  if (col<0 || col>=size || row<0 || row>=size) return null;
  const center=[(layout.inset+layout.spacing*col)/100,(layout.inset+layout.spacing*row)/100];
  const radius=.004*layout.spacing;
  if (Math.hypot(start[0]-center[0],start[1]-center[1])>radius) return null;
  const candidates=[0,1,2,3].sort((a,b)=>{
    const distance=k=>Math.hypot(col-(k&1)*(size-1),row-(k>>1)*(size-1));
    return distance(a)-distance(b);
  });
  for (const corner of candidates) {
    const wheel=wheelIndex(side,corner);
    const vector=size===3?gearVector(pins,wheel):genericVector(size,pins,wheel);
    const sign=(side?-1:1)*(size===3?dialHours(vector,side,row*size+col):genericDialHours(vector,size,side,row*size+col));
    if(sign)return {side,corner,projection,start,center,sign,radius};
  }
  return {locked:true};
}

function advanceDial(drag, event) {
  const {projection,center,radius}=drag.target;
  const point=dialViewPoint(projection,event.clientX,event.clientY);
  if (!point) return;
  drag.end=point;
  const relative=[point[0]-center[0],point[1]-center[1]];
  if (Math.hypot(...relative)<radius*.15) return;
  const angle=Math.atan2(relative[1],relative[0]);
  if (drag.angle!==undefined) drag.delta+=Math.atan2(Math.sin(angle-drag.angle),Math.cos(angle-drag.angle));
  drag.angle=angle;
}

viewport.addEventListener('pointerdown', event => {
  if (!event.isPrimary || ![0, 2].includes(event.button)) return;
  ignoreClick=false;
  if(event.target.closest('.view-controls'))return;
  const target=dialGesture(event);
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,yaw,pitch,started:false,target,delta:0};
  if(target&&!target.locked)advanceDial(drag,event);
});
window.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
  if(!drag.started){
    if(Math.hypot(dx,dy)<5)return;
    drag.started=true;ignoreClick=true;
    viewport.setPointerCapture(drag.id);
    viewport.classList.add('dragging');
  }
  if(drag.target){
    if(!drag.target.locked)advanceDial(drag,event);
  } else orient(drag.yaw+dx*.55,Math.max(-65,Math.min(65,drag.pitch-dy*.45)));
});
function finishDrag(event) {
  if(event.type!=='blur'&&drag?.id!==event.pointerId)return;
  const current=drag;
  drag=null;
  viewport.classList.remove('dragging');
  if(event.type!=='pointerup'||!current?.started||!current.target||playback||tape.playing||solverWorker)return;
  const target=current.target;
  if(target.locked){draw('This dial is locked by the pins. Toggle a pin or drag a wheel.');return;}
  advanceDial(current,event);
  let amount=Math.round(current.delta/(Math.PI/6));
  if(current.end){
    const dx=current.end[0]-target.start[0],dy=current.end[1]-target.start[1];
    // A drag starting near the dial center has no reliable angular reference.
    // Treat it as a one-tick scrub; don't let tiny perspective errors set a
    // spurious half-turn if the trajectory crosses the center.
    if(Math.hypot(target.start[0]-target.center[0],target.start[1]-target.center[1])<target.radius*.3)
      amount=Math.sign(Math.abs(dx)>=Math.abs(dy)?dx:-dy);
    else if(!amount&&Math.abs(current.delta)>.1)amount=Math.sign(current.delta);
  }
  amount%=12;
  if(!amount)return;
  selection=4*target.side+target.corner;
  manual(amount*target.sign);
}
window.addEventListener('pointerup', finishDrag);
window.addEventListener('pointercancel', finishDrag);
window.addEventListener('blur', finishDrag);
viewport.addEventListener('lostpointercapture', event => {
  if (event.target === viewport) finishDrag(event);
});
viewport.addEventListener('contextmenu', event => {
  if (!event.target.closest('.view-controls')) event.preventDefault();
});
viewport.addEventListener('click', event => {
  if (!ignoreClick || !event.detail) return;
  ignoreClick=false;
  event.preventDefault();
  event.stopPropagation();
}, true);
get('flip').onclick = () => showSide(get('back').inert);

function buildBoards() {
buildCase();
boards.length = 0;
const count = (size - 1) ** 2;
const { inset, spacing, wheelWidth } = layout;
get('wheel').replaceChildren();
for (const [side, id] of ['front', 'back'].entries()) {
  const group = document.createElement('optgroup'); group.label = side ? 'Back' : 'Front'; get('wheel').append(group);
  for (let corner = 0; corner < 4; corner++) {
    const option = document.createElement('option');
    option.value = side * 4 + corner;
    option.textContent = (side ? 'Back ' : 'Front ') + names[corner];
    group.append(option);
  }
  const body = get(id); body.replaceChildren();
  body.onclick = null;
  const wheels = names.map((name, corner) => {
    const wheel = document.createElement('button');
    wheel.type = 'button';
    wheel.className = 'wheel';
    wheel.dataset.corner=corner;
    positionWheel(wheel, corner);
    wheel.style.width = `${wheelWidth}%`;
    wheel.setAttribute('aria-label', `${id} ${name} wheel, turn clockwise`);
    wheel.title = 'Drag to rotate. Click to turn one hour, or Shift-click to reverse.';
    wheel.onclick = event => {
      selection = side * 4 + corner;
      manual(event.shiftKey ? -1 : 1);
    };
    return wheel;
  });
  if (size > 20) {
    const dialView = createDialView(body);
    body.onclick = event => {
      if (playback || event.target !== body) return;
      const point = dialViewPoint(dialView, event.clientX, event.clientY);
      if (!point) return;
      const [x, y] = point;
      const col = Math.round((100 * x - inset) / spacing - .5);
      const row = Math.round((100 * y - inset) / spacing - .5);
      if (row < 0 || col < 0 || row >= size - 1 || col >= size - 1) return;
      const corner = row * (size - 1) + col, index = side ? mirrorPin(corner) : corner;
      pins[index] = !pins[index];
      draw();
    };
    body.append(...wheels);
    boards.push({ dialView, projection:dialView, hands: [], pinButtons: [], wheels });
    continue;
  }
  const hands = Array.from({ length: size * size }, (_, dial) => {
    const face = document.createElement('div');
    face.className = 'dial';
    face.style.width = face.style.height = `${spacing * .8}%`;
    face.style.left = `${inset + spacing * (dial % size)}%`;
    face.style.top = `${inset + spacing * Math.floor(dial / size)}%`;
    for (let i = 0; i < 12; i++) {
      const tick = document.createElement('span');
      tick.className = 'tick';
      tick.style.transform = `rotate(${30 * i}deg)`;
      face.append(tick);
    }
    const hand = document.createElement('span');
    hand.className = 'hand';
    face.append(hand);
    body.append(face);
    return { face, hand };
  });
  const pinButtons = [];
  for (let corner = 0; corner < count; corner++) {
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = 'pin';
    const row = Math.floor(corner / (size - 1)), col = corner % (size - 1);
    pin.style.left = `${inset + spacing * (col + .5)}%`;
    pin.style.top = `${inset + spacing * (row + .5)}%`;
    pin.style.width = `${spacing * .32}%`;
    pin.setAttribute('aria-label', `${id} ${size === 3 ? names[corner] : `row ${row + 1}, column ${col + 1}`} pin`);
    pin.onclick = () => {
      const index = side ? mirrorPin(corner) : corner;
      if (size === 3) pins ^= 1 << index; else pins[index] = !pins[index];
      draw();
    };
    pinButtons.push(pin);
    body.append(pin);
  }
  body.append(...wheels);
  boards.push({ projection:{corners:createProjectionMarkers(body)}, hands, pinButtons, wheels });
}

}
function mirrorPin(index) { const width = size - 1; return Math.floor(index / width) * width + width - 1 - index % width; }

function draw(message) {
  const snap = reducedMotion.matches || rate > 100_000;
  document.documentElement.style.setProperty('--turn-duration', snap ? '0ms' : `${Math.min(160, 1000 / rate)}ms`);
  scheduleDialPaint();
  for (const [side, { hands, pinButtons, wheels }] of boards.entries()) {
    for (const [i, { face, hand }] of hands.entries()) {
      const hours = size === 3 ? dialHours(state, side, i) : genericDialHours(state, size, side, i);
      hand.style.transform = `rotate(${hours * 30}deg)`;
      const hour = ((hours % 12) + 12) % 12 || 12;
      face.setAttribute('aria-label', `${hour} o’clock`);
    }
    for (const [corner, pin] of pinButtons.entries()) {
      const index = side ? mirrorPin(corner) : corner;
      const frontUp = size === 3 ? Boolean(pins & (1 << index)) : pins[index];
      pin.setAttribute('aria-pressed', frontUp !== Boolean(side));
      pin.disabled = Boolean(playback || tape.playing || solverWorker);
    }
    for (const [corner, wheel] of wheels.entries()) {
      wheel.setAttribute('aria-pressed', selection === side * 4 + corner);
      wheel.disabled = Boolean(playback || tape.playing || solverWorker);
    }
  }
  get('wheel').value = selection;
  for (const id of ['wheel', 'turn', 'reverse', 'scramble', 'instant', 'reset', 'size']) get(id).disabled = Boolean(playback || tape.playing || solverWorker);
  get('solve').disabled = Boolean(playback || tape.playing || solverWorker) || isSolved(state);
  undoScramble.disabled = Boolean(playback || tape.playing || solverWorker) || !tape.historyLength;
  get('stop').disabled = !(playback || tape.playing || solverWorker);
  get('status').textContent = message ?? (solverWorker ? 'Planning solution…' : isSolved(state) ? 'Solved' : 'Scrambled');
}

function setMoveControls(move) {
  pins = move.rectangle ? largeClockPins(size, move) : size === 3 ? move.pins : move.randomPins ?
    Array.from({ length: (size - 1) ** 2 }, (_, index) => Boolean((Math.imul(move.seed ^ Math.floor((index + 1) * 2654435761), 2246822519) >>> 0) & 0x80000000)) : move.pins.slice();
  const count = (size - 1) ** 2;
  const corner = [0, size - 2, count - size + 1, count - 1].indexOf(move.wheel);
  if (corner >= 0) selection = move.back ? 4 + (corner ^ 1) : corner;
}

const undoScramble = reverseButton(get('scramble'), () => tape.undo());
const tape = scramblePlayback({
  trackHistory: true,
  apply: execute,
  invert: move => ({ ...move, amount: -move.amount }),
  render: draw,
  speed: () => rate,
  update({ historyLength, cursor, total, playing }) {
    undoScramble.disabled = !historyLength || playing || Boolean(playback);
    progress.hidden = !playing;
    progress.max = Math.max(1, total);
    progress.value = cursor;
    draw(playing ? `Move ${cursor}/${total}` : undefined);
  },
});
function execute(move) {
  setMoveControls(move);
  if (size === 3) turn(state, pins, move.wheel, move.amount);
  else if (move.rectangle) turnRectangles(state, size, [move]);
  else genericTurn(state, size, pins, move.wheel, move.amount);
}

function manual(amount) {
  tape.clear();
  const back = selection >= 4;
  const wheel = wheelIndex(back,selection % 4);

  const delta = back ? -amount : amount;
  if (size === 3) turn(state, pins, wheel, delta);
  else genericTurn(state, size, pins, wheel, delta);
  tape.record({ pins: size === 3 ? pins : pins.slice(), wheel, amount: delta, back });
  draw();
}

function stop() {
  solveProgress.hide();
  solverWorker?.terminate();
  solverWorker = null;
  playback = null;
  progress.hidden = true;
  draw();
}

const solutionList = solutionPlayback(move => {
  const wheel = move.back ? 'Back wheel' : 'Wheel';
  const amount = move.amount;
  return `${wheel} ${move.wheel + 1} ${amount > 0 ? '+' : ''}${amount}`;
});
function play(moves) {
  solutionList.clear();
  if (!moves.length) { solveProgress.hide(); return; }
  solveProgress.play(0, moves.length);
  solutionList.show(moves, 0);
  const run = { index: 0, credit: 0, previous: performance.now(), rectangles: Boolean(moves[0].rectangle) };
  playback = run;
  progress.max = moves.length;
  progress.value = 0;
  progress.hidden = false;
  draw(`Move 1/${moves.length}`);
  function frame(now) {
    if (playback !== run) return;
    const selected = currentPlaybackRate(rate), direction = Math.sign(selected);
    if (direction !== run.direction) { run.direction = direction; run.credit = 0; }
    run.credit += Math.max(0, Math.min(100, now - run.previous)) * Math.abs(selected) / 1000;
    run.previous = now;
    const next = Math.max(0, Math.min(moves.length, run.index + direction * Math.floor(run.credit)));
    if (next !== run.index) {
      const batch = direction > 0 ? moves.slice(run.index, next) :
        moves.slice(next, run.index).reverse().map(move => ({ ...move, amount: -move.amount }));
      if (run.rectangles) {
        turnRectangles(state, size, batch);
        setMoveControls(batch.at(-1));
      } else batch.forEach(execute);
      for (const move of batch) {
        if (direction < 0) tape.forgetLast(false);
        else tape.record(move, false);
      }
      run.credit -= Math.abs(next - run.index);
      run.index = next;
      solutionList.show(moves, next, { ended: next === moves.length });
      if (run.index === moves.length && direction > 0) { stop(); return; }
      progress.value = run.index;
      solveProgress.play(run.index, moves.length);
      draw(`Move ${run.index}/${moves.length}`);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function randomMoves(length) {
  if (size === 3) {
    const moves = scramble();
    if (!length) return moves;
    while (moves.length < length) moves.push(...scramble());
    return moves.slice(0, length);
  }
  const count = (size - 1) ** 2;
  return Array.from({ length: length || Math.max(14, size * 20) }, () => ({
    randomPins: true, seed: Math.floor(Math.random() * 2 ** 32),
    wheel: [0, size - 2, count - size + 1, count - 1][Math.floor(Math.random() * 4)], back: Math.random() < .5, amount: Math.floor(Math.random() * 11) - 5 || 1,
  }));
}
get('size').onchange = event => {
  const n = event.target.valueAsNumber;
  if (!Number.isSafeInteger(n) || n < 2 || !Number.isSafeInteger(2 * n * n)) { event.target.value = size; return; }
  let next;
  try { next = new Int32Array(n === 3 ? 14 : 2 * n * n - 4); }
  catch { event.target.value = size; get('status').textContent = 'This size exceeds available memory.'; return; }
  tape.reset(); size = n; state = next;
  pins = size === 3 ? 0 : Array((size - 1) ** 2).fill(false); selection = 0; buildBoards(); zoomBy(0); draw();
};
get('wheel').onchange = event => {
  selection = Number(event.target.value);
  const back = selection >= 4;
  if (get('back').inert === back) showSide(back);
  draw();
};
get('turn').onclick = event => manual(event.shiftKey ? -1 : 1);
get('reverse').hidden = true;
get('reverse').onclick = () => manual(-1);
get('reset').onclick = () => { tape.reset(); state.fill(0); pins = size === 3 ? 0 : Array((size - 1) ** 2).fill(false); draw(); };
get('scramble').onclick = () => tape.start(randomMoves(Number(get('scramble').dataset.length)));
get('instant').onclick = () => tape.start(randomMoves(), true);
get('solve').onclick = () => {
  if (solverWorker || playback || tape.playing || isSolved(state)) return;
  tape.clear();
  const job = new Worker(new URL('./solve-worker.mjs?v=shorter-1', import.meta.url), { type: 'module' });
  solverWorker = job;
  solveProgress.plan();
  draw();
  function finish({ moves, error }) {
    if (solverWorker !== job) return;
    job.terminate();
    solverWorker = null;
    if (moves?.length) play(moves);
    else { solveProgress.hide(); draw(error); }
  }
  job.onmessage = ({ data }) => {
    if (solverWorker !== job) return;
    if (data.fraction !== undefined) solveProgress.plan(data.fraction);
    else finish(data);
  };
  job.onerror = () => finish({ error: 'Could not load the Clock solver.' });
  const snapshot = state.slice();
  job.postMessage({ size, state: snapshot }, [snapshot.buffer]);
};
get('stop').onclick = () => { if (tape.playing) tape.stop(); else stop(); };
get('speed').oninput = event => {
  const next = event.target.valueAsNumber;
  if (event.target.validity.valid && next > 0 && Number.isFinite(next)) {
    rate = next;
    const formatted = next < 0.01 || next >= 1e7 ? next.toExponential(2) : speedFormat.format(next);
    get('speed-rate').textContent = `${formatted} ${next === 1 ? 'turn' : 'turns'}/sec`;
  } else get('speed-rate').textContent = 'Enter a positive speed';
};

buildBoards();
document.querySelector('[aria-current="page"]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
draw();
