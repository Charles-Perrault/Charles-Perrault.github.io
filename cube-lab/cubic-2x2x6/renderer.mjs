// 3D WebGL2 + 2D-Canvas-fallback renderer and screen-space hit-tester
// for the 2×2×6 Cubic.

import { canvasHitTest, projectedTurnTangent, dragDirection } from '../canvas-turn-gesture.mjs';
import { depthRenderer, triangulate } from '../curvy-copter-plus/depth-renderer.mjs';
import {
  axisAngleMat3,
  mat3Mul,
  mat3MulVec,
  polygonCentroid,
  vAdd,
  vCross,
  vDot,
  vNorm,
  vScale,
  vSub,
} from './polyhedron-engine.mjs';

const LIGHT_DIR = vNorm([0.38, 0.76, 0.52]);
const BODY_RGB = [0.11, 0.12, 0.145];

function unpackColorRgb(hexInt) {
  return [
    ((hexInt >> 16) & 0xff) / 255,
    ((hexInt >> 8) & 0xff) / 255,
    (hexInt & 0xff) / 255,
  ];
}

function triangleIndicesForPolygon(points3d, normal) {
  if (points3d.length === 3) return [0, 1, 2];
  if (points3d.length === 4) return [0, 1, 2, 0, 2, 3];
  const ax = [Math.abs(normal[0]), Math.abs(normal[1]), Math.abs(normal[2])];
  const dropAxis = ax[0] >= ax[1] && ax[0] >= ax[2] ? 0 : ax[1] >= ax[2] ? 1 : 2;
  try {
    return triangulate(points3d, dropAxis);
  } catch {
    const out = [];
    for (let i = 1; i + 1 < points3d.length; i++) out.push(0, i, i + 1);
    return out;
  }
}

export function createPuzzleRenderer(canvas) {
  const submitGl = depthRenderer(canvas);
  const ctx2d = submitGl ? null : canvas.getContext('2d');

  let cachedSim = null;
  let partMeshes = [];
  let modelRadius = 0.9;

  function ensurePrepared(simulator) {
    if (cachedSim === simulator) return;
    cachedSim = simulator;
    let maxR = 0.25;
    for (const part of simulator.baseParts) {
      if (!part.visible) continue;
      for (const v of part.vertices) {
        const r = Math.hypot(v[0], v[1], v[2]);
        if (r > maxR) maxR = r;
      }
    }
    modelRadius = maxR;

    partMeshes = simulator.baseParts.map((part, partIndex) => {
      if (!part.visible) return null;
      const bodyQuads = [];
      const stickerQuads = [];
      const seamShrink = 0.986;
      for (const face of part.faces) {
        const shrunkPts = face.points.map(p =>
          vAdd(part.center, vScale(vSub(p, part.center), seamShrink))
        );
        const indices = triangleIndicesForPolygon(shrunkPts, face.normal);
        bodyQuads.push({ points: shrunkPts, normal: face.normal, indices });

        if (face.color !== undefined && face.color !== null && face.color >= 0) {
          const fc = polygonCentroid(shrunkPts);
          const inset = 0.885;
          const lift = vScale(face.normal, modelRadius * 0.0035);
          const stickerPts = shrunkPts.map(p =>
            vAdd(vAdd(fc, vScale(vSub(p, fc), inset)), lift)
          );
          stickerQuads.push({
            points: stickerPts,
            normal: face.normal,
            indices,
            rgb: unpackColorRgb(face.color),
          });
        }
      }
      return { partIndex, center: part.center, bodyQuads, stickerQuads };
    });
  }

  function buildCamera(width, height, camera, sidebarOffsetPx = 0) {
    const { yaw, pitch, distance } = camera;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const forward = [-sy * cp, -cy * cp, -sp];
    const eyeDist = distance * (modelRadius / 0.5);
    const eye = vScale(forward, -eyeDist);
    const worldUp = [0, 0, 1];
    const right = vNorm(vCross(forward, worldUp));
    const up = vCross(right, forward);

    const usableW = Math.max(160, width - sidebarOffsetPx);
    const aspect = width / Math.max(1, height);
    const fovScale = 2.35;
    const shiftNdcX = -sidebarOffsetPx / Math.max(1, width);
    const fitScale = Math.min(usableW / Math.max(1, width), 1) * fovScale;

    const near = Math.max(0.05, eyeDist - modelRadius * 2.6);
    const far = eyeDist + modelRadius * 2.6;

    function toClip(worldPt) {
      const rel = vSub(worldPt, eye);
      const vx = vDot(rel, right);
      const vy = vDot(rel, up);
      const vz = vDot(rel, forward);
      const w = Math.max(1e-4, vz);
      const cx = (vx * fitScale) / aspect + shiftNdcX * w;
      const cyClip = vy * fitScale;
      const cz = ((vz - near) / Math.max(1e-4, far - near) * 2 - 1) * w;
      return [cx, cyClip, cz, w];
    }

    function projectScreen(worldPt) {
      const [x, y, , w] = toClip(worldPt);
      return [(1 + x / w) * (width / 2), (1 - y / w) * (height / 2)];
    }

    return { toClip, projectScreen, eye };
  }

  function render(simulator, camera, preview = null) {
    ensurePrepared(simulator);
    const cssW = Math.max(1, canvas.clientWidth || canvas.width || 640);
    const cssH = Math.max(1, canvas.clientHeight || canvas.height || 480);
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const pixW = Math.max(1, Math.round(cssW * dpr));
    const pixH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== pixW || canvas.height !== pixH) {
      canvas.width = pixW;
      canvas.height = pixH;
    }

    const sidebarPx = cssW > 780 ? 290 : 0;
    const { toClip, projectScreen, eye } = buildCamera(cssW, cssH, camera, sidebarPx);
    const hit = canvasHitTest(cssW, cssH);

    let movingFlags = null;
    let previewRot = null;
    if (preview && preview.move && Math.abs(preview.progress) > 1e-4) {
      movingFlags = simulator.classifyMovingParts(preview.move);
      if (movingFlags) {
        const axisN = simulator.currentAxisNormal(preview.move.axis);
        previewRot = axisAngleMat3(axisN, preview.move.angle * preview.progress);
      }
    }

    const glVerts = submitGl ? [] : null;
    const tris2d = submitGl ? null : [];

    function emitPolygon(worldPts, worldNormal, baseRgb, indices, hitPayload) {
      const toEye = vNorm(vSub(eye, worldPts[0]));
      const facing = vDot(worldNormal, toEye);
      const effNormal = facing >= 0 ? worldNormal : vScale(worldNormal, -1);
      const diffuse = Math.max(0, vDot(effNormal, LIGHT_DIR));
      const shade = 0.46 + 0.54 * diffuse;
      const r = Math.min(1, baseRgb[0] * shade);
      const g = Math.min(1, baseRgb[1] * shade);
      const b = Math.min(1, baseRgb[2] * shade);

      const clipPts = worldPts.map(toClip);
      if (clipPts.some(c => c[3] <= 0.02)) return;

      if (hitPayload) hit.add(clipPts, hitPayload, indices);

      if (glVerts) {
        for (let i = 0; i < indices.length; i++) {
          const cp = clipPts[indices[i]];
          glVerts.push(cp[0], cp[1], cp[2], cp[3], r, g, b);
        }
      } else if (tris2d) {
        for (let i = 0; i < indices.length; i += 3) {
          const c0 = clipPts[indices[i]], c1 = clipPts[indices[i + 1]], c2 = clipPts[indices[i + 2]];
          tris2d.push({
            pts: [hit.screen(c0), hit.screen(c1), hit.screen(c2)],
            depth: (c0[3] + c1[3] + c2[3]) / 3,
            fill: `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`,
          });
        }
      }
    }

    for (let i = 0; i < partMeshes.length; i++) {
      const mesh = partMeshes[i];
      if (!mesh) continue;
      let mat = simulator.partMats[i];
      if (previewRot && movingFlags?.[i]) {
        mat = mat3Mul(previewRot, mat);
      }
      const worldPartCenter = mat3MulVec(mat, mesh.center);
      const payload = { partIndex: i, worldCenter: worldPartCenter };

      for (const q of mesh.bodyQuads) {
        emitPolygon(q.points.map(p => mat3MulVec(mat, p)), mat3MulVec(mat, q.normal), BODY_RGB, q.indices, payload);
      }
      for (const s of mesh.stickerQuads) {
        emitPolygon(s.points.map(p => mat3MulVec(mat, p)), mat3MulVec(mat, s.normal), s.rgb, s.indices, payload);
      }
    }

    if (submitGl) {
      submitGl(glVerts);
    } else if (ctx2d) {
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx2d.clearRect(0, 0, cssW, cssH);
      tris2d.sort((a, b) => b.depth - a.depth);
      for (const tri of tris2d) {
        ctx2d.beginPath();
        ctx2d.moveTo(tri.pts[0][0], tri.pts[0][1]);
        ctx2d.lineTo(tri.pts[1][0], tri.pts[1][1]);
        ctx2d.lineTo(tri.pts[2][0], tri.pts[2][1]);
        ctx2d.closePath();
        ctx2d.fillStyle = tri.fill;
        ctx2d.fill();
        ctx2d.strokeStyle = tri.fill;
        ctx2d.lineWidth = 0.45;
        ctx2d.stroke();
      }
    }

    return {
      pick: (x, y) => hit.hit(x, y) ?? null,
      projectScreen,
      resolveSwipeMove(hitTarget, swipe) {
        if (!hitTarget) return null;
        const candidates = simulator.movesForPart(hitTarget.partIndex);
        if (!candidates.length) return { blocked: true, move: null };
        const swipeLen = Math.hypot(swipe.dx, swipe.dy);
        if (swipeLen < 6) return null;

        let best = null;
        for (const cand of candidates) {
          const tangent = projectedTurnTangent(projectScreen, hitTarget.worldCenter, cand.axisNormal, 1);
          const tLen = Math.hypot(tangent[0], tangent[1]);
          if (tLen < 0.5) continue;
          const align = Math.abs(swipe.dx * tangent[0] + swipe.dy * tangent[1]) / (swipeLen * tLen);
          if (!best || align > best.align) {
            best = { ...cand, tangent, align };
          }
        }
        if (!best) return null;
        if (!best.legal) {
          return { blocked: true, move: best.forwardMove };
        }
        const dir = dragDirection(swipe, best.tangent);
        const chosenMove = dir >= 0 ? best.forwardMove : simulator.inverseMove(best.forwardMove);
        return { blocked: false, move: chosenMove };
      },
    };
  }

  return { render };
}
