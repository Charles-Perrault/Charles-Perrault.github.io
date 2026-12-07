// Canvas coordinates are CSS pixels, independent of the device pixel ratio.
// Opt into direct turns on a non-null hit with direct:true (or a predicate).
// Background primary drags and secondary-button drags orbit. No-turn taps
// are optional, and default callers retain their Shift+drag behavior.
export function bindCanvasTurns(canvas, { pick, turn, orbit, tap, direct = false }) {
  let pointer;
  const hit = event => {
    const box = canvas.getBoundingClientRect();
    return pick(event.clientX - box.left, event.clientY - box.top, event);
  };
  canvas.addEventListener('pointerdown', event => {
    if (pointer || !event.isPrimary || (event.button !== 0 && event.button !== 2)) return;
    const directMode = typeof direct === 'function' ? direct(event) : direct;
    const primary = event.button === 0;
    const modified = primary && event.shiftKey && event.pointerType !== 'touch';
    const target = primary && (directMode || modified) ? hit(event) : null;
    const turnMode = directMode ? primary && target != null : modified;
    pointer = { id: event.pointerId, button: event.button, turnMode,
      startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY,
      target, path: 0 };
    if (directMode) canvas.focus({preventScroll: true});
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.path += Math.hypot(dx, dy);
    if (!pointer.turnMode) orbit(dx, dy);
  });
  canvas.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    const last = pointer;
    pointer = null;
    const dx = event.clientX - last.startX, dy = event.clientY - last.startY;
    if (last.turnMode && Math.hypot(dx, dy) >= 10) {
      if (last.target != null) turn(last.target, { dx, dy }, event);
    } else if (last.button === 0 && last.path < 6 && Math.hypot(dx, dy) < 6 && tap) {
      const target = last.turnMode ? last.target : hit(event);
      if (target != null) tap(target, event);
    }
  });
  canvas.addEventListener('contextmenu', event => {
    if (typeof direct === 'function' || direct) event.preventDefault();
  });
  const cancel = event => { if (pointer?.id === event.pointerId) pointer = null; };
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('lostpointercapture', cancel);
  return () => { pointer = null; };
}

// Most turns follow the screen tangent when available; right/up chooses the
// forward direction when the hit is centered on the projected turn axis.
export function dragDirection({ dx, dy }, tangent) {
  const fallback = () => (Math.abs(dx) >= Math.abs(dy) ? dx : -dy) >= 0 ? 1 : -1;
  if (!tangent || Math.hypot(...tangent) < 2) return fallback();
  const projection = dx * tangent[0] + dy * tangent[1];
  if (Math.abs(projection) < .15 * Math.hypot(dx, dy) * Math.hypot(...tangent)) return fallback();
  return projection > 0 ? 1 : -1;
}

// Project the local movement caused by a positive turn around a world-space
// axis. The finite difference works with both perspective and orthographic views.
export function projectedTurnTangent(project, point, axis, sense = 1) {
  const [a,b,c] = point, [x,y,z] = axis;
  const tangent = [y*c-z*b, z*a-x*c, x*b-y*a];
  const before = project(point);
  const after = project(point.map((v,i)=>v + .1 * sense * tangent[i]));
  return [after[0]-before[0], after[1]-before[1]];
}

// The renderers use clip-space [x,y,z,w] with w equal to positive camera
// depth. Screen-space barycentric interpolation of 1/w resolves occlusion.
export function canvasHitTest(width, height) {
  const triangles = [];
  const screen = ([x,y,,w]) => [(1 + x / w) * width / 2, (1 - y / w) * height / 2];
  function add(vertices, payload, indices) {
    if (vertices.some(p => p[3] <= 0)) return;
    const points = vertices.map(point => [...screen(point), 1 / point[3]]);
    const put = (i, j, k) => triangles.push([points[i], points[j], points[k], payload]);
    if (indices) {
      for (let i = 0; i < indices.length; i += 3) put(...indices.slice(i, i + 3));
    } else {
      for (let i = 1; i + 1 < points.length; i++) put(0, i, i + 1);
    }
  }
  function hit(x, y) {
    let nearest = 0, value;
    for (const [a,b,c,data] of triangles) {
      const u = [b[0]-a[0], b[1]-a[1]], v = [c[0]-a[0], c[1]-a[1]];
      const det = u[0]*v[1]-u[1]*v[0];
      if (Math.abs(det) < 1e-8) continue;
      const px=x-a[0], py=y-a[1];
      const j=(px*v[1]-py*v[0])/det, k=(u[0]*py-u[1]*px)/det, i=1-j-k;
      if (i < -1e-7 || j < -1e-7 || k < -1e-7) continue;
      const depth=i*a[2]+j*b[2]+k*c[2];
      if (depth > nearest) { nearest=depth; value=data; }
    }
    return value;
  }
  return { add, hit, screen };
}
