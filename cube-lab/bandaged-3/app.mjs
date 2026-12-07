import { bindCanvasTurns, canvasHitTest, dragDirection } from '../canvas-turn-gesture.mjs?v=2';
import { depthRenderer } from '../curvy-copter-plus/depth-renderer.mjs';
import { createSolutionProgress } from '../solution-progress.mjs';
import { reverseButton, scramblePlayback } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { add,cross,dot,scale,sub } from '../shape-mods/geometry.mjs';
import { bandages,stickers,moves,createState,turn,inverseMove,isSolved,scramble as planScramble,legalMoves } from './model.mjs';

const get=id=>document.getElementById(id), canvas=get('cube-canvas');
const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
const meter=createSolutionProgress(), list=solutionPlayback(m=>m.label);
const actions=['instant','scramble','solve','solve-instant'].map(get), speed=get('turn-speed');
const palette={U:'#f3f2e8',D:'#fbd249',F:'#37ac68',B:'#4382de',R:'#e54d48',L:'#f48b39'};
const glued=new Map(bandages.flatMap((pair,id)=>pair.map(p=>[p.join(','),id])));
const bySlot=new Map(stickers.map((s,i)=>[s.face+'|'+s.position.join(','),i]));
let puzzle=createState(),worker=null,solution=null,preview=null,status='';
let yaw=.66,pitch=.38,distance=5.8,rate=24;
let hitTest=null;
const buttons=[...new Set(moves.map(m=>m.face))].map(face=>{
  const b=document.createElement('button');b.type='button';b.textContent=face;
  b.setAttribute('aria-label','Turn '+face+' face');
  b.onclick=e=>{if(!worker&&!tape.playing)play([moves.find(m=>m.face===face&&m.turns===(e.shiftKey?-1:1))]);};
  get('faces').append(b);return b;
});
const undo=reverseButton(get('scramble'),()=>{clear();tape.undo();});
const tape=scramblePlayback({
 trackHistory:true,apply:move=>turn(puzzle,move),invert:inverseMove,render:draw,speed:()=>rate,
 preview(move,fraction){preview=move&&{...move,angle:-move.side*move.turns*fraction*Math.PI/2};},update:sync,
});
function clear(){solution=null;status='';list.clear();meter.hide();}
function sync({playing=tape.playing,paused=false,cursor=tape.cursor,total=tape.total,historyLength=tape.historyLength}={}) {
  const busy=Boolean(worker)||playing;
  for(const b of actions)b.disabled=busy;
  const faces=new Set(legalMoves(puzzle).map(m=>m.face));
  for(const b of buttons)b.disabled=busy||!faces.has(b.textContent);
  get('solve').disabled=get('solve-instant').disabled=busy||isSolved(puzzle);
  get('stop').disabled=!busy;
  undo.disabled=busy||!historyLength;
  get('pause').hidden=!playing;get('pause').textContent=paused?'Resume':'Pause';
  get('cube-status').textContent=worker?'Planning':paused?'Paused':playing?(solution?'Solving':'Turning'):isSolved(puzzle)?'Solved':'Scrambled';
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
  if(!worker&&!tape.playing) play(planScramble(puzzle,Number(get('scramble').dataset.length)||30),{instant});
}
get('scramble').onclick=()=>scramble(false);
get('instant').onclick=()=>scramble(true);
function startSolve(instant=false){
  if(worker||tape.playing||isSolved(puzzle))return;
  clear();tape.clear();
  try{
    const job=new Worker('./worker.mjs?v=1',{type:'module'});worker=job;
    status='Planning Bandaged 3 solution';meter.plan(undefined,status);sync();
    const finish=(error,moves)=>{
      if(worker!==job)return;job.terminate();worker=null;meter.hide();
      if(moves?.length) play(moves,{solving:true,instant});else{status=error||'Already solved';sync();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(worker===job){const p=data.progress;status=p?.status||p?.label||p?.stage||'Planning Bandaged 3 solution';meter.plan(p?.fraction,status);sync();}
    };
    job.onerror=()=>finish('Could not load the Bandaged 3 solver.');
    job.postMessage({state:puzzle});
  }catch(error){worker=null;status=error.message;meter.hide();sync();}
};
get('solve').onclick=()=>startSolve();
get('solve-instant').onclick=()=>startSolve(true);
function stop(){worker?.terminate();worker=null;clear();tape.clear();status='Stopped';sync();draw();}
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();puzzle=createState();status='';tape.reset();draw();};
get('view').onclick=()=>{yaw=.66;pitch=.38;distance=5.8;draw();};
speed.oninput=()=>{if(speed.validity.valid&&speed.valueAsNumber>0){rate=speed.valueAsNumber;get('speed-rate').textContent=rate+' turns/sec';}};
function canvasTurn(hit,inverse) {
  if(hit==null||worker||tape.playing)return;
  const move=legalMoves(puzzle).find(m=>m.face===hit.face&&m.turns===(inverse?-1:1));
  if(move) play([move]);
  else {status=hit.face+' turn blocked by a glued piece.';sync();}
}
bindCanvasTurns(canvas,{
  direct:true,
  pick:(x,y)=>hitTest?.hit(x,y),
  turn:(hit,drag)=>canvasTurn(hit,dragDirection(drag,hit.tangent)<0),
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
  const axis=preview&&[0,1,2].map(a=>Number(a===preview.axis));
  const packed=[],fallback=[];
  const queue=(points,ink)=>{
    const polygon=points.map(project);
    if(submit)for(let i=1;i+1<polygon.length;i++)for(const point of [polygon[0],polygon[i],polygon[i+1]])packed.push(...point,...ink);
    else fallback.push({polygon,paint:ink,z:polygon.reduce((sum,p)=>sum+p[3],0)/polygon.length});
  };
  for(const [i,{position,normal,face}] of stickers.entries()){
    const source=stickers[puzzle[i]],group=glued.get(source.position.join(','));
    const on=normal.findIndex(Boolean),x=[0,0,0],y=[0,0,0];
    x[(on+1)%3]=1;y[(on+2)%3]=1;
    const moving=preview&&position[preview.axis]===preview.side;
    const transform=p=>moving?rotate(p,axis,preview.angle):p;
    const n=transform(normal),mid=scale(add(position,scale(normal,.5)),2/3);
    if(dot(n,sub(scale(look,distance),transform(mid)))<=0)continue;
    const quad=(lx,hx,ly,hy,d)=>[[lx,ly],[hx,ly],[hx,hy],[lx,hy]]
      .map(([u,v])=>transform(add(add(add(mid,scale(normal,d)),scale(x,u)),scale(y,v))));
    const joins=(v,sign)=>{
      if(group===undefined)return false;
      const j=bySlot.get(face+'|'+add(position,scale(v,sign)).join(','));
      return j!==undefined&&glued.get(stickers[puzzle[j]].position.join(','))===group;
    };
    const base=palette[source.face],light=.68+.29*Math.max(0,dot(n,[-.3,.84,.43]));
    const ink=[1,3,5].map(k=>parseInt(base.slice(k,k+2),16)*light/255);
    const backing=quad(-1/3,1/3,-1/3,1/3,0);
    const [sx,sy]=hitTest.screen(project(mid));
    const [tx,ty]=hitTest.screen(project(rotate(mid,normal,-.2)));
    hitTest.add(backing.map(project),{face,tangent:[tx-sx,ty-sy]});
    queue(backing,[.038,.044,.055]);
    const edge=(v,sign)=>sign*(joins(v,sign)?1/3:.298);
    queue(quad(edge(x,-1),edge(x,1),edge(y,-1),edge(y,1),.006),ink);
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
