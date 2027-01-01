import * as T from '/games/tony-eagle/vr/vendor/three.module.js';
import {furnish,seat,center} from './room.mjs';
import {desktop} from './display.mjs';
import {profile,tracker,refresh} from './input.mjs';

const canvas=document.querySelector('canvas'),status=document.querySelector('output');
const zoom=document.querySelector('#zoom'),enter=document.querySelector('#enter');
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
const scene=new T.Scene(),rig=new T.Group(),camera=new T.PerspectiveCamera(54,1,.022,12);
scene.background=new T.Color(0x1a1826);
rig.add(camera);scene.add(rig);
const settings=profile(navigator.userAgent), xr=renderer.xr;
xr.enabled=true;
xr.setReferenceSpaceType('local');
xr.setFramebufferScaleFactor(settings.scale);
try{xr.setFoveation(settings.foveation)}catch{}
let focused=false,changed=true,starting=false,leaving=false,gesture,notice,refSpace=null;
let yaw=0,pitch=-.29;
let late=0,samples=0,prev=0;
const dirty=()=>{changed=true};
const display=desktop({open,focus,quit,dirty});
const screen=furnish(scene,display.texture);
const controls=tracker(scene,rig,screen,display);

function say(text,delay=4400){
  clearTimeout(notice);status.textContent=text;
  if(delay>0)notice=setTimeout(()=>{status.textContent=''},delay);
}
function view(){
  if(xr.isPresenting)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6,Math.sqrt(2600000/(w*h))));
  renderer.setSize(w,h,false);
  camera.aspect=w/h;
  camera.position.set(0,1.225,.89);
  if(focused){
    camera.position.set(0,center.y,.38);
    camera.rotation.set(0,0,0);
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.max(.17,.203/camera.aspect)/.38));
  }else{
    camera.rotation.set(pitch,yaw,0,'YXZ');
    camera.fov=Math.max(58,T.MathUtils.radToDeg(2*Math.atan(.34/camera.aspect)));
  }
  camera.updateProjectionMatrix();camera.updateMatrixWorld();dirty();
}
function focus(value){
  focused=value;
  zoom.textContent=value?'Room':'Zoom';
  screen.position.copy(center);
  if(xr.isPresenting&&value)screen.position.z=.16;
  screen.scale.setScalar(xr.isPresenting&&value?1.68:1);
  screen.updateMatrixWorld();view();
}
function recenter(){
  yaw=0;pitch=-.29;gesture=null;display.reset();controls.reset();
}
async function endSessionSafely(){
  const session=xr.getSession();
  if(!session)return;
  await Promise.race([session.end().catch(()=>{}),new Promise(r=>setTimeout(r,800))]);
}
async function quit(){
  const session=xr.getSession();
  if(session)await endSessionSafely();
  else location.assign('/');
}
async function open(path,label){
  if(leaving)return;
  leaving=true;
  say(label?`Opening ${label}…`:'Opening…',2500);
  try{
    await endSessionSafely();
    location.assign(path);
  }catch{
    leaving=false;
  }
}
const ray=new T.Raycaster(),ndc=new T.Vector2();
function at(e){
  const bounds=canvas.getBoundingClientRect();
  if(!bounds.width||!bounds.height)return null;
  ndc.set((e.clientX-bounds.x)*2/bounds.width-1,1-(e.clientY-bounds.y)*2/bounds.height);
  ray.setFromCamera(ndc,camera);
  return ray.intersectObject(screen,false)[0]?.uv;
}
canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||xr.isPresenting)return;
  canvas.setPointerCapture(e.pointerId);
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,pitch,yaw};
});
canvas.addEventListener('pointermove',e=>{
  if(!gesture){canvas.style.cursor=at(e)?'pointer':'grab';return}
  if(gesture.id!==e.pointerId)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(Math.hypot(dx,dy)>6)gesture.dragged=true;
  if(!focused&&gesture.dragged){
    yaw=gesture.yaw+dx*.004; pitch=T.MathUtils.clamp(gesture.pitch+dy*.004,-1.48,1.48);
    view();
  }
});
canvas.addEventListener('pointerup',e=>{
  if(gesture?.id!==e.pointerId)return;
  const tap=!gesture.dragged;
  gesture=null;
  const uv=at(e);
  if(tap&&uv)display.click(uv.x*800,(1-uv.y)*600);
});
for(const name of ['pointercancel','lostpointercapture','blur','pagehide']){
  window.addEventListener(name,()=>{gesture=null;controls.clear()});
}
canvas.addEventListener('wheel',e=>{if(at(e))display.scroll(Math.sign(e.deltaY))},{passive:true});
window.addEventListener('resize',view);
window.addEventListener('pageshow',()=>{
  leaving=false;starting=false;gesture=null;enter.disabled=false;
  controls.clear();view();
});
window.addEventListener('keydown',e=>{
  if(e.key==='Escape')recenter();
  if(e.key==='ArrowRight'||e.key==='ArrowLeft')display.scroll(e.key==='ArrowRight'?1:-1);
});
document.querySelector('#home').onclick=recenter;
zoom.onclick=display.toggle;
xr.addEventListener('sessionend',()=>{
  refSpace?.removeEventListener('reset',controls.reset);
  refSpace=null;
  late=samples=prev=0;
  try{xr.setFoveation(settings.foveation)}catch{}
  controls.disconnect();recenter();enter.disabled=false;
  requestAnimationFrame(view);
});
enter.onclick=async()=>{
  if(starting||xr.isPresenting)return;
  if(!isSecureContext||!navigator.xr){
    say(isSecureContext?'WebXR unavailable. Drag to look around and click the screen.':'WebXR requires HTTPS or localhost.');
    return;
  }
  starting=true;enter.disabled=true;
  let session;
  try{
    session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['hand-tracking','local-floor']});
    await xr.setSession(session);
    late=samples=prev=0;
    controls.connect(session);recenter();
    refSpace=xr.getReferenceSpace();
    refSpace?.addEventListener('reset',controls.reset);
    refresh(session,settings.rate);
    status.textContent='';
  }catch(error){
    if(session)await session.end().catch(()=>{});
    say('VR did not start. Drag to look around and click the screen.');
    enter.disabled=false;
  }finally{starting=false}
};
renderer.setAnimationLoop((now,frame)=>{
  if(frame){
    controls.update(frame,xr.getReferenceSpace(),now);
    const session=xr.getSession();
    if(settings.rate===90&&session?.frameRate===90){
      const dt=prev?now-prev:0;
      if(dt>0&&dt<250){
        if(dt>16)late++;
        if(++samples>=240){
          if(late>30){try{xr.setFoveation(.65)}catch{}refresh(session,72)}
          late=samples=0;
        }
      }
      prev=now;
    }
  }
  if(!frame&&!changed)return;
  renderer.render(scene,camera);changed=false;
});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();say('WebGL context lost. Waiting to restore…',0)});
canvas.addEventListener('webglcontextrestored',()=>{say('WebGL restored.',2000);dirty()});
view();
say('Drag to look around · Click the screen · Zoom to read',5200);
