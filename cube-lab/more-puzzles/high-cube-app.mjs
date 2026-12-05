import { highCube, stickerIndex } from './high-cube.mjs';
const $ = id => document.getElementById(id), names = ['X', 'Y', 'Z', 'W', 'V', 'U'];
const colors = ['#f3f1ea', '#e9c73e', '#d54b49', '#f08e39', '#3da363', '#4486ce', '#9058ce', '#ed85b7', '#72d5cb', '#a67650', '#d6a8f1', '#99a8b8'];
const dimensions = new URLSearchParams(location.search).get('dimensions') === '6' ? 6 : 5;
let cube, slices = [], faces = [];
$('title').textContent = `${dimensions}D Cube`;
document.title = `${dimensions}D Cube · Cube Lab`;
$(`nav${dimensions}`).setAttribute('aria-current', 'page');
function render() {
  for (const { cell, canvas, axes } of faces) {
    const ctx = canvas.getContext('2d'), size = canvas.width, step = size / cube.n, coords = slices.slice();
    ctx.fillStyle = '#111923'; ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < cube.n; y++) for (let x = 0; x < cube.n; x++) {
      coords[axes[0]] = x; coords[axes[1]] = y;
      ctx.fillStyle = colors[cube.state[stickerIndex(cube.n, dimensions, cell, coords)]];
      ctx.fillRect(x * step + 1, y * step + 1, step - 2, step - 2);
    }
  }
  $('status').textContent = cube.state.every((value, id) => value === cube.home[id]) ? 'Solved' : 'Scrambled';
}
function resize(n) {
  try { cube = highCube(n, dimensions); } catch (error) { $('status').textContent = error.message; return; }
  $('size').value = n;
  slices = Array(dimensions).fill(Math.floor((n - 1) / 2));
  $('slices').replaceChildren(...names.slice(0, dimensions).map((name, axis) => {
    const label = document.createElement('label'); label.textContent = name;
    const input = document.createElement('input'); input.type = 'number'; input.min = 1; input.max = n; input.step = 1; input.value = slices[axis] + 1;
    input.setAttribute('aria-label', `${name} slice`);
    input.oninput = () => { if (input.validity.valid && input.value) { slices[axis] = Number(input.value) - 1; render(); } };
    label.append(input); return label;
  }));
  faces = Array.from({ length: 2 * dimensions }, (_, cell) => {
    const axis = cell >> 1, axes = Array.from({ length: dimensions }, (_, i) => i).filter(i => i !== axis).slice(-2);
    const section = document.createElement('section'); section.className = 'face';
    const title = document.createElement('h2'); title.textContent = `${cell % 2 ? '−' : '+'}${names[axis]}`;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 300;
    canvas.setAttribute('aria-label', `${title.textContent} face, ${names[axes[0]]} by ${names[axes[1]]} slice`);
    const hint = document.createElement('p'); hint.textContent = `${names[axes[0]]} → · ${names[axes[1]]} ↓`;
    section.append(title, canvas, hint); $('faces').append(section); return { cell, canvas, axes };
  });
  $('move').replaceChildren(...cube.moves.map((move, i) => new Option(move.name, i)));
  history.replaceState(null, '', `?dimensions=${dimensions}&layers=${n}`); render();
}
$('resize').onsubmit = event => { event.preventDefault(); $('faces').replaceChildren(); resize(Number($('size').value)); };
$('turn').onclick = () => { cube.turn(cube.moves[Number($('move').value)], 1); render(); };
$('reverse').onclick = () => { cube.turn(cube.moves[Number($('move').value)], -1); render(); };
$('scramble').onclick = () => { for (let i = 0; i < 20 * cube.n; i++) cube.turn(cube.moves[Math.floor(Math.random() * cube.moves.length)], Math.random() < .5 ? 1 : -1); render(); };
$('reset').onclick = () => { cube.state.set(cube.home); render(); };
const n = Number(new URLSearchParams(location.search).get('layers'));
resize(Number.isInteger(n) && n >= 2 && n <= 5 ? n : 3);
