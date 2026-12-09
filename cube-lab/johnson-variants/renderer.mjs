// Display-Only Convex Polygon Faceting + WebGL2 Hardware Depth Renderer & Barycentric Picker
// Namespace: cube-lab/gemini-simulator-shard-7-batch-3 (Pure Runtime Module)

import {
  vAdd,
  vSub,
  vScale,
  vDot,
  vCross,
  vUnit,
  applyMat3,
  rotateVecAroundAxis,
} from './polyhedral-engine.mjs';

export function triangulateConvexPolygonForDisplay(polygonVerts) {
  const tris = [];
  for (let i = 1; i + 1 < polygonVerts.length; i++) {
    tris.push([polygonVerts[0], polygonVerts[i], polygonVerts[i + 1]]);
  }
  return tris;
}

function parseHexRgb01(hex) {
  const clean = String(hex || '#1e2430').replace(/^#/, '');
  if (clean.length !== 6) return [0.12, 0.14, 0.19];
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function createWebGL2Renderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, depth: true });
  if (!gl) return null;

  const vsSource = `#version 300 es
    layout(location = 0) in vec4 aClip;
    layout(location = 1) in vec3 aColor;
    out vec3 vColor;
    void main() {
      gl_Position = aClip;
      vColor = aColor;
    }
  `;
  const fsSource = `#version 300 es
    precision mediump float;
    in vec3 vColor;
    out vec4 outColor;
    void main() {
      outColor = vec4(vColor, 1.0);
    }
  `;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, vsSource);
  const fs = compile(gl.FRAGMENT_SHADER, fsSource);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  const stride = 7 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 4 * 4);
  gl.bindVertexArray(null);

  return function submitTriangles(buffer) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (buffer.length === 0) return;
    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, buffer, gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, buffer.length / 7);
    gl.bindVertexArray(null);
  };
}

export function createPerspectiveHitBuffer(width, height) {
  const triangles = [];
  const toScreen = ([cx, cy, , cw]) => [
    ((1 + cx / cw) * width) / 2,
    ((1 - cy / cw) * height) / 2,
  ];

  function addConvexPolygon(clipVerts, payload) {
    if (clipVerts.length < 3 || clipVerts.some(p => p[3] <= 0.05)) return;
    const screenVerts = clipVerts.map(p => [...toScreen(p), 1 / p[3]]);
    for (const [a, b, c] of triangulateConvexPolygonForDisplay(screenVerts)) {
      triangles.push([a, b, c, payload]);
    }
  }

  function pick(x, y) {
    let bestInvW = 0;
    let bestPayload = null;
    for (const [a, b, c, payload] of triangles) {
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
        bestPayload = payload;
      }
    }
    return bestPayload;
  }

  return { addConvexPolygon, pick, triangleCount: () => triangles.length };
}

export function createPolyhedralViewport(canvas, { onDragMove, canInteract = () => true }) {
  const glSubmit = createWebGL2Renderer(canvas);
  const ctx2d = glSubmit ? null : canvas.getContext('2d');
  const rgbCache = new Map();
  const getRgb = hex => {
    if (!rgbCache.has(hex)) rgbCache.set(hex, parseHexRgb01(hex));
    return rgbCache.get(hex);
  };

  let yaw = 0.64;
  let pitch = 0.40;
  let zoom = 1.0;
  let currentModel = null;
  let currentState = null;
  let currentPreview = null;
  let lastHitBuffer = null;
  let lastProjectScreen = null;
  let lastVisibleAnchors = [];
  let lastDisplayTriangleCount = 0;

  function resetCamera() {
    yaw = 0.64;
    pitch = 0.40;
    zoom = 1.0;
  }

  function computeCamera(w, h) {
    const rBound = currentModel ? Math.max(0.25, currentModel.boundingRadius) : 0.85;
    const distance = (rBound * 3.75) / zoom;
    const facing = [
      Math.sin(yaw) * Math.cos(pitch),
      Math.cos(yaw) * Math.cos(pitch),
      Math.sin(pitch),
    ];
    const right = [Math.cos(yaw), -Math.sin(yaw), 0];
    const up = vCross(right, facing);
    const eye = vScale(facing, distance);
    const focal = 2.45;
    const aspect = w / Math.max(1, h);
    const near = Math.max(0.08, distance - rBound * 2.5);
    const far = distance + rBound * 2.5;

    function projectClip(p) {
      const depth = Math.max(0.06, distance - vDot(p, facing));
      const cx = (vDot(p, right) * focal) / aspect;
      const cy = vDot(p, up) * focal;
      const ndcZ = ((depth - near) / Math.max(0.01, far - near)) * 2 - 1;
      return [cx, cy, ndcZ * depth, depth];
    }

    function projectScreen(p) {
      const [cx, cy, , cw] = projectClip(p);
      return [((1 + cx / cw) * w) / 2, ((1 - cy / cw) * h) / 2];
    }

    return { eye, facing, projectClip, projectScreen };
  }

  function render(model, state, preview = null) {
    currentModel = model;
    currentState = state;
    currentPreview = preview;

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || !model || !state) return;

    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    const { eye, facing, projectClip, projectScreen } = computeCamera(w, h);
    const hitBuffer = createPerspectiveHitBuffer(w, h);
    lastHitBuffer = hitBuffer;
    lastProjectScreen = projectScreen;
    lastVisibleAnchors = [];

    const lightDir = vUnit([-0.36, 0.48, 0.80]);
    const glFloats = [];
    const fallbackPolys = [];
    let displayTriCount = 0;

    const emitConvexPolygon = (clipPts, rgb) => {
      if (clipPts.some(p => p[3] <= 0.06)) return;
      if (glSubmit) {
        const tris = triangulateConvexPolygonForDisplay(clipPts);
        displayTriCount += tris.length;
        for (const [a, b, c] of tris) {
          glFloats.push(
            a[0], a[1], a[2], a[3], rgb[0], rgb[1], rgb[2],
            b[0], b[1], b[2], b[3], rgb[0], rgb[1], rgb[2],
            c[0], c[1], c[2], c[3], rgb[0], rgb[1], rgb[2],
          );
        }
      } else {
        const avgDepth = clipPts.reduce((acc, q) => acc + q[3], 0) / clipPts.length;
        displayTriCount += Math.max(0, clipPts.length - 2);
        fallbackPolys.push({ clipPts, rgb, avgDepth });
      }
    };

    const plasticRgb = [0.06, 0.072, 0.105];

    for (let pIdx = 0; pIdx < model.parts.length; pIdx++) {
      const part = model.parts[pIdx];
      const poseMat = model.group[state.poses[pIdx]];
      const isTurning = Boolean(preview && preview.movingMask?.[pIdx]);

      const toWorld = localVec => {
        const wv = applyMat3(poseMat, localVec);
        return isTurning ? rotateVecAroundAxis(wv, preview.axisNormal, preview.angle) : wv;
      };

      for (let fIdx = 0; fIdx < part.faces.length; fIdx++) {
        const face = part.faces[fIdx];
        const wn = toWorld(face.normal);
        const wc = toWorld(face.centroid);
        if (vDot(wn, vSub(eye, wc)) <= 0) continue;

        const worldPts = face.points.map(toWorld);
        const diffuse = 0.56 + 0.44 * Math.max(0, vDot(wn, lightDir));

        if (!face.isSticker) {
          const internalRgb = [0.125 * diffuse, 0.14 * diffuse, 0.18 * diffuse];
          emitConvexPolygon(worldPts.map(projectClip), internalRgb);
          continue;
        }

        const rimClip = worldPts.map(p => projectClip(vAdd(p, vScale(wn, -0.0011))));
        emitConvexPolygon(rimClip, plasticRgb);

        const insetPts = worldPts.map(p =>
          vAdd(vAdd(vScale(p, 0.935), vScale(wc, 0.065)), vScale(wn, 0.0014))
        );
        const stickerClip = insetPts.map(projectClip);
        const rawRgb = getRgb(face.color);
        emitConvexPolygon(stickerClip, [
          rawRgb[0] * diffuse,
          rawRgb[1] * diffuse,
          rawRgb[2] * diffuse,
        ]);

        if (!preview) {
          const payload = {
            partIdx: pIdx,
            faceIdx: fIdx,
            vertexDegree: face.vertexDegree,
            color: face.color,
            worldCentroid: wc,
            worldNormal: wn,
          };
          hitBuffer.addConvexPolygon(stickerClip, payload);
          if (vDot(wn, facing) > 0.18) {
            const [sx, sy] = projectScreen(wc);
            if (sx > 24 && sx < w - 24 && sy > 24 && sy < h - 24) {
              lastVisibleAnchors.push({ sx, sy, partIdx: pIdx });
            }
          }
        }
      }
    }

    lastDisplayTriangleCount = displayTriCount;

    if (glSubmit) {
      glSubmit(new Float32Array(glFloats));
    } else if (ctx2d) {
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx2d.clearRect(0, 0, w, h);
      fallbackPolys.sort((a, b) => b.avgDepth - a.avgDepth);
      for (const { clipPts, rgb } of fallbackPolys) {
        ctx2d.beginPath();
        clipPts.forEach(([cx, cy, , cw], idx) => {
          const sx = ((1 + cx / cw) * w) / 2;
          const sy = ((1 - cy / cw) * h) / 2;
          if (idx === 0) ctx2d.moveTo(sx, sy);
          else ctx2d.lineTo(sx, sy);
        });
        ctx2d.closePath();
        ctx2d.fillStyle = `rgb(${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)})`;
        ctx2d.fill();
      }
    }
  }

  function resolveBestDragMove(hit, dx, dy) {
    if (!currentModel || !currentState || !lastProjectScreen || !hit) return null;
    const dragLen = Math.hypot(dx, dy);
    if (dragLen < 8) return null;

    const legalIds = currentModel.legalMoves(currentState);
    let best = null;
    let bestScore = 0.15;

    for (const moveId of legalIds) {
      const m = currentModel.moves[moveId];
      if (m.direction < 0) continue;
      const check = currentModel.inspectMove(currentState, moveId);
      if (!check.legal || !check.movingMask[hit.partIdx]) continue;

      const axisNormal = currentModel.axes[m.axisId].normal;
      const pPlus = lastProjectScreen(rotateVecAroundAxis(hit.worldCentroid, axisNormal, 0.08));
      const pMinus = lastProjectScreen(rotateVecAroundAxis(hit.worldCentroid, axisNormal, -0.08));
      const tx = pPlus[0] - pMinus[0];
      const ty = pPlus[1] - pMinus[1];
      const tLen = Math.hypot(tx, ty);
      if (tLen < 0.8) continue;

      const alignment = (dx * tx + dy * ty) / (dragLen * tLen);
      if (Math.abs(alignment) > bestScore) {
        bestScore = Math.abs(alignment);
        best = {
          moveId: alignment >= 0 ? m.id : m.inverse,
          alignment,
          tangent: [tx, ty],
        };
      }
    }
    return best;
  }

  let activePointer = null;

  canvas.addEventListener('pointerdown', e => {
    if (activePointer || !e.isPrimary || (e.button !== 0 && e.button !== 2)) return;
    const rect = canvas.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    const allowTurn = e.button === 0 && !e.altKey && canInteract();
    const hit = allowTurn && lastHitBuffer ? lastHitBuffer.pick(lx, ly) : null;

    activePointer = {
      id: e.pointerId,
      mode: hit ? 'turn' : 'orbit',
      hit,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
    };
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  });

  canvas.addEventListener('pointermove', e => {
    if (!activePointer || activePointer.id !== e.pointerId) return;
    const stepDx = e.clientX - activePointer.lastX;
    const stepDy = e.clientY - activePointer.lastY;
    activePointer.lastX = e.clientX;
    activePointer.lastY = e.clientY;

    if (activePointer.mode === 'orbit') {
      yaw -= stepDx * 0.008;
      pitch = Math.max(-1.48, Math.min(1.48, pitch + stepDy * 0.008));
      render(currentModel, currentState, currentPreview);
    }
  });

  canvas.addEventListener('pointerup', e => {
    if (!activePointer || activePointer.id !== e.pointerId) return;
    const ptr = activePointer;
    activePointer = null;
    if (ptr.mode === 'turn' && ptr.hit) {
      onDragMove?.(ptr.hit, e.clientX - ptr.startX, e.clientY - ptr.startY);
    }
  });

  const clearPointer = e => {
    if (activePointer && activePointer.id === e.pointerId) activePointer = null;
  };
  canvas.addEventListener('pointercancel', clearPointer);
  canvas.addEventListener('lostpointercapture', clearPointer);
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    zoom = Math.max(0.38, Math.min(3.6, zoom * Math.exp(-e.deltaY * 0.0014)));
    render(currentModel, currentState, currentPreview);
  }, { passive: false });

  function queryVisibleStickerMoves() {
    const bestByMove = new Map();
    for (const anchor of lastVisibleAnchors) {
      const hit = lastHitBuffer?.pick(anchor.sx, anchor.sy);
      if (!hit || hit.partIdx !== anchor.partIdx) continue;
      for (let k = 0; k < 16; k++) {
        const ang = (Math.PI * k) / 8;
        const dx = Math.cos(ang) * 48;
        const dy = Math.sin(ang) * 48;
        const choice = resolveBestDragMove(hit, dx, dy);
        if (!choice) continue;
        const prev = bestByMove.get(choice.moveId);
        if (!prev || Math.abs(choice.alignment) > Math.abs(prev.alignment)) {
          bestByMove.set(choice.moveId, {
            sx: anchor.sx,
            sy: anchor.sy,
            dx,
            dy,
            vertexDegree: hit.vertexDegree,
            ...choice,
          });
        }
      }
    }
    return [...bestByMove.values()].sort((a, b) => Math.abs(b.alignment) - Math.abs(a.alignment));
  }

  return {
    isWebGL2: Boolean(glSubmit),
    render,
    resetCamera,
    resolveBestDragMove,
    pickAt: (lx, ly) => lastHitBuffer?.pick(lx, ly) ?? null,
    getLastDisplayTriangleCount: () => lastDisplayTriangleCount,
    queryVisibleStickerMoves,
  };
}
