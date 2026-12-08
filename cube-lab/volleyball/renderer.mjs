import {bindCanvasTurns,canvasHitTest,dragDirection} from '../canvas-turn-gesture.mjs?v=2';
import {depthRenderer} from '../curvy-copter-plus/depth-renderer.mjs';
import {perspectiveCamera} from '../perspective-camera.mjs';
import {add,cross,dot,scale} from '../shape-mods/geometry.mjs';
import {colorOf,grooveRadius,moves,palette,slots,sphereRadius,tracks} from './model.mjs';
const unit=p=>scale(p,1/Math.hypot(...p));
const spin=(p,n,t)=>add(add(scale(p,Math.cos(t)),scale(cross(n,p),Math.sin(t))),scale(n,dot(n,p)*(1-Math.cos(t))));
const inView=([x,y,z])=>[x,z,-y];
const dark=[.058,.086,.12];
const rgb=color=>'rgb('+color.map(x=>Math.round(x*255)).join(',')+')';
const avg=p=>p[0].map((_,i)=>p.reduce((a,v)=>a+v[i],0)/p.length);
function clipHalfspace(poly,signed){
 const kept=[];
 for(const [i,p] of poly.entries()){
  const q=poly[(i+1)%poly.length],a=signed(p),b=signed(q);
  if(a>=0)kept.push(p);
  if(a*b<0){const t=a/(a-b);kept.push(p.map((v,j)=>v+t*(q[j]-v)));}
 }
 return kept;
}
const clipSlab=(poly,axis,side)=>clipHalfspace(poly,p=>side*p[axis]-grooveRadius);
function sphere(){
 const bands=[];
 const point=(t,a)=>[Math.cos(t)*Math.cos(a),Math.sin(t),Math.cos(t)*Math.sin(a)];
 for(let i=0;i<38;i++)for(let j=0;j<76;j++){
  const t=(i/38-.5)*Math.PI,u=((i+1)/38-.5)*Math.PI,a=j/38*Math.PI,b=(j+1)/38*Math.PI;
  const cells=[point(t,a),point(t,b),point(u,b),point(u,a)];
  const n=unit(avg(cells)),big=cells.map(p=>scale(p,sphereRadius));
  let full=false;
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
   const shell=clipSlab(clipSlab(clipSlab(big,0,x),1,y),2,z);
   if(shell.length>=3){
    const octant=[x,y,z];
    for(let axis=0;axis<3;axis++){
      let patch=shell;
      for(let other=0;other<3;other++)if(other!==axis)patch=clipHalfspace(patch,p=>octant[axis]*p[axis]-octant[other]*p[other]);
      if(patch.length>=3)bands.push({points:patch,normal:n,ink:palette[axis*2+(octant[axis]>0?1:0)]});
    }
   }
   full ||= big.every(p=>x*p[0]>=grooveRadius&&y*p[1]>=grooveRadius&&z*p[2]>=grooveRadius);
  }
  if(!full)bands.push({points:cells.map(p=>scale(p,sphereRadius*.84)),normal:n,ink:dark});
 }
 return bands;
}
const panels=sphere();
function tile(center,slot){
 const n=unit(center),normalAxis=moves[tracks.findIndex(t=>t.includes(slot))*2].axis;
 const b=unit(cross(n,normalAxis)),a=normalAxis;
 const wide=grooveRadius*.95,r=sphereRadius*1.008;
 const curve=(i,j)=>{
  const x=i*wide,y=j*wide;
  return add(add(scale(n,Math.sqrt(r*r-x*x-y*y)),scale(a,x)),scale(b,y));
 };
 const out=[];
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){
  const x=i/2-1,y=j/2-1;
  const points=[curve(x,y),curve(x+.5,y),curve(x+.5,y+.5),curve(x,y+.5)];
  out.push({points,normal:unit(avg(points)),top:true});
 }
 return out;
}
const marbles=slots.map(tile);
export function renderer(canvas,panel,canDrag,manual){
 const gpu=depthRenderer(canvas),ctx=gpu?null:canvas.getContext('2d');
 const camera={yaw:.47,pitch:.55,zoom:1};let hit,projection,state,frame;
 bindCanvasTurns(canvas,{
  direct:true,
  pick(x,y){
   if(!canDrag())return null;
   const found=hit?.hit(x,y);if(found?.slot===undefined)return null;
   const center=inView(slots[found.slot]);
   return [0,2,4].flatMap(id=>{
    if(!tracks[moves[id].track].includes(found.slot))return [];
    const axis=inView(moves[id].axis),a=projection.project(spin(center,axis,-.08)),b=projection.project(spin(center,axis,.08));
    return [{id,tangent:b.map((v,i)=>v-a[i])}];
   });
  },
  turn(choices,drag){
   const rank=({tangent})=>Math.abs(drag.dx*tangent[0]+drag.dy*tangent[1])/Math.hypot(...tangent);
   const move=choices.reduce((a,b)=>rank(a)>=rank(b)?a:b);
   manual(dragDirection(drag,move.tangent)<0?moves[move.id].inverse:move.id);
  },
  orbit(dx,dy){camera.yaw-=dx*.008;camera.pitch=Math.max(-1.54,Math.min(1.54,camera.pitch+dy*.008));draw(state,frame);}
 });
 canvas.onwheel=e=>{e.preventDefault();camera.zoom=Math.max(.55,Math.min(2.2,camera.zoom*Math.exp(-e.deltaY*.0016)));draw(state,frame);};
 function draw(next,preview){
  if(next===undefined)return;state=next;frame=preview;
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  if(!w||!h)return;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  const mobile=w<=740,base=canvas.getBoundingClientRect().top;
  const top=mobile?Math.max(95,...Array.from(document.querySelectorAll('.puzzle-switcher,.setup-dock,.lab-setup'),n=>n.getBoundingClientRect().bottom-base+8)):0;
  const room=mobile?Math.max(60,panel.querySelector('.moves-dock').getBoundingClientRect().top-base-top):h;
  projection=perspectiveCamera(camera.yaw,camera.pitch,3.3,camera.zoom,Math.min(w*(mobile?.212:.105),room*(mobile?.235:.18)),w*(mobile?.5:.42),top+room*.5);
  hit=canvasHitTest(w,h);
  const verts=[],surfaces=[];
  const project=p=>{
   const [x,y]=projection.project(p),z=dot(projection.eye.map((v,i)=>v-p[i]),projection.forward);
   return [(2*x/w-1)*z,(1-2*y/h)*z,z-2,z];
  };
  function face(points,normal,color,slot){
   const center=avg(points);
   if(dot(normal,projection.eye.map((v,i)=>v-center[i]))<=0)return;
   const clip=points.map(project),light=.68+.32*Math.max(0,dot(normal,[-.27,.79,.55]));
   const ink=color.map(v=>v*light);
   hit.add(clip,{slot});
   if(gpu){
    for(let i=1;i+1<clip.length;i++)for(const point of [clip[0],clip[i],clip[i+1]])verts.push(...point,...ink);
   }else surfaces.push({clip,ink,z:dot(center,projection.forward)});
  }
  for(const {points,normal,ink} of panels)face(points.map(inView),inView(normal),ink);
  const moving=preview?tracks[moves[preview.id].track]:null;
  for(const [slot,faces] of marbles.entries()){
   const apply=p=>inView(moving?.includes(slot)?spin(p,moves[preview.id].axis,moves[preview.id].radians*preview.fraction):p);
   const ink=palette[colorOf(state[slot])];
   for(const {points,normal,top} of faces)face(points.map(apply),apply(normal),top?ink:ink.map(v=>v*.57),slot);
  }
  if(gpu){gpu(verts);return;}
  if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  for(const {clip,ink} of surfaces.sort((a,b)=>a.z-b.z)){
   ctx.beginPath();for(const [i,[x,y,,z]] of clip.entries())ctx[i?'lineTo':'moveTo']((1+x/z)*w/2,(1-y/z)*h/2);
   ctx.closePath();ctx.fillStyle=rgb(ink);ctx.fill();ctx.lineWidth=.6;ctx.strokeStyle=ctx.fillStyle;ctx.stroke();
  }
 }
 return {draw,reset(){Object.assign(camera,{yaw:.47,pitch:.55,zoom:1});draw(state,frame);}};
}
