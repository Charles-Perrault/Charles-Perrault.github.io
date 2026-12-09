// Shared 3D WebGL2 + Canvas2D renderer, perspective camera, occlusion hit-test,
// and real desktop pointer-drag turn controller for Shard 3/10 (k=2), Batch 2.
// Pure original code; no solver.

import {
  add, sub, scale, dot, cross,
  applyPose, applyPoseNormal,
  axisAngleMat3, mat3Vec,
  movingPiecesForMove,
} from './rigid-box-engine.mjs';

// Map pCubes Z-up world coordinates [x, y, z] -> Y-up camera space [x, z, -y]
export const toViewSpace = ([x, y, z]) => [x, z, -y];

export function createPerspectiveCamera(yaw, pitch, radius, zoom, unitPx, cx, cy) {
  const forward = [
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  ];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = cross(forward, right);
  const baseDist = (radius * 5.7) / Math.sqrt(3);
  const distance = Math.max((radius * 3.1) / Math.sqrt(3), baseDist / zoom);
  const focal = unitPx * distance * zoom;
  const eye = scale(forward, distance);

  return {
    eye,
    forward,
    right,
    up,
    distance,
    focal,
    project(viewPoint) {
      const denom = Math.max(0.05, distance - dot(viewPoint, forward));
      const factor = focal / denom;
      return [
        cx + factor * dot(viewPoint, right),
        cy - factor * dot(viewPoint, up),
        denom,
      ];
    },
  };
}

function createWebGLDepthProgram(canvas) {
  let gl = null;
  try {
    gl = canvas.getContext('webgl2', { antialias: true });
  } catch {
    return null;
  }
  if (!gl) return null;

  const vsSrc = `#version 300 es
layout(location=0) in vec4 a_pos;
layout(location=1) in vec3 a_col;
out vec3 v_col;
void main() { gl_Position = a_pos; v_col = a_col; }`;

  const fsSrc = `#version 300 es
precision mediump float;
in vec3 v_col;
out vec4 outColor;
void main() { outColor = vec4(v_col, 1.0); }`;

  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vsSrc], [gl.FRAGMENT_SHADER, fsSrc]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
    gl.attachShader(prog, sh);
    gl.deleteShader(sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
  gl.enable(gl.DEPTH_TEST);

  return verts => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (verts.length > 0) {
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, verts.length / 7);
    }
  };
}

function createHitBuffer(width, height) {
  const tris = [];
  const toScreen = ([cx, cy, , w]) => [((1 + cx / w) * width) / 2, ((1 - cy / w) * height) / 2, 1 / w];

  return {
    addQuadOrFan(clipVerts, payload) {
      if (clipVerts.some(v => v[3] <= 0.02)) return;
      const pts = clipVerts.map(toScreen);
      for (let i = 1; i + 1 < pts.length; i++) {
        tris.push([pts[0], pts[i], pts[i + 1], payload]);
      }
    },
    pick(x, y) {
      let bestInvW = 0;
      let best = null;
      for (const [a, b, c, payload] of tris) {
        const ux = b[0] - a[0], uy = b[1] - a[1];
        const vx = c[0] - a[0], vy = c[1] - a[1];
        const det = ux * vy - uy * vx;
        if (Math.abs(det) < 1e-8) continue;
        const px = x - a[0], py = y - a[1];
        const s = (px * vy - py * vx) / det;
        const t = (ux * py - uy * px) / det;
        const r = 1 - s - t;
        if (r < -1e-6 || s < -1e-6 || t < -1e-6) continue;
        const invW = r * a[2] + s * b[2] + t * c[2];
        if (invW > bestInvW) {
          bestInvW = invW;
          best = payload;
        }
      }
      return best;
    },
  };
}

const DARK_PLASTIC = [0.11, 0.13, 0.165];
const LIGHT_DIR = [-0.34, 0.76, 0.55];

function spinWorldPoint(pt, base, axisNorm, theta) {
  const R = axisAngleMat3(axisNorm, theta);
  return add(base, mat3Vec(R, sub(pt, base)));
}

function spinWorldNormal(n, axisNorm, theta) {
  return mat3Vec(axisAngleMat3(axisNorm, theta), n);
}

export function computeViewportCamera(canvas, puzzle, cameraState) {
  const w = Math.max(1, canvas.clientWidth || 800);
  const h = Math.max(1, canvas.clientHeight || 600);
  const mobile = w <= 760;
  const cx = mobile ? w * 0.5 : (w - 310) * 0.5;
  const cy = mobile ? h * 0.38 : h * 0.5;
  const availW = mobile ? w * 0.42 : Math.max(180, (w - 310) * 0.36);
  const availH = mobile ? h * 0.28 : h * 0.38;
  const unitPx = Math.min(availW, availH) / Math.max(0.25, puzzle.radius);
  return createPerspectiveCamera(
    cameraState.yaw,
    cameraState.pitch,
    Math.max(0.25, puzzle.radius * 1.65),
    cameraState.zoom,
    unitPx * Math.max(0.25, puzzle.radius),
    cx,
    cy,
  );
}

export function createShardRenderer(canvas, { canInteract, onManualMove }) {
  const drawGl = createWebGLDepthProgram(canvas);
  const ctx2d = drawGl ? null : canvas.getContext('2d');

  let puzzle = null;
  let state = null;
  let preview = null;
  const camera = { yaw: -0.62, pitch: 0.54, zoom: 1.0 };
  let hitBuffer = null;
  let currentProjection = null;
  let pointerState = null;

  function setPuzzle(nextPuzzle, nextState) {
    puzzle = nextPuzzle;
    state = nextState;
    preview = null;
    if (nextPuzzle?.defaultCamera) {
      Object.assign(camera, nextPuzzle.defaultCamera);
    }
    draw(state, null);
  }

  function candidateMovesAtHit(hit) {
    if (!puzzle || !state || !hit || !currentProjection) return [];
    const { pieceId, worldCenter } = hit;
    const out = [];
    for (const move of puzzle.moves) {
      if (move.sign !== 1) continue;
      const mask = movingPiecesForMove(puzzle, state, move.id);
      if (!mask || !mask[pieceId]) continue;
      const pMinus = toViewSpace(spinWorldPoint(worldCenter, move.base, move.axisNorm, -0.06 * Math.sign(move.radians)));
      const pPlus = toViewSpace(spinWorldPoint(worldCenter, move.base, move.axisNorm, 0.06 * Math.sign(move.radians)));
      const sA = currentProjection.project(pMinus);
      const sB = currentProjection.project(pPlus);
      const tx = sB[0] - sA[0];
      const ty = sB[1] - sA[1];
      const mag = Math.hypot(tx, ty);
      if (mag > 0.75) {
        out.push({ posMoveId: move.id, negMoveId: move.inverse, tangent: [tx, ty], mag });
      }
    }
    return out;
  }

  canvas.addEventListener('pointerdown', event => {
    if (pointerState || !event.isPrimary || (event.button !== 0 && event.button !== 2)) return;
    const rect = canvas.getBoundingClientRect();
    const lx = event.clientX - rect.left;
    const ly = event.clientY - rect.top;
    const hit = event.button === 0 && canInteract() ? hitBuffer?.pick(lx, ly) : null;
    const choices = hit?.isColored ? candidateMovesAtHit(hit) : [];
    pointerState = {
      id: event.pointerId,
      button: event.button,
      turnMode: event.button === 0 && Boolean(hit?.isColored),
      choices,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
    };
    canvas.focus?.({ preventScroll: true });
    try { canvas.setPointerCapture(event.pointerId); } catch {}
  });

  canvas.addEventListener('pointermove', event => {
    if (!pointerState || pointerState.id !== event.pointerId) return;
    const dx = event.clientX - pointerState.lastX;
    const dy = event.clientY - pointerState.lastY;
    pointerState.lastX = event.clientX;
    pointerState.lastY = event.clientY;
    if (!pointerState.turnMode) {
      camera.yaw -= dx * 0.008;
      camera.pitch = Math.max(-1.52, Math.min(1.52, camera.pitch + dy * 0.008));
      draw(state, preview);
    }
  });

  canvas.addEventListener('pointerup', event => {
    if (!pointerState || pointerState.id !== event.pointerId) return;
    const active = pointerState;
    pointerState = null;
    const dx = event.clientX - active.startX;
    const dy = event.clientY - active.startY;
    const dist = Math.hypot(dx, dy);
    if (active.turnMode && dist >= 10 && active.choices.length > 0 && canInteract()) {
      let best = active.choices[0];
      let bestProjAbs = -1;
      let bestSign = 1;
      for (const ch of active.choices) {
        const dotVal = (dx * ch.tangent[0] + dy * ch.tangent[1]) / ch.mag;
        if (Math.abs(dotVal) > bestProjAbs) {
          bestProjAbs = Math.abs(dotVal);
          best = ch;
          bestSign = dotVal >= 0 ? 1 : -1;
        }
      }
      onManualMove(bestSign >= 0 ? best.posMoveId : best.negMoveId);
    }
  });

  const cancelPointer = event => {
    if (pointerState?.id === event.pointerId) pointerState = null;
  };
  canvas.addEventListener('pointercancel', cancelPointer);
  canvas.addEventListener('lostpointercapture', cancelPointer);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    camera.zoom = Math.max(0.5, Math.min(2.6, camera.zoom * Math.exp(-event.deltaY * 0.0014)));
    draw(state, preview);
  }, { passive: false });

  function draw(nextState = state, nextPreview = preview) {
    if (!puzzle || !nextState) return;
    state = nextState;
    preview = nextPreview;

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    currentProjection = computeViewportCamera(canvas, puzzle, camera);
    hitBuffer = createHitBuffer(w, h);

    const activeMove = preview ? puzzle.moves[preview.moveId] : null;
    const activeMask = activeMove ? movingPiecesForMove(puzzle, state, preview.moveId) : null;
    const activeTheta = activeMove ? activeMove.radians * preview.fraction : 0;

    const toClip = viewPt => {
      const [sx, sy, depth] = currentProjection.project(viewPt);
      return [((sx / w) * 2 - 1) * depth, (1 - (sy / h) * 2) * depth, depth - 0.8, depth];
    };

    const glVerts = [];
    const surfaces2d = [];
    const stickerLift = Math.max(0.0006, puzzle.radius * 0.0018);

    for (let id = 0; id < puzzle.pieces.length; id++) {
      const piece = puzzle.pieces[id];
      const pose = state.poses[id];
      const isSpinning = Boolean(activeMask?.[id]);

      const mapWorldPt = p => {
        const wp = applyPose(pose, p);
        return isSpinning ? spinWorldPoint(wp, activeMove.base, activeMove.axisNorm, activeTheta) : wp;
      };
      const mapWorldNorm = n => {
        const wn = applyPoseNormal(pose, n);
        return isSpinning ? spinWorldNormal(wn, activeMove.axisNorm, activeTheta) : wn;
      };

      for (const face of piece.faces) {
        const worldNorm = mapWorldNorm(face.normal);
        const viewNorm = toViewSpace(worldNorm);
        const worldMid = mapWorldPt(face.center);
        const viewMid = toViewSpace(worldMid);

        if (dot(viewNorm, sub(currentProjection.eye, viewMid)) <= 0) continue;

        const shade = 0.62 + 0.36 * Math.max(0, dot(viewNorm, LIGHT_DIR));
        const bodyClip = face.points.map(p => toClip(toViewSpace(mapWorldPt(p))));
        const bodyInk = DARK_PLASTIC.map(c => c * shade);

        hitBuffer.addQuadOrFan(bodyClip, {
          pieceId: id,
          worldCenter: worldMid,
          isColored: Boolean(face.color),
        });

        if (drawGl) {
          for (let i = 1; i + 1 < bodyClip.length; i++) {
            for (const cv of [bodyClip[0], bodyClip[i], bodyClip[i + 1]]) {
              glVerts.push(cv[0], cv[1], cv[2], cv[3], bodyInk[0], bodyInk[1], bodyInk[2]);
            }
          }
        } else {
          surfaces2d.push({ clip: bodyClip, ink: bodyInk, z: dot(viewMid, currentProjection.forward) });
        }

        if (face.color) {
          const liftVec = scale(worldNorm, stickerLift);
          const stickerClip = face.stickerPoints.map(p => toClip(toViewSpace(add(mapWorldPt(p), liftVec))));
          const stickerInk = face.color.map(c => Math.min(1, c * (0.68 + 0.32 * Math.max(0, dot(viewNorm, LIGHT_DIR)))));

          hitBuffer.addQuadOrFan(stickerClip, {
            pieceId: id,
            worldCenter: worldMid,
            isColored: true,
          });

          if (drawGl) {
            for (let i = 1; i + 1 < stickerClip.length; i++) {
              for (const cv of [stickerClip[0], stickerClip[i], stickerClip[i + 1]]) {
                glVerts.push(cv[0], cv[1], cv[2], cv[3], stickerInk[0], stickerInk[1], stickerInk[2]);
              }
            }
          } else {
            surfaces2d.push({ clip: stickerClip, ink: stickerInk, z: dot(viewMid, currentProjection.forward) + 1e-4 });
          }
        }
      }
    }

    if (drawGl) {
      drawGl(glVerts);
      return;
    }
    if (!ctx2d) return;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, w, h);
    surfaces2d.sort((a, b) => a.z - b.z);
    for (const { clip, ink } of surfaces2d) {
      ctx2d.beginPath();
      for (let i = 0; i < clip.length; i++) {
        const [cx, cy, , cw] = clip[i];
        const sx = ((1 + cx / cw) * w) / 2;
        const sy = ((1 - cy / cw) * h) / 2;
        if (i === 0) ctx2d.moveTo(sx, sy);
        else ctx2d.lineTo(sx, sy);
      }
      ctx2d.closePath();
      const css = `rgb(${ink.map(v => Math.round(v * 255)).join(',')})`;
      ctx2d.fillStyle = css;
      ctx2d.fill();
      ctx2d.strokeStyle = css;
      ctx2d.lineWidth = 0.45;
      ctx2d.stroke();
    }
  }

  return {
    setPuzzle,
    draw,
    getCamera: () => ({ ...camera }),
    resetView() {
      if (puzzle?.defaultCamera) Object.assign(camera, puzzle.defaultCamera);
      else Object.assign(camera, { yaw: -0.62, pitch: 0.54, zoom: 1.0 });
      draw(state, preview);
    },
  };
}
