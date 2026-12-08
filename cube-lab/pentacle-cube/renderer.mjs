import { canvasHitTest } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { onFace, dot, cross, rotate, faces, diskPolygons, slots, radius, offset, diskStep, alignment } from './model.mjs?v=1';
const add=(a,b)=>a.map((x,i)=>x+b[i]);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const scale=(a,k)=>a.map(x=>x*k);
const mix=(a,b,k)=>add(scale(a,1-k),scale(b,k));
const color=[[1,.83,.16],[.92,.15,.13],[.08,.67,.31],[.95,.95,.94],[.99,.46,.13],[.14,.35,.84]];
const body=[.03,.038,.053];
const spans=[[-1,-offset],[-offset,offset],[offset,1]];
const square=(a,b)=>[[a,a],[b,a],[b,b],[a,b]];
const m=Math.sqrt(radius**2-offset**2), start=Math.atan2(m,offset), end=Math.atan2(offset,m);
const baseCorner=[[1,1],[offset,1],...Array.from({length:25},(_,i)=>{
  const a=start+(end-start)*i/24;
  return [Math.cos(a)*radius,Math.sin(a)*radius];
}),[1,offset]];
const corners=[[-1,-1],[1,-1],[-1,1],[1,1]].map(([u,v])=>({
  panel:baseCorner.map(([a,b])=>[u*a,v*b]),
  inner:baseCorner.map(p=>[u,v].map((s,i)=>s*(p[i]*.965+.035*.915))),
  id:3*(v+1)+(u+1),point:[u*.83,v*.83],
}));
const out=(v,n,d)=>add(v,scale(n,d));
export function createRenderer(canvas){
 const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
 return (state,preview,{yaw,pitch,distance})=>{
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const hit=canvasHitTest(w,h), dpr=Math.min(devicePixelRatio||1,2);
  const width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(look,right);
  const wide=w>=680,zoom=wide?2.65:Math.min(1.85,w/h*1.52),eye=scale(look,distance);
  const project=p=>{
    const z=distance-dot(p,look);
    return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+(wide?0:.45*z),z-2,z];
  };
  const axis=preview&&faces[preview.face].normal;
  const isLayer=preview?.kind==='layer', isDisc=preview?.kind==='disc';
  const angle=preview ? -preview.direction*preview.amount*preview.fraction*(isLayer?Math.PI/2:diskStep):0;
  const transform = active=>active&&angle ? v=>rotate(v,axis,angle) : v=>v;
  const packed=[],fallback=[];
  const queue=(points,normal,ink,data)=>{
    if(dot(normal,sub(eye,points[0]))<=0)return;
    const polygon=points.map(project);
    if(data)hit.add(polygon,data);
    if(submit){
      for(let i=1;i+1<polygon.length;i++)for(const p of [polygon[0],polygon[i],polygon[i+1]])packed.push(...p,...ink);
    }else fallback.push({polygon,ink,depth:polygon.reduce((a,p)=>a+p[3],0)/polygon.length});
  };
  for(const [f,{normal}] of faces.entries()){
    const lighten=n=>.74+.25*Math.max(0,dot(n,[-.3,.84,.43]));
    const position=(p,active,depth=0)=>transform(active)(out(onFace(f,p),normal,depth));
    const animateShell=p=>isLayer&&dot(onFace(f,p),axis)>offset+1e-7;
    for(const [a,b] of spans)for(const [c,d] of spans){
      // The exterior of the turning face is only the frame. The disc on that
      // face remains in its bearing while the adjacent disc caps move.
      const active=animateShell([(a+b)/2,(c+d)/2]);
      queue([[a,c],[b,c],[b,d],[a,d]].map(p=>position(p,active)),transform(active)(normal),body);
    }
    for(const {panel,inner,id,point} of corners){
      const active=animateShell(point),n=transform(active)(normal);
      queue(panel.map(p=>position(p,active,.007)),n,body,{type:'layer',face:f,point:onFace(f,point)});
      queue(inner.map(p=>position(p,active,.012)),n,color[Math.floor(state.core[f*9+id]/9)].map(x=>x*lighten(n)));
    }
    for(const [i,{center,poly}] of diskPolygons[state.phase[f]].entries()){
      const active=isDisc ? preview.face===f : isLayer&&alignment[preview.face][f]>=0&&dot(onFace(f,center),axis)>offset+1e-7;
      const n=transform(active)(normal);
      const points=poly.map(p=>position(p,active,.02));
      queue(points,n,body,{type:'disc',face:f,point:onFace(f,center)});
      queue(poly.map(p=>position(mix(center,p,.966),active,.025)),n,color[state.disks[f*slots+i]].map(x=>x*lighten(n)));
    }
  }
  if(isLayer){
    const [front,back]=[-1,1].map(sign=>square(-1,1).map(p=>{
      const v=onFace(preview.face,p).map((x,i)=>axis[i]?axis[i]*(offset+sign*.002):x);
      return transform(sign>0)(v);
    }));
    queue(front,axis,body);
    queue(back,scale(axis,-1),body);
  }
  if(submit)submit(packed);
  else if(ctx){
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    for(const {polygon,ink} of fallback.sort((a,b)=>b.depth-a.depth)){
      ctx.beginPath();polygon.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...hit.screen(p)));ctx.closePath();
      ctx.fillStyle='rgb('+ink.map(x=>Math.round(x*255)).join(',')+')';ctx.fill();
    }
  }
  return {pick:hit.hit,tangent(point,face){
    const p=hit.screen(project(point)),q=hit.screen(project(rotate(point,faces[face].normal,-.18)));
    return sub(q,p);
  }};
 };
}
