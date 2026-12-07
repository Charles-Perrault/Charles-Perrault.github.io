import { faceCoordinates } from '../cube.mjs';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { cells, moves, stickerColor } from './model.mjs';

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function rotate(p,axis,angle){
  const v=p.slice(),a=(axis+1)%3,b=(axis+2)%3,c=Math.cos(angle),s=Math.sin(angle);
  v[a]=p[a]*c-p[b]*s;v[b]=p[a]*s+p[b]*c;return v;
}

const colors = {
  white:[.94,.95,.97],red:[.85,.06,.10],green:[.08,.67,.29],
  yellow:[1,.84,.07],orange:[1,.39,.075],blue:[.12,.34,.89],
};
const plastic = [.073,.083,.098];
const sub = (a,b) => a.map((v,i) => v-b[i]);
const scale = (v,s) => v.map(a => a*s);
const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x];

function quad(center, {normal,col,row}, offset, half) {
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t]) =>
    center.map((v,i) => v + normal[i]*offset + col[i]*half*s + row[i]*half*t));
}
const mesh = cells.map(cell => {
  const center = scale(cell,2/3);
  return {cell, faces: faceCoordinates.map(face => ({
    normal: face.normal, body: quad(center,face,.324,.324),
    sticker: face.normal[1] || dot(cell,face.normal) === 1 ? quad(center,face,.326,.282):null,
  }))};
});

export function floppyRenderer(canvas) {
  const submit = depthRenderer(canvas), ctx = submit ? null : canvas.getContext('2d');
  return function draw(state, preview, {yaw,pitch,distance}) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1,2);
    const width = Math.round(w*dpr), height = Math.round(h*dpr);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const facing = [Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
    const right = [Math.cos(yaw),0,-Math.sin(yaw)], up = cross(facing,right);
    const eye = scale(facing,distance), wide = w>=680;
    const zoom = wide ? 2.5 : Math.min(1.75,w/h*2.25);
    const place = p => {
      const depth = distance-dot(p,facing);
      return [dot(p,right)*zoom*h/w,dot(p,up)*zoom + (wide?0:.29*depth),depth-2,depth];
    };
    const clip = [], faces=[];
    const add = (vertices,normal,ink) => {
      if (dot(normal,sub(eye,vertices[0])) <= 0) return;
      const rgb=scale(ink,.64+.36*Math.max(0,dot(normal,[-.23,.88,.43])));
      const p=vertices.map(place);
      if (submit) for (const i of [0,1,2,0,2,3]) clip.push(...p[i],...rgb);
      else faces.push({p,rgb,depth:p.reduce((n,v) => n+v[3],0)/4});
    };
    const move=preview&&moves[preview.move];
    for (const {cell,faces:pieceFaces} of mesh) {
      const moving = move && cell[move.axis]===move.sign;
      const pose = p => moving ? rotate(p,move.axis,preview.angle*move.sign) : p;
      for (const {normal,body,sticker} of pieceFaces) {
        const n=pose(normal);
        add(body.map(pose),n,plastic);
        if (sticker) add(sticker.map(pose),n,colors[stickerColor(state,cell,normal)]);
      }
    }
    if (submit) return submit(clip);
    if (!ctx) return;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    for (const {p,rgb} of faces.sort((a,b)=>b.depth-a.depth)) {
      ctx.beginPath();
      for (const [i,[x,y,,z]] of p.entries()) ctx[i?'lineTo':'moveTo']((1+x/z)*w/2,(1-y/z)*h/2);
      ctx.closePath();
      ctx.fillStyle='rgb('+rgb.map(v=>Math.round(255*v)).join(',')+')';
      ctx.fill();
    }
  };
}
