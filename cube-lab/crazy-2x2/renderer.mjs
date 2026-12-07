import {depthRenderer} from '../curvy-copter-plus/depth-renderer.mjs';
import {dot,rotate,stickers} from './model.mjs';

const sub=(a,b)=>a.map((v,i)=>v-b[i]), scale=(v,s)=>v.map(a=>a*s);
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const dark=[.038,.050,.067];
const colors=[
  [1,.84,.07], [1,.39,.075], [.08,.67,.29], [.94,.95,.97], [.85,.06,.10], [.12,.34,.89],
];

export function crazyRenderer(canvas){
  const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
  return function draw(state,preview,{yaw,pitch,distance}){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio||1,2),width=Math.round(w*dpr),height=Math.round(h*dpr);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    const facing=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
    const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(facing,right),eye=scale(facing,distance);
    const wide=w>=680,zoom=wide?2.65:Math.min(1.9,w/h*2.5);
    const position=v=>{
      const d=distance-dot(v,facing);
      return [dot(v,right)*zoom*h/w+(wide?-.12*d:0),dot(v,up)*zoom+(wide?0:.31*d),d-2,d];
    };
    const clip=[],fallback=[];
    const add=(polygon,normal,color)=>{
      if(dot(normal,sub(eye,polygon[0]))<=0)return;
      const rgb=scale(color,.66+.34*Math.max(0,dot(normal,[-.22,.86,.46])));
      const points=polygon.map(position);
      if(submit){for(let i=1;i<points.length-1;i++)for(const j of [0,i,i+1])clip.push(...points[j],...rgb);}
      else fallback.push({points,rgb,depth:points.reduce((n,p)=>n+p[3],0)/points.length});
    };
    const angle=-Math.PI/2*(preview?.direction??0)*(preview?.progress??0),axis=preview?.axis;
    if(angle){
      const plane=[[0,-1,-1],[0,1,-1],[0,1,1],[0,-1,1]].map(v=>{
        const out=[0,0,0];out[(axis+1)%3]=v[1];out[(axis+2)%3]=v[2];return out;
      });
      const normal=[0,0,0];normal[axis]=1;
      add(plane,normal,dark);
      add(plane.map(v=>rotate(v,axis,angle)),scale(normal,-1),dark);
    }
    for(const [id,tile] of stickers.entries()){
      const transform=angle&&tile.cell[axis]===1?(v=>rotate(v,axis,angle)):(v=>v);
      const normal=transform(tile.normal);
      add(tile.polygon.map(transform),normal,dark);
      add(tile.inset.map(transform),normal,colors[stickers[state[id]].face]);
    }
    if(submit)return submit(clip);
    if(!ctx)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    for(const {points,rgb} of fallback.sort((a,b)=>b.depth-a.depth)){
      ctx.beginPath();
      for(const [i,[x,y,,z]] of points.entries())ctx[i?'lineTo':'moveTo']((1+x/z)*w/2,(1-y/z)*h/2);
      ctx.closePath();ctx.fillStyle='rgb('+rgb.map(v=>Math.round(v*255)).join(',')+')';ctx.fill();
    }
  };
}
