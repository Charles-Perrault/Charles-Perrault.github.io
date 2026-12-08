import {bindCanvasTurns,canvasHitTest} from '../canvas-turn-gesture.mjs?v=2';
import {depthRenderer} from '../curvy-copter-plus/depth-renderer.mjs';
import {createSolutionProgress} from '../solution-progress.mjs';
import {reverseButton,scramblePlayback} from '../reverse-scramble.mjs?v=5';
import {solutionPlayback} from '../solution-list.mjs?v=19';
import {moves,legal,home,solved,pieces,poseVector,moving,canTurn,turn,valid} from './model.mjs';
import {add,average,cross,dot,rotate,scale,sub} from '../hexashift/solid.mjs';

const get=id=>document.getElementById(id),canvas=get('cube-canvas');
const manualIds=moves.flatMap((m,i)=>m.steps===1?[i]:[]);
const ink=['f6f5ec','f6d431','ed4553','8450c2','ec8a30','2d8fc1','37a65c','ef8da8','5bcbd3','83b847','ffe1a8','72798f'].map(c=>c.match(/../g).map(v=>parseInt(v,16)/255));
const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
const meter=createSolutionProgress(),list=solutionPlayback(id=>moves[id].label);
const toolbar=document.querySelector('.face-buttons');
const buttons=manualIds.map(id=>{
  const button=document.createElement('button');button.type='button';button.textContent=moves[id].label;
  button.onclick=e=>manual(e.shiftKey?moves[id].inverse:id);toolbar.append(button);return button;
});
const actions=['instant','scramble','solve'].map(get);
let state=home(),worker=null,plan=null,mode='',status='',preview=null,chosen=null;
let rate=150,yaw=.32,pitch=.19,distance=3.7,hitTest=null;
const undo=reverseButton(get('scramble'),()=>{resetSolution();tape.undo();});
const tape=scramblePlayback({
  trackHistory:true,invert:id=>moves[id].inverse,speed:()=>rate,render:draw,
  apply(m){const next=turn(state,m);if(next){state=next;return;}status='This cut is blocked.';return false;},
  preview(id,f){preview=id==null?null:{...moves[id],angle:moves[id].angle*f};chosen=id==null?null:moving(state,id);},
  update(view){controls(view);},
});
function resetSolution(){plan=null;mode='';status='';list.clear();meter.hide();}
function controls({playing=tape.playing,paused=false,historyLength=tape.historyLength,cursor=tape.cursor,total=tape.total}={}){
  const busy=Boolean(worker)||playing;
  for(const action of actions)action.disabled=busy;
  get('solve').disabled=busy||solved(state);
  get('pause').hidden=!playing;get('pause').textContent=paused?'Resume':'Pause';get('stop').disabled=!busy;
  undo.disabled=busy||!historyLength;
  buttons.forEach((button,i)=>{button.disabled=busy||!canTurn(state,manualIds[i]);});
  get('cube-status').textContent=worker?'Planning':paused?'Paused':playing?(mode==='solve'?'Solving':'Turning'):solved(state)?'Solved':'Scrambled';
  get('moves-applied').textContent=historyLength.toLocaleString();
  if(plan&&plan.length===total){
    list.show(plan,cursor,{live:playing,ended:!playing&&cursor===total});
    if(playing)meter.play(cursor,total);else if(!worker)meter.hide();
  }
  get('status-message').textContent=status||(total?'Move '+cursor+'/'+total:'Ready to turn');
}
function play(moves,kind,instant=false){
  resetSolution();tape.clear();mode=kind;
  if(kind==='solve')plan=moves;
  tape.start(moves,instant,true);
}
function manual(move){if(!worker&&!tape.playing&&canTurn(state,move))play([move],'manual');}
const movesData=id=>moves[id];
function scramble(instant,count=12){
  if(worker||tape.playing)return;
  const moves=[];let ahead=state;
  for(let i=0;i<count;i++){
    const all=legal(ahead),previous=moves.at(-1);
    const options=all.filter(id=>id!==previous&&movesData(id).inverse!==previous);
    const candidates=options.length?options:all;
    if(!candidates.length)break;
    const chosen=candidates[Math.floor(Math.random()*candidates.length)];
    moves.push(chosen);ahead=turn(ahead,chosen);
  }
  play(moves,'scramble',instant);
}
function stop(){
  worker?.terminate();worker=null;resetSolution();tape.clear();status='Stopped';controls();draw();
}
get('scramble').onclick=()=>scramble(false,Math.min(1000,Number(get('scramble').dataset.length)||28));
get('instant').onclick=()=>scramble(true,28);
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();state=home();status='';tape.reset();draw();};
get('view').onclick=()=>{yaw=.32;pitch=.19;distance=3.7;draw();};
get('turn-speed').oninput=e=>{const n=e.target.valueAsNumber;if(n>0){rate=n;get('speed-rate').textContent=n+' turns/sec';}};
get('export-state').onclick=()=>{get('state-json').value=JSON.stringify(state);};
get('import-state').onclick=()=>{
 if(worker||tape.playing)return;
 try{
  const candidate=JSON.parse(get('state-json').value);
  if(!valid(candidate))throw Error('Invalid Circle Master Kilominx state.');
  stop();state=candidate;tape.reset();status='Imported state';controls();draw();
 }catch(e){status=e.message;controls();}
};
get('solve').onclick=()=>{
  if(worker||tape.playing||solved(state))return;
  resetSolution();tape.clear();
  try {
    const job=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
    worker=job;status='Planning from the current state';meter.plan(undefined,status);controls();
    const finish=(error,moves)=>{
      if(worker!==job)return;
      job.terminate();worker=null;meter.hide();
      if(moves?.length)play(moves,'solve');
      else {status=error||'Already solved';controls();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(worker===job){status=data.label;meter.plan(data.fraction,data.label);controls();}
    };
    job.onerror=()=>finish('Could not load the Circle Master Kilominx solver.');
    job.postMessage(state);
  }catch(error){status=error.message;worker=null;meter.hide();controls();}
};
bindCanvasTurns(canvas,{
  direct:true,
  pick:(x,y)=>{
    if(worker||tape.playing)return null;
    const hit=hitTest?.hit(x,y);
    return hit?.targets.length?hit.targets:null;
  },
  turn:(choices,{dx,dy})=>{
    const projection=({tangent})=>(dx*tangent[0]+dy*tangent[1])/Math.hypot(...tangent);
    const best=choices.reduce((a,b)=>Math.abs(projection(a))>Math.abs(projection(b))?a:b);
    manual(projection(best)<0?moves[best.move].inverse:best.move);
  },
  orbit(dx,dy){yaw-=dx*.008;pitch=Math.max(-1.5,Math.min(1.5,pitch+dy*.008));draw();},
});
canvas.onwheel=e=>{e.preventDefault();distance=Math.max(3,Math.min(11,distance*Math.exp(e.deltaY*.002)));draw();};

function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const dpr=Math.min(devicePixelRatio||1,2),width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  hitTest=canvasHitTest(w,h);
  const facing=[Math.sin(yaw)*Math.cos(pitch),Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch)],
    right=[Math.cos(yaw),-Math.sin(yaw),0],up=cross(right,facing),eye=scale(facing,distance);
  const wide=w>=680,zoom=wide?2.65:Math.min(2.5,w/h*2.2);
  function project(p){
    const z=distance-dot(p,facing);
    return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+(wide?0:.36*z),z-2,z];
  }
  const vertices=[],surfaces=[];
  function addSurface(clip,rgb){
    if(submit)for(let i=1;i+1<clip.length;i++)for(const v of [clip[0],clip[i],clip[i+1]])vertices.push(...v,...rgb);
    else surfaces.push({clip,rgb,z:clip.reduce((s,q)=>s+q[3],0)/clip.length});
  }
  const controls=preview?manualIds.map(()=>null):manualIds.map(m=>moving(state,m));
  for(const {faces,vertices:corners,circle,id:index} of pieces){
    const center=average(corners),pose=state[index],animated=preview&&chosen?.[index];
    const posePoint=p=>{
      const moved=poseVector(p,pose);
      return animated?rotate(moved,preview.n,preview.angle):moved;
    };
    for(const {points,normal,color,mark} of faces){
      const n=posePoint(normal);
      const p=points.map(p=>posePoint(add(scale(p,circle?.965:.976),scale(center,circle?.035:.024))));
      const inset=circle?p.map(v=>add(v,scale(n,.006))):p;
      if(dot(n,sub(eye,p[0]))<=0)continue;
      const rgb=scale(color===null?[.09,.10,.13]:ink[color],.63+.37*Math.max(0,dot(n,[-.33,.43,.84])));
      const clip=inset.map(project);
      if(!preview){
        const average=scale(p.reduce(add,[0,0,0]),1/p.length), a=hitTest.screen(project(average));
        const targets=color===null?[]:manualIds.flatMap((move,i)=>{
          if(!controls[i]?.[index])return [];
          const b=hitTest.screen(project(rotate(average,moves[move].n,.22)));
          const tangent=[b[0]-a[0],b[1]-a[1]];
          return Math.hypot(...tangent)>.6?[{move,tangent}]:[];
        });
        hitTest.add(clip,{targets});
      }
      if(circle)addSurface(points.map(p=>project(posePoint(p))),[.065,.07,.09]);
      addSurface(clip,rgb);
      if(mark){
        const c=average(inset),d=sub(inset[0],c),v=sub(inset[Math.floor(inset.length/2)],c);
        const triangle=[scale(d,.23),scale(v,.27),scale(add(d,v),-.27)]
          .map(p=>project(add(add(c,p),scale(n,.002))));
        addSurface(triangle,[.075,.083,.1]);
      }
    }
  }
  if(submit){submit(vertices);return;}
  if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  for(const {clip,rgb} of surfaces.sort((a,b)=>b.z-a.z)){
    ctx.beginPath();for(const [i,[x,y,,z]] of clip.entries())ctx[i?'lineTo':'moveTo']((1+x/z)*w/2,(1-y/z)*h/2);
    ctx.closePath();ctx.fillStyle='rgb('+rgb.map(v=>Math.round(255*v)).join(',')+')';ctx.fill();
  }
}
new ResizeObserver(draw).observe(canvas);controls();draw();
