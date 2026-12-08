import {bindCanvasTurns,canvasHitTest} from '../canvas-turn-gesture.mjs?v=2';
import {depthRenderer} from '../curvy-copter-plus/depth-renderer.mjs';
import {createSolutionProgress} from '../solution-progress.mjs';
import {reverseButton,scramblePlayback} from '../reverse-scramble.mjs?v=5';
import {solutionPlayback} from '../solution-list.mjs?v=19';
import {createPuzzle,poseAt,add,cross,dot,scale,sub} from './model.mjs';

const get=id=>document.getElementById(id),canvas=get('cube-canvas');
const puzzle=createPuzzle(document.body.dataset.comet),{axes,pieces}=puzzle;
const ink=[[.98,.83,.15],[.99,.985,.94],[.85,.17,.14],[.24,.54,.98],[.21,.68,.23],[.98,.46,.12],[.15,.22,.72],[.25,.84,.45]];
const submit=depthRenderer(canvas),ctx=submit?null:canvas.getContext('2d');
const meter=createSolutionProgress(),list=solutionPlayback(({axis})=>axes[axis].label+'2');
const toolbar=document.querySelector('.face-buttons');
const buttons=axes.map(({label},axis)=>{
  const button=document.createElement('button');button.type='button';button.textContent=label+'2';
  button.onclick=()=>manual({axis,direction:1});toolbar.append(button);return button;
});
const actions=['instant','scramble','solve'].map(get);
let state=puzzle.home(),worker=null,plan=null,mode='',status='',preview=null,chosen=null;
let rate=24,yaw=.64,pitch=.85,distance=4.8,hitTest=null;
const undo=reverseButton(get('scramble'),()=>{resetSolution();tape.undo();});
const flip=(p,{n,base},angle)=>{
  const x=sub(p,base),c=Math.cos(angle),s=Math.sin(angle);
  return add(base,add(add(scale(x,c),scale(cross(n,x),s)),scale(n,dot(n,x)*(1-c))));
};
const tape=scramblePlayback({
  trackHistory:true,invert:m=>({...m,direction:-m.direction}),speed:()=>rate,render:draw,
  apply(m){const next=puzzle.turn(state,m.axis);if(next){state=next;return;}status='This cut is blocked.';return false;},
  preview(m,f){preview=m&&{...m,angle:m.direction*Math.PI*f};chosen=m&&new Set(puzzle.capture(state,m.axis));},
  update(view){controls(view);},
});
function resetSolution(){plan=null;mode='';status='';list.clear();meter.hide();}
function controls({playing=tape.playing,paused=false,historyLength=tape.historyLength,cursor=tape.cursor,total=tape.total}={}){
  const busy=Boolean(worker)||playing;
  for(const action of actions)action.disabled=busy;
  get('solve').disabled=busy||puzzle.solved(state);
  get('pause').hidden=!playing;get('pause').textContent=paused?'Resume':'Pause';get('stop').disabled=!busy;
  undo.disabled=busy||!historyLength;
  buttons.forEach((button,i)=>{button.disabled=busy||!puzzle.capture(state,i);});
  get('cube-status').textContent=worker?'Planning':paused?'Paused':playing?(mode==='solve'?'Solving':'Turning'):puzzle.solved(state)?'Solved':'Scrambled';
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
function manual(move){if(!worker&&!tape.playing&&puzzle.capture(state,move.axis))play([move],'manual');}
function scramble(instant,count=25){
  if(worker||tape.playing)return;
  const moves=[];
  for(let i=0;i<count;i++){
    const valid=axes.flatMap((_,axis)=>axis!==moves.at(-1)?.axis?[axis]:[]);
    moves.push({axis:valid[Math.floor(Math.random()*valid.length)],direction:Math.random()<.5?1:-1});
  }
  play(moves,'scramble',instant);
}
function stop(){
  worker?.terminate();worker=null;resetSolution();tape.clear();status='Stopped';controls();draw();
}
get('scramble').onclick=()=>scramble(false,Math.min(1000,Number(get('scramble').dataset.length)||25));
get('instant').onclick=()=>scramble(true);
get('stop').onclick=stop;
get('pause').onclick=()=>tape.togglePause();
get('reset').onclick=()=>{stop();state=puzzle.home();status='';tape.reset();draw();};
get('view').onclick=()=>{yaw=.64;pitch=.85;distance=4.8;draw();};
get('turn-speed').oninput=e=>{const n=e.target.valueAsNumber;if(n>0){rate=n;get('speed-rate').textContent=n+' turns/sec';}};
get('solve').onclick=()=>{
  if(worker||tape.playing||puzzle.solved(state))return;
  resetSolution();tape.clear();
  try {
    const job=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
    worker=job;status='Planning from the current state';meter.plan(undefined,status);controls();
    const finish=(error,moves)=>{
      if(worker!==job)return;
      job.terminate();worker=null;meter.hide();
      if(moves?.length)play(moves.map(axis=>({axis,direction:1})),'solve');
      else {status=error||'Already solved';controls();}
    };
    job.onmessage=({data})=>{
      if(data.moves||data.error)finish(data.error,data.moves);
      else if(worker===job){status=data.label;meter.plan(data.fraction,data.label);controls();}
    };
    job.onerror=()=>finish('Could not load the Floppy Comet solver.');
    job.postMessage({variant:puzzle.variant,snapshot:puzzle.snapshot(state)});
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
    manual({axis:best.axis,direction:Math.sign(projection(best))||1});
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
  const wide=w>=680,zoom=wide?1.75:Math.min(1.6,w/h*2.5);
  function project(p){
    const z=distance-dot(p,facing);
    return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+(wide?0:.24*z),z-2,z];
  }
  const vertices=[],surfaces=[];
  const controls=preview?axes.map(()=>[]):axes.map((_,m)=>puzzle.capture(state,m)??[]);
  for(const {faces,center,index} of pieces){
    const pose=state[index],animated=preview&&chosen?.has(index), pivot=axes[preview?.axis];
    const transform=p=>{
      const moved=poseAt(p,pose);
      return animated?flip(moved,pivot,preview.angle):moved;
    };
    const origin=transform([0,0,0]);
    for(const {points,normal,color} of faces){
      const n=sub(transform(normal),origin);
      const p=points.map(p=>transform(add(scale(p,.976),scale(center,.024))));
      if(dot(n,sub(eye,p[0]))<=0)continue;
      const rgb=scale(color===null?[.09,.10,.13]:ink[color],.63+.37*Math.max(0,dot(n,[-.33,.43,.84])));
      const clip=p.map(project);
      if(!preview){
        const average=scale(p.reduce(add,[0,0,0]),1/p.length), a=hitTest.screen(project(average));
        const targets=color===null?[]:axes.flatMap((pivot,axis)=>{
          if(!controls[axis].includes(index))return [];
          const b=hitTest.screen(project(flip(average,pivot,.22)));
          const tangent=[b[0]-a[0],b[1]-a[1]];
          return Math.hypot(...tangent)>.6?[{axis,tangent}]:[];
        });
        hitTest.add(clip,{targets});
      }
      if(submit)for(let i=1;i+1<clip.length;i++)for(const v of [clip[0],clip[i],clip[i+1]])vertices.push(...v,...rgb);
      else surfaces.push({clip,rgb,z:clip.reduce((s,q)=>s+q[3],0)/clip.length});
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
