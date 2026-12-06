import { stickerIndex } from './high-cube.mjs';

// Each face is a 3D lattice; the other coordinates are fixed slices.
export function volumePolygons(cube, cell, axes, slices, depth, yaw, pitch, nested = false) {
  const n = cube.n, polys = [], coords = slices.slice();
  const rotate = ([x, y, z]) => {
    const a = x * Math.cos(yaw) + z * Math.sin(yaw);
    const b = -x * Math.sin(yaw) + z * Math.cos(yaw);
    return [a, y * Math.cos(pitch) - b * Math.sin(pitch), y * Math.sin(pitch) + b * Math.cos(pitch)];
  };
  const sides = [
    {axis:0, sign:-1, vertices:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]},
    {axis:0, sign:1, vertices:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]},
    {axis:1, sign:-1, vertices:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]},
    {axis:1, sign:1, vertices:[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]},
    {axis:2, sign:-1, vertices:[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]},
    {axis:2, sign:1, vertices:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]},
  ];
  const limits = [n,n,depth];
  const extras = coords.map((_, axis) => axis).filter(axis => axis !== (cell >> 1) && !axes.includes(axis));
  const rows = nested ? n : 1, columns = nested && extras.length > 1 ? n : 1;
  for (let x=0;x<n;x++) for (let y=0;y<n;y++) for (let z=0;z<depth;z++) {
    const pos=[x,y,z]; axes.forEach((axis,i)=>coords[axis]=pos[i]);
    for (const side of sides) {
      if (pos[side.axis] !== (side.sign < 0 ? 0 : limits[side.axis]-1)) continue;
      const normal=[0,0,0]; normal[side.axis]=side.sign;
      if (rotate(normal)[2] <= 0) continue;
      const tangents = [0, 1, 2].filter(axis => axis !== side.axis);
      for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
        if (nested) {
          coords[extras[0]] = row;
          if (extras.length > 1) coords[extras[1]] = column;
        }
        const color = cube.state[stickerIndex(n,cube.dimensions,cell,coords)];
        const vertices = side.vertices.map(vertex => rotate(vertex.map((v, axis) => {
          if (axis === tangents[0]) v = (row + v) / rows;
          if (axis === tangents[1]) v = (column + v) / columns;
          return pos[axis] + .06 + v * .88 - n / 2;
        })));
        polys.push({vertices,color,depth:vertices.reduce((sum,p)=>sum+p[2],0)/4});
      }
    }
  }
  return polys.sort((a,b)=>a.depth-b.depth);
}

export function drawVolume(canvas, cube, cell, axes, slices, depth, yaw, pitch, zoom, colors, nested) {
  const ctx=canvas.getContext('2d'), size=canvas.width;
  ctx.fillStyle='#111923'; ctx.fillRect(0,0,size,size);
  const scale=size*.39*zoom/cube.n;
  for (const poly of volumePolygons(cube,cell,axes,slices,depth,yaw,pitch,nested)) {
    ctx.beginPath(); poly.vertices.forEach(([x,y],i)=>i ? ctx.lineTo(size/2+x*scale,size/2-y*scale) : ctx.moveTo(size/2+x*scale,size/2-y*scale));
    ctx.closePath();ctx.fillStyle=colors[poly.color];ctx.fill();ctx.strokeStyle='#111923';ctx.lineWidth=1;ctx.stroke();
  }
}
