import { genericDialHours } from './puzzle.mjs?v=4';

const FULL_TURN = 2 * Math.PI;
const TICKS = Array.from({ length: 12 }, (_, hour) => [
  Math.sin(hour * Math.PI / 6), -Math.cos(hour * Math.PI / 6),
]);
const MAX_TEXTURE = 2048;

export function createProjectionMarkers(surface) {
  const corners = [[0, 0], [100, 0], [100, 100], [0, 100]].map(([x, y]) => {
    const marker = document.createElement('span');
    marker.className = 'clock-projection-point';
    marker.style.left = `${x}%`;
    marker.style.top = `${y}%`;
    surface.append(marker);
    return marker;
  });
  return corners;
}

export function createDialView(body) {
  const surface = document.createElement('div');
  const canvas = document.createElement('canvas');
  surface.className = 'clock-dials';
  surface.setAttribute('aria-hidden', 'true');
  surface.append(canvas);
  const corners = createProjectionMarkers(surface);
  body.append(surface);
  return { canvas, corners, context: canvas.getContext('2d') };
}

function clipEdge(points, axis, edge, sign) {
  const result = [];
  for (let i = 0; i < points.length; i++) {
    const start = points[i], end = points[(i + 1) % points.length];
    const inside = (start[axis] - edge) * sign >= 0;
    const endInside = (end[axis] - edge) * sign >= 0;
    if (inside) result.push(start);
    if (inside === endInside) continue;
    const fraction = (edge - start[axis]) / (end[axis] - start[axis]);
    result.push(start.map((value, index) => value + fraction * (end[index] - value)));
  }
  return result;
}

function faceProjection(corners) {
  // Use the points as projected by the same CSS perspective that draws the case.
  const quad = corners.map(marker => {
    const { left, top } = marker.getBoundingClientRect();
    return [left, top];
  });
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = quad;
  const winding = (x1 - x0) * (y3 - y0) - (x3 - x0) * (y1 - y0);
  if (winding <= .01) return null;

  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const h = (dx1 * dy3 - dx3 * dy1) / determinant;
  const a = x1 * (1 + g) - x0, b = x3 * (1 + h) - x0;
  const d = y1 * (1 + g) - y0, e = y3 * (1 + h) - y0;
  function toLocal([x, y]) {
    const ax = a - x * g, bx = b - x * h;
    const dy = d - y * g, ey = e - y * h;
    const det = ax * ey - bx * dy;
    return [((x - x0) * ey - bx * (y - y0)) / det,
      (ax * (y - y0) - (x - x0) * dy) / det];
  }
  return { quad, toLocal };
}

export function dialViewPoint(view, x, y) {
  return faceProjection(view.corners)?.toLocal([x, y]);
}

function visibleBounds(corners, viewport) {
  const projection = faceProjection(corners);
  if (!projection) return null;
  const padding = 12;
  let polygon = clipEdge(projection.quad, 0, viewport.left - padding, 1);
  polygon = clipEdge(polygon, 0, viewport.right + padding, -1);
  polygon = clipEdge(polygon, 1, viewport.top - padding, 1);
  polygon = clipEdge(polygon, 1, viewport.bottom + padding, -1);
  if (!polygon.length) return null;
  const local = polygon.map(projection.toLocal);
  const xs = local.map(([x]) => x), ys = local.map(([, y]) => y);
  return {
    left: Math.max(0, Math.min(...xs)), right: Math.min(1, Math.max(...xs)),
    top: Math.max(0, Math.min(...ys)), bottom: Math.min(1, Math.max(...ys)),
  };
}

export function paintDialView(view, viewport, pixelsPerFace, layout, size, side, state, pins) {
  const { canvas, corners, context } = view;
  const bounds = visibleBounds(corners, viewport);
  if (!bounds || bounds.right <= bounds.left || bounds.bottom <= bounds.top) {
    canvas.hidden = true;
    return;
  }
  const { left, top, right, bottom } = bounds;
  const width = right - left, height = bottom - top;
  const textureSize = fraction => Math.min(MAX_TEXTURE, Math.ceil(fraction * pixelsPerFace));
  const textureWidth = textureSize(width), textureHeight = textureSize(height);
  if (canvas.width !== textureWidth) canvas.width = textureWidth;
  if (canvas.height !== textureHeight) canvas.height = textureHeight;
  canvas.hidden = false;
  canvas.style.left = `${left * 100}%`;
  canvas.style.top = `${top * 100}%`;
  canvas.style.width = `${width * 100}%`;
  canvas.style.height = `${height * 100}%`;
  context.resetTransform();
  context.clearRect(0, 0, textureWidth, textureHeight);
  const scaleX = textureWidth / width, scaleY = textureHeight / height;
  context.setTransform(scaleX, 0, 0, scaleY, -left * scaleX, -top * scaleY);

  const spacing = layout.spacing / 100, start = layout.inset / 100;
  const radius = spacing * .4;
  const pixelsPerDial = spacing * Math.min(scaleX, scaleY);
  // When a dial would be less than one pixel, sample the overview. At readable
  // zoom levels every visible dial, hand and pin is drawn at its real position.
  const stride = Math.max(1, Math.ceil(1 / pixelsPerDial));
  const first = value => Math.max(0, Math.floor((value - start) / spacing) - 1);
  const last = value => Math.min(size - 1, Math.ceil((value - start) / spacing) + 1);
  const firstRow = first(top), lastRow = last(bottom);
  const firstCol = first(left), lastCol = last(right);
  const dialColor = side ? '#12386c' : '#85c9ea';
  const markerColor = side ? '#a6ddf5' : '#12386c';

  for (let row = firstRow; row <= lastRow; row += stride) {
    for (let col = firstCol; col <= lastCol; col += stride) {
      const x = start + col * spacing, y = start + row * spacing;
      context.beginPath();
      context.arc(x, y, radius * stride, 0, FULL_TURN);
      context.fillStyle = dialColor;
      context.fill();
      if (pixelsPerDial < 3) continue;
      if (pixelsPerDial >= 15) {
        context.strokeStyle = '#132d4f';
        context.lineWidth = radius * .09;
        context.stroke();
        for (const [hour, [dx, dy]] of TICKS.entries()) {
          context.beginPath();
          context.arc(x + dx * radius * .78, y + dy * radius * .78, radius * .045, 0, FULL_TURN);
          context.fillStyle = hour === 0 ? '#f8cb4d' : markerColor;
          context.fill();
        }
      }
      const hour = genericDialHours(state, size, side, row * size + col);
      const [dx, dy] = TICKS[(hour % 12 + 12) % 12];
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + dx * radius * .72, y + dy * radius * .72);
      context.strokeStyle = '#f8cb4d';
      context.lineWidth = radius * .14;
      context.stroke();
    }
  }
  if (pixelsPerDial < 3) return;
  const pinWidth = size - 1;
  for (let row = firstRow; row <= Math.min(lastRow, pinWidth - 1); row++) {
    for (let col = firstCol; col <= Math.min(lastCol, pinWidth - 1); col++) {
      const physical = row * pinWidth + (side ? pinWidth - 1 - col : col);
      const x = start + (col + .5) * spacing, y = start + (row + .5) * spacing;
      context.beginPath();
      context.arc(x, y, radius * .4, 0, FULL_TURN);
      context.fillStyle = pins[physical] !== Boolean(side) ? '#ffe15c' : '#ad7c19';
      context.fill();
    }
  }
}
