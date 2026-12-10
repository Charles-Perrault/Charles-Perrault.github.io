import { carveSample, ledgeJump, resetCarve, trickPayout } from './line.mjs';
export const DT=.025, INPUTS=27, HIDDEN=24, OUTPUTS=6, WEIGHTS=(INPUTS+1)*HIDDEN+(HIDDEN+1)*OUTPUTS;
const PI=Math.PI, TAU=2*PI, clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)), id=(x,z)=>Math.floor(x/7)+','+Math.floor(z/7);
export const NORMAL_START=[30,30,-PI/2];
export function newRun(map,seed=29,at=NORMAL_START,collect=false) {
  const x=at[0]+((seed*17)%9-4)*.25,z=at[1]+((seed*13)%9-4)*.25;
  const ground={};map.floor(x,z,at[3]??4,ground);
  return {x,z,y:ground.y,yaw:at[2]+((seed*7)%19-9)*.021,pitch:0,roll:0,v:0,vy:0,vx:0,vz:0,air:0,cool:0,score:0,frame:0,slope:0,grounded:true,ground,airSurface:{},modelIn:new Float64Array(INPUTS),action:new Float64Array(OUTPUTS),seen:new Set(),repeat:new Map(),spotRepeat:new Map(),events:collect?[]:null,lastEvent:null,streak:0,streakRegion:null,streakTime:0,lastLedge:-10000,lastCarve:-10000,counts:{tricks:0,ledges:0,carves:0,bails:0,circuits:0,gaps:0,distance:0},safe:[x,z,ground.y],hillBand:0,lastHill:0,carveLine:{},seed,at,origin:id(x,z)};
}
function fresh(map,k,penalty=1) {
  const n=map.get(k)||0;map.set(k,n+1);
  return 1/(1+penalty*n*n);
}
function reward(s,tag,pts){
  s.score+=pts;s.lastEvent={tag,pts,frame:s.frame,x:s.x,z:s.z};
  if(s.events)s.events.push(s.lastEvent);
}
function bail(s){
  s.counts.bails++;s.cool=43;s.grounded=false;resetCarve(s.carveLine);s.lastLedge=-10000;s.streak=0;
  reward(s,'Bail',-55);
}
function launch(s,f,vertical,kind){
  resetCarve(s.carveLine);s.grounded=false;s.air=0;s.x0=s.x;s.y0=s.y;s.z0=s.z;s.yaw0=s.yaw;s.type0=s.ground.type;s.id0=s.ground.id;s.v0=s.v;s.vy=vertical;s.vx=f[0]*s.v;s.vz=f[1]*s.v;
  s.kind=kind;s.drop=0;s.rise=0;s.airAngle=0;s.angle0=0;s.pitch=0;s.roll=0;s.ollie=vertical>0;
}
const names=['Ollie','Frontside 180','Backside 180','Frontside 360','Backside 360','Front flip','Backflip','Corkscrew','Hardflip'];
const values=[15,90,90,145,145,145,145,225,235];
function orientation(s,phase) {
  const ease=phase*phase*(3-2*phase);
  s.yaw=s.yaw0+([0,PI,-PI,TAU,-TAU,0,0,TAU,-PI][s.kind]||0)*ease;
  s.pitch=([0,0,0,0,0,TAU,-TAU,TAU,-TAU][s.kind]||0)*ease-.16*Math.sin(PI*phase);
  s.roll=s.kind===7?.28*Math.sin(TAU*phase):0;
}
function landed(s){
  const d=Math.hypot(s.x-s.x0,s.z-s.z0),drop=s.y0-s.y, key=id(s.x0,s.z0);
  if(s.air<8||d<3||s.v0<5)return;
  const ledge=ledgeJump({ollie:s.ollie,air:s.air,distance:d,rise:s.rise,drop,takeoffType:s.type0,takeoffId:s.id0,landingId:s.ground.id,speed:s.v0});
  const gap=d>10&&(s.rise>1.2||drop>.9)&&s.id0!==s.ground.id;
  if(!s.kind&&!ledge&&!gap)return;
  const context=ledge?'ledge':gap?'gap':'flat';
  const distinct=trickPayout(s.repeat,context,names[s.kind]), spot=fresh(s.spotRepeat,key+'|'+context,1.65);
  const region=id(s.x,s.z), prev=s.streakRegion;
  if (s.frame-s.streakTime>280) s.streak=0;
  if (prev!==region) s.streak=Math.min(4,s.streak+1);
  s.streakTime=s.frame;s.streakRegion=region;
  let factor=(ledge?2.45:gap?1.45:1)*(1+Math.max(0,s.streak-1)*.12);
  if(ledge){s.counts.ledges++;s.lastLedge=s.frame;}
  if(gap)s.counts.gaps++;
  s.counts.tricks++;
  reward(s,(ledge?'Ledge jump · ':gap?'Gap · ':'')+names[s.kind], (values[s.kind]+(ledge?95:0))*factor*distinct*spot);
}
export function move(s,map,action){
  s.frame++;
  const {floor}=map,[power,turn,hop,styleA,styleB,styleC]=action;
  if(s.cool>0){
    s.cool--;s.pitch+=.18;s.roll+=.13;
    if(!s.cool){[s.x,s.z,s.y]=s.safe;s.yaw=wrap(s.yaw0??s.yaw)+.58;s.v=0;s.pitch=s.roll=0;s.grounded=true;floor(s.x,s.z,s.y+.9,s.ground);}
    return;
  }
  if(s.grounded){
    const yawDelta=turn*DT*(1.1+Math.min(s.v,12)*.16);
    s.yaw=wrap(s.yaw+yawDelta);
    const fx=-Math.sin(s.yaw),fz=-Math.cos(s.yaw);
    s.v=clamp(s.v+(power*12-1.2-.33*s.v-(s.ground.gx*fx+s.ground.gz*fz)*9)*DT,0,20);
    if(s.chargeLock>0)s.chargeLock--;
    const wants=hop>.24;
    s.charge=wants?Math.min(10,(s.charge||0)+1):0;
    if(s.charge>=5&&!s.chargeLock&&s.v>4.2) {
      const a=styleA>.24?1:styleA<-.24?-1:0,b=styleB>.21?1:styleB<-.21?-1:0;
      const k=a&&b?(b>0?7:8):b?(b>0?5:6):a?(styleC>.04?(a>0?3:4):(a>0?1:2)):0;
      launch(s,[fx,fz],8.6+3.1*clamp(hop,0,1),k);
      s.chargeLock=42;s.charge=0;
    } else {
      const dx=fx*s.v*DT,dz=fz*s.v*DT, x=s.x+dx,z=s.z+dz;
      const old=s.y, near=floor(x,z,s.y+3.0,s.airSurface);
      if(near.y>s.y+.48){if(s.v>11.7)bail(s);s.v*=.37;resetCarve(s.carveLine);return;}
      if(near.y<old-.46){launch(s,[fx,fz],Math.max(0,(s.ground.gx*fx+s.ground.gz*fz)*s.v*.20),0);}
      else{
        s.x=x;s.z=z;s.y=near.y;[s.ground,s.airSurface]=[s.airSurface,s.ground];
        s.counts.distance+=Math.hypot(dx,dz);
        const slope=Math.hypot(s.ground.gx,s.ground.gz),cell=id(x,z);
        s.slope=slope;
        if(s.v>4.5&&!s.seen.has(cell)){s.seen.add(cell);reward(s,'New spot',2.5);if(s.seen.size>8&&s.frame%3===0)s.safe=[x,z,s.y];}
        if(carveSample(s.carveLine,{steer:turn,yawDelta,distance:Math.hypot(dx,dz),slope,type:s.ground.type,speed:s.v,y:s.y})){
          const linked=s.frame-s.lastLedge<=300;
          const pts=(linked?1600:350)*fresh(s.spotRepeat,cell+'|s-carve',1.4)*fresh(s.repeat,'carve',.075);
          if(linked){s.counts.circuits++;s.lastLedge=-10000;}
          s.lastCarve=s.frame;s.counts.carves++;
          reward(s,linked?'Ledge jump → S-carve':'Downhill S-carve',pts);
        }
        return;
      }
    }
  }
  const prior=s.y;s.air++;s.vy-=14.5*DT;
  const dx=s.vx*DT,dz=s.vz*DT;
  s.x+=dx;s.z+=dz;s.y+=s.vy*DT;s.counts.distance+=Math.hypot(dx,dz);
  const floorHere=floor(s.x,s.z,Math.max(prior,s.y)+.56,s.airSurface);
  const floorProjected=floor(s.x+s.vx*.12,s.z+s.vz*.12,prior+.5).y;
  const above=s.y-Math.max(floorHere.y,floorProjected);
  const estimate=(s.vy+Math.sqrt(s.vy*s.vy+29*Math.max(0,above)))/14.5;
  const target=s.air*DT/(s.air*DT+Math.max(0,estimate)*1.04);
  const capacity=([0,4.3,4.3,6.7,6.7,6.4,6.4,7.8,7.8][s.kind]||1)*DT;
  s.airAngle=Math.min(s.airAngle+capacity,Math.max(s.airAngle,target));
  orientation(s,clamp(s.airAngle,0,1));
  s.rise=Math.max(s.rise,s.y-s.y0);
  if(s.y<-15||s.air>180){bail(s);return;}
  if(s.vy<=0&&floorHere.y>=s.y&&floorHere.y<=prior+.31){
    s.y=floorHere.y;[s.ground,s.airSurface]=[s.airSurface,s.ground];
    const mainError= Math.max(Math.abs(wrap(s.pitch)),Math.abs(wrap(s.yaw-s.yaw0))>PI*.5?Math.abs(PI-Math.abs(wrap(s.yaw-s.yaw0))):Math.abs(wrap(s.yaw-s.yaw0)));
    if((s.kind&&s.airAngle<.79&&mainError>.65)||Math.hypot(s.ground.gx,s.ground.gz)>1.55){bail(s);return;}
    if(s.kind&&s.airAngle<.78)s.kind=0;
    landed(s);
    // A 180 continues travelling switch; face down the line for minimal simulator state.
    s.yaw=wrap(s.yaw0);s.v=clamp(s.v0*.95,0,20);
    s.pitch=s.roll=0;s.grounded=true;s.vy=0;
    if(s.v>5&&s.counts.tricks>0)s.safe=[s.x,s.z,s.y];
  }
}
export function decide(s,map,w){
  const o=s.modelIn,a=s.action,fX=-Math.sin(s.yaw),fZ=-Math.cos(s.yaw),rX=-fZ,rZ=fX;
  const features=(d,t)=>map.floor(s.x+d*fX+t*rX,s.z+d*fZ+t*rZ,s.y+5).y;
  o[0]=s.v/16; o[1]=clamp(s.x/65,-2,2);o[2]=clamp(s.z/65,-2,2);o[3]=clamp(s.y/12,-2,2);
  o[4]=fX;o[5]=fZ;o[6]=s.grounded?1:-1;o[7]=s.ground.type;
  o[8]=clamp(s.ground.gx,-1,1);o[9]=clamp(s.ground.gz,-1,1);
  o[10]=clamp((features(2,0)-s.y)/2,-2,2);o[11]=clamp((features(4,-3)-s.y)/3,-2,2);o[12]=clamp((features(4,3)-s.y)/3,-2,2);
  o[13]=clamp((features(9,0)-s.y)/4,-2,2);o[14]=clamp((features(9,4)-s.y)/4,-2,2);o[15]=clamp((features(9,-4)-s.y)/4,-2,2);
  o[16]=Math.sin(s.frame*.054+s.seed*.11);o[17]=Math.cos(s.frame*.039+s.seed*.13);
  o[18]=Math.sin(s.frame*.014);o[19]=Math.cos(s.frame*.011);
  o[20]=s.frame-s.lastLedge<210?1:0;o[21]=clamp((s.frame-s.lastCarve)/150,0,1);
  o[22]=s.seen.has(id(s.x+9*fX,s.z+9*fZ))?0:1;
  o[23]=s.seen.has(id(s.x+8*fX+6*rX,s.z+8*fZ+6*rZ))?0:1;
  o[24]=s.seen.has(id(s.x+8*fX-6*rX,s.z+8*fZ-6*rZ))?0:1;
  o[25]=clamp(s.vy/14,-1,1);o[26]=s.chargeLock>0?1:0;
  const hidden=(w.length-OUTPUTS)/(INPUTS+OUTPUTS+1),off=hidden*(INPUTS+1);
  for(let k=0;k<OUTPUTS;k++)a[k]=w[off+k*(hidden+1)+hidden];
  for(let h=0,i=0;h<hidden;h++,i+=INPUTS+1){
    let y=w[i+INPUTS];for(let j=0;j<INPUTS;j++)y+=w[i+j]*o[j];y/=1+Math.abs(y);
    for(let k=0;k<OUTPUTS;k++)a[k]+=w[off+k*(hidden+1)+h]*y;
  }
  for(let k=0;k<OUTPUTS;k++)a[k]=clamp(a[k],-1,1);
  return a;
}
export function policyStep(s,map,w) {
  if(s.frame%4===0 && !s.cool && s.grounded)decide(s,map,w);
  move(s,map,s.action);
}
