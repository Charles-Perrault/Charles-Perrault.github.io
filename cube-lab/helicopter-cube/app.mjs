import { bindCanvasTurns, canvasHitTest, dragDirection } from '../canvas-turn-gesture.mjs?v=1';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { add,cross,dot,scale,sub } from '../shape-mods/geometry.mjs';
import { cubePoses,edges,sides,tiles,parts,transform as posePoint,legalMove,optionsAt,applyPose,scramble as planScramble,colorsAtSlots,isSolved } from './model.mjs';

const get=id=>document.getElementById(id), canvas=get('cube-canvas');
const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
const meter=createSolutionProgress(), degrees=a=>Math.round(a*180/Math.PI*10)/10;
const moveName=m=>edges[m.edge].name+' '+(degrees(m.angle)>0?'+':'')+degrees(m.angle)+'°';
const list=solutionPlayback(moveName);
const actions=['instant','scramble','solve'].map(get), speed=get('turn-speed');
let puzzle=cubePoses(), worker=null, solution=null, preview=null, status='';
let yaw=.66,pitch=.38,distance=5.8,rate=24;
let hitTest=null;
const jumble=get('jumble'), edgePanel=get('edges');
const edgeControls=edges.map(({name},edge)=>{
  const label=document.createElement('label'), title=document.createElement('span');
  const picker=document.createElement('select'), turn=document.createElement('button');
  title.textContent=name+' ';
  picker.setAttribute('aria-label',name+' angle');turn.type='button';turn.textContent=name;
  turn.setAttribute('aria-label','Turn '+name+' edge');
  turn.onclick=()=>{
    if(worker||tape.playing)return;
    const selected=Number(picker.value);
    const option=choices(edge).find(item=>item.to===selected);
    if(option) play([{edge,angle:option.angle}]);
  };
  label.append(title,picker,turn);edgePanel.append(label);
  return {picker,turn,signature:''};
});
const solvedNow=()=>{const colors=colorsAtSlots(puzzle);return Boolean(colors&&isSolved(colors));};
function choices(edge) {
  return optionsAt(puzzle,edge).filter(m=>jumble.checked||Math.abs(Math.cos(m.angle/2))<1e-7);
}
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true,
  apply(move){
    const ready=legalMove(puzzle,move);
    if(!ready){status='That turn is blocked.';return false;}
    puzzle=applyPose(puzzle,ready);
  },
  invert:move=>({edge:move.edge,angle:-move.angle}),
  render:draw,speed:()=>rate,
  preview(move,fraction) {
    if(!move){preview=null;return;}
    const ready=legalMove(puzzle,move);
    preview=ready&&{...ready,angle:ready.angle*fraction};
  },
  update:sync,
});
function clear(){solution=null;status='';list.clear();meter.hide();}
function sync({playing=tape.playing,paused=false,cursor=tape.cursor,total=tape.total,historyLength=tape.historyLength}={}) {
  const busy=Boolean(worker)||playing;
  for(const b of actions) b.disabled=busy;
  for(const [edge,c] of edgeControls.entries()) {
    const moves=choices(edge), signature=moves.map(m=>m.to+':'+m.angle).join(',');
    if(signature!==c.signature) {
      c.signature=signature;
      const previous=c.picker.value;
      c.picker.replaceChildren(...moves.map(m=>new Option(degrees(m.angle)+'°',String(m.to))));
      if(moves.some(m=>String(m.to)===previous)) c.picker.value=previous;
    }
    c.picker.hidden=!jumble.checked;
    c.picker.disabled=c.turn.disabled=busy||!moves.length;
  }
  jumble.disabled=busy;
  get('solve').disabled=busy||solvedNow();
  get('stop').disabled=!busy;
  undo.disabled=busy||!historyLength;
  get('pause').hidden=!playing;get('pause').textContent=paused?'Resume':'Pause';
  get('cube-status').textContent=worker?'Planning':paused?'Paused':playing?(solution?'Solving':'Turning'):solvedNow()?'Solved':'Scrambled';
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
  if(worker||tape.playing)return;
  try {play(planScramble(puzzle,Number(get('scramble').dataset.length)||20,Math.random,jumble.checked),{instant});}
  catch(error){status=error.message;sync();}
}
jumble.onchange=()=>{status='';sync();};
get('scramble').onclick=()=>scramble(false);
get('instant').onclick=()=>scramble(true);
get('solve').onclick=()=>{
  if(worker||tape.playing||solvedNow())return;
  clear();tape.clear();
  try{
    const job=new Worker('./worker.mjs?v=1',{type:'module'});worker=job;
    status='Planning Helicopter Cube solution';meter.plan(undefined,status);sync();
    const finish=(error,moves)=>{
      if(worker!==job)return;job.terminate();worker=null;meter.hide();
      if(moves?.length) play(moves,{solving:true});else{status=error||'Already solved';sync();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(worker===job){status=data.stage||data.label||'Planning Helicopter Cube solution';meter.plan(data.fraction,status);sync();}
    };
    job.onerror=()=>finish('Could not load the Helicopter Cube solver.');
    job.postMessage(puzzle);
  }catch(error){worker=null;status=error.message;meter.hide();sync();}
};
function stop(){worker?.terminate();worker=null;clear();tape.clear();status='Stopped';sync();draw();}
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();puzzle=cubePoses();status='';tape.reset();draw();};
get('view').onclick=()=>{yaw=.66;pitch=.38;distance=5.8;draw();};
speed.oninput=()=>{if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}};
function canvasTurn(hit,inverse) {
  if(hit==null||worker||tape.playing)return;
  const available=choices(hit);
  const half=available.find(m=>Math.abs(Math.cos(m.angle/2))<1e-7);
  const move=half??available.find(m=>inverse?m.angle<0:m.angle>0)??available[0];
  if(move) play([{edge:hit,angle:move.angle}]);
}
bindCanvasTurns(canvas,{
  pick:(x,y)=>hitTest?.hit(x,y)?.reduce((best,c)=>!best||Math.hypot(x-c.x,y-c.y)<Math.hypot(x-best.x,y-best.y)?c:best,null)?.id,
  turn:(hit,drag)=>canvasTurn(hit,dragDirection(drag)<0),
  tap:(hit,event)=>canvasTurn(hit,event.shiftKey),
  orbit(dx,dy){yaw-=dx*.008;pitch=clamp(pitch+dy*.008,-1.55,1.55);draw();}
});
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
  const axis=preview&&edges[preview.edge].axis;
  const packed=[], fallback=[];
  const pointerEdges = preview ? [] : edges.flatMap(({axis},id)=>{
    if(!choices(id).length)return [];
    const [x,y]=hitTest.screen(project(scale(axis,Math.SQRT2)));
    return [{id,x,y,axis}];
  });
  const surfaces=tiles.map(t=>({...t,color:sides[t.face].color,normal:sides[t.face].axis}));
  for(const [part,solid] of parts.entries()) for(const wall of solid.walls??[]) surfaces.push({...wall,part,color:null});
  for(const {part,color,normal,polygon:vertices} of surfaces) {
    const rotating=preview&&preview.capture.includes(part);
    const transform=p=>{
      const world=posePoint(p,puzzle.poses[part]);
      return rotating?rotate(world,axis,preview.angle):world;
    };
    const n=transform(normal), points=vertices.map(transform);
    if(dot(n,sub(scale(look,distance),points[0]))<=0) continue;
    const center=scale(points.reduce(add,[0,0,0]),1/points.length);
    const outline=points.map(project);
    if(color&&!preview) hitTest.add(outline,pointerEdges.filter(({axis})=>dot(axis,n)>=.4));
    const light=.68+.29*Math.max(0,dot(n,[-.3,.84,.43]));
    const frame=[.042,.047,.058];
    const layers=[[outline,frame]];
    if(color){
      const ink=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)*light/255);
      const sticker=points.map(p=>project(add(add(center,scale(sub(p,center),.945)),scale(n,.006))));
      layers.push([sticker,ink]);
    }
    for(const [polygon,paint] of layers) {
      if(submit) for(let i=1;i+1<polygon.length;i++) for(const p of [polygon[0],polygon[i],polygon[i+1]]) packed.push(...p,...paint);
      else fallback.push({polygon,paint,z:polygon.reduce((sum,p)=>sum+p[3],0)/polygon.length});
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
