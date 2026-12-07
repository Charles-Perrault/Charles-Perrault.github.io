import { stickerIndex } from './high-cube.mjs?v=4';

const unit = [0, 1, 2].map(i => [0, 1, 2].map(j => Number(i === j)));
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const add = (a, b) => a.map((v, i) => v + b[i]);
const scale = (a, n) => a.map(v => v * n);

// Fixed basis keeps the same axis in the same place when dimension changes.
const directions = [...unit, ...Array.from({length: 7}, (_, i) => {
  const z = .16 + .10 * i, r = Math.sqrt(1 - z*z), angle = .42 + i*goldenAngle;
  return [r*Math.cos(angle), r*Math.sin(angle), z];
})];

export function facetLayout(dimensions, spread, plane = dimensions - 1, tilt = 0) {
  const distance = .40 + 1.55*Math.max(0, Math.min(1, spread));
  return Array.from({length: 2*dimensions}, (_, cell) => {
    const axis = cell >> 1;
    const sign = cell % 2 ? -1 : 1;
    // Rotate the N-D facet normal in the X/high-axis plane before mapping to 3D.
    let projected = directions[axis];
    if (axis === 0) projected = add(scale(directions[0], Math.cos(tilt)), scale(directions[plane], Math.sin(tilt)));
    if (axis === plane) projected = add(scale(directions[plane], Math.cos(tilt)), scale(directions[0], -Math.sin(tilt)));
    return {cell, axis, sign, center: scale(projected, distance*sign)};
  });
}

// Each exploded box is a sample of one (D-1)-dimensional facet, not a second cube.
// Include the highest free axis in the thumbnail to surface high-axis turns.
export function facetSampleAxes(dimensions, cell) {
  const free = Array.from({length: dimensions}, (_, axis) => axis).filter(axis => axis !== (cell >> 1));
  return [free[0], free[1], free.at(-1)];
}

export function facetSticker(cube, cell, position) {
  const coords = Array(cube.dimensions).fill(Math.floor((cube.n - 1)/2));
  facetSampleAxes(cube.dimensions, cell).forEach((axis, i) => { coords[axis] = position[i]; });
  return cube.state[stickerIndex(cube.n, cube.dimensions, cell, coords)];
}

export function drawBloom(canvas, cube, names, colors, {yaw, pitch, zoom, spread, focus, plane, tilt}) {
  const ctx = canvas.getContext('2d');
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return [];
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w*dpr); canvas.height = Math.round(h*dpr);
  ctx.scale(dpr, dpr);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const rotate = ([x,y,z]) => {
    const depth = -sy*x + cy*z;
    return [cy*x + sy*z, cp*y - sp*depth, sp*y + cp*depth];
  };
  const worldSize = Math.min(w,h)*.186*zoom;
  const screen = ([x,y,z]) => {
    const perspective = 7/(7-z);
    return [w/2+x*worldSize*perspective, h/2-y*worldSize*perspective, z];
  };
  const path = vertices => {
    ctx.beginPath(); ctx.moveTo(...vertices[0].slice(0,2));
    for (const p of vertices.slice(1)) ctx.lineTo(...p.slice(0,2));
    ctx.closePath();
  };
  const tilesPerEdge = Math.min(9, cube.n);
  const sample = index => Math.min(cube.n-1, Math.floor((index+.5)*cube.n/tilesPerEdge));
  const half = .19;
  const scene = facetLayout(cube.dimensions, spread, plane, tilt).map(facet => {
    const center = rotate(facet.center);
    return {...facet, center, screenCenter: screen(center)};
  }).sort((a,b) => a.center[2]-b.center[2]);
  ctx.fillStyle = '#101826'; ctx.fillRect(0,0,w,h);
  // Draw colored axis guides behind the shells; all axes live in the same scene.
  for (const facet of scene) {
    const [x,y] = facet.screenCenter;
    ctx.globalAlpha = focus === -1 || focus === facet.cell ? .25 : .08;
    ctx.strokeStyle = colors[facet.cell]; ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.moveTo(w/2,h/2); ctx.lineTo(x,y); ctx.stroke();
  }
  const hits = [];
  for (const facet of scene) {
    const selected = focus === facet.cell;
    ctx.globalAlpha = focus === -1 || selected ? 1 : .22;
    const polygons = [];
    for (let side=0; side<3; side++) {
      const depth = rotate(unit[side])[2], sign = depth < 0 ? -1 : 1;
      if (Math.abs(depth) < 1e-6) continue;
      const [a,b] = [0,1,2].filter(axis => axis !== side);
      const project = (u,v) => {
        const p = []; p[side]=sign*half; p[a]=(2*u-1)*half; p[b]=(2*v-1)*half;
        return screen(add(facet.center, rotate(p)));
      };
      polygons.push([project(0,0),project(1,0),project(1,1),project(0,1)]);
      for (let v=0; v<tilesPerEdge; v++) for (let u=0; u<tilesPerEdge; u++) {
        const pos = []; pos[side]=sign < 0 ? 0 : cube.n-1; pos[a]=sample(u); pos[b]=sample(v);
        const t=tilesPerEdge;
        path([project(u/t,v/t),project((u+1)/t,v/t),project((u+1)/t,(v+1)/t),project(u/t,(v+1)/t)]);
        ctx.fillStyle = colors[facetSticker(cube,facet.cell,pos)]; ctx.fill();
        ctx.strokeStyle = '#152031'; ctx.lineWidth = .7; ctx.stroke();
      }
      path(polygons.at(-1)); ctx.strokeStyle = selected ? '#fff' : '#263850'; ctx.lineWidth = selected ? 2 : 1; ctx.stroke();
    }
    const [x,y] = facet.screenCenter;
    ctx.font = '600 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = (facet.sign === 1 ? '+' : '−') + names[facet.axis];
    ctx.strokeStyle = '#101826'; ctx.lineWidth = 4; ctx.strokeText(label,x,y);
    ctx.fillStyle = '#fff'; ctx.fillText(label,x,y);
    hits.push({cell:facet.cell, polygons});
  }
  ctx.globalAlpha = 1;
  return hits;
}

export function pickFacet(hits,x,y) {
  function contains(polygon) {
    let inside = false;
    for (let i=0,j=polygon.length-1; i<polygon.length; j=i++) {
      const [a,b]=polygon[i], [c,d]=polygon[j];
      if ((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) inside=!inside;
    }
    return inside;
  }
  for (let i=hits.length-1;i>=0;i--) if (hits[i].polygons.some(contains)) return hits[i].cell;
  return -1;
}
