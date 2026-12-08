import { scramblePlayback, reverseButton } from '../reverse-scramble.mjs?v=5';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { createSolutionProgress } from '../solution-progress.mjs';
import { HOME, apply, canFlip, invert, isSolved, notation, planScramble } from './model.mjs';
import { solve } from './solver.mjs';
import { renderer } from './renderer.mjs';
const get = id => document.getElementById(id);
const canvas = get('cube-canvas'), panel = document.querySelector('.controls'), paint = renderer(canvas);
const list = solutionPlayback(({move})=>notation(move)), meter = createSolutionProgress();
const cameraHome = {yaw:.34,pitch:.89,zoom:1}, camera = {...cameraHome};
let state = HOME, preview = null, gesture = null, solving = null, rate=8, message='';
const buttons=['instant','scramble','left','right'].map(get);
const draw=()=>paint.draw(state,camera,preview,panel);
const undo=reverseButton(get('scramble'),()=>{clear(); tape.undo();});
const tape = scramblePlayback({
  trackHistory:true,
  invert: ({move})=>({move:invert(move)}),
  apply: ({move})=>{state=apply(state,move);},
  render:draw,
  update:refresh,
  speed:()=>rate,
  preview:(entry,fraction)=>{preview=entry?{move:entry.move,fraction}:null;},
});
function refresh({playing=tape.playing, historyLength=tape.historyLength,cursor=tape.cursor,total=tape.total}={}) {
  for (const button of buttons) button.disabled=playing;
  get('slash').disabled=playing||!canFlip(state);
  get('solve').disabled=playing||isSolved(state);
  get('stop').disabled=!playing;
  undo.disabled=playing||historyLength===0;
  get('cube-status').textContent=playing?(solving?'Solving':'Turning'):isSolved(state)?'Solved':'Scrambled';
  get('moves-applied').textContent=historyLength;
  get('status-message').textContent=message||(canFlip(state)?'Flip ready. Drag the ring to turn.':'Flip blocked until both opposing gaps line up.');
  if (solving && total===solving.length) {
    list.show(solving,cursor,{live:playing,ended:cursor===total&&!playing});
    if (playing) meter.play(cursor,total); else meter.hide();
  }
}
function clear() {solving=null;message='';list.clear();meter.hide();}
function play(moves,{instant=false,solution=false}={}) {
  if(!moves.length)return;
  clear();tape.clear();
  const sequence=moves.map(move=>({move}));
  if(solution)solving=sequence;
  tape.start(sequence,instant,true);
}
function manual(move) {
  if(tape.playing)return;
  if(move===0&&!canFlip(state)) {message='Flip blocked until both opposing gaps line up.';refresh();return;}
  play([move]);
}
function scramble(instant) {
  if(!tape.playing) play(planScramble(state,Math.min(300,Number(get('scramble').dataset.length)||18)),{instant});
}
get('instant').onclick=()=>scramble(true);
get('scramble').onclick=()=>scramble(false);
get('left').onclick=()=>manual(11);
get('right').onclick=()=>manual(1);
get('slash').onclick=()=>manual(0);
get('solve').onclick=()=>{
  if(tape.playing||isSolved(state))return;
  try {play(solve(state),{solution:true});}
  catch(error){message=error.message;refresh();}
};
get('stop').onclick=()=>{tape.stop();draw();};
get('reset').onclick=()=>{clear();state=HOME;tape.reset();draw();};
get('view').onclick=()=>{Object.assign(camera,cameraHome);draw();};
get('turn-speed').oninput=({target})=>{
  if(target.valueAsNumber>0&&target.validity.valid) {
    rate=target.valueAsNumber;
    get('speed-rate').textContent=`${rate} turns/sec`;
  }
};
function at(event) {
  const bounds=canvas.getBoundingClientRect();
  return [event.clientX-bounds.x,event.clientY-bounds.y];
}
canvas.addEventListener('contextmenu',event=>event.preventDefault());
canvas.addEventListener('pointerdown',event=>{
  if(gesture||![0,2].includes(event.button))return;
  const pos=at(event);
  const part=event.button===0&&!tape.playing?paint.pick(...pos):null;
  canvas.setPointerCapture(event.pointerId);
  canvas.focus({preventScroll:true});
  gesture={id:event.pointerId,part,start:pos,prior:pos};
});
canvas.addEventListener('pointermove',event=>{
  if(gesture?.id!==event.pointerId)return;
  const pos=at(event);
  if(!gesture.part) {
    camera.yaw-=(pos[0]-gesture.prior[0])*.008;
    camera.pitch=Math.max(-1.55,Math.min(1.55,camera.pitch+(pos[1]-gesture.prior[1])*.008));
    draw();
  }
  gesture.prior=pos;
});
function finish(event) {
  if(gesture?.id!==event.pointerId)return;
  const {start,part}=gesture;gesture=null;
  if(event.type!=='pointerup'||!part||tape.playing)return;
  const pos=at(event),d=pos.map((v,i)=>v-start[i]),distance=Math.hypot(...d);
  if(distance<9)return;
  if(part.kind==='cap') return manual(0);
  const dot=d.reduce((sum,v,i)=>sum+v*part.tangent[i],0);
  const amount=Math.min(5,Math.max(1,Math.round(distance/44)));
  manual(dot<0?12-amount:amount);
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,finish);
canvas.addEventListener('wheel',event=>{
  event.preventDefault();camera.zoom=Math.max(.5,Math.min(3,camera.zoom*Math.exp(-event.deltaY*.0017)));draw();
},{passive:false});
canvas.addEventListener('keydown',event=>{
  const move={u:1,d:11,'/':0}[event.key.toLowerCase()];
  if(move!==undefined){event.preventDefault();manual(event.shiftKey?invert(move):move);}
});
new ResizeObserver(draw).observe(canvas);
new ResizeObserver(draw).observe(panel);
refresh();draw();
