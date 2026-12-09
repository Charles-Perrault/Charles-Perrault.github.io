// Shared WebGL2 + 2D-canvas simulator UI for Cube Lab Gemini Shard 8 Batch 2.
// Direct pointer-drag turning, background/right-click orbit, wheel zoom,
// signed manual moves, scramble/undo/reset, and validated pose JSON. No solver.

import { bindCanvasTurns, canvasHitTest } from '../canvas-turn-gesture.mjs';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs';
import { add, average, cross, dot, pointKey, rotate, scale, sub } from './core.mjs';

function hexToRgb(hex) {
  if (!hex) return [0.14, 0.16, 0.20];
  return [
    parseInt(hex.slice(0, 2), 16) / 255,
    parseInt(hex.slice(2, 4), 16) / 255,
    parseInt(hex.slice(4, 6), 16) / 255,
  ];
}

function buildDrawnPieces(pieces) {
  return pieces.map(({ id, faces, center }) => {
    const ids = new Map();
    const vertices = [];
    const intern = (v) => {
      const k = pointKey(v);
      if (!ids.has(k)) {
        ids.set(k, vertices.length);
        vertices.push(add(scale(v, 0.978), scale(center, 0.022)));
      }
      return ids.get(k);
    };
    return {
      id,
      vertices,
      faces: faces.map((f) => ({
        ids: f.points.map(intern),
        normal: f.normal,
        rgb: hexToRgb(f.color),
        painted: f.color !== null,
      })),
    };
  });
}

export function mountBatch2PuzzleApp(initialPuzzle) {
  const get = (id) => document.getElementById(id);
  const canvas = get('cube-canvas');
  const submitGl = depthRenderer(canvas);
  const ctx2d = submitGl ? null : canvas.getContext('2d');

  let puzzle = initialPuzzle;
  let drawnPieces = [];
  let manualIds = [];
  let buttons = [];
  let state = initialPuzzle.home();
  let preview = null;
  let chosen = null;
  let statusText = '';

  let rate = 18;
  let yaw = 0.56;
  let pitch = 0.34;
  let distance = 3.9;
  let hitTest = null;
  let projectPoint = null;

  const undoBtn = get('undo');
  const undoScramble = reverseButton(get('scramble'), () => {
    statusText = '';
    tape.undo();
  });

  const tape = scramblePlayback({
    trackHistory: true,
    invert: (id) => puzzle.moves[id].inverse,
    speed: () => rate,
    render: draw,
    apply(mId) {
      const next = puzzle.turn(state, mId);
      if (next) {
        state = next;
        return true;
      }
      statusText = 'This cut is blocked.';
      return false;
    },
    preview(id, f) {
      preview = id == null ? null : { n: puzzle.moves[id].n, angle: puzzle.moves[id].angle * f };
      chosen = id == null ? null : puzzle.moving(state, id);
    },
    update(view) {
      updateControls(view);
    },
  });

  function updateControls({
    playing = tape.playing,
    paused = false,
    historyLength = tape.historyLength,
    cursor = tape.cursor,
    total = tape.total,
  } = {}) {
    const isSolved = puzzle.solved(state);
    get('scramble').disabled = playing;
    get('instant').disabled = playing;
    undoBtn.disabled = playing || !historyLength;
    undoScramble.disabled = playing || !historyLength;
    get('pause').hidden = !playing;
    get('pause').textContent = paused ? 'Resume' : 'Pause';
    get('stop').disabled = !playing;

    buttons.forEach((btn, idx) => {
      btn.disabled = playing || !puzzle.canTurn(state, manualIds[idx]);
    });

    const pill = get('cube-status');
    pill.textContent = paused ? 'Paused' : playing ? 'Turning' : isSolved ? 'Solved' : 'Scrambled';
    pill.dataset.scrambled = String(!isSolved);

    get('moves-applied').textContent = historyLength.toLocaleString();
    get('piece-count').textContent = puzzle.pieces.length.toLocaleString();
    get('legal-count').textContent = puzzle.legal(state).length.toLocaleString();
    get('status-message').textContent =
      statusText || (playing ? `Move ${cursor}/${total}` : 'Ready — drag a piece to turn its layer, or drag background to orbit.');
  }

  function setActivePuzzle(nextPuzzle) {
    puzzle = nextPuzzle;
    state = puzzle.home();
    preview = null;
    chosen = null;
    statusText = '';
    drawnPieces = buildDrawnPieces(puzzle.pieces);

    manualIds = puzzle.moves.flatMap((m, i) => (m.steps === 1 ? [i] : []));
    const bar = get('face-buttons');
    bar.replaceChildren();
    buttons = manualIds.map((id) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = puzzle.moves[id].label;
      btn.title = `${puzzle.moves[id].label} (Shift+click for ${puzzle.moves[puzzle.moves[id].inverse].label})`;
      btn.onclick = (e) => playManual(e.shiftKey ? puzzle.moves[id].inverse : id);
      bar.append(btn);
      return btn;
    });

    get('puzzle-title').textContent = puzzle.name;
    const tag = puzzle.shardIndex != null ? `[${puzzle.shardIndex}]` : 'Literal XML';
    get('puzzle-meta').textContent = `${tag} · Simulator only [4676, 5260)`;
    if (get('pinned-xml-path')) get('pinned-xml-path').textContent = puzzle.xmlPath || '';
    if (get('pinned-xml-sha')) get('pinned-xml-sha').textContent = puzzle.xmlSha256 ? `SHA-256: ${puzzle.xmlSha256}` : '';

    tape.clear();
    tape.reset();
    updateControls();
    draw();
  }

  function playManual(moveId) {
    if (tape.playing || !puzzle.canTurn(state, moveId)) return;
    statusText = '';
    tape.clear();
    tape.start([moveId], false, true);
  }

  function runScramble(instant, count = 18) {
    if (tape.playing) return;
    const seq = [];
    let ahead = state;
    for (let i = 0; i < count; i++) {
      const all = puzzle.legal(ahead);
      const prev = seq.at(-1);
      const options = all.filter((id) => id !== prev && puzzle.moves[id].inverse !== prev);
      const pool = options.length ? options : all;
      if (!pool.length) break;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const next = puzzle.turn(ahead, pick);
      if (i === count - 1 && puzzle.solved(next)) {
        const alt = pool.find((id) => !puzzle.solved(puzzle.turn(ahead, id)));
        if (alt !== undefined) {
          seq.push(alt);
          break;
        }
      }
      seq.push(pick);
      ahead = next;
    }
    statusText = '';
    tape.clear();
    tape.start(seq, instant, true);
  }

  get('scramble').onclick = () => runScramble(false, Number(get('scramble').dataset.length) || 18);
  get('instant').onclick = () => runScramble(true, 18);
  undoBtn.onclick = () => {
    if (!tape.playing) {
      statusText = '';
      tape.undo();
    }
  };
  get('pause').onclick = () => tape.togglePause();
  get('stop').onclick = () => {
    tape.clear();
    statusText = 'Stopped';
    updateControls();
    draw();
  };
  get('reset').onclick = () => {
    tape.clear();
    state = puzzle.home();
    statusText = '';
    tape.reset();
    updateControls();
    draw();
  };
  get('view').onclick = () => {
    yaw = 0.56;
    pitch = 0.34;
    distance = 3.9;
    draw();
  };
  get('turn-speed').oninput = (e) => {
    const n = Number(e.target.value);
    if (n > 0) {
      rate = n;
      get('speed-rate').textContent = `${n}/s`;
    }
  };

  if (get('export-state')) {
    get('export-state').onclick = () => {
      get('state-json').value = JSON.stringify(state);
      statusText = 'Exported exact frame IDs.';
      updateControls();
    };
  }
  if (get('import-state')) {
    get('import-state').onclick = () => {
      if (tape.playing) return;
      try {
        const parsed = JSON.parse(get('state-json').value);
        if (!puzzle.validState(parsed)) throw new Error('Invalid or colliding frame state');
        tape.clear();
        tape.reset();
        state = parsed;
        statusText = 'Imported state.';
        updateControls();
        draw();
      } catch (err) {
        statusText = `Import rejected: ${err.message}`;
        updateControls();
      }
    };
  }

  bindCanvasTurns(canvas, {
    direct: true,
    pick(x, y) {
      if (tape.playing) return null;
      const hit = hitTest?.hit(x, y);
      if (!hit) return null;
      const { point, index } = hit;
      const a = hitTest.screen(projectPoint(point));
      const targets = manualIds.flatMap((move) => {
        if (!puzzle.moving(state, move)?.[index]) return [];
        const b = hitTest.screen(projectPoint(rotate(point, puzzle.moves[move].n, 0.2)));
        const tangent = [b[0] - a[0], b[1] - a[1]];
        return Math.hypot(tangent[0], tangent[1]) > 0.35 ? [{ move, tangent }] : [];
      });
      return targets.length ? targets : null;
    },
    turn(choices, { dx, dy }) {
      const proj = ({ tangent }) => (dx * tangent[0] + dy * tangent[1]) / Math.hypot(tangent[0], tangent[1]);
      const best = choices.reduce((a, b) => (Math.abs(proj(a)) >= Math.abs(proj(b)) ? a : b));
      playManual(proj(best) < 0 ? puzzle.moves[best.move].inverse : best.move);
    },
    orbit(dx, dy) {
      yaw -= dx * 0.008;
      pitch = Math.max(-1.48, Math.min(1.48, pitch + dy * 0.008));
      draw();
    },
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    distance = Math.max(2.1, Math.min(9.0, distance * Math.exp(e.deltaY * 0.0016)));
    draw();
  }, { passive: false });

  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    hitTest = canvasHitTest(w, h);
    const facing = [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)];
    const right = [Math.cos(yaw), -Math.sin(yaw), 0];
    const up = cross(right, facing);
    const eye = scale(facing, distance);
    const zoom = 2.05;

    function project(p) {
      const z = Math.max(0.25, distance - dot(p, facing));
      return [(dot(p, right) * zoom * h) / w, dot(p, up) * zoom, z - 1.6, z];
    }
    projectPoint = project;

    const glVerts = [];
    const surfaces2d = [];

    for (const { id: index, vertices, faces } of drawnPieces) {
      const frameId = state[index];
      const anim = preview && chosen?.[index];
      const posePt = (p) => {
        const moved = puzzle.poseVector(p, frameId);
        return anim ? rotate(moved, preview.n, preview.angle) : moved;
      };
      const posed = vertices.map(posePt);
      const projected = posed.map(project);

      for (const { ids, normal, rgb, painted } of faces) {
        const n = posePt(normal);
        if (dot(n, sub(eye, posed[ids[0]])) <= 0) continue;
        const shade = painted
          ? 0.57 + 0.43 * Math.max(0, dot(n, [-0.33, 0.43, 0.84]))
          : 0.45 + 0.25 * Math.max(0, dot(n, [-0.33, 0.43, 0.84]));
        const shaded = scale(rgb, shade);
        const clip = ids.map((i) => projected[i]);
        if (!preview && painted) {
          hitTest.add(clip, { index, point: average(ids.map((i) => posed[i])) });
        }
        if (submitGl) {
          for (let i = 1; i + 1 < clip.length; i++) {
            for (const v of [clip[0], clip[i], clip[i + 1]]) {
              glVerts.push(v[0], v[1], v[2], v[3], shaded[0], shaded[1], shaded[2]);
            }
          }
        } else {
          surfaces2d.push({ clip, rgb: shaded, z: clip.reduce((s, q) => s + q[3], 0) / clip.length });
        }
      }
    }

    if (submitGl) {
      submitGl(glVerts);
      return;
    }
    if (!ctx2d) return;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, w, h);
    for (const { clip, rgb } of surfaces2d.sort((a, b) => b.z - a.z)) {
      ctx2d.beginPath();
      clip.forEach(([x, y, , z], idx) => {
        const sx = ((1 + x / z) * w) / 2, sy = ((1 - y / z) * h) / 2;
        if (idx === 0) ctx2d.moveTo(sx, sy);
        else ctx2d.lineTo(sx, sy);
      });
      ctx2d.closePath();
      ctx2d.fillStyle = `rgb(${rgb.map((v) => Math.round(v * 255)).join(',')})`;
      ctx2d.fill();
    }
  }

  new ResizeObserver(draw).observe(canvas);
  setActivePuzzle(initialPuzzle);
  return { setActivePuzzle };
}
