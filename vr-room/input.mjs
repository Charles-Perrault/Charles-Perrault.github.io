import * as T from '/games/tony-eagle/vr/vendor/three.module.js';
import {seat} from './room.mjs';

export function profile(ua=''){
  const light=/Quest 2|Quest Pro/i.test(ua);
  const adaptive=/Quest 3/i.test(ua);
  return {
    tier:adaptive?'quest3-adaptive':light?'quest2-conservative':'conservative',
    rate:adaptive?90:72,
    scale:light?.85:1,
    foveation:light?.65:.4
  };
}
export async function refresh(session,rate){
  const best=Array.from(session?.supportedFrameRates||[]).filter(v=>v<=rate).sort((a,b)=>b-a)[0];
  if(best && session.updateTargetFrameRate && session.frameRate!==best){
    try{await session.updateTargetFrameRate(best)}catch{}
  }
}
export function tracker(scene,rig,screen,display){
  const inputs=new Map(),cast=new T.Raycaster(),front=new T.Vector3(0,0,-1);
  const aim=new T.Vector3(),origin=new T.Vector3(),quat=new T.Quaternion();
  const pointerGeom=new T.SphereGeometry(.0033,10,6);
  const lineGeom=new T.CylinderGeometry(.00065,.00065,1,5);
  lineGeom.rotateX(Math.PI/2);lineGeom.translate(0,0,-.5);
  const mat=new T.MeshBasicMaterial({color:0xfff6ae});
  let session,anchor=true,blocked=false;
  function make(source){
    const beam=new T.Mesh(lineGeom,mat),tip=new T.Mesh(pointerGeom,mat);
    scene.add(beam,tip);beam.visible=tip.visible=false;
    // Start down=true so reacquiring tracking or returning from OS blur never fires a spurious click.
    const state={beam,tip,down:true,repeat:0,turn:false,hit:null};
    inputs.set(source,state);
    return state;
  }
  function remove(source){
    const state=inputs.get(source);
    if(!state)return;
    scene.remove(state.beam,state.tip);inputs.delete(source);
  }
  function clear(){for(const src of Array.from(inputs.keys()))remove(src)}
  function reset(){anchor=true;clear()}
  function visible(){blocked=session?.visibilityState!=='visible';clear()}
  function onChange(e){for(const source of e.removed||[])remove(source)}
  function select(e){
    const state=inputs.get(e.inputSource);
    // Hand sources are driven by joint distance; gamepad controllers by trigger state.
    if(state?.hit&&!blocked&&!e.inputSource.hand&&!e.inputSource.gamepad?.buttons?.length)
      display.click(...state.hit);
  }
  function connect(xr){
    session=xr;reset();blocked=session.visibilityState!=='visible';
    session.addEventListener('inputsourceschange',onChange);
    session.addEventListener('visibilitychange',visible);
    session.addEventListener('select',select);
  }
  function disconnect(){
    session?.removeEventListener('inputsourceschange',onChange);
    session?.removeEventListener('visibilitychange',visible);
    session?.removeEventListener('select',select);
    session=null;clear();
    rig.position.set(0,0,0);rig.rotation.set(0,0,0);
  }
  function update(frame,space,now){
    if(!session||!space||blocked)return;
    const viewer=frame.getViewerPose(space);
    if(!viewer){clear();return}
    const head=viewer.transform;
    if(anchor){
      quat.copy(head.orientation);
      aim.copy(front).applyQuaternion(quat);
      rig.rotation.y=-Math.atan2(-aim.x,-aim.z);
      rig.position.copy(seat).sub(origin.copy(head.position).applyQuaternion(rig.quaternion));
      rig.updateMatrixWorld(true);anchor=false;
    }
    screen.updateMatrixWorld(true);
    const activeSources=Array.from(session.inputSources||[]);
    const seen=new Set(activeSources);
    for(const src of Array.from(inputs.keys()))if(!seen.has(src))remove(src);
    for(const src of activeSources){
      if(!src.targetRaySpace){remove(src);continue}
      const pose=frame.getPose(src.targetRaySpace,space);
      if(!pose){remove(src);continue}
      let active=src.gamepad?.buttons?.[0]?.pressed||false;
      const s=inputs.get(src)||make(src);
      if(src.hand){
        const a=src.hand.get('thumb-tip'),b=src.hand.get('index-finger-tip');
        const thumb=a&&frame.getJointPose?.(a,space),finger=b&&frame.getJointPose?.(b,space);
        if(!thumb||!finger){remove(src);continue}
        active=aim.copy(thumb.transform.position).distanceTo(finger.transform.position)<(s.down?.033:.021);
      }
      const axes=src.gamepad?.axes;
      if(axes?.length>=2){
        const x=axes.at(-2),y=axes.at(-1);
        if(Math.abs(x)<.3)s.turn=false;
        if(!s.turn && Math.abs(x)>.78 && Math.abs(y)<.45){
          const pivot=origin.copy(head.position).applyMatrix4(rig.matrixWorld);
          rig.rotation.y-=Math.sign(x)*Math.PI/6;
          rig.position.copy(pivot).sub(aim.copy(head.position).applyQuaternion(rig.quaternion));
          rig.updateMatrixWorld(true);s.turn=true;
        }
        if(Math.abs(y)>.7&&now>s.repeat){display.scroll(Math.sign(y));s.repeat=now+420}
      }
      s.beam.position.copy(pose.transform.position).applyMatrix4(rig.matrixWorld);
      s.beam.quaternion.copy(pose.transform.orientation).premultiply(rig.quaternion);
      cast.set(s.beam.position,aim.copy(front).applyQuaternion(s.beam.quaternion));
      const hit=cast.intersectObject(screen,false)[0];
      s.hit=hit?[hit.uv.x*800,(1-hit.uv.y)*600]:null;
      s.beam.visible=true;s.beam.scale.z=hit?.distance??.23;
      s.tip.visible=!!hit;
      if(hit)s.tip.position.copy(hit.point);
      if(active&&!s.down&&s.hit)display.click(...s.hit);
      s.down=active;
    }
  }
  return {connect,disconnect,update,reset,clear};
}
