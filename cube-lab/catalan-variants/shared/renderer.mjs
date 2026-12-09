// WebGL depth-buffered 3D renderer (with automatic Canvas 2D fallback),
// barycentric 1/w screen-space hit-testing, and direct pointer-drag turn gesture
// for static-axis polyhedral twisty puzzles (Batch 2).

import {
  rotatePointAroundOriginAxis,
  transformDirection,
  transformPoint,
  vCross,
  vDot,
  vMean,
  vNorm,
  vScale,
  vSub,
} from './math3d.mjs';

function createWebGLBackend(canvas) {
  let gl = null;
  try {
    gl = canvas.getContext('webgl', { antialias: true, depth: true, alpha: false });
  } catch {
    gl = null;
  }
  if (!gl) return null;

  const vsSrc = `
    attribute vec4 aPos;
    attribute vec3 aColor;
    varying vec3 vColor;
    void main() {
      gl_Position = aPos;
      vColor = aColor;
    }
  `;
  const fsSrc = `
    precision mediump float;
    varying vec3 vColor;
    void main() {
      gl_FragColor = vec4(vColor, 1.0);
    }
  `;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

  const buffer = gl.createBuffer();
  const aPos = gl.getAttribLocation(prog, 'aPos');
  const aColor = gl.getAttribLocation(prog, 'aColor');

  return (floats, width, height) => {
    gl.viewport(0, 0, width, height);
    gl.clearColor(0.055, 0.071, 0.098, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    if (!floats.length) return;

    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(floats), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 4, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(aColor);
    gl.vertexAttribPointer(aColor, 3, gl.FLOAT, false, 28, 16);
    gl.drawArrays(gl.TRIANGLES, 0, floats.length / 7);
  };
}

function buildCamera(yaw, pitch, radius, zoom, width, height) {
  const forward = [
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  ];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = vCross(forward, right);
  const baseDist = (radius * 5.1) / Math.sqrt(3);
  const distance = Math.max((radius * 2.8) / Math.sqrt(3), baseDist / zoom);
  const unit = Math.min(width, height) * 0.43;
  const focal = unit * (distance / radius) * 0.56 * zoom;
  const eye = vScale(forward, distance);
  const cx = width * 0.5;
  const cy = height * 0.5;

  return {
    eye,
    forward,
    project(p) {
      const z = Math.max(0.05, distance - vDot(p, forward));
      const f = focal / z;
      return [cx + f * vDot(p, right), cy - f * vDot(p, up), z];
    },
    clip(p, depthBias = 0) {
      const [sx, sy, z] = this.project(p);
      const zb = z + depthBias;
      return [((sx / width) * 2 - 1) * zb, (1 - (sy / height) * 2) * zb, zb - radius * 2.2, zb];
    },
  };
}

function createHitBuffer(width, height) {
  const tris = [];
  const toScreen = ([x, y, , w]) => [((1 + x / w) * width) / 2, ((1 - y / w) * height) / 2, 1 / w];

  return {
    addPolygon(clipVerts, payload) {
      if (clipVerts.length < 3 || clipVerts.some((c) => c[3] <= 0.02)) return;
      const pts = clipVerts.map(toScreen);
      for (let i = 1; i + 1 < pts.length; i++) {
        tris.push([pts[0], pts[i], pts[i + 1], payload]);
      }
    },
    pick(x, y) {
      let bestInvW = 0;
      let winner = null;
      for (const [a, b, c, payload] of tris) {
        const ux = b[0] - a[0], uy = b[1] - a[1];
        const vx = c[0] - a[0], vy = c[1] - a[1];
        const det = ux * vy - uy * vx;
        if (Math.abs(det) < 1e-8) continue;
        const px = x - a[0], py = y - a[1];
        const u = (px * vy - py * vx) / det;
        const v = (ux * py - uy * px) / det;
        const w = 1 - u - v;
        if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
        const invW = w * a[2] + u * b[2] + v * c[2];
        if (invW > bestInvW) {
          bestInvW = invW;
          winner = payload;
        }
      }
      return winner;
    },
  };
}

export function bindStaticPolyhedralRenderer(canvas, simulator, { onMoveCommitted }) {
  const gpuDraw = createWebGLBackend(canvas);
  const ctx2d = gpuDraw ? null : canvas.getContext('2d');
  const camera = { yaw: 0.62, pitch: 0.42, zoom: 1.0 };
  const lightDir = vNorm([-0.34, 0.76, 0.55]);
  const plasticBase = [0.11, 0.132, 0.17];

  let lastHits = null;
  let lastCam = null;
  let preview = null;
  let pointerState = null;

  const shells = simulator.homeParts.map((part) =>
    part.faces.map((f) => {
      const fc = vMean(f.points);
      const inset = f.rgb
        ? f.points.map((p) => [
            0.942 * p[0] + 0.058 * fc[0],
            0.942 * p[1] + 0.058 * fc[1],
            0.942 * p[2] + 0.058 * fc[2],
          ])
        : null;
      return {
        bodyPoints: f.points,
        stickerPoints: inset,
        center: fc,
        normal: f.normal,
        rgb: f.rgb,
      };
    })
  );

  function draw() {
    const cssW = Math.max(1, canvas.clientWidth || 640);
    const cssH = Math.max(1, canvas.clientHeight || 480);
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round(cssH * dpr);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }

    const cam = buildCamera(camera.yaw, camera.pitch, simulator.boundingRadius, camera.zoom, cssW, cssH);
    lastCam = cam;
    const hits = createHitBuffer(cssW, cssH);

    const floats = [];
    const polys = [];

    for (let pid = 0; pid < simulator.homeParts.length; pid++) {
      const pose = simulator.poses[pid];
      const moving = Boolean(preview?.movingMask?.[pid]);
      const mapPt = (p) => {
        const wp = transformPoint(pose, p);
        return moving ? rotatePointAroundOriginAxis(wp, preview.norm, preview.angle) : wp;
      };
      const mapDir = (d) => {
        const wd = transformDirection(pose, d);
        return moving ? rotatePointAroundOriginAxis(wd, preview.norm, preview.angle) : wd;
      };

      for (const face of shells[pid]) {
        const wc = mapPt(face.center);
        const wn = mapDir(face.normal);
        if (vDot(wn, vSub(cam.eye, wc)) <= 0) continue;

        const diff = Math.max(0, vDot(wn, lightDir));
        const bodyInk = plasticBase.map((c) => c * (0.62 + 0.38 * diff));
        const bodyClip = face.bodyPoints.map((p) => cam.clip(mapPt(p), 0));

        hits.addPolygon(bodyClip, {
          partId: pid,
          worldPoint: wc,
          painted: Boolean(face.rgb),
        });

        if (gpuDraw) {
          for (let i = 1; i + 1 < bodyClip.length; i++) {
            for (const vtx of [bodyClip[0], bodyClip[i], bodyClip[i + 1]]) {
              floats.push(vtx[0], vtx[1], vtx[2], vtx[3], bodyInk[0], bodyInk[1], bodyInk[2]);
            }
          }
        } else {
          polys.push({ clip: bodyClip, ink: bodyInk, depth: vDot(wc, cam.forward) });
        }

        if (face.rgb && face.stickerPoints) {
          const stickerClip = face.stickerPoints.map((p) =>
            cam.clip(mapPt(p), -simulator.boundingRadius * 0.0035)
          );
          const stickerInk = face.rgb.map((c) => Math.min(1, c * (0.68 + 0.34 * diff)));
          if (gpuDraw) {
            for (let i = 1; i + 1 < stickerClip.length; i++) {
              for (const vtx of [stickerClip[0], stickerClip[i], stickerClip[i + 1]]) {
                floats.push(vtx[0], vtx[1], vtx[2], vtx[3], stickerInk[0], stickerInk[1], stickerInk[2]);
              }
            }
          } else {
            polys.push({ clip: stickerClip, ink: stickerInk, depth: vDot(wc, cam.forward) + 1e-4 });
          }
        }
      }
    }

    lastHits = hits;
    if (gpuDraw) {
      gpuDraw(floats, pxW, pxH);
      return;
    }
    if (!ctx2d) return;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.fillStyle = '#0e1219';
    ctx2d.fillRect(0, 0, cssW, cssH);
    polys.sort((a, b) => a.depth - b.depth);
    for (const poly of polys) {
      ctx2d.beginPath();
      for (let i = 0; i < poly.clip.length; i++) {
        const [x, y, , w] = poly.clip[i];
        const sx = ((1 + x / w) * cssW) / 2;
        const sy = ((1 - y / w) * cssH) / 2;
        if (i === 0) ctx2d.moveTo(sx, sy);
        else ctx2d.lineTo(sx, sy);
      }
      ctx2d.closePath();
      const col = `rgb(${poly.ink.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')})`;
      ctx2d.fillStyle = col;
      ctx2d.fill();
      ctx2d.strokeStyle = col;
      ctx2d.lineWidth = 0.45;
      ctx2d.stroke();
    }
  }

  function buildDragCandidates(hit) {
    if (!hit || !lastCam) return [];
    const p0 = lastCam.project(hit.worldPoint);
    const legal = simulator.legalMoves();
    const maskByRotor = new Map();
    const out = [];

    for (const move of legal) {
      let cls = maskByRotor.get(move.rotorId);
      if (!cls) {
        cls = simulator.classifyRotorParts(move.rotorId);
        maskByRotor.set(move.rotorId, cls);
      }
      if (cls.blocked || !cls.movingMask[hit.partId]) continue;

      const norm = simulator.axes[move.axisIndex].norm;
      const sample = rotatePointAroundOriginAxis(hit.worldPoint, norm, 0.08 * move.direction);
      const p1 = lastCam.project(sample);
      const tx = p1[0] - p0[0];
      const ty = p1[1] - p0[1];
      const tLen = Math.hypot(tx, ty);
      if (tLen < 0.75) continue;

      out.push({ move, movingMask: cls.movingMask, norm, tx, ty, tLen });
    }
    return out;
  }

  function matchCandidate(candidates, dx, dy) {
    const dLen = Math.hypot(dx, dy);
    if (dLen < 1e-6 || !candidates.length) return null;
    let best = null;
    let bestCos = -Infinity;
    for (const c of candidates) {
      const cos = (dx * c.tx + dy * c.ty) / (dLen * c.tLen);
      if (cos > bestCos) {
        bestCos = cos;
        best = { ...c, cos, projPx: (dx * c.tx + dy * c.ty) / c.tLen };
      }
    }
    return best && best.cos > 0.15 ? best : null;
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (pointerState || !ev.isPrimary || (ev.button !== 0 && ev.button !== 2)) return;
    const rect = canvas.getBoundingClientRect();
    const hit = ev.button === 0 && !ev.altKey
      ? lastHits?.pick(ev.clientX - rect.left, ev.clientY - rect.top)
      : null;
    const candidates = hit ? buildDragCandidates(hit) : [];
    pointerState = {
      pointerId: ev.pointerId,
      mode: candidates.length ? 'turn' : 'orbit',
      startX: ev.clientX,
      startY: ev.clientY,
      lastX: ev.clientX,
      lastY: ev.clientY,
      candidates,
    };
    try {
      canvas.setPointerCapture(ev.pointerId);
    } catch {
      // Synthetic CDP mouse events continue cleanly
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!pointerState || pointerState.pointerId !== ev.pointerId) return;
    const stepX = ev.clientX - pointerState.lastX;
    const stepY = ev.clientY - pointerState.lastY;
    pointerState.lastX = ev.clientX;
    pointerState.lastY = ev.clientY;

    if (pointerState.mode === 'orbit') {
      camera.yaw -= stepX * 0.008;
      camera.pitch = Math.max(-1.5, Math.min(1.5, camera.pitch + stepY * 0.008));
      draw();
      return;
    }

    const dx = ev.clientX - pointerState.startX;
    const dy = ev.clientY - pointerState.startY;
    if (Math.hypot(dx, dy) < 5) {
      preview = null;
      draw();
      return;
    }
    const chosen = matchCandidate(pointerState.candidates, dx, dy);
    preview = chosen
      ? {
          movingMask: chosen.movingMask,
          norm: chosen.norm,
          angle: chosen.move.angle * Math.max(0, Math.min(1, chosen.projPx / 64)),
        }
      : null;
    draw();
  });

  function endPointer(ev, commit) {
    if (!pointerState || pointerState.pointerId !== ev.pointerId) return;
    const st = pointerState;
    pointerState = null;
    preview = null;

    if (commit && st.mode === 'turn') {
      const dx = ev.clientX - st.startX;
      const dy = ev.clientY - st.startY;
      if (Math.hypot(dx, dy) >= 10) {
        const chosen = matchCandidate(st.candidates, dx, dy);
        if (chosen) {
          onMoveCommitted(chosen.move);
          return;
        }
      }
    }
    draw();
  }

  canvas.addEventListener('pointerup', (ev) => endPointer(ev, true));
  canvas.addEventListener('pointercancel', (ev) => endPointer(ev, false));
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
  canvas.addEventListener(
    'wheel',
    (ev) => {
      ev.preventDefault();
      camera.zoom = Math.max(0.5, Math.min(2.5, camera.zoom * Math.exp(-ev.deltaY * 0.0014)));
      draw();
    },
    { passive: false }
  );

  function findDraggableTarget(expectedLabel = null) {
    if (!lastHits || !lastCam) return null;
    const cssW = canvas.clientWidth || 640;
    const cssH = canvas.clientHeight || 480;
    for (let gy = 0.25; gy <= 0.75; gy += 0.05) {
      for (let gx = 0.25; gx <= 0.75; gx += 0.05) {
        const x = cssW * gx;
        const y = cssH * gy;
        const hit = lastHits.pick(x, y);
        if (!hit || !hit.painted) continue;
        const cands = buildDragCandidates(hit);
        if (!cands.length) continue;
        cands.sort((a, b) => b.tLen - a.tLen);
        const box = canvas.getBoundingClientRect();
        if (document.elementFromPoint(box.left + x, box.top + y) !== canvas) continue;
        for (const best of cands) {
          if (expectedLabel && best.move.label !== expectedLabel) continue;
          const dx = (best.tx / best.tLen) * 52;
          const dy = (best.ty / best.tLen) * 52;
          if (matchCandidate(cands, dx, dy)?.move.label !== best.move.label) continue;
          const endX = x + dx, endY = y + dy;
          if (endX < 0 || endY < 0 || endX >= cssW || endY >= cssH) continue;
          return { x, y, dx, dy, expectedLabel: best.move.label };
        }
      }
    }
    return null;
  }

  return {
    draw,
    resetCamera() {
      camera.yaw = 0.62;
      camera.pitch = 0.42;
      camera.zoom = 1.0;
      draw();
    },
    getCamera: () => ({ ...camera }),
    findDraggableTarget,
  };
}
