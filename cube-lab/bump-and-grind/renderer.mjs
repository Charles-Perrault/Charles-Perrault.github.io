import { bindCanvasTurns, canvasHitTest, dragDirection } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { perspectiveCamera } from '../perspective-camera.mjs';
import { dot, cross, add, scale } from '../shape-mods/geometry.mjs';
const spin=(p,n,theta)=>add(add(scale(p,Math.cos(theta)),scale(cross(n,p),Math.sin(theta))),
  scale(n,dot(n,p)*(1-Math.cos(theta))));
import { effectiveMove, moves, moving, pieces, poseVector } from './model.mjs';
const inViewFrame=([x,y,z])=>[x,z,-y];
const mean=points=>points[0].map((_,i)=>points.reduce((sum,p)=>sum+p[i],0)/points.length);
const rgb=color=>'rgb('+color.map(x=>Math.round(x*255)).join(',')+')';
const exterior=pieces.map(piece=>piece.faces.map(({points,normal,color})=>{
  const shrink=points.map(p=>p.map((value,i)=>.972*value+.028*piece.center[i]));
  return {points:shrink,center:mean(shrink),normal,color};
}));
export function renderer(canvas,panel,canDrag,manual) {
  const gpu=depthRenderer(canvas), ctx=gpu?null:canvas.getContext('2d');
  const camera={yaw:-2.73,pitch:.53,zoom:1};
  let visible, state, frame, hit, projection;
  function updateCamera(){
    draw(state,frame);
  }
  bindCanvasTurns(canvas,{
    direct:true,
    pick(x,y) {
      if(!canDrag())return null;
      const found=hit?.hit(x,y);
      if(!found?.color)return null;
      const choices=visible.flatMap(id=>{
        const {center}=found, n=inViewFrame(moves[id].axis);
        const a=projection.project(spin(center,n,-.06)), b=projection.project(spin(center,n,.06));
        const tangent=b.map((v,i)=>v-a[i]);
        return moving(state,id)?.[found.piece]&&Math.hypot(...tangent)>1?[{id,tangent}]:[];
      });
      return choices.length?choices:null;
    },
    turn(choices,drag) {
      const rank=({tangent})=>Math.abs(drag.dx*tangent[0]+drag.dy*tangent[1])/Math.hypot(...tangent);
      const best=choices.reduce((a,b)=>rank(a)>=rank(b)?a:b);
      manual(dragDirection(drag,best.tangent)<0?moves[best.id].inverse:best.id);
    },
    orbit(dx,dy){
      camera.yaw-=dx*.008;
      camera.pitch=Math.max(-1.55,Math.min(1.55,camera.pitch+dy*.008));
      updateCamera();
    },
  });
  canvas.onwheel=event=>{
    event.preventDefault();camera.zoom=Math.max(.55,Math.min(2.4,camera.zoom*Math.exp(-event.deltaY*.0016)));
    updateCamera();
  };
  function draw(next,preview) {
    if(!next)return;
    state=next; frame=preview;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
    if(!w||!h)return;
    const width=Math.round(w*dpr),height=Math.round(h*dpr);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    const mobile=w<=740, base=canvas.getBoundingClientRect().top;
    const top=mobile?Math.max(95,...Array.from(document.querySelectorAll('.puzzle-switcher,.setup-dock,.lab-setup'),
      node=>node.getBoundingClientRect().bottom-base+8)):0;
    const room=mobile?Math.max(60,panel.querySelector('.moves-dock').getBoundingClientRect().top-base-top):h;
    projection=perspectiveCamera(camera.yaw,camera.pitch,5.7,camera.zoom,Math.min(w*(mobile?.27:.17),room*(mobile?.22:.20)),w*(mobile?.5:.42),top+room*.5);
    hit=canvasHitTest(w,h);
    const effective=preview?effectiveMove(preview.id):null;
    const movingFlags=preview?moving(state,effective):null;
    visible=moves.flatMap((move,id)=>move.quarter&&moving(state,id)?[id]:[]);
    const verts=[], surfaces=[];
    function projected(p) {
      const [x,y]=projection.project(p), z=dot(projection.eye.map((v,i)=>v-p[i]),projection.forward);
      return [(x/w*2-1)*z,(1-y/h*2)*z,z-2,z];
    }
    for(let id=0;id<state.length;id++){
      const map=p=>{
        const oriented=poseVector(p,state[id]);
        return inViewFrame(movingFlags?.[id]?spin(oriented,moves[effective].axis,moves[effective].radians*preview.fraction):oriented);
      };
      for(const {points,center,normal,color} of exterior[id]){
        const norm=map(normal), mid=map(center);
        if(dot(norm,projection.eye.map((v,i)=>v-mid[i]))<=0)continue;
        const clip=points.map(p=>projected(map(p)));
        const shade=.64+.34*Math.max(0,dot(norm,[-.33,.75,.55]));
        const ink=(color??[.11,.13,.16]).map(v=>v*shade);
        hit.add(clip,{piece:id,center:mid,color:color[0]>.15||color[1]>.15||color[2]>.15});
        if(gpu){
          for(let i=1;i+1<clip.length;i++)for(const point of [clip[0],clip[i],clip[i+1]])verts.push(...point,...ink);
        }else surfaces.push({clip,ink,z:dot(mid,projection.forward)});
      }
    }
    if(gpu){gpu(verts);return;}
    if(!ctx)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    for(const {clip,ink} of surfaces.sort((a,b)=>a.z-b.z)){
      ctx.beginPath();
      for(const [i,[x,y,,z]] of clip.entries())ctx[i?'lineTo':'moveTo']((1+x/z)*w/2,(1-y/z)*h/2);
      ctx.closePath();ctx.fillStyle=rgb(ink);ctx.fill();
      ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.45;ctx.stroke();
    }
  }
  return {draw,reset(){Object.assign(camera,{yaw:-2.73,pitch:.53,zoom:1});updateCamera();}};
}
