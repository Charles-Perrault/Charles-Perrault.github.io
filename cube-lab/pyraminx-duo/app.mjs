import { bindCanvasTurns, canvasHitTest, dragDirection } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { add,cross,dot,scale,sub } from '../shape-mods/geometry.mjs';
import { PyraminxDuo,duoCorners,duoAxes,duoCornerName,duoCornerContains } from './model.mjs';

const get=id=>document.getElementById(id), canvas=get('cube-canvas');
const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
const meter=createSolutionProgress(), list=solutionPlayback(m=>duoCornerName(m.corner)+(m.direction>0?"'":""));
const actions=['instant','scramble','solve'].map(get), speed=get('turn-speed');
let puzzle=new PyraminxDuo(), worker=null, solution=null, preview=null, status='';
let yaw=.72,pitch=.22,distance=5.6,rate=24;
let hitTest=null;
const buttons=duoCorners.map((_,corner)=>{
  const b=document.createElement('button'); b.type='button'; b.textContent=duoCornerName(corner);
  b.setAttribute('aria-label','Turn '+b.textContent+' corner');
  b.onclick=e=>{if(!worker&&!tape.playing)play([{corner,direction:e.shiftKey?1:-1}]);};
  get('corners').append(b); return b;
});
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true,apply:move=>puzzle.turn(move),invert:m=>({...m,direction:-m.direction}),
  render:draw,speed:()=>rate,
  preview(move,fraction) { preview=move&&{...move,angle:move.direction*fraction*2*Math.PI/3}; },
  update:sync,
});
function clear(){solution=null;status='';list.clear();meter.hide();}
function sync({playing=tape.playing,paused=false,cursor=tape.cursor,total=tape.total,historyLength=tape.historyLength}={}) {
  const busy=Boolean(worker)||playing;
  for(const b of [...actions,...buttons]) b.disabled=busy;
  get('solve').disabled=busy||puzzle.solved;
  get('stop').disabled=!busy;
  undo.disabled=busy||!historyLength;
  get('pause').hidden=!playing;get('pause').textContent=paused?'Resume':'Pause';
  get('cube-status').textContent=worker?'Planning':paused?'Paused':playing?(solution?'Solving':'Turning'):puzzle.solved?'Solved':'Scrambled';
  get('moves-applied').textContent=historyLength.toLocaleString();
  if(solution&&total===solution.length) {
    list.show(solution,cursor,{live:playing,ended:!playing&&cursor===total});
    if(playing) meter.play(cursor,total); else if(!worker) meter.hide();
  }
  get('status-message').textContent=status||(total?'Move '+cursor+'/'+total:'Ready to turn');
}
function play(moves,{instant=false,solving=false}={}) {
  clear();tape.clear();if(solving)solution=moves;
  tape.start(moves,instant,true);
}
function scramble(instant) {
  if(!worker&&!tape.playing) play(puzzle.scramble(Math.random,12),{instant});
}
get('scramble').onclick=()=>scramble(false);
get('instant').onclick=()=>scramble(true);
get('solve').onclick=()=>{
  if(worker||tape.playing||puzzle.solved)return;
  clear();tape.clear();
  try{
    const job=new Worker('./worker.mjs?v=1',{type:'module'});worker=job;
    status='Planning Pyraminx Duo solution';meter.plan(undefined,status);sync();
    const finish=(error,moves)=>{
      if(worker!==job)return;job.terminate();worker=null;meter.hide();
      if(moves?.length) play(moves,{solving:true});else{status=error||'Already solved';sync();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(worker===job){status=data.label||'Planning Pyraminx Duo solution';meter.plan(data.fraction,status);sync();}
    };
    job.onerror=()=>finish('Could not load the Pyraminx Duo solver.');
    job.postMessage(puzzle.snapshot());
  }catch(error){worker=null;status=error.message;meter.hide();sync();}
};
function stop(){worker?.terminate();worker=null;clear();tape.clear();status='Stopped';sync();draw();}
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();puzzle=new PyraminxDuo();status='';tape.reset();draw();};
get('view').onclick=()=>{yaw=.72;pitch=.22;distance=5.6;draw();};
speed.oninput=()=>{if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}};
function canvasTurn(hit,inverse) {
  if(hit==null||worker||tape.playing)return;
  play([{corner:hit,direction:inverse?1:-1}]);
}
bindCanvasTurns(canvas,{
  direct:true,
  pick:(x,y)=>worker||tape.playing?null:hitTest?.hit(x,y)?.reduce((best,c)=>!best||Math.hypot(x-c.x,y-c.y)<Math.hypot(x-best.x,y-best.y)?c:best,null),
  turn:(hit,drag)=>canvasTurn(hit.id,dragDirection(drag,hit.tangent)<0),
  orbit(dx,dy){yaw-=dx*.008;pitch=clamp(pitch+dy*.008,-1.55,1.55);draw();}
});
canvas.onwheel=e=>{e.preventDefault();distance=clamp(distance*Math.exp(e.deltaY*.002),3,14);draw();};
canvas.onkeydown=e=>{
  const key=e.key;
  if(key==='ArrowLeft'||key==='ArrowRight') yaw+=key==='ArrowLeft'?.12:-.12;
  else if(key==='ArrowUp'||key==='ArrowDown') pitch=clamp(pitch+(key==='ArrowUp'?.12:-.12),-1.55,1.55);
  else if(key==='+'||key==='='||key==='-') distance=clamp(distance*(key==='-'?1.12:.89),3,14);
  else {
    const corner = duoCorners.findIndex((_, index) => duoCornerName(index) === key.toUpperCase());
    if (corner < 0 || worker || tape.playing) return;
    play([{corner,direction:e.shiftKey?1:-1}]);
  }
  e.preventDefault();draw();
};
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
function rotate(vector,axis,angle){
  const c=Math.cos(angle),s=Math.sin(angle);
  return add(add(scale(vector,c),scale(cross(axis,vector),s)),scale(axis,dot(axis,vector)*(1-c)));
}
function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  hitTest=canvasHitTest(w,h);
  const dpr=Math.min(devicePixelRatio||1,2),width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)], up=cross(look,right), wide=w>=680;
  const zoom=wide?2.65:Math.min(1.85,w/h*2.35);
  const project=p=>{const z=distance-dot(p,look);return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+(wide?0:.32*z),z-2,z];};
  const axis=preview&&duoAxes[preview.corner];
  const packed=[], fallback=[];
  for(const {slot,normal,vertices,color} of puzzle.faces) {
    const rotating=preview&&duoCornerContains(preview.corner,slot);
    const transform=p=>rotating?rotate(p,axis,preview.angle):p;
    const n=transform(normal), points=vertices.map(transform);
    if(dot(n,sub(scale(look,distance),points[0]))<=0) continue;
    const center=scale(points.reduce(add,[0,0,0]),1/points.length);
    const outline=points.map(project);
    hitTest.add(outline,duoCorners.flatMap((point,id)=>{
      if(!duoCornerContains(id,slot))return [];
      const [x,y]=hitTest.screen(project(point));
      const p=hitTest.screen(project(center));
      const t=hitTest.screen(project(rotate(center,duoAxes[id],-.10)));
      return [{id,x,y,tangent:[t[0]-p[0],t[1]-p[1]]}];
    }));
    const light=.68+.29*Math.max(0,dot(n,[-.3,.84,.43]));
    const ink=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)*light/255);
    const sticker=points.map(p=>project(add(add(center,scale(sub(p,center),.945)),scale(n,.006))));
    if(submit){
      for(const p of outline)packed.push(...p,.042,.047,.058);
      for(const p of sticker)packed.push(...p,...ink);
    }else{
      for(const [polygon,paint] of [[outline,[.042,.047,.058]],[sticker,ink]]) fallback.push({polygon,paint,z:polygon.reduce((sum,p)=>sum+p[3],0)/3});
    }
  }
  if(submit){submit(packed);return;}
  if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  for(const {polygon,paint} of fallback.sort((a,b)=>b.z-a.z)){
    ctx.beginPath();for(const [i,[x,y,,z]] of polygon.entries())ctx[i?'lineTo':'moveTo']((1+x/z)*w/2,(1-y/z)*h/2);
    ctx.closePath();ctx.fillStyle='rgb('+paint.map(v=>Math.round(255*v)).join(',')+')';ctx.fill();
  }
}
new ResizeObserver(draw).observe(canvas);sync();draw();
