import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { add,cross,dot,scale,sub } from '../shape-mods/geometry.mjs';
import { MixupCube, slots, moveLabel, selected, rotateMixupVector, moveAngle, mixupMoves } from './model.mjs';

const get=id=>document.getElementById(id), canvas=get('cube-canvas');
const workbench=get('mixup-workbench');
const setupDock=workbench.querySelector('.setup-dock'), actionDock=workbench.querySelector('.action-dock');
const shellCorners=slots.slice(0,8);
const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
const quad=[0,1,2,0,2,3];
const meter=createSolutionProgress(), list=solutionPlayback(moveLabel);
const actions=['instant','scramble','solve'].map(get), speed=get('turn-speed');
let puzzle=new MixupCube(), worker=null, solution=null, preview=null, status='';
let yaw=.66,pitch=.38,distance=5.8,rate=24,pointer=null;
let pickTiles=[], projectToScreen=null;
const buttons=mixupMoves.filter((_,id)=>id%2===0).map(defaultMove=>{
  // Every negative-direction move on a positive face is clockwise, while
  // negative faces and conventional M/E use the opposite direction.
  const base={...defaultMove,direction:defaultMove.layer===0?(defaultMove.axis===2?-1:1):-defaultMove.layer};
  const b=document.createElement('button'); b.type='button'; b.textContent=moveLabel(base);
  b.setAttribute('aria-label','Turn '+b.textContent+' slice');
  b.onclick=e=>{if(!worker&&!tape.playing)play([{...base,direction:base.direction*((e.shiftKey!==get('inverse-turn').checked)?-1:1)}]);};
  get('slices').append(b); return b;
});
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true,apply:move=>puzzle.turn(move),invert:m=>({...m,direction:-m.direction}),
  render:draw,speed:()=>rate,
  preview(move,fraction) { preview=move&&{...move,angle:fraction*moveAngle(move)}; },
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
  if(!worker&&!tape.playing) play(puzzle.scramble(Math.random,Number(get('scramble').dataset.length)||30),{instant});
}
get('scramble').onclick=()=>scramble(false);
get('instant').onclick=()=>scramble(true);
get('solve').onclick=()=>{
  if(worker||tape.playing||puzzle.solved)return;
  clear();tape.clear();
  try{
    const job=new Worker('./worker.mjs?v=1',{type:'module'});worker=job;
    status='Planning Mixup Cube solution';meter.plan(undefined,status);sync();
    const finish=(error,moves)=>{
      if(worker!==job)return;job.terminate();worker=null;meter.hide();
      if(moves?.length) play(moves,{solving:true});else{status=error||'Already solved';sync();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(worker===job){status=data.label||'Planning Mixup Cube solution';meter.plan(data.fraction,status);sync();}
    };
    job.onerror=()=>finish('Could not load the Mixup Cube solver.');
    job.postMessage(puzzle.snapshot());
  }catch(error){worker=null;status=error.message;meter.hide();sync();}
};
function stop(){worker?.terminate();worker=null;clear();tape.clear();status='Stopped';sync();draw();}
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();puzzle=new MixupCube();status='';tape.reset();draw();};
get('view').onclick=()=>{yaw=.66;pitch=.38;distance=5.8;draw();};
speed.oninput=()=>{if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}};
function localPointer(e){
  const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];
}
function contains(poly,[x,y]){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [ax,ay]=poly[i], [bx,by]=poly[j];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)hit=!hit;
  }
  return hit;
}
canvas.onpointerdown=e=>{
  const xy=localPointer(e), turning=(e.shiftKey||get('drag-turn').checked)&&!worker&&!tape.playing;
  const tile=turning?pickTiles.filter(t=>contains(t.polygon,xy)).sort((a,b)=>a.depth-b.depth)[0]:null;
  pointer={xy,tile};canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if(!pointer)return;
  const current=localPointer(e), dx=current[0]-pointer.xy[0], dy=current[1]-pointer.xy[1];
  if(pointer.tile){
    if(Math.hypot(dx,dy)<13)return;
    const {anchor,slot}=pointer.tile, start=projectToScreen(anchor);
    let best=null, weight=-Infinity;
    for(const move of mixupMoves){
      if(!selected(slot,move))continue;
      const end=projectToScreen(rotateMixupVector(anchor,move.axis,move.direction*.24));
      const x=end[0]-start[0], y=end[1]-start[1], d=Math.hypot(x,y);
      if(d<3)continue;
      const score=(x*dx+y*dy)/d;
      if(score>weight){weight=score;best=move;}
    }
    pointer=null;
    if(best&&weight>0&&!worker&&!tape.playing)play([best]);
    return;
  }
  yaw-=dx*.008;pitch=clamp(pitch+dy*.008,-1.55,1.55);pointer.xy=current;draw();
};
canvas.onpointerup=canvas.onpointercancel=()=>{pointer=null;};
canvas.onwheel=e=>{e.preventDefault();distance=clamp(distance*Math.exp(e.deltaY*.002),3,14);draw();};
canvas.onkeydown=e=>{
  const key=e.key;
  if(key==='ArrowLeft'||key==='ArrowRight') yaw+=key==='ArrowLeft'?.12:-.12;
  else if(key==='ArrowUp'||key==='ArrowDown') pitch=clamp(pitch+(key==='ArrowUp'?.12:-.12),-1.55,1.55);
  else if(key==='+'||key==='='||key==='-') distance=clamp(distance*(key==='-'?1.12:.89),3,14);
  else return;
  e.preventDefault();draw();
};
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const dpr=Math.min(devicePixelRatio||1,2),width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)], up=cross(look,right), wide=w>=680;
  let zoom=2.65, offsetY=0;
  if(!wide){
    const canvasTop=canvas.getBoundingClientRect().top;
    const top=setupDock.getBoundingClientRect().bottom-canvasTop+8;
    const bottom=actionDock.getBoundingClientRect().top-canvasTop-10;
    const extents=shellCorners.map(p=>dot(p,up)/(distance-dot(p,look)));
    const lo=Math.min(...extents),hi=Math.max(...extents);
    zoom=Math.min(1.9,w/h*2.52,Math.max(55,bottom-top)*2/(h*(hi-lo)));
    offsetY=1-(top+Math.max(55,bottom-top)/2)*2/h-(hi+lo)*zoom/2;
  }
  const project=p=>{const z=distance-dot(p,look);return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+offsetY*z,z-2,z];};
  projectToScreen=p=>{const [x,y,,z]=project(p);return [(1+x/z)*w/2,(1-y/z)*h/2];};
  pickTiles=[];
  const packed=[], fallback=[];
  const paintDepth=vertices=>vertices.reduce((sum,p)=>sum+p[3],0)/vertices.length;
  function fill(vertices, indices, color, z, layer=0){
    if(submit){for(const i of indices)packed.push(...vertices[i],...color);}
    else fallback.push({polygon:vertices,paint:color,z:z??paintDepth(vertices),layer});
  }
  const border=[.049,.056,.069], wall=[.036,.041,.052];
  for(const {slot,normal,vertices,anchor,color} of puzzle.faces) {
    const rotating=preview&&selected(slot,preview);
    const transform=p=>rotating?rotateMixupVector(p,preview.axis,preview.angle):p;
    const n=transform(normal), points=vertices.map(transform);
    const outline=points.map(project), indices=quad;
    // Interior side walls stay with the selected rigid region, preventing
    // a flat transparent sticker from being exposed during a turn.
    if(preview&&rotating){
      for(let i=0;i<points.length;i++){
        const j=(i+1)%points.length;
        fill([outline[i],outline[j],project(scale(points[j],.90)),project(scale(points[i],.90))],quad,wall);
      }
    }
    if(dot(n,sub(scale(look,distance),points[0]))<=0)continue;
    pickTiles.push({slot,anchor,polygon:points.map(projectToScreen),depth:paintDepth(outline)});
    const light=.70+.28*Math.max(0,dot(n,[-.3,.84,.43]));
    const ink=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)*light/255);
    const sticker=vertices.map(p=>project(add(transform(add(anchor,scale(sub(p,anchor),.945))),scale(n,.007))));
    const z=submit?undefined:paintDepth(outline);
    fill(outline,indices,border,z);fill(sticker,indices,ink,z,1);
  }
  if(submit){submit(packed);return;}
  if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  for(const {polygon,paint} of fallback.sort((a,b)=>b.z-a.z||a.layer-b.layer)){
    ctx.beginPath();for(const [i,[x,y,,z]] of polygon.entries())ctx[i?'lineTo':'moveTo']((1+x/z)*w/2,(1-y/z)*h/2);
    ctx.closePath();ctx.fillStyle='rgb('+paint.map(v=>Math.round(255*v)).join(',')+')';ctx.fill();
  }
}
const sizeObserver=new ResizeObserver(draw);
for(const element of [canvas,setupDock,actionDock]) sizeObserver.observe(element);
sync();draw();
