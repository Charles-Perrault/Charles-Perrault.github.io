import { canvasHitTest } from '../canvas-turn-gesture.mjs?v=2';
import { faceCoordinates } from '../cube.mjs';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { cells, colorAt, dot, rotate } from './model.mjs';

const colors = [
  [.94,.95,.97], [.85,.06,.10], [.08,.67,.29], [1,.84,.07], [1,.39,.075], [.12,.34,.89],
];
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
  return {cell, faces: faceCoordinates.map((face,f) => ({
    f, normal: face.normal, body: quad(center,face,.324,.324),
    sticker: dot(cell,face.normal) === 1 ? quad(center,face,.326,.282):null,
  }))};
});

export function voidRenderer(canvas) {
  const submit = depthRenderer(canvas), ctx = submit ? null : canvas.getContext('2d');
  let hitTest=null;
  const draw = function(state, preview, {yaw,pitch,distance}) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    hitTest=canvasHitTest(w,h);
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
    const add = (vertices,normal,ink,target=null) => {
      if (dot(normal,sub(eye,vertices[0])) <= 0) return;
      const rgb=scale(ink,.64+.36*Math.max(0,dot(normal,[-.23,.88,.43])));
      const p=vertices.map(place);
      hitTest.add(p,target,[0,1,2,0,2,3]);
      if (submit) for (const i of [0,1,2,0,2,3]) clip.push(...p[i],...rgb);
      else faces.push({p,rgb,depth:p.reduce((n,v) => n+v[3],0)/4});
    };
    for (const {cell,faces:pieceFaces} of mesh) {
      const moving = preview && cell[preview.axis]+1>=preview.layer && cell[preview.axis]+1<=(preview.endLayer??preview.layer);
      const pose = p => moving ? rotate(p,preview.axis,preview.angle) : p;
      for (const {f,normal,body,sticker} of pieceFaces) {
        const n=pose(normal);
        add(body.map(pose),n,plastic);
        if (sticker) {
          const anchor=sticker[0].map((x,i)=>(x+sticker[2][i])/2);
          const axis=normal.findIndex(Boolean);
          const [sx,sy]=hitTest.screen(place(anchor));
          const [tx,ty]=hitTest.screen(place(rotate(anchor,axis,-normal[axis]*.2)));
          add(sticker.map(pose),n,colors[colorAt(state,f,cell)],
            preview?null:{face:'URFDLB'[f],tangent:[tx-sx,ty-sy]});
        }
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
  draw.pick=(x,y)=>hitTest?.hit(x,y);
  return draw;
}
