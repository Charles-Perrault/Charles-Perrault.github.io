import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { canvasHitTest } from '../canvas-turn-gesture.mjs?v=2';
import { faces, motionAxes, dot, cross, rotate, point, scale, add, moving, outer, inner, sideUV } from './model.mjs';
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const body=[.033,.044,.060], colors=[
  [1,.83,.09],[.98,.42,.085],[.12,.72,.34],[.92,.94,.99],[.89,.055,.077],[.11,.31,.88],
];
const d=1/3,r=Math.SQRT2/3;
const rect=(a,b,c,e)=>[[a,c],[b,c],[b,e],[a,e]];
function makeTiles(){
  const tiles=[];
  for(let f=0;f<6;f++){
    for(const x of [-1,1])for(const y of [-1,1]){
      const idx=f*9+3*(y+1)+(x+1);
      const square=(inset,limit)=>rect(d+inset,limit,d+inset,limit).map(([u,v])=>[x*u,y*v]);
      tiles.push({f,idx,t:outer[idx],inside:false,at:[x*.68,y*.68],black:[square(0,1)],color:[square(.014,.981)]});
    }
    const idx=f*9+4;
    tiles.push({f,idx,t:outer[idx],inside:false,at:[0,0],black:[rect(-d,d,-d,d)],color:[rect(-d+.014,d-.014,-d+.014,d-.014)]});
    for(let k=0;k<4;k++){
      const [x,y]=sideUV[k], oi=f*9+4+x+y*3, ii=f*4+k;
      const uv=(u,v)=>[u*y+v*x,-u*x+v*y];
      const strips=(inside,gap)=>{
        const width=d-gap, circ=u=>Math.sqrt(r*r-u*u);
        return Array.from({length:24},(_,j)=>{
          const a=width*(j/12-1), b=width*((j+1)/12-1);
          const low=u=>inside?d+gap:circ(u)+gap, hi=u=>inside?Math.max(d+gap,circ(u)-gap):1-gap;
          return [[a,low(a)],[b,low(b)],[b,hi(b)],[a,hi(a)]].map(([u,v])=>uv(u,v));
        });
      };
      tiles.push({f,idx:oi,t:outer[oi],inside:false,at:uv(0,.75),black:strips(false,0),color:strips(false,.014)});
      tiles.push({f,idx:ii,t:inner[ii],inside:true,at:uv(0,.41),black:strips(true,0),color:strips(true,.014)});
    }
  }
  return tiles;
}
const tiles=makeTiles();
export function createRenderer(canvas){
  const submit=depthRenderer(canvas), ctx=submit?null:canvas.getContext('2d');
  return (state,preview,{yaw,pitch,distance})=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio||1,2), width=Math.round(w*dpr),height=Math.round(h*dpr);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
    const right=[Math.cos(yaw),0,-Math.sin(yaw)], up=cross(look,right),eye=scale(look,distance);
    const wide=w>=680,zoom=wide?2.65:Math.min(1.85,w/h*1.48), hit=canvasHitTest(w,h);
    const project=p=>{const z=distance-dot(p,look);return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+(wide?0:.45*z),z-2,z];};
    const axis=preview&&motionAxes[preview.face],angle=preview?-preview.direction*preview.fraction*Math.PI/2:0;
    const xform=go=>go&&angle ? p=>rotate(p,axis,angle):p=>p;
    const packed=[],fallback=[];
    function paint(world,normal,ink,payload){
      if(dot(normal,sub(eye,world[0]))<=0)return;
      const points=world.map(project);
      if(payload)hit.add(points,payload);
      if(submit){for(let i=1;i+1<points.length;i++)for(const j of [0,i,i+1])packed.push(...points[j],...ink);}
      else fallback.push({points,ink,depth:points.reduce((s,p)=>s+p[3],0)/points.length});
    }
    if(angle)for(const side of preview.face<6?[1]:[-1,1]){
      const f=preview.face<6?preview.face:faces.findIndex(x=>dot(x.normal,axis)>.99);
      const n=scale(axis,side);
      for(const sideWall of [-1,1]){
        const move=preview.face<6?sideWall<0:sideWall>0, t=xform(move);
        paint(rect(-1,1,-1,1).map(([u,v])=>t(point(f,u,v,side*(d+sideWall*.002)))),t(scale(n,sideWall)),body);
      }
    }
    for(const {f,idx,t,inside,at,black,color} of tiles){
      const tr=xform(preview&&moving(t,preview.face,inside)), n=tr(t.normal);
      const position=(u,v,h)=>tr(point(f,u,v,h));
      const source=inside?Math.floor(state.inner[idx]/4):Math.floor(state.outer[idx]/9);
      const ink=scale(colors[source],.74+.25*Math.max(0,dot(n,[-.28,.88,.43])));
      const hitData={t,inside,point:point(f,...at)};
      for(const polygon of black)paint(polygon.map(([u,v])=>position(u,v,1)),n,body,hitData);
      for(const polygon of color)paint(polygon.map(([u,v])=>position(u,v,1.008)),n,ink);
      if(!inside&&idx%9===4){
        const mark=scale(body,.92);
        for(const p of [rect(-.11,.11,-.008,.008),rect(-.008,.008,-.11,.11)])
          paint(p.map(([u,v])=>position(u,v,1.013)),n,mark);
      }
    }
    if(submit)submit(packed);
    else if(ctx){
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
      for(const {points,ink} of fallback.sort((a,b)=>b.depth-a.depth)){
        ctx.beginPath();points.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...hit.screen(p)));ctx.closePath();
        ctx.fillStyle='rgb('+ink.map(x=>Math.round(x*255)).join(',')+')';ctx.fill();
      }
    }
    return {pick:hit.hit,tangent(p,f){return sub(hit.screen(project(rotate(p,motionAxes[f],-.18))),hit.screen(project(p)));}};
  };
}
