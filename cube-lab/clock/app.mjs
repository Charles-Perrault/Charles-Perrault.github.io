import { dialHours, isSolved, scramble, solve, turn, genericTurn, genericDialHours } from './puzzle.mjs?v=3';

const get = id => document.getElementById(id);
const progress = document.querySelector('progress');
let size = 3, state = new Int32Array(14);
const names = ['upper left', 'upper right', 'lower left', 'lower right'];
const boards = [];
let pins = 0, selection = 0, rate = 24, playback;
const speedFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const viewport = get('clock-viewport'), object = get('clock-object');
let yaw = -22, pitch = 12, drag, ignoreClick = false;

function buildCase() {
  // The side walls follow the same quarter-circle corners as the two face plates.
  const radius = 25;
  const centers = [[75, 25], [75, 75], [25, 75], [25, 25]];
  const outline = centers.flatMap(([x, y], corner) => Array.from({ length: 9 }, (_, step) => {
    const angle = (corner - 1 + step / 8) * Math.PI / 2;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  }));
  const walls = outline.map(([x, y], index) => {
    const [nextX, nextY] = outline[(index + 1) % outline.length];
    const dx = nextX - x, dy = nextY - y;
    const wall = document.createElement('div');
    wall.className = 'clock-wall';
    wall.setAttribute('aria-hidden', 'true');
    wall.style.left = `${x + dx / 2}%`;
    wall.style.top = `${y + dy / 2}%`;
    wall.style.width = `calc(${Math.hypot(dx, dy)}% + 1px)`;
    wall.style.setProperty('--edge-angle', `${Math.atan2(dy, dx)}rad`);
    return wall;
  });
  object.prepend(...walls);
}

function orient(nextYaw, nextPitch, animate = false) {
  yaw = nextYaw;
  pitch = nextPitch;
  object.classList.toggle('flipping', animate);
  object.style.setProperty('--yaw', `${yaw}deg`);
  object.style.setProperty('--pitch', `${pitch}deg`);
  const back = Math.cos(yaw * Math.PI / 180) < 0;
  get('front').inert = back;
  get('back').inert = !back;
}

function showSide(back) {
  const target = back ? 158 : -22;
  orient(target + 360 * Math.round((yaw - target) / 360), 12, true);
}

viewport.addEventListener('pointerdown', event => {
  if (!event.isPrimary || ![0, 2].includes(event.button) || event.target.closest('.view-controls')) return;
  ignoreClick = false;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, started: false };
});
window.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  if (!drag.started) {
    if (Math.hypot(dx, dy) < 5) return;
    drag.started = true;
    ignoreClick = true;
    viewport.setPointerCapture(drag.id);
    viewport.classList.add('dragging');
  }
  orient(drag.yaw + dx * .55, Math.max(-65, Math.min(65, drag.pitch - dy * .45)));
});
function finishDrag(event) {
  if (event.type !== 'blur' && drag?.id !== event.pointerId) return;
  drag = null;
  viewport.classList.remove('dragging');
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
  event.preventDefault();
  event.stopPropagation();
}, true);
get('flip').onclick = () => showSide(get('back').inert);

function buildBoards() {
boards.length = 0;
const count = (size - 1) ** 2;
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
  const wheels = names.map((name, corner) => {
    const wheel = document.createElement('button');
    wheel.type = 'button';
    wheel.className = 'wheel';
    wheel.style.left = `${9.5 + (corner % 2) * 81}%`;
    wheel.style.top = `${9.5 + (corner >> 1) * 81}%`;
    wheel.setAttribute('aria-label', `${id} ${name} wheel, turn clockwise`);
    wheel.title = 'Click to turn one hour. Shift-click to reverse.';
    wheel.textContent = '↻';
    wheel.onclick = event => {
      selection = side * 4 + corner;
      manual(event.shiftKey ? -1 : 1);
    };
    return wheel;
  });
  if (size > 20) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(2048, Math.max(512, size * 12));
    canvas.setAttribute('aria-label', id + ' clock. Click between dials to toggle a pin.');
    canvas.onclick = event => {
      if (playback) return;
      const col = Math.round((event.offsetX / canvas.clientWidth - .2) * (size - 1) / .6 - .5);
      const row = Math.round((event.offsetY / canvas.clientHeight - .2) * (size - 1) / .6 - .5);
      if (row < 0 || col < 0 || row >= size - 1 || col >= size - 1) return;
      const corner = row * (size - 1) + col, index = side ? mirrorPin(corner) : corner;
      pins[index] = !pins[index];
      draw();
    };
    body.append(canvas, ...wheels);
    boards.push({ canvas, hands: [], pinButtons: [], wheels });
    continue;
  }
  const hands = Array.from({ length: size * size }, (_, dial) => {
    const face = document.createElement('div');
    face.className = 'dial';
    face.style.width = face.style.height = `${66 / size}%`;
    face.style.left = `${20 + 60 * (dial % size) / (size - 1)}%`;
    face.style.top = `${20 + 60 * Math.floor(dial / size) / (size - 1)}%`;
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
    pin.style.left = `${20 + 60 * (col + .5) / (size - 1)}%`;
    pin.style.top = `${20 + 60 * (row + .5) / (size - 1)}%`;
    pin.style.width = `${24 / size}%`;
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
  boards.push({ hands, pinButtons, wheels });
}

}
function mirrorPin(index) { const width = size - 1; return Math.floor(index / width) * width + width - 1 - index % width; }

function draw(message) {
  const snap = reducedMotion.matches || rate > 100_000;
  document.documentElement.style.setProperty('--turn-duration', snap ? '0ms' : `${Math.min(160, 1000 / rate)}ms`);
  for (const [side, { hands, pinButtons, wheels }] of boards.entries()) {
    const board = boards[side];
    if (board.canvas) {
      const canvas = board.canvas, ctx = canvas.getContext('2d'), dim = canvas.width;
      ctx.clearRect(0, 0, dim, dim);
      const spacing = .6 * dim / (size - 1), radius = Math.min(spacing * .33, 17);
      ctx.lineWidth = Math.max(.5, radius * .09);
      for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
        const x = .2 * dim + col * spacing, y = .2 * dim + row * spacing;
        const angle = genericDialHours(state, size, side, row * size + col) * Math.PI / 6;
        ctx.beginPath(); ctx.arc(x, y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = '#dde2df'; ctx.fill(); ctx.strokeStyle = '#0e1922'; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(angle) * radius * .72, y - Math.cos(angle) * radius * .72);
        ctx.strokeStyle = side ? '#375a47' : '#1a3752'; ctx.lineWidth = Math.max(1, radius * .12); ctx.stroke();
      }
      for (let row = 0; row < size - 1; row++) for (let col = 0; col < size - 1; col++) {
        const index = row * (size - 1) + col, physical = side ? mirrorPin(index) : index;
        const x = .2 * dim + (col + .5) * spacing, y = .2 * dim + (row + .5) * spacing;
        ctx.beginPath(); ctx.arc(x, y, Math.max(1, radius * .28), 0, 2 * Math.PI);
        ctx.fillStyle = pins[physical] !== Boolean(side) ? '#e4ba68' : '#26333f'; ctx.fill();
      }
    }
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
      pin.disabled = Boolean(playback);
    }
    for (const [corner, wheel] of wheels.entries()) {
      wheel.setAttribute('aria-pressed', selection === side * 4 + corner);
      wheel.disabled = Boolean(playback);
    }
  }
  get('wheel').value = selection;
  for (const id of ['wheel', 'turn', 'reverse', 'scramble', 'instant', 'reset', 'size']) get(id).disabled = Boolean(playback);
  get('solve').disabled = Boolean(playback) || size !== 3 || isSolved(state);
  get('solver-note').hidden = size === 3;
  get('solve').title = size === 3 ? '' : 'Solver is available for 3×3 Clock only';
  get('stop').disabled = !playback;
  get('status').textContent = message ?? (isSolved(state) ? 'Solved' : 'Scrambled');
}

function execute(move) {
  pins = size === 3 ? move.pins : move.randomPins ?
    Array.from({ length: (size - 1) ** 2 }, () => Math.random() < .5) : move.pins.slice();
  const count = (size - 1) ** 2;
  const corner = [0, size - 2, count - size + 1, count - 1].indexOf(move.wheel);
  if (corner >= 0) selection = move.back ? 4 + (corner ^ 1) : corner;
  if (size === 3) turn(state, pins, move.wheel, move.amount);
  else genericTurn(state, size, pins, move.wheel, move.amount);
}

function manual(amount) {
  const width = size - 1, back = selection >= 4, corner = selection % 4;
  const physical = back ? corner ^ 1 : corner;
  const wheel = (physical >> 1) * width * (width - 1) + (physical & 1) * (width - 1);
  const delta = back ? -amount : amount;
  if (size === 3) turn(state, pins, wheel, delta);
  else genericTurn(state, size, pins, wheel, delta);
  draw();
}

function stop() {
  playback = null;
  progress.hidden = true;
  draw();
}

function play(moves) {
  if (!moves.length) return;
  const run = { index: 0, credit: 0, previous: performance.now() };
  playback = run;
  progress.max = moves.length;
  progress.value = 0;
  progress.hidden = false;
  draw(`Move 1/${moves.length}`);
  function frame(now) {
    if (playback !== run) return;
    run.credit += Math.max(0, Math.min(100, now - run.previous)) * rate / 1000;
    run.previous = now;
    while (run.credit >= 1 && run.index < moves.length) {
      execute(moves[run.index++]);
      run.credit--;
    }
    if (run.index === moves.length) { stop(); return; }
    progress.value = run.index;
    draw(`Move ${run.index + 1}/${moves.length}`);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function randomMoves() {
  if (size === 3) return scramble();
  const count = (size - 1) ** 2;
  return Array.from({ length: Math.max(14, size * 20) }, () => ({
    randomPins: true,
    wheel: [0, size - 2, count - size + 1, count - 1][Math.floor(Math.random() * 4)], back: Math.random() < .5, amount: Math.floor(Math.random() * 11) - 5 || 1,
  }));
}
get('size').onchange = event => {
  const n = event.target.valueAsNumber;
  if (!Number.isSafeInteger(n) || n < 2 || !Number.isSafeInteger(2 * n * n)) { event.target.value = size; return; }
  let next;
  try { next = new Int32Array(n === 3 ? 14 : 2 * n * n - 4); }
  catch { event.target.value = size; get('status').textContent = 'This size exceeds available memory.'; return; }
  size = n; state = next;
  pins = size === 3 ? 0 : Array((size - 1) ** 2).fill(false); selection = 0; buildBoards(); draw();
};
get('wheel').onchange = event => {
  selection = Number(event.target.value);
  const back = selection >= 4;
  if (get('back').inert === back) showSide(back);
  draw();
};
get('turn').onclick = () => manual(1);
get('reverse').onclick = () => manual(-1);
get('reset').onclick = () => { state.fill(0); pins = size === 3 ? 0 : Array((size - 1) ** 2).fill(false); draw(); };
get('scramble').onclick = () => play(randomMoves());
get('instant').onclick = () => { randomMoves().forEach(execute); draw(); };
get('solve').onclick = () => play(solve(state));
get('stop').onclick = stop;
get('speed').oninput = event => {
  const next = event.target.valueAsNumber;
  if (event.target.validity.valid && next > 0 && Number.isFinite(next)) {
    rate = next;
    const formatted = next < 0.01 || next >= 1e7 ? next.toExponential(2) : speedFormat.format(next);
    get('speed-rate').textContent = `${formatted} ${next === 1 ? 'turn' : 'turns'}/sec`;
  } else get('speed-rate').textContent = 'Enter a positive speed';
};

buildCase();
buildBoards();
document.querySelector('[aria-current="page"]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
draw();
