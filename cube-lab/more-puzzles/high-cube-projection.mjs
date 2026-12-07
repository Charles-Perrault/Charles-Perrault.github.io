import { stickerIndex } from './high-cube.mjs';
import { cross, dot } from '../pyraminx/renderer.mjs';

const bits = [-1, 1], sides = [];
for (let axis = 0; axis < 3; axis++) for (const sign of bits) {
  const other = [0,1,2].filter(i => i !== axis);
  sides.push([[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) => {
    const point = []; point[axis] = sign; point[other[0]] = u; point[other[1]] = v; return point;
  }));
}

// One tesseract: its 3D cells contain rails indexed by V and U.
// The nearest cell is cut away to reveal the other cells.
export function projectionBlocks(cube, cutaway = 6, slices = []) {
  const {n, dimensions} = cube, blocks = [];
  for (let cell = 0; cell < 8; cell++) {
    if (cell === cutaway) continue;
    const axis = cell >> 1, axes = [0,1,2,3].filter(a => a !== axis), sign = cell % 2 ? -1 : 1;
    for (let x=0;x<n;x++) for (let y=0;y<n;y++) for (let z=0;z<n;z++)
      for (let v=0;v<n;v++) for (let u=0;u<(dimensions >= 6 ? n : 1);u++) {
        const indices = [x,y,z], coords = Array(dimensions).fill(0);
        axes.forEach((a,i) => coords[a] = indices[i]);
        coords[axis] = sign > 0 ? n-1 : 0; coords[4] = v; if (dimensions >= 6) coords[5] = u;
        for (let extra = 6; extra < dimensions; extra++) coords[extra] = slices[extra] ?? 0;
        blocks.push({cell, axis, axes, sign, indices, coords, v, u});
      }
  }
  return blocks;
}

export function projectionSurfaces(cube, yaw, pitch, zoom, width, height, tiltX = 0, tiltY = 0, slices = []) {
  const n = cube.n, forward = [Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right = [Math.cos(yaw),0,-Math.sin(yaw)], up = cross(forward,right), surfaces = [];
  const span = Math.min(width, height) * (cube.dimensions >= 6 ? 1.05 : .85);
  const cx = Math.cos(tiltX), sx = Math.sin(tiltX), cy = Math.cos(tiltY), sy = Math.sin(tiltY);
  const depthWeights = [sx * cy, sy, 0, cx * cy];
  let cutaway = 0;
  for (let cell = 1; cell < 8; cell++) {
    if (depthWeights[cell >> 1] * (cell % 2 ? -1 : 1)
      > depthWeights[cutaway >> 1] * (cutaway % 2 ? -1 : 1)) cutaway = cell;
  }
  for (const block of projectionBlocks(cube, cutaway, slices)) {
    const {cell, axis, axes, sign, indices, coords, v, u} = block;
    // V and U arrange small blocks inside each main-dimensional cube.
    const subdivisions = [n, cube.dimensions >= 6 ? n : 1, 1], subindices = [v,u,0];
    const centers = indices.map((index,i) => cube.dimensions >= 6
      ? 2.2 * ((index + .5) / n - .5) + 1.2 * (subindices[i] + .5 - subdivisions[i]/2) / (n*subdivisions[i])
      : -1 + (2/n)*(index+(subindices[i]+.5)/subdivisions[i]));
    const radii = [0, 1, 2].map(() => (cube.dimensions >= 6 ? .54 : .72)/(n*n));
    function project(corner) {
      const point = []; point[axis] = (cube.dimensions >= 6 ? 1.85 : 1.57)*sign;
      axes.forEach((a,i) => point[a] = centers[i] + radii[i]*corner[i]);
      const [x, y, z, w] = point;
      const wx = x * sx + w * cx, depth4 = y * sy + wx * cy;
      const distance4 = cube.dimensions >= 6 ? 3.2 : 2.7, h = distance4 / (distance4 - depth4);
      const xyz = [(x * cx - w * sx) * h, (y * cy - wx * sy) * h, z * h];
      const depth = dot(xyz,forward), k = span*zoom/(6.5-depth);
      return {x:width/2+dot(xyz,right)*k, y:height/2-dot(xyz,up)*k, depth};
    }
    const corners = bits.flatMap(x => bits.flatMap(y => bits.map(z => project([x,y,z]))));
    const middle = corners.reduce((sum,p) => [sum[0]+p.x/8,sum[1]+p.y/8,sum[2]+p.depth/8],[0,0,0]);
    for (let side=0;side<6;side++) {
      const polygon = sides[side].map(project), [a,b,c] = polygon;
      const normal = cross([b.x-a.x,b.y-a.y,b.depth-a.depth],[c.x-a.x,c.y-a.y,c.depth-a.depth]);
      const outward = dot(normal,[a.x-middle[0],a.y-middle[1],a.depth-middle[2]]);
      if (normal[2]*outward <= 0) continue;
      // At the ends of a rail, show the corresponding V/U boundary sticker.
      const railAxis = side >> 1, sidePositive = side % 2 === 1;
      let colorCell = cell;
      if (railAxis < Math.min(2, cube.dimensions-4) && (sidePositive ? subindices[railAxis] === n-1 : subindices[railAxis] === 0))
        colorCell = 2*(4+railAxis) + (sidePositive ? 0 : 1);
      surfaces.push({polygon, color: cube.state[stickerIndex(n,cube.dimensions,colorCell,coords)], side,
        depth: polygon.reduce((sum,p)=>sum+p.depth,0)/4});
    }
  }
  return surfaces.sort((a,b)=>a.depth-b.depth);
}

export function drawProjection(canvas, cube, yaw, pitch, zoom, colors, tiltX, tiltY, slices = []) {
  const ctx = canvas.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2);
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  const pixelWidth = Math.round(width * dpr), pixelHeight = Math.round(height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  for (const {polygon,color,side} of projectionSurfaces(cube,yaw,pitch,zoom,width,height,tiltX,tiltY,slices)) {
    ctx.beginPath(); polygon.forEach((p,i)=>i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y)); ctx.closePath();
    ctx.fillStyle=colors[color]; ctx.fill(); ctx.fillStyle=`rgba(0,0,0,${[.12,.29,.42][side >> 1]})`; ctx.fill();
    ctx.strokeStyle='rgba(16,23,31,.75)'; ctx.lineWidth=.7; ctx.stroke();
  }
}
