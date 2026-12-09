// 3D WebGL2 / Canvas2D Polyhedral Renderer & Desktop + Touch Drag Handler (Batch 05)
// Namespace: cube-lab/gemini-sim-shard-08-batch-05.

import {
  INTERIOR_COLOR,
  applyMat3,
  hexToRgb01,
  rotatePointSignedTurn,
  vecAdd,
  vecCross,
  vecDot,
  vecScale,
  vecSub,
  vecUnit,
} from './geometry.mjs';

const LIGHT_DIR = vecUnit([-0.36, 0.72, 0.59]);

function createWebGLDepthProgram(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!gl) return null;

  const vsSrc = `#version 300 es
    in vec4 aPos;
    in vec3 aColor;
    out vec3 vColor;
    void main() {
      gl_Position = aPos;
      vColor = aColor;
    }
  `;
  const fsSrc = `#version 300 es
    precision mediump float;
    in vec3 vColor;
    out vec4 outColor;
    void main() {
      outColor = vec4(vColor, 1.0);
    }
  `;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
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
  const posLoc = gl.getAttribLocation(prog, 'aPos');
  const colLoc = gl.getAttribLocation(prog, 'aColor');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 4, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(colLoc);
  gl.vertexAttribPointer(colLoc, 3, gl.FLOAT, false, 28, 16);

  return function renderVerts(floatArray, width, height) {
    gl.viewport(0, 0, width, height);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (floatArray.length === 0) return;
    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, floatArray, gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, floatArray.length / 7);
  };
}

function buildCamera(yaw, pitch, radius, zoom, cssW, cssH) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const forward = [-sy * cp, -cy * cp, -sp];
  const eyeDist = 3.7 * radius;
  const eye = vecScale(forward, -eyeDist);
  const right = [cy, -sy, 0];
  const up = vecCross(right, forward);
  const focal = Math.min(cssW, cssH) * 0.88 * zoom;
  const cx = cssW * 0.5;
  const cyScreen = cssH * 0.5;

  function projectClip(worldPt) {
    const rel = vecSub(worldPt, eye);
    const depth = vecDot(rel, forward);
    const rx = vecDot(rel, right);
    const ry = vecDot(rel, up);
    const sx = cx + (rx * focal) / Math.max(0.05, depth);
    const syScreen = cyScreen - (ry * focal) / Math.max(0.05, depth);
    const ndcX = (sx / cssW) * 2 - 1;
    const ndcY = 1 - (syScreen / cssH) * 2;
    const near = 0.2 * radius;
    const far = 12.0 * radius;
    const ndcZ = ((depth - near) / (far - near)) * 2 - 1;
    return {
      sx,
      sy: syScreen,
      depth,
      clip: [ndcX * depth, ndcY * depth, ndcZ * depth, depth],
    };
  }

  return { eye, forward, right, up, projectClip };
}

function preparePieceMeshes(definition) {
  const bodyRgb = hexToRgb01(INTERIOR_COLOR);
  return definition.pieces.map((piece) => {
    const drawFaces = [];
    for (const face of piece.faces) {
      drawFaces.push({
        points: face.points,
        centroid: face.centroid,
        normal: face.normal,
        rgb: bodyRgb,
        isSticker: false,
      });
      if (face.isSticker && face.color) {
        const inset = 0.915;
        const lift = vecScale(face.normal, definition.boundingRadius * 0.0028);
        const stickerPts = face.points.map((p) =>
          vecAdd(
            [
              face.centroid[0] + (p[0] - face.centroid[0]) * inset,
              face.centroid[1] + (p[1] - face.centroid[1]) * inset,
              face.centroid[2] + (p[2] - face.centroid[2]) * inset,
            ],
            lift,
          ),
        );
        drawFaces.push({
          points: stickerPts,
          centroid: vecAdd(face.centroid, lift),
          normal: face.normal,
          rgb: hexToRgb01(face.color),
          isSticker: true,
        });
      }
    }
    return drawFaces;
  });
}

export function createPuzzleRenderer(canvas, { canInteract, onTurnGesture, onHoverChange }) {
  const gpuDraw = createWebGLDepthProgram(canvas);
  const ctx2d = gpuDraw ? null : canvas.getContext('2d');
  const cameraState = { yaw: 0.62, pitch: 0.42, zoom: 1.0 };

  let currentSim = null;
  let pieceMeshes = [];
  let activePreview = null;
  let hitTriangles = [];
  let lastCam = null;

  function setSimulator(simulator) {
    currentSim = simulator;
    pieceMeshes = preparePieceMeshes(simulator.definition);
    activePreview = null;
    draw();
  }

  function setPreview(preview) {
    activePreview = preview;
    draw();
  }

  function resetView() {
    cameraState.yaw = 0.62;
    cameraState.pitch = 0.42;
    cameraState.zoom = 1.0;
    draw();
  }

  function hitTest(cssX, cssY) {
    let bestInvZ = 0;
    let bestPayload = null;
    for (let i = 0; i < hitTriangles.length; i++) {
      const tri = hitTriangles[i];
      const ax = tri.a[0], ay = tri.a[1];
      const ux = tri.b[0] - ax, uy = tri.b[1] - ay;
      const vx = tri.c[0] - ax, vy = tri.c[1] - ay;
      const det = ux * vy - uy * vx;
      if (Math.abs(det) < 1e-7) continue;
      const px = cssX - ax, py = cssY - ay;
      const u = (px * vy - py * vx) / det;
      const v = (ux * py - uy * px) / det;
      const w = 1 - u - v;
      if (u < -1e-5 || v < -1e-5 || w < -1e-5) continue;
      const invZ = w * tri.a[2] + u * tri.b[2] + v * tri.c[2];
      if (invZ > bestInvZ) {
        bestInvZ = invZ;
        bestPayload = tri.payload;
      }
    }
    return bestPayload;
  }

  function draw() {
    if (!currentSim) return;
    const cssW = canvas.clientWidth || 640;
    const cssH = canvas.clientHeight || 480;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pxW = Math.max(1, Math.round(cssW * dpr));
    const pxH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }

    const radius = currentSim.definition.boundingRadius;
    const cam = buildCamera(cameraState.yaw, cameraState.pitch, radius, cameraState.zoom, cssW, cssH);
    lastCam = cam;
    hitTriangles = [];

    const poses = currentSim.poses;
    const vertsOut = [];
    const fallbackPolys = [];

    for (let pid = 0; pid < pieceMeshes.length; pid++) {
      const pose = poses[pid];
      const spinning = activePreview && activePreview.movingSet.has(pid);
      const mapPt = (pt) => {
        const posed = applyMat3(pose, pt);
        return spinning
          ? rotatePointSignedTurn(posed, activePreview.axisNormal, activePreview.signedAngle)
          : posed;
      };

      const faces = pieceMeshes[pid];
      for (let fi = 0; fi < faces.length; fi++) {
        const f = faces[fi];
        const wn = mapPt(f.normal);
        const wc = mapPt(f.centroid);
        if (vecDot(wn, vecSub(cam.eye, wc)) <= 0) continue;

        const projPts = f.points.map((p) => cam.projectClip(mapPt(p)));
        if (projPts.some((q) => q.depth <= 0.05)) continue;

        const diffuse = Math.max(0, vecDot(wn, LIGHT_DIR));
        const shade = f.isSticker ? 0.68 + 0.32 * diffuse : 0.48 + 0.35 * diffuse;
        const r = Math.min(1, f.rgb[0] * shade);
        const g = Math.min(1, f.rgb[1] * shade);
        const b = Math.min(1, f.rgb[2] * shade);

        if (f.isSticker) {
          const payload = { pieceId: pid, worldPoint: wc, worldNormal: wn };
          const p0 = [projPts[0].sx, projPts[0].sy, 1 / projPts[0].depth];
          for (let ti = 1; ti + 1 < projPts.length; ti++) {
            const p1 = [projPts[ti].sx, projPts[ti].sy, 1 / projPts[ti].depth];
            const p2 = [projPts[ti + 1].sx, projPts[ti + 1].sy, 1 / projPts[ti + 1].depth];
            hitTriangles.push({ a: p0, b: p1, c: p2, payload });
          }
        }

        if (gpuDraw) {
          const c0 = projPts[0].clip;
          for (let ti = 1; ti + 1 < projPts.length; ti++) {
            const c1 = projPts[ti].clip;
            const c2 = projPts[ti + 1].clip;
            vertsOut.push(
              c0[0], c0[1], c0[2], c0[3], r, g, b,
              c1[0], c1[1], c1[2], c1[3], r, g, b,
              c2[0], c2[1], c2[2], c2[3], r, g, b,
            );
          }
        } else {
          fallbackPolys.push({
            pts: projPts,
            depth: vecDot(vecSub(wc, cam.eye), cam.forward),
            fill: `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`,
          });
        }
      }
    }

    if (gpuDraw) {
      gpuDraw(new Float32Array(vertsOut), pxW, pxH);
      return;
    }

    if (ctx2d) {
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx2d.clearRect(0, 0, cssW, cssH);
      fallbackPolys.sort((a, b) => b.depth - a.depth);
      for (const poly of fallbackPolys) {
        ctx2d.beginPath();
        poly.pts.forEach((p, idx) => (idx ? ctx2d.lineTo(p.sx, p.sy) : ctx2d.moveTo(p.sx, p.sy)));
        ctx2d.closePath();
        ctx2d.fillStyle = poly.fill;
        ctx2d.fill();
        ctx2d.strokeStyle = poly.fill;
        ctx2d.lineWidth = 0.4;
        ctx2d.stroke();
      }
    }
  }

  function resolveDragTurn(hit, dx, dy, reverseModifier = false) {
    if (!currentSim || !lastCam || !hit) return null;
    const legalForPiece = currentSim.findLegalMovesForPiece(hit.pieceId);
    if (legalForPiece.length === 0) return null;

    const pBefore = lastCam.projectClip(hit.worldPoint);
    const dragLen = Math.hypot(dx, dy);
    if (dragLen < 8) return null;

    let best = null;
    for (const info of legalForPiece) {
      const movedWorld = rotatePointSignedTurn(hit.worldPoint, info.normal, 0.08);
      const pAfter = lastCam.projectClip(movedWorld);
      const tx = pAfter.sx - pBefore.sx;
      const ty = pAfter.sy - pBefore.sy;
      const tLen = Math.hypot(tx, ty);
      if (tLen < 0.35) continue;

      const dotProd = dx * tx + dy * ty;
      const cosAlign = Math.abs(dotProd) / (dragLen * tLen);
      const subsetBonus = 0.02 * (1 - info.movingPieces.length / currentSim.definition.pieces.length);
      const score = cosAlign + subsetBonus;
      if (!best || score > best.score) {
        let dir = dotProd >= 0 ? 1 : -1;
        if (reverseModifier) dir = -dir;
        best = { axis: info.axis, layer: info.layer, dir, score, cosAlign };
      }
    }
    return best;
  }

  let pointerState = null;

  canvas.addEventListener('pointerdown', (event) => {
    const isTouchOrPen = event.pointerType === 'touch' || event.pointerType === 'pen';
    if (pointerState || !event.isPrimary || (!isTouchOrPen && event.button !== 0 && event.button !== 2)) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const interactive = canInteract ? canInteract() : true;
    const allowPieceHit = isTouchOrPen || event.button === 0;
    const hit = allowPieceHit && interactive ? hitTest(x, y) : null;

    pointerState = {
      id: event.pointerId,
      pointerType: event.pointerType || 'mouse',
      mode: hit ? 'turn' : 'orbit',
      hit,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
    };
    canvas.focus({ preventScroll: true });
    try { canvas.setPointerCapture(event.pointerId); } catch { /* synthetic CDP mouse/touch */ }
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!pointerState) {
      if (onHoverChange && event.pointerType === 'mouse') {
        const rect = canvas.getBoundingClientRect();
        onHoverChange(Boolean(hitTest(event.clientX - rect.left, event.clientY - rect.top)));
      }
      return;
    }
    if (pointerState.id !== event.pointerId) return;
    const dx = event.clientX - pointerState.lastX;
    const dy = event.clientY - pointerState.lastY;
    pointerState.lastX = event.clientX;
    pointerState.lastY = event.clientY;
    if (pointerState.mode === 'orbit') {
      cameraState.yaw -= dx * 0.008;
      cameraState.pitch = Math.max(-1.5, Math.min(1.5, cameraState.pitch + dy * 0.008));
      draw();
    }
  });

  canvas.addEventListener('pointerup', (event) => {
    if (!pointerState || pointerState.id !== event.pointerId) return;
    const state = pointerState;
    pointerState = null;
    const totalDx = event.clientX - state.startX;
    const totalDy = event.clientY - state.startY;
    if (state.mode === 'turn' && Math.hypot(totalDx, totalDy) >= 10) {
      const chosen = resolveDragTurn(state.hit, totalDx, totalDy, Boolean(event.shiftKey));
      if (chosen && onTurnGesture) onTurnGesture(chosen);
    }
  });

  const cancelPointer = (ev) => {
    if (pointerState && pointerState.id === ev.pointerId) pointerState = null;
  };
  canvas.addEventListener('pointercancel', cancelPointer);
  canvas.addEventListener('lostpointercapture', cancelPointer);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    cameraState.zoom = Math.max(0.5, Math.min(2.6, cameraState.zoom * Math.exp(-event.deltaY * 0.0014)));
    draw();
  }, { passive: false });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => draw()).observe(canvas);
  }

  function findDraggableTarget() {
    if (!currentSim || !lastCam) return null;
    const rect = canvas.getBoundingClientRect();
    const candidates = [];

    for (const tri of hitTriangles) {
      const cx = (tri.a[0] + tri.b[0] + tri.c[0]) / 3;
      const cy = (tri.a[1] + tri.b[1] + tri.c[1]) / 3;
      const area2 = Math.abs(
        (tri.b[0] - tri.a[0]) * (tri.c[1] - tri.a[1]) -
        (tri.b[1] - tri.a[1]) * (tri.c[0] - tri.a[0]),
      );
      if (area2 < 80) continue;

      const topHit = hitTest(cx, cy);
      if (!topHit || topHit.pieceId !== tri.payload.pieceId) continue;
      const legal = currentSim.findLegalMovesForPiece(topHit.pieceId);
      if (legal.length === 0) continue;

      const p0 = lastCam.projectClip(topHit.worldPoint);
      for (const info of legal) {
        const p1 = lastCam.projectClip(rotatePointSignedTurn(topHit.worldPoint, info.normal, 0.08));
        const tx = p1.sx - p0.sx;
        const ty = p1.sy - p0.sy;
        const tLen = Math.hypot(tx, ty);
        if (tLen < 1.5) continue;
        const dx = (tx / tLen) * 56;
        const dy = (ty / tLen) * 56;
        const checkFwd = resolveDragTurn(topHit, dx, dy, false);
        if (!checkFwd || checkFwd.axis !== info.axis || checkFwd.layer !== info.layer || checkFwd.dir !== 1) {
          continue;
        }
        candidates.push({
          clientX: rect.left + cx,
          clientY: rect.top + cy,
          dx,
          dy,
          axis: info.axis,
          layer: info.layer,
          pieceId: topHit.pieceId,
          cosAlign: checkFwd.cosAlign,
          area2,
        });
      }
    }

    candidates.sort((a, b) => (b.cosAlign > 0.97 ? 1 : 0) - (a.cosAlign > 0.97 ? 1 : 0) || b.area2 - a.area2);
    return candidates[0] ?? null;
  }

  function findInverseDragForMove(axisIdx, layerIdx, prevDir) {
    if (!currentSim || !lastCam) return null;
    const targetDir = -prevDir;
    const rect = canvas.getBoundingClientRect();
    const candidates = [];

    const info = currentSim.evaluateLayer(axisIdx, layerIdx, { allowFusedMember: true });
    if (!info.legal) return null;

    for (const tri of hitTriangles) {
      const cx = (tri.a[0] + tri.b[0] + tri.c[0]) / 3;
      const cy = (tri.a[1] + tri.b[1] + tri.c[1]) / 3;
      const area2 = Math.abs(
        (tri.b[0] - tri.a[0]) * (tri.c[1] - tri.a[1]) -
        (tri.b[1] - tri.a[1]) * (tri.c[0] - tri.a[0]),
      );
      if (area2 < 40) continue;
      const topHit = hitTest(cx, cy);
      if (!topHit || topHit.pieceId !== tri.payload.pieceId) continue;
      if (!info.movingPieces.includes(topHit.pieceId)) continue;

      const p0 = lastCam.projectClip(topHit.worldPoint);
      const p1 = lastCam.projectClip(rotatePointSignedTurn(topHit.worldPoint, info.normal, 0.08 * targetDir));
      const tx = p1.sx - p0.sx;
      const ty = p1.sy - p0.sy;
      const tLen = Math.hypot(tx, ty);
      if (tLen < 1.2) continue;
      const dx = (tx / tLen) * 56;
      const dy = (ty / tLen) * 56;
      const chosen = resolveDragTurn(topHit, dx, dy, false);
      if (chosen && chosen.axis === axisIdx && chosen.layer === info.startLayer && chosen.dir === targetDir) {
        candidates.push({
          clientX: rect.left + cx,
          clientY: rect.top + cy,
          dx,
          dy,
          area2,
        });
      }
    }
    candidates.sort((a, b) => b.area2 - a.area2);
    return candidates[0] ?? null;
  }

  return {
    setSimulator,
    setPreview,
    resetView,
    draw,
    hitTest,
    findDraggableTarget,
    findInverseDragForMove,
  };
}
