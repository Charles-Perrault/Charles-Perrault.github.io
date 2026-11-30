import { cross, dot } from '../pyraminx/renderer.mjs';

const bits = [-1, 1];
const sides = [];
for (let axis = 0; axis < 3; axis++) for (const sign of bits) {
  const other = [0, 1, 2].filter(i => i !== axis);
  const face = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    const point = [];
    point[axis] = sign;
    point[other[0]] = u;
    point[other[1]] = v;
    return point;
  });
  sides.push(face);
}

function rotatePlane(point, a, b, cos, sin) {
  const x = point[a], y = point[b];
  point[a] = cos * x - sin * y;
  point[b] = sin * x + cos * y;
}

function displayRanges(size, movingLayer = -1) {
  const resolution = Math.min(size, 12);
  const boundaries = Array.from({ length: resolution + 1 }, (_, i) => Math.floor(i * size / resolution));
  if (movingLayer >= 0) {
    boundaries.push(movingLayer, movingLayer + 1);
    boundaries.sort((a, b) => a - b);
  }
  return boundaries.flatMap((start, i) => {
    const end = boundaries[i + 1];
    if (!(end > start)) return [];
    return [{ index: Math.floor((start + end - 1) / 2), center: (start + end) / size - 1, radius: 0.43 * (end - start) / size }];
  });
}

export function drawHypercube(ctx, puzzle, camera, current, fraction, color) {
  const { yaw, pitch, zoom, tiltX, tiltY, center, span } = camera;
  const forward = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)], up = cross(forward, right);
  const cx = Math.cos(tiltX), sx = Math.sin(tiltX), cy = Math.cos(tiltY), sy = Math.sin(tiltY);
  const theta = (current?.direction ?? 0) * fraction * Math.PI / 2;
  const cos = Math.cos(theta), sin = Math.sin(theta);
  const { n, state } = puzzle, area = n ** 3;
  const staticRanges = displayRanges(n);
  const movingRanges = current ? displayRanges(n, current.turn.layer) : staticRanges;
  const surfaces = [];
  for (let cell = 0; cell < 8; cell++) {
    const axis = cell >> 1, sign = cell % 2 ? -1 : 1;
    const axes = [0, 1, 2, 3].filter(i => i !== axis);
    const normal = [0, 0, 0, 0];
    normal[axis] = sign;
    function view(point, moving) {
      if (moving) rotatePlane(point, current.turn.a, current.turn.b, cos, sin);
      rotatePlane(point, 0, 3, cx, sx);
      rotatePlane(point, 1, 3, cy, sy);
      return point;
    }
    const stationaryNormal = view(normal.slice(), false);
    const movingNormal = current && view(normal.slice(), true);
    const [xs, ys, zs] = axes.map(a => a === current?.turn.c ? movingRanges : staticRanges);
    for (const x of xs) for (const y of ys) for (const z of zs) {
      const ranges = [x, y, z];
      const indices4 = [];
      axes.forEach((a, i) => { indices4[a] = ranges[i].index; });
      indices4[axis] = sign > 0 ? n - 1 : 0;
      const moving = current && indices4[current.turn.c] === current.turn.layer;
      if ((moving ? movingNormal : stationaryNormal)[3] > 0.85) continue;
      const id = cell * area + (x.index * n + y.index) * n + z.index;
      const vertices = new Map();
      function project(corner) {
        const key = Number(corner[0] > 0) + 2 * Number(corner[1] > 0) + 4 * Number(corner[2] > 0);
        if (vertices.has(key)) return vertices.get(key);
        const point = [];
        point[axis] = 1.57 * sign;
        for (const [i, a] of axes.entries()) point[a] = ranges[i].center + ranges[i].radius * corner[i];
        const [x, y, z, w] = view(point, moving);
        const h = 2.7 / (2.7 - w);
        const xyz = [x * h, y * h, z * h];
        const depth = dot(xyz, forward);
        const k = span * zoom / (6.5 - depth);
        const projected = { x: center[0] + dot(xyz, right) * k, y: center[1] - dot(xyz, up) * k, depth };
        vertices.set(key, projected);
        return projected;
      }
      const corners = bits.flatMap(x => bits.flatMap(y => bits.map(z => project([x, y, z]))));
      const middle = corners.reduce((sum, p) => [sum[0] + p.x / 8, sum[1] + p.y / 8, sum[2] + p.depth / 8], [0, 0, 0]);
      for (const [side, corners] of sides.entries()) {
        const polygon = corners.map(project);
        const [a, b, c] = polygon;
        const normal = cross([b.x - a.x, b.y - a.y, b.depth - a.depth], [c.x - a.x, c.y - a.y, c.depth - a.depth]);
        const outward = dot(normal, [a.x - middle[0], a.y - middle[1], a.depth - middle[2]]);
        if (normal[2] * outward <= 0) continue;
        surfaces.push({ polygon, depth: polygon.reduce((sum, point) => sum + point.depth, 0) / 4,
          id, side, cell, axes, indices4 });
      }
    }
  }
  surfaces.sort((a, b) => a.depth - b.depth);
  const lighting = [0.16, 0.31, 0.46];
  for (const { polygon, id, side } of surfaces) {
    ctx.beginPath();
    ctx.moveTo(polygon[0].x, polygon[0].y);
    for (const point of polygon.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    ctx.fillStyle = color(state[id]);
    ctx.fill();
    ctx.fillStyle = `rgba(0,0,0,${lighting[side >> 1]})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,23,31,0.69)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
  return surfaces;
}

export function hyperStickerAt(surfaces, x, y) {
  return surfaces.findLast(({ polygon }) => {
    let inside = false;
    for (const [i, a] of polygon.entries()) {
      const b = polygon[(i + 1) % polygon.length];
      if ((a.y > y) !== (b.y > y) && x < a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)) inside = !inside;
    }
    return inside;
  });
}
