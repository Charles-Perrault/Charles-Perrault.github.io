import { add, cross, dot, scale } from './pyraminx/renderer.mjs';

// Match the main cube's camera distances after accounting for the puzzle radius.
export function perspectiveCamera(yaw, pitch, radius, zoom, unit, cx, cy) {
  const forward = [Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), Math.cos(yaw)*Math.cos(pitch)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = cross(forward, right);
  const start = radius * 5.7 / Math.sqrt(3);
  const distance = Math.max(radius * 3.1 / Math.sqrt(3), start / zoom);
  const focal = unit * distance * zoom;
  const eye = scale(forward, distance);
  return {
    eye, forward,
    project(point) {
      const factor = focal / (distance - dot(point, forward));
      return [cx + factor * dot(point, right), cy - factor * dot(point, up)];
    },
    ray(x, y) {
      return add(scale(forward, -1), add(scale(right, (x - cx) / focal), scale(up, (cy - y) / focal)));
    },
  };
}
