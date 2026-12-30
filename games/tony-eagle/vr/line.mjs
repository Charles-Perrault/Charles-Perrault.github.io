// A ledge jump is a positive takeoff from a park obstacle, with a lower,
// different landing surface. Rolling off an edge does not qualify.
export function ledgeJump({ollie,air,distance,rise,drop,takeoffType,takeoffId,landingId,speed}) {
  return ollie && air>=8 && distance>=3 && rise>=.42 && drop>=.65 &&
    takeoffType===1 && takeoffId!==landingId && speed>=5;
}

// Cleanly hopping UP onto an elevated park ledge or platform (including high central pieces).
export function ledgeMount({ollie,air,distance,rise,stepUp,landingType,takeoffId,landingId,landingSlope=0,speed}) {
  return Boolean(ollie) && air>=10 && distance>=2.2 && stepUp>=.55 && rise>=stepUp+.10 &&
    landingType===1 && takeoffId!==landingId && landingSlope<=.78 && speed>=4.2;
}

export function rampLaunch({ollie,air,distance,rise,drop,uphillSlope,takeoffSlope,takeoffType,speed}) {
  const slope = uphillSlope ?? takeoffSlope ?? 0;
  return ollie && air>=15 && distance>=4.2 && rise>=.95 && drop>=-3.0 &&
    takeoffType===1 && slope>=.14 && speed>=7.5;
}

export function resetCarve(c) {
  if (c.dir) c.lastDir = c.dir;
  c.dir=0;c.arcs=0;c.dist=0;c.arcDist=0;c.arcYaw=0;c.gap=0;
  c.arcY0=undefined;c.maxArcRise=0;c.maxArcDrop=0;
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

// Rewards flowing 3-arc S-carves both climbing UP hills and carving DOWN hills.
// When deep=true, requires wide 25deg+ sweeping arcs on real slopes rather than shallow wiggles.
export function hillCarveSample(c,{steer,yawDelta,distance,slope,type,speed,y,deep=false,maxGap=12,monotone=false}) {
  const minSlope=deep?.11:.075, minSteer=deep?.34:.22, minArcDist=deep?2.15:1.15;
  const minArcYaw=deep?.44:.24, minTotalDist=deep?8.4:6.5, minDy=deep?.62:.42;
  const valid=type===0 && slope>=minSlope && slope<=.98 && speed>=5.2 && Math.abs(steer)>=minSteer;
  if(!valid){
    if((c.gap=(c.gap||0)+1)>maxGap || type!==0 || speed<3.5) resetCarve(c);
    return null;
  }
  c.gap=0;
  const dir=Math.sign(steer);
  if(!c.dir || distance<=0){
    if(distance<=0)return null;
    c.dir=dir;c.arcs=0;c.dist=0;c.y0=y;c.arcY0=y;c.maxArcRise=0;c.maxArcDrop=0;c.arcDist=0;c.arcYaw=0;
  }else if(c.dir!==dir){
    if(c.arcDist<minArcDist || c.arcYaw<minArcYaw){
      c.arcs=0;c.dist=0;c.y0=y;c.arcY0=y;c.maxArcRise=0;c.maxArcDrop=0;
    }else{
      const prevArcDy=y-(c.arcY0??y);
      if(monotone && ((c.maxArcRise>0.15 && prevArcDy<-0.15) || (c.maxArcDrop>0.15 && prevArcDy>0.15))){
        c.arcs=1;c.dist=c.arcDist;c.y0=c.arcY0??y;
        c.maxArcRise=Math.max(0,prevArcDy);c.maxArcDrop=Math.max(0,-prevArcDy);
      }else{
        c.maxArcRise=Math.max(c.maxArcRise||0,prevArcDy);
        c.maxArcDrop=Math.max(c.maxArcDrop||0,-prevArcDy);
        c.arcs++;
      }
      c.arcY0=y;
    }
    c.dir=dir;c.arcDist=0;c.arcYaw=0;
  }
  c.dist+=distance;c.arcDist+=distance;c.arcYaw+=Math.abs(yawDelta);
  const dy=y-c.y0;
  const curArcDy=y-(c.arcY0??y);
  const dirConsistent=!monotone || (dy<0 ? Math.max(c.maxArcRise||0,curArcDy)<=0.15 : Math.max(c.maxArcDrop||0,-curArcDy)<=0.15);
  if(dirConsistent && c.arcs>=2 && c.dist>=minTotalDist && c.arcDist>=minArcDist && c.arcYaw>=minArcYaw && Math.abs(dy)>=minDy){
    const completedDy=dy, completedDist=c.dist;
    resetCarve(c);
    c.lastCompletedDy=completedDy;
    c.lastCompletedDist=completedDist;
    return completedDy>0 ? 'uphill' : 'downhill';
  }
  if(c.arcs>6 || c.dist>(monotone?64:32)) resetCarve(c);
  return null;
}

export function trickPayout(repeats, context, trick) {
  const key=context+'|'+trick;
  const n=repeats.get(key)??0;
  repeats.set(key,n+1);
  return context==='flat' ? Math.max(.0125,.22**n) : 1/(1+.30*n*n);
}

export function updateLoopMeter(loopYaw, yawDelta, speed) {
  if (Math.abs(yawDelta) < 0.008 || speed < 1.5) {
    return loopYaw * 0.94;
  }
  if (loopYaw !== 0 && Math.sign(yawDelta) !== Math.sign(loopYaw)) {
    return (loopYaw + yawDelta * 1.8) * 0.88;
  }
  return loopYaw + yawDelta;
}

export function loopMultiplier(loopYaw) {
  const excess = Math.max(0, Math.abs(loopYaw) - Math.PI * 1.65);
  return excess <= 0 ? 1 : 1 / (1 + excess * excess * 1.8);
}
