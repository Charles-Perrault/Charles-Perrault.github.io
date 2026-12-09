// Pure Runtime WebGL / Canvas 3D Polyhedral Simulator UI for Shard 10 Batch 3 (no solver, no test hooks).

import { bindCanvasTurns, canvasHitTest } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { add, average, cross, dot, rotate, scale, sub } from './polyhedral-engine.mjs';
import { BATCH_3_BY_ID, BATCH_3_PUZZLES } from './puzzles.mjs';

const get = id => document.getElementById(id);
const canvas = get('cube-canvas');
const submitWebGL = depthRenderer(canvas);
const ctx2d = submitWebGL ? null : canvas.getContext('2d');

const puzzleSelect = get('puzzle-select');
const toolbar = document.querySelector('.face-buttons');
const instantBtn = get('instant');
const scrambleBtn = get('scramble');
const stepUndoBtn = get('step-undo');
const showStateBtn = get('show-state');
const importStateBtn = get('import-state');
const stateInput = get('state-input');
const pauseBtn = get('pause');
const stopBtn = get('stop');
const legalSummaryEl = get('legal-summary');
const PLASTIC_RGB = [0.15, 0.17, 0.21];

for (const puz of BATCH_3_PUZZLES) {
  const opt = document.createElement('option');
  opt.value = puz.id;
  opt.textContent = `${puz.name}`;
  puzzleSelect.append(opt);
}

let puzzle = null;
let drawnPieces = [];
let manualIds = [];
let buttons = [];
let state = null;
let moveHistory = [];
let status = '';
let preview = null;
let chosen = null;

let rate = 24;
let yaw = 0.56;
let pitch = 0.34;
let distance = 4.2;
let defaultDistance = 4.2;
let hitTest = null;
let projectPoint = null;

const undoScramble = reverseButton(scrambleBtn, () => {
  status = '';
  tape.undo();
});

const tape = scramblePlayback({
  trackHistory: true,
  invert: id => puzzle.moves[id].inverse,
  speed: () => rate,
  render: draw,
  apply(moveId) {
    const next = puzzle.turn(state, moveId);
    if (next) {
      state = next;
      moveHistory.push(moveId);
      stateInput.value = JSON.stringify(puzzle.exportState(state));
      status = `Turn ${puzzle.moves[moveId].label}`;
      window.dispatchEvent(new CustomEvent('playground-move-count', { detail: { delta: 1 } }));
      return true;
    }
    status = `Blocked cut: ${puzzle.moves[moveId]?.label ?? moveId}`;
    return false;
  },
  preview(id, f) {
    preview = id == null ? null : { ...puzzle.moves[id], angle: puzzle.moves[id].angle * f };
    chosen = id == null ? null : puzzle.moving(state, id);
  },
  update(view) {
    updateControls(view);
  },
});

function buildDrawnPieces(puz) {
  return puz.pieces.map(({ id, faces, center }) => {
    const ids = new Map();
    const vertices = [];
    const vertex = v => {
      const k = v.map(x => Math.round(x * 1e7)).join('/');
      if (!ids.has(k)) {
        ids.set(k, vertices.length);
        vertices.push(add(scale(v, 0.974), scale(center, 0.026)));
      }
      return ids.get(k);
    };
    return {
      id,
      vertices,
      faces: faces.map(f => ({
        ...f,
        ids: f.points.map(vertex),
      })),
    };
  });
}

function syncCameraDataset() {
  canvas.dataset.yaw = yaw.toFixed(6);
  canvas.dataset.pitch = pitch.toFixed(6);
  canvas.dataset.distance = distance.toFixed(6);
}

function mountPuzzle(nextPuzzle, updateUrl = false) {
  tape.clear();
  preview = null;
  chosen = null;
  puzzle = nextPuzzle;
  state = puzzle.home();
  moveHistory = [];
  drawnPieces = buildDrawnPieces(puzzle);

  defaultDistance = Math.max(3.0, Math.min(8.0, puzzle.maxRadius * 5.2));
  distance = defaultDistance;
  yaw = 0.56;
  pitch = 0.34;
  syncCameraDataset();
  status = `Ready: ${puzzle.name}`;

  get('cube-dimensions').textContent = puzzle.name;
  document.title = `${puzzle.name} · Cube Playground`;
  get('puzzle-meta').textContent = puzzle.xmlPath
    ? `[${puzzle.shardIndex}] ${puzzle.xmlPath} · SHA256 ${puzzle.xmlSha256.slice(0, 12)}… · ${puzzle.pieces.length} pieces`
    : `${puzzle.name} · ${puzzle.pieces.length} pieces · ${puzzle.moves.length} signed moves`;
  get('puzzle-description').textContent = puzzle.description;
  stateInput.value = JSON.stringify(puzzle.exportState(state));

  if (updateUrl && BATCH_3_BY_ID.has(puzzle.id)) {
    const u = new URL(window.location.href);
    u.searchParams.set('puzzle', puzzle.id);
    window.history.replaceState(null, '', u);
  }

  toolbar.replaceChildren();
  manualIds = puzzle.moves.flatMap((m, i) => (m.steps === 1 ? [i] : []));
  buttons = manualIds.map(id => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'button';
    btn.textContent = puzzle.moves[id].label;
    btn.onclick = ev => manual(ev.shiftKey ? puzzle.moves[id].inverse : id);
    toolbar.append(btn);
    return btn;
  });

  window.dispatchEvent(new CustomEvent('playground-move-count', { detail: { reset: true, delta: 0 } }));
  updateControls();
  draw();
}

function updateControls({
  playing = tape.playing,
  paused = false,
  cursor = tape.cursor,
  total = tape.total,
} = {}) {
  if (!puzzle || !state) return;
  const legalNow = puzzle.legal(state);
  const isSolved = puzzle.solved(state);
  instantBtn.disabled = playing || !legalNow.length;
  scrambleBtn.disabled = playing || !legalNow.length;
  stepUndoBtn.disabled = playing || moveHistory.length === 0;
  showStateBtn.disabled = playing;
  importStateBtn.disabled = playing;
  pauseBtn.hidden = !playing;
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
  stopBtn.disabled = !playing;
  undoScramble.disabled = playing || !tape.historyLength;

  buttons.forEach((btn, i) => {
    btn.disabled = playing || !puzzle.canTurn(state, manualIds[i]);
  });

  if (legalSummaryEl) legalSummaryEl.textContent = `${legalNow.length}/${puzzle.moves.length} legal moves`;
  get('cube-status').textContent = paused ? 'Paused' : playing ? 'Turning' : isSolved ? 'Solved' : 'Scrambled';
  get('moves-applied').textContent = moveHistory.length.toLocaleString();
  get('status-message').textContent = status || (total ? `Move ${cursor}/${total}` : 'Ready to turn');
}

function manual(moveId) {
  if (!puzzle || tape.playing) return;
  if (!puzzle.canTurn(state, moveId)) {
    status = `Blocked cut: ${puzzle.moves[moveId]?.label ?? moveId}`;
    updateControls();
    return;
  }
  status = `Turn ${puzzle.moves[moveId].label}`;
  tape.clear();
  tape.start([moveId], false, true);
}

function scramble(instant, count = 20) {
  if (!puzzle || tape.playing) return;
  const seq = [];
  let ahead = state;
  for (let i = 0; i < count; i++) {
    const all = puzzle.legal(ahead);
    const prev = seq.at(-1);
    const opts = prev === undefined ? all : all.filter(id => id !== prev && puzzle.moves[id].inverse !== prev);
    const pool = opts.length ? opts : all;
    if (!pool.length) break;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const nextAhead = puzzle.turn(ahead, pick);
    if (!nextAhead) break;
    seq.push(pick);
    ahead = nextAhead;
  }
  if (!seq.length) return;
  status = '';
  tape.clear();
  tape.start(seq, instant, true);
}

puzzleSelect.onchange = () => {
  const next = BATCH_3_BY_ID.get(puzzleSelect.value);
  if (next) mountPuzzle(next, true);
};


scrambleBtn.onclick = () => scramble(false, Math.min(1000, Number(scrambleBtn.dataset.length) || 20));
instantBtn.onclick = () => scramble(true, 20);
stepUndoBtn.onclick = () => {
  if (tape.playing || !moveHistory.length) return;
  const last = moveHistory.pop();
  const inv = puzzle.moves[last].inverse;
  const next = puzzle.turn(state, inv);
  if (next) {
    state = next;
    stateInput.value = JSON.stringify(puzzle.exportState(state));
    status = `Undid ${puzzle.moves[last].label}`;
    window.dispatchEvent(new CustomEvent('playground-move-count', { detail: { delta: -1 } }));
    updateControls();
    draw();
  } else {
    moveHistory.push(last);
  }
};
stopBtn.onclick = () => {
  tape.clear();
  preview = null;
  chosen = null;
  status = 'Stopped';
  updateControls();
  draw();
};
pauseBtn.onclick = () => tape.togglePause();
get('reset').onclick = () => {
  tape.reset();
  preview = null;
  chosen = null;
  state = puzzle.home();
  moveHistory = [];
  stateInput.value = JSON.stringify(puzzle.exportState(state));
  status = '';
  window.dispatchEvent(new CustomEvent('playground-move-count', { detail: { reset: true, delta: 0 } }));
  updateControls();
  draw();
};
get('view').onclick = () => {
  yaw = 0.56;
  pitch = 0.34;
  distance = defaultDistance;
  syncCameraDataset();
  draw();
};
get('turn-speed').oninput = ev => {
  const n = ev.target.valueAsNumber;
  if (n > 0) {
    rate = n;
    get('speed-rate').textContent = `${n} turns/sec`;
  }
};

showStateBtn.onclick = () => {
  stateInput.value = JSON.stringify(puzzle.exportState(state));
  status = 'Exported state JSON';
  updateControls();
};

importStateBtn.onclick = () => {
  const raw = stateInput.value.trim();
  if (!raw) return;
  try {
    const next = puzzle.importState(JSON.parse(raw));
    tape.clear();
    state = next;
    moveHistory = [];
    status = 'Imported state JSON';
    updateControls();
    draw();
  } catch (err) {
    status = `Import error: ${err.message}`;
    updateControls();
  }
};

bindCanvasTurns(canvas, {
  direct: true,
  pick: (x, y) => {
    if (!puzzle || tape.playing || !hitTest || !projectPoint) return null;
    const hit = hitTest.hit(x, y);
    if (!hit) return null;
    const { point, index } = hit;
    const a = hitTest.screen(projectPoint(point));
    const targets = manualIds.flatMap(move => {
      if (!puzzle.moving(state, move)?.[index]) return [];
      const b = hitTest.screen(projectPoint(rotate(point, puzzle.moves[move].n, 0.22)));
      const tangent = [b[0] - a[0], b[1] - a[1]];
      return Math.hypot(...tangent) > 0.35 ? [{ move, tangent }] : [];
    });
    return targets.length ? targets : null;
  },
  turn: (choices, { dx, dy }, event) => {
    const proj = ({ tangent }) => (dx * tangent[0] + dy * tangent[1]) / Math.hypot(...tangent);
    const best = choices.reduce((a, b) => (Math.abs(proj(a)) > Math.abs(proj(b)) ? a : b));
    let moveId = proj(best) < 0 ? puzzle.moves[best.move].inverse : best.move;
    if (event?.shiftKey) moveId = puzzle.moves[moveId].inverse;
    manual(moveId);
  },
  orbit(dx, dy) {
    yaw -= dx * 0.008;
    pitch = Math.max(-1.5, Math.min(1.5, pitch + dy * 0.008));
    syncCameraDataset();
    draw();
  },
});

canvas.onwheel = ev => {
  ev.preventDefault();
  distance = Math.max(2.2, Math.min(11, distance * Math.exp(ev.deltaY * 0.002)));
  syncCameraDataset();
  draw();
};

function draw() {
  if (!puzzle || !state) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(w * dpr);
  const height = Math.round(h * dpr);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  hitTest = canvasHitTest(w, h);
  const facing = [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)];
  const right = [Math.cos(yaw), -Math.sin(yaw), 0];
  const up = cross(right, facing);
  const eye = scale(facing, distance);
  const wide = w >= 680;
  const zoom = wide ? 2.0 : Math.min(1.45, (w / h) * 2.05);

  function project(p) {
    const z = distance - dot(p, facing);
    return [(dot(p, right) * zoom * h) / w, dot(p, up) * zoom + (wide ? 0 : 0.36 * z), z - 2, Math.max(0.05, z)];
  }
  projectPoint = project;

  const vertices = [];
  const surfaces = [];
  const addSurface = (clip, rgb) => {
    if (submitWebGL) {
      for (let i = 1; i + 1 < clip.length; i++) {
        for (const v of [clip[0], clip[i], clip[i + 1]]) vertices.push(...v, ...rgb);
      }
    } else {
      surfaces.push({ clip, rgb, z: clip.reduce((s, q) => s + q[3], 0) / clip.length });
    }
  };

  for (const { faces, vertices: localVerts, id: index } of drawnPieces) {
    const pose = state[index];
    const animated = preview && chosen?.[index];
    const posePoint = p => {
      const moved = puzzle.poseVector(p, pose);
      return animated ? rotate(moved, preview.n, preview.angle) : moved;
    };
    const posed = localVerts.map(posePoint);
    const projected = posed.map(project);
    for (const { ids, normal, color } of faces) {
      const n = posePoint(normal);
      if (dot(n, sub(eye, posed[ids[0]])) <= 0) continue;
      const baseColor = color === null ? PLASTIC_RGB : puzzle.palette[color];
      const rgb = scale(baseColor, 0.58 + 0.42 * Math.max(0, dot(n, [-0.33, 0.43, 0.84])));
      const clip = ids.map(i => projected[i]);
      if (!preview && color !== null) {
        hitTest.add(clip, { index, point: average(ids.map(i => posed[i])) });
      }
      addSurface(clip, rgb);
    }
  }

  if (submitWebGL) {
    submitWebGL(vertices);
    return;
  }
  if (!ctx2d) return;
  ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx2d.clearRect(0, 0, w, h);
  for (const { clip, rgb } of surfaces.sort((a, b) => b.z - a.z)) {
    ctx2d.beginPath();
    clip.forEach(([x, y, , z], i) => {
      const sx = ((1 + x / z) * w) / 2;
      const sy = ((1 - y / z) * h) / 2;
      if (i === 0) ctx2d.moveTo(sx, sy);
      else ctx2d.lineTo(sx, sy);
    });
    ctx2d.closePath();
    ctx2d.fillStyle = `rgb(${rgb.map(v => Math.round(v * 255)).join(',')})`;
    ctx2d.fill();
  }
}

const requestedId = new URL(window.location.href).searchParams.get('puzzle');
const initialPuzzle = BATCH_3_BY_ID.get(requestedId) || BATCH_3_PUZZLES[0];
puzzleSelect.value = initialPuzzle.id;
mountPuzzle(initialPuzzle, false);

new ResizeObserver(draw).observe(canvas);
