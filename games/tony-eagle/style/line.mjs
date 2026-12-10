// A ledge jump is a positive takeoff from a park obstacle, with a lower,
// different landing surface. Rolling off an edge does not qualify.
export function ledgeJump({ollie,air,distance,rise,drop,takeoffType,takeoffId,landingId,speed}) {
  return ollie && air>=8 && distance>=3 && rise>=.42 && drop>=.65 &&
    takeoffType===1 && takeoffId!==landingId && speed>=5;
}

export function resetCarve(c) {
  c.dir=0;c.arcs=0;c.dist=0;c.arcDist=0;c.arcYaw=0;c.gap=0;
}

export function carveSample(c,{steer,yawDelta,distance,slope,type,speed,y}) {
  const valid=type===0 && slope>=.12 && slope<=.98 && speed>=6 && Math.abs(steer)>=.28;
  if(!valid){
    if((c.gap=(c.gap||0)+1)>9 || type!==0 || speed<4) resetCarve(c);
    return false;
  }
  c.gap=0;
  const dir=Math.sign(steer);
  if(!c.dir || distance<=0){
    if(distance<=0)return false;
    c.dir=dir;c.arcs=0;c.dist=0;c.y0=y;c.arcDist=0;c.arcYaw=0;
  }else if(c.dir!==dir){
    if(c.arcDist<1.3 || c.arcYaw<.29){
      c.arcs=0;c.dist=0;c.y0=y;
    }else c.arcs++;
    c.dir=dir;c.arcDist=0;c.arcYaw=0;
  }
  c.dist+=distance;c.arcDist+=distance;c.arcYaw+=Math.abs(yawDelta);
  if(c.arcs>=2 && c.dist>=7 && c.arcDist>=1.3 && c.arcYaw>=.29 && c.y0-y>=.60){
    resetCarve(c);
    return true;
  }
  if(c.arcs>5 || c.dist>22) resetCarve(c);
  return false;
}

export function trickPayout(repeats, context, trick) {
  const key=context+'|'+trick;
  const n=repeats.get(key)??0;
  repeats.set(key,n+1);
  return context==='flat' ? Math.max(.0125,.22**n) : 1/(1+.30*n*n);
}
