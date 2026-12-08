import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { canvasHitTest } from '../canvas-turn-gesture.mjs?v=2';
import { dot, cross, rotate, add, scale, normals } from './geometry.mjs';
import { pieces } from './mesh.mjs';
import { transform,orientations } from './model.mjs';
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const body=[.033,.044,.06], colors=[
 [1,.82,.08],[.98,.39,.09],[.10,.70,.34],[.92,.94,.99],[.89,.055,.095],[.11,.32,.91],
 [.80,.15,.68],[.15,.7,.79],[.55,.26,.08],[.58,.8,.14],[.52,.29,.84],
];
const ids=[...new Set(pieces.flatMap(p=>p.faces.map(f=>f.color)).filter(c=>c!==null))].sort((a,b)=>a-b);
const palette=new Map(ids.map((id,i)=>[id,colors[i]]));
const prepared=pieces.map(p=>p.faces.map(({points,normal,color})=>{
  const c=scale(points.reduce(add,[0,0,0]),1/points.length);
  const vertices=points.map(v=>add(scale(v,.975),scale(p.center,.025)));
  return {normal,color,c,vertices};
}));
export function createRenderer(canvas){
 const submit=depthRenderer(canvas), ctx=submit?null:canvas.getContext('2d');
 return (state,preview,{yaw,pitch,distance})=>{
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const hit=canvasHitTest(w,h),dpr=Math.min(devicePixelRatio||1,2),width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(look,right),eye=scale(look,distance);
  const wide=w>=680,zoom=wide?2.82:Math.min(1.85,w/h*1.78);
  const project=p=>{const z=distance-dot(p,look);return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+(wide?0:.45*z),z-2,z];};
  const r=preview&&normals[preview.axis], selected=new Set(preview?.pieces);
  const packed=[],fallback=[];
  function paint(points,normal,ink,payload){
    if(dot(normal,sub(eye,points[0]))<=0)return;
    const p=points.map(project);
    if(payload)hit.add(p,payload);
    if(submit){for(let i=1;i+1<p.length;i++)for(const j of [0,i,i+1])packed.push(...p[j],...ink);}
    else fallback.push({p,ink,z:p.reduce((s,v)=>s+v[3],0)/p.length});
  }
  prepared.forEach((facets,i)=>{
    const tr=p=>{const v=transform(orientations[state[i]],p);const turn=preview?.axis<12?Math.PI:preview?.direction*2*Math.PI/3;return r&&selected.has(i)?rotate(v,r,turn*preview.fraction):v;};
    for(const f of facets){
      const n=tr(f.normal);
      const ink=f.color===null?body:scale(palette.get(f.color),.73+.26*Math.max(0,dot(n,[-.28,.88,.43])));
      paint(f.vertices.map(tr),n,ink,{piece:i,point:tr(f.c)});
    }
  });
  if(submit)submit(packed);
  else if(ctx){
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    for(const {p,ink} of fallback.sort((a,b)=>b.z-a.z)){
      ctx.beginPath();p.forEach((v,i)=>ctx[i?'lineTo':'moveTo'](...hit.screen(v)));ctx.closePath();
      ctx.fillStyle='rgb('+ink.map(x=>Math.round(x*255)).join(',')+')';ctx.fill();
    }
  }
  return {pick:hit.hit,tangent(p,m){return sub(hit.screen(project(rotate(p,normals[m.axis],.18))),hit.screen(project(p)));}};
 };
}
