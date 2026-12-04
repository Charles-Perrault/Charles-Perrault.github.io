import { dialHours, isSolved, mirror, scramble, solve, turn } from './puzzle.mjs';

const get = id => document.getElementById(id);
const progress = document.querySelector('progress');
const state = new Int32Array(14);
const names = ['upper left', 'upper right', 'lower left', 'lower right'];
const boards = [];
let pins = 0, selection = 0, rate = 24, playback;
const speedFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

for (const [side, id] of ['front', 'back'].entries()) {
  const body = get(id);
  const hands = Array.from({ length: 9 }, (_, dial) => {
    const face = document.createElement('div');
    face.className = 'dial';
    face.style.left = `${20 + 30 * (dial % 3)}%`;
    face.style.top = `${20 + 30 * Math.floor(dial / 3)}%`;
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
  for (let corner = 0; corner < 4; corner++) {
    const pin = document.createElement('button'), wheel = document.createElement('button');
    pin.type = wheel.type = 'button';
    pin.className = 'pin';
    wheel.className = 'wheel';
    pin.style.left = `${35 + (corner % 2) * 30}%`;
    pin.style.top = `${35 + (corner >> 1) * 30}%`;
    wheel.style.left = `${7 + (corner % 2) * 86}%`;
    wheel.style.top = `${7 + (corner >> 1) * 86}%`;
    pin.setAttribute('aria-label', `${id} ${names[corner]} pin`);
    wheel.setAttribute('aria-label', `${id} ${names[corner]} wheel, turn clockwise`);
    wheel.title = 'Click to turn one hour. Shift-click to reverse.';
    wheel.textContent = '↻';
    pin.onclick = () => {
      pins ^= 1 << (side ? mirror(corner) : corner);
      draw();
    };
    wheel.onclick = event => {
      selection = side * 4 + corner;
      manual(event.shiftKey ? -1 : 1);
    };
    pinButtons.push(pin);
    wheels.push(wheel);
    body.append(pin, wheel);
  }
  boards.push({ hands, pinButtons, wheels });
}

function draw(message) {
  const snap = reducedMotion.matches || rate > 100_000;
  document.documentElement.style.setProperty('--turn-duration', snap ? '0ms' : `${Math.min(160, 1000 / rate)}ms`);
  for (const [side, { hands, pinButtons, wheels }] of boards.entries()) {
    for (const [i, { face, hand }] of hands.entries()) {
      const hours = dialHours(state, side, i);
      hand.style.transform = `rotate(${hours * 30}deg)`;
      const hour = ((hours % 12) + 12) % 12 || 12;
      face.setAttribute('aria-label', `${hour} o’clock`);
    }
    for (const [corner, pin] of pinButtons.entries()) {
      const frontUp = Boolean(pins & (1 << (side ? mirror(corner) : corner)));
      pin.setAttribute('aria-pressed', frontUp !== Boolean(side));
      wheels[corner].setAttribute('aria-pressed', selection === side * 4 + corner);
      pin.disabled = wheels[corner].disabled = Boolean(playback);
    }
  }
  get('wheel').value = selection;
  for (const id of ['wheel', 'turn', 'reverse', 'scramble', 'instant', 'reset']) get(id).disabled = Boolean(playback);
  get('solve').disabled = Boolean(playback) || isSolved(state);
  get('stop').disabled = !playback;
  get('status').textContent = message ?? (isSolved(state) ? 'Solved' : 'Scrambled');
}

function execute(move) {
  pins = move.pins;
  selection = move.back ? 4 + mirror(move.wheel) : move.wheel;
  turn(state, pins, move.wheel, move.amount);
}

function manual(amount) {
  const back = selection >= 4, corner = selection % 4;
  execute({ pins, back, wheel: back ? mirror(corner) : corner, amount: back ? -amount : amount });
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

get('wheel').onchange = event => { selection = Number(event.target.value); draw(); };
get('turn').onclick = () => manual(1);
get('reverse').onclick = () => manual(-1);
get('reset').onclick = () => { state.fill(0); pins = 0; draw(); };
get('scramble').onclick = () => play(scramble());
get('instant').onclick = () => { scramble().forEach(execute); draw(); };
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

document.querySelector('[aria-current="page"]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
draw();
