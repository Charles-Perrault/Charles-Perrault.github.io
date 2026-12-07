import { depthRenderer, triangulate } from '../curvy-copter-plus/depth-renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { sub } from '../shape-mods/geometry.mjs';
import {
  add, cross, dot, scale, rotate, cubePoses, edges, sides, tiles, interiorTiles,
  transform as posePoint, optionsAt, move as turn, scramble as planScramble, piecePoses, isSolved,
} from './model.mjs';

const get=id=>document.getElementById(id), canvas=get('cube-canvas');
const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
const meter=createSolutionProgress(), degrees=a=>Math.round(a*180/Math.PI*10)/10;
const moveName=m=>edges[m.edge].name+' '+(degrees(m.angle)>0?'+':'')+degrees(m.angle)+'°';
const list=solutionPlayback(moveName);
const actions=['instant','scramble','solve'].map(get), speed=get('turn-speed');
let puzzle=cubePoses(), worker=null, workerCache=null, solution=null, preview=null, status='';
let yaw=.66,pitch=.38,distance=5.8,rate=24,pointer=null,visible=[];
const jumble=get('jumble'), edgePanel=get('edges');
document.addEventListener('DOMContentLoaded',()=>{
  get('instant').before(jumble.closest('label'));
  requestAnimationFrame(draw);
});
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
const solvedNow=()=>isSolved(puzzle);
function legalMove(command) {
  return optionsAt(puzzle, command.edge).find(item => Math.abs(Math.sin((item.angle - command.angle) / 2)) < 1e-7);
}
function choices(edge) {
  return optionsAt(puzzle,edge).filter(m=>jumble.checked||Math.abs(Math.cos(m.angle/2))<1e-7);
}
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
undo.classList.add('button');
const tape=scramblePlayback({
  trackHistory:true,
  apply(move){
    try {puzzle=turn(puzzle,move);}
    catch (error) {status=error.message;return false;}
  },
  invert:move=>({edge:move.edge,angle:-move.angle}),
  render:draw,speed:()=>rate,
  preview(move,fraction) {
    if(!move){preview=null;return;}
    const ready=legalMove(move);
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
function cachedSolver() {
  if(workerCache)return workerCache;
  const job=new Worker('./worker.mjs?v=1',{type:'module'});
  workerCache=job;
  return job;
}
jumble.onchange=()=>{
  status='';sync();
  if(jumble.checked)try{cachedSolver().postMessage({warmup:true});}catch{}
};
get('scramble').onclick=()=>scramble(false);
get('instant').onclick=()=>scramble(true);
get('solve').onclick=()=>{
  if(worker||tape.playing||solvedNow())return;
  clear();tape.clear();
  try{
    const job=cachedSolver();worker=job;
    status='Planning 4-Leaf Clover Cube solution';meter.plan(undefined,status);sync();
    const finish=(error,moves)=>{
      if(worker!==job)return;worker=null;meter.hide();
      if(moves?.length) play(moves,{solving:true});else{status=error||'Already solved';sync();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(worker===job){status=data.stage||data.label||'Planning 4-Leaf Clover Cube solution';meter.plan(data.fraction,status);sync();}
    };
    job.onerror=()=>{
      if(workerCache===job)workerCache=null;
      job.terminate();finish('Could not load the 4-Leaf Clover Cube solver.');
    };
    job.postMessage(puzzle);
  }catch(error){worker=null;status=error.message;meter.hide();sync();}
};
function stop(){
  if(worker){worker.terminate();if(worker===workerCache)workerCache=null;worker=null;}clear();tape.clear();status='Stopped';sync();draw();}
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();puzzle=cubePoses();status='';tape.reset();draw();};
get('view').onclick=()=>{yaw=.66;pitch=.38;distance=5.8;draw();};
speed.oninput=()=>{if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}};
canvas.onpointerdown=e=>{pointer={x:e.clientX,y:e.clientY,path:0};canvas.setPointerCapture(e.pointerId);};
canvas.onpointermove=e=>{
  if(!pointer)return;
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
  yaw-=dx*.008;pitch=clamp(pitch+dy*.008,-1.55,1.55);
  pointer={x:e.clientX,y:e.clientY,path:pointer.path+Math.hypot(dx,dy)};draw();
};
canvas.onpointercancel=()=>{pointer=null;};
canvas.onpointerup=e=>{
  if(pointer?.path<6&&!worker&&!tape.playing) {
    const rect=canvas.getBoundingClientRect(), x=e.clientX-rect.left, y=e.clientY-rect.top;
    const hit=visible.find(tile=>contains(tile.polygon,x,y));
    if(hit?.edge!==undefined) {
      const command=optionsAt(puzzle,hit.edge).find(({angle})=>Math.abs(Math.cos(angle/2))<1e-7);
      if(command) play([{edge:command.edge,angle:command.angle}]);
      else {status='That edge is blocked.';sync();}
    }
  }
  pointer=null;
};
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
function contains(poly,x,y) {
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
    const [a,b]=poly[i],[c,d]=poly[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
const plot=[...tiles,...interiorTiles].map(({polygon,face,kind,part,moving})=>{
  const normal=sides[face].axis, plane=normal.findIndex(Boolean);
  const center=scale(polygon.reduce(add,[0,0,0]),1/polygon.length);
  const inset=polygon.map(point=>add(add(scale(point,.88),scale(center,.12)),scale(normal,.002)));
  const ink=[1,3,5].map(i=>parseInt(sides[face].color.slice(i,i+2),16)/255);
  return {polygon,normal,center,inset,ink,part,kind,edge:kind==='edge'?moving[0]:undefined,
    triangles:submit?triangulate(polygon,plane):[]};
});
const mesh=[];
function sphere(latitude,longitude) {
  return scale([Math.sin(latitude)*Math.cos(longitude),Math.cos(latitude),Math.sin(latitude)*Math.sin(longitude)],.88);
}
for(let i=0;i<10;i++)for(let j=0;j<18;j++) {
  const p=(a,b)=>sphere(Math.PI*a/10,2*Math.PI*b/18), vertices=[p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1)];
  const tone=.028+.065*Math.max(0,dot(vertices[0],[.35,.7,.6]));
  mesh.push({vertices,tone:[tone,tone+.008,tone+.03]});
}
const quad=[0,1,2,0,2,3], frame=[.035,.042,.055];
function draw() {
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const dpr=Math.min(devicePixelRatio||1,2),width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(look,right),wide=w>=680;
  const canvasTop=canvas.getBoundingClientRect().top;
  const controlsTop=(document.querySelector('.action-dock')?.getBoundingClientRect().top??h*.45)-canvasTop;
  const headerBottom=(speed.closest('.setup-dock')?.getBoundingClientRect().bottom??h*.18)-canvasTop;
  const top=clamp(headerBottom,0,h*.29)+7, bottom=clamp(controlsTop-8,top+90,h*.61);
  const zoom=wide?2.44:Math.min(w/h*2.15,(bottom-top)/h*2.9);
  const vertical=wide?0:1-(top+bottom)/h;
  const project=p=>{const z=distance-dot(p,look);return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+vertical*z,z-2,z];};
  const screen=([x,y,,z])=>[(1+x/z)*w/2,(1-y/z)*h/2];
  const camera=scale(look,distance),axis=preview&&edges[preview.edge].axis;
  const packed=[], fallback=[], poses=piecePoses(puzzle);
  const surface=(vertices,triangles,paint)=>{
    const polygon=vertices.map(project);
    if(submit)for(const i of triangles)packed.push(...polygon[i],...paint);
    else fallback.push({polygon,paint,z:polygon.reduce((sum,p)=>sum+p[3],0)/polygon.length});
    return polygon;
  };
  const showInterior=Boolean(preview)||puzzle.rotors.some(stop=>stop%3!==0);
  visible=[];
  if(showInterior&&submit)for(const {vertices,tone} of mesh)surface(vertices,quad,tone);
  for(const current of plot) {
    const {part,normal,polygon,inset,ink,triangles,center,edge,kind}=current;
    if(kind==='corner'&&!showInterior)continue;
    const rotating=preview?.physicalCapture.includes(part);
    const transform=p=>{
      const world=posePoint(p,poses[part]);
      return rotating?rotate(world,axis,preview.angle):world;
    };
    const n=transform(normal),points=polygon.map(transform),at=transform(center);
    if(showInterior&&kind!=='corner')for(let i=0;i<points.length;i+=3) {
      const a=points[i],b=points[Math.min(i+3,points.length)%points.length];
      const wall=[a,b,scale(b,.73),scale(a,.73)];
      const v=cross(sub(b,a),sub(wall[3],a)),length=Math.hypot(...v);
      const tone=.1+(length?Math.abs(dot(v,[.35,.7,.6]))/length*.1:0);
      surface(wall,quad,[tone,tone+.009,tone+.021]);
    }
    if(dot(n,sub(camera,at))<=0)continue;
    const outline=surface(points,triangles,frame);
    const light=.68+.29*Math.max(0,dot(n,[-.3,.84,.43]));
    surface(inset.map(transform),triangles,ink.map(channel=>channel*light));
    visible.push({polygon:outline.map(screen),edge,depth:dot(at,look)});
  }
  visible.sort((a,b)=>b.depth-a.depth);
  if(submit){submit(packed);return;}
  if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  for(const {polygon,paint} of fallback.sort((a,b)=>b.z-a.z)){
    ctx.beginPath();for(const [i,p] of polygon.entries())ctx[i?'lineTo':'moveTo'](...screen(p));
    ctx.closePath();ctx.fillStyle='rgb('+paint.map(v=>Math.round(255*v)).join(',')+')';ctx.fill();
  }
}
new ResizeObserver(draw).observe(canvas);sync();draw();
