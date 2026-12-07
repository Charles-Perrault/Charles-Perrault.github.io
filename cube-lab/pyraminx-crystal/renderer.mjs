import { canvasHitTest, projectedTurnTangent } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { add,colors,cross,dot,faces,faceVertices,rotate,scale,step,stickers,threshold } from './model.mjs';

const sub=(a,b)=>a.map((v,i)=>v-b[i]), unit=v=>scale(v,1/Math.hypot(...v)), dark=[.034,.045,.060];
const palette=colors.map(([,hex])=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
const cuts=faces.map(axis=>{
  const unique=[];
  function addPoint(point){
    if(!unique.some(p=>Math.hypot(...sub(p,point))<1e-7))unique.push(point);
  }
  for(const ring of faceVertices)for(const [j,a] of ring.entries()){
    const b=ring[(j+1)%ring.length], pa=dot(a,axis)-threshold,pb=dot(b,axis)-threshold;
    if(Math.abs(pa)<1e-8)addPoint(a);
    if(pa*pb<0)addPoint(add(a,scale(sub(b,a),pa/(pa-pb))));
  }
  const center=scale(axis,threshold),right=unit(sub(unique[0],center)),up=cross(axis,right);
  const angle=value=>Math.atan2(dot(value,up),dot(value,right));
  return unique.sort((a,b)=>angle(a)-angle(b));
});

export function crystalRenderer(canvas){
  const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
  return function draw(state,preview,{yaw,pitch,distance}){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio||1,2),width=Math.round(w*dpr),height=Math.round(h*dpr);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    const facing=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
    const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(facing,right),eye=scale(facing,distance);
    const wide=w>=680,zoom=wide?2.55:Math.min(1.9,w/h*2.5);
    const position=v=>{
      const d=distance-dot(v,facing);
      return [dot(v,right)*zoom*h/w+(wide?-.13*d:0),dot(v,up)*zoom+(wide?0:.31*d),d-2,d];
    };
    const clip=[],fallback=[];
    const pickMap=preview?null:canvasHitTest(w,h);
    const addFace=(polygon,normal,color,face)=>{
      if(dot(normal,sub(eye,polygon[0]))<=0)return;
      const rgb=scale(color,.66+.34*Math.max(0,dot(normal,[-.22,.86,.46])));
      const points=polygon.map(position);
      if(face!==undefined&&pickMap){
        const mid=scale(polygon.reduce(add),1/polygon.length);
        pickMap.add(points,{face,tangent:projectedTurnTangent(p=>pickMap.screen(position(p)),mid,normal,-1)});
      }
      if(submit){for(let i=1;i<points.length-1;i++)for(const j of [0,i,i+1])clip.push(...points[j],...rgb);}
      else fallback.push({points,rgb,depth:points.reduce((sum,p)=>sum+p[3],0)/points.length});
    };
    const direction=preview?.direction??0,face=preview?.face,axis=faces[face], angle=-step*direction*(preview?.progress??0);
    const pose=v=>angle?rotate(v,axis,angle):v;
    if(angle){
      // The deep cut exposes the otherwise invisible dark cores in mid-turn.
      const section=cuts[face];
      addFace(section,axis,dark);
      addFace(section.map(p=>pose(add(p,scale(axis,.001)))),scale(axis,-1),dark);
    }
    for(const [id,tile] of stickers.entries()){
      const move=angle&&tile.movingFaces.includes(face), transform=move?pose:(v=>v);
      const normal=transform(tile.normal);
      addFace(tile.polygon.map(transform),normal,dark,tile.face);
      addFace(tile.inset.map(p=>transform(add(p,scale(tile.normal,.002)))),normal,palette[state[id]]);
    }
    if(submit){submit(clip);return pickMap;}
    if(!ctx)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    for(const {points,rgb} of fallback.sort((a,b)=>b.depth-a.depth)){
      ctx.beginPath();
      for(const [i,[x,y,,z]] of points.entries())ctx[i?'lineTo':'moveTo']((1+x/z)*w/2,(1-y/z)*h/2);
      ctx.closePath();ctx.fillStyle='rgb('+rgb.map(v=>Math.round(v*255)).join(',')+')';ctx.fill();
    }
    return pickMap;
  };
}
