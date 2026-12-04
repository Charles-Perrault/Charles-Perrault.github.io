import { dialHours, isSolved, scramble, solve, turn, genericTurn, genericDialHours } from './puzzle.mjs?v=2';

const get = id => document.getElementById(id);
const progress = document.querySelector('progress');
let size = 3, state = new Int32Array(14);
const names = ['upper left', 'upper right', 'lower left', 'lower right'];
const boards = [];
let pins = 0, selection = 0, rate = 24, playback;
const speedFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function buildBoards() {
boards.length = 0;
const count = (size - 1) ** 2;
get('wheel').replaceChildren();
for (const [side, id] of ['front', 'back'].entries()) {
  const group = document.createElement('optgroup'); group.label = side ? 'Back' : 'Front'; get('wheel').append(group);
  const body = get(id); body.replaceChildren();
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
  const pinButtons = [], wheels = [];
  for (let corner = 0; corner < count; corner++) {
    const pin = document.createElement('button'), wheel = document.createElement('button');
    pin.type = wheel.type = 'button';
    pin.className = 'pin';
    wheel.className = 'wheel';
    const row = Math.floor(corner / (size - 1)), col = corner % (size - 1);
    pin.style.left = `${20 + 60 * (col + .5) / (size - 1)}%`;
    pin.style.top = `${20 + 60 * (row + .5) / (size - 1)}%`;
    wheel.style.left = size === 3 ? `${7 + (corner % 2) * 86}%` : pin.style.left;
    wheel.style.top = size === 3 ? `${7 + (corner >> 1) * 86}%` : pin.style.top;
    if (size !== 3) wheel.hidden = true;
    pin.style.width = `${24 / size}%`;
    pin.setAttribute('aria-label', `${id} ${size === 3 ? names[corner] : `row ${row + 1}, column ${col + 1}`} pin`);
    wheel.setAttribute('aria-label', `${id} ${size === 3 ? names[corner] : `row ${row + 1}, column ${col + 1}`} wheel, turn clockwise`);
    wheel.title = 'Click to turn one hour. Shift-click to reverse.';
    wheel.textContent = '↻';
    pin.onclick = () => {
      const index = side ? mirrorPin(corner) : corner;
      if (size === 3) pins ^= 1 << index; else pins[index] = !pins[index];
      draw();
    };
    wheel.onclick = event => {
      selection = side * count + corner;
      manual(event.shiftKey ? -1 : 1);
    };
    const option = document.createElement('option'); option.value = side * count + corner;
    option.textContent = `${side ? 'Back' : 'Front'} ${size === 3 ? names[corner] : `row ${row + 1}, column ${col + 1}`}`; group.append(option);
    pinButtons.push(pin);
    wheels.push(wheel);
    body.append(pin, wheel);
  }
  boards.push({ hands, pinButtons, wheels });
}

}
function mirrorPin(index) { const width = size - 1; return Math.floor(index / width) * width + width - 1 - index % width; }

function draw(message) {
  const snap = reducedMotion.matches || rate > 100_000;
  document.documentElement.style.setProperty('--turn-duration', snap ? '0ms' : `${Math.min(160, 1000 / rate)}ms`);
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
      wheels[corner].setAttribute('aria-pressed', selection === side * (size - 1) ** 2 + corner);
      pin.disabled = wheels[corner].disabled = Boolean(playback);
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
  pins = size === 3 ? move.pins : move.pins.slice();
  const count = (size - 1) ** 2;
  selection = move.back ? count + mirrorPin(move.wheel) : move.wheel;
  if (size === 3) turn(state, pins, move.wheel, move.amount);
  else genericTurn(state, size, pins, move.wheel, move.amount);
}

function manual(amount) {
  const count = (size - 1) ** 2, back = selection >= count, corner = selection % count;
  execute({ pins, back, wheel: back ? mirrorPin(corner) : corner, amount: back ? -amount : amount });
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
  return Array.from({ length: Math.max(14, count * 2) }, () => ({
    pins: Array.from({ length: count }, () => Math.random() < .5),
    wheel: Math.floor(Math.random() * count), back: Math.random() < .5, amount: Math.floor(Math.random() * 11) - 5 || 1,
  }));
}
get('size').onchange = event => {
  const n = event.target.valueAsNumber;
  if (!Number.isInteger(n) || n < 2 || n > 20) { event.target.value = size; return; }
  size = n; state = new Int32Array(size === 3 ? 14 : 2 * size * size - 4);
  pins = size === 3 ? 0 : Array((size - 1) ** 2).fill(false); selection = 0; buildBoards(); draw();
};
get('wheel').onchange = event => { selection = Number(event.target.value); draw(); };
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

buildBoards();
document.querySelector('[aria-current="page"]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
draw();
