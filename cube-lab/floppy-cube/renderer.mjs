import { canvasHitTest } from '../canvas-turn-gesture.mjs?v=1';
import { faceCoordinates } from '../cube.mjs';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { moves } from './model.mjs';
import { canSuperTurn, posedPieces } from './super-model.mjs?v=1';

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
const mesh=faceCoordinates.map(face=>({
  normal:face.normal, body:quad([0,0,0],face,.324,.324), sticker:quad([0,0,0],face,.326,.282),
}));
const paint=normal=>normal[0] ? (normal[0]>0?'red':'orange') :
  normal[1] ? (normal[1]>0?'white':'yellow') : normal[2]>0?'green':'blue';


export function floppyRenderer(canvas) {
  const submit = depthRenderer(canvas), ctx = submit ? null : canvas.getContext('2d');
  return function draw(state, preview, {yaw,pitch,distance}, superMode) {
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
    const clip = [], faces=[], pickMap=preview?null:canvasHitTest(w,h);
    const add = (vertices,normal,ink,candidates) => {
      if (dot(normal,sub(eye,vertices[0])) <= 0) return;
      const rgb=scale(ink,.64+.36*Math.max(0,dot(normal,[-.23,.88,.43])));
      const p=vertices.map(place);
      if(candidates)pickMap?.add(p,candidates);
      if (submit) for (const i of [0,1,2,0,2,3]) clip.push(...p[i],...rgb);
      else faces.push({p,rgb,depth:p.reduce((n,v) => n+v[3],0)/4});
    };
    const move=preview&&moves[preview.move];
    for (const {origin,position,basis} of posedPieces(state)) {
      const moving=move&&position[move.axis]===move.sign;
      const orient=p=>[0,1,2].map(i=>dot(p,basis.map(v=>v[i])));
      const previewAt=p=>moving?rotate(p,move.axis,preview.angle):p;
      const center=scale(position,2/3);
      const placed=p=>previewAt(orient(p).map((v,i)=>v+center[i]));
      const sides=moves.flatMap(({axis,sign},i)=>position[axis]===sign?[i]:[]);
      for (const {normal,body,sticker} of mesh) {
        const n=previewAt(orient(normal));
        let candidates;
        if(pickMap){
          const point=placed(scale(normal,.326)), pixel=pickMap.screen(place(point));
          const front=sides.filter(i=>n[moves[i].axis]===moves[i].sign);
          candidates=(front.length?front:sides).map(id=>{
            const {axis,sign}=moves[id], next=pickMap.screen(place(rotate(point,axis,-sign*.16)));
            return {id,tangent:sub(next,pixel),legal:!superMode||canSuperTurn(state,3*id)};
          });
        }
        add(body.map(placed),n,plastic,candidates);
        if(normal[1]||dot(origin,normal)===1)add(sticker.map(placed),n,colors[paint(normal)]);
      }
    }
    if (submit) {submit(clip);return pickMap;}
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
    return pickMap;
  };
}
