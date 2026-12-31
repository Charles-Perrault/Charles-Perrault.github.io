import * as T from './vendor/three.module.js';
import {compileMap} from './map.mjs?v=og-12';
import {
  newRun, policyStep, stepDuration, roundLimitTicks, WEIGHTS, OUTPUTS,
  GAME_START, PLAZA_START,
  isClassicChampion, orderChampions, defaultChampionIndex, formatChampionLabel
} from './style-sim.mjs?v=og-12';
import {createVRRig} from './vr-rig.mjs?v=tony-vr-4';

const $=id=>document.getElementById(id);
const read=async(url,noCache=false)=>{const res=await fetch(url,noCache?{cache:'no-cache'}:undefined);if(!res.ok)throw Error('Could not load '+url);return res.json();};
// Exact Player.transform.position height above ground in Unity so wheel cylinders (minY=-1.1419) sit flush on y=0.
const PLAYER_ORIGIN_Y=1.142, wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const params=new URLSearchParams(location.search);
let customCarryStart=(()=>{
  const x=Number(params.get('x')),y=Number(params.get('y')),z=Number(params.get('z'));
  return Number.isFinite(x)&&Number.isFinite(z)&&params.has('x')&&params.has('z')
    ?[x,z,-Math.PI/2,Number.isFinite(y)?y+1.2:6.0]
    :null;
})();

let player,legacyDude,camPivot,torso,torsoQuat,pushLeg,pushLegPos,pushLegQuat,backLeg,backLegPos,backLegQuat;
let worldNodes=new Map(),collisions=[],visuals=[],run,map,champions,vrRig,lastPolledXR=null;
let paused=false,botEnabled=params.get('mode')!=='solo',hold=0,old=0,shownEvents=0,frames=0,pushPhase=0;
let jumpPressedLatch=false,jumpReleasedLatch=false,jumpSimHeld=false,camYaw=0;
const heldKeys=new Set(),humanVec=new Float64Array(OUTPUTS);
const pos=new T.Vector3(),q=new T.Quaternion(),prevQ=new T.Quaternion(),currQ=new T.Quaternion(),surfQ=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ'),n=new T.Vector3(),tempQ=new T.Quaternion(),up=new T.Vector3(0,1,0);
const camUp=new T.Vector3(0,1,0),camTargetUp=new T.Vector3(0,1,0),camTargetQ=new T.Quaternion(),camYawQ=new T.Quaternion(),camTiltQ=new T.Quaternion();

// Unity 4.3 / 2022 Gamma color space (ColorManagement disabled + LinearSRGB pass-through) + exact Main Camera background (#5effff).
T.ColorManagement.enabled=false;
const SKY_HEX=0x5effff;
const renderer=new T.WebGLRenderer({canvas:$('game'),antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.outputColorSpace=T.LinearSRGBColorSpace;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.setClearColor(SKY_HEX);

const scene=new T.Scene();
scene.background=new T.Color(0.36764705,1.0,1.0);

// Main Camera (node 359) exact intrinsics: 60 deg vertical FOV, near=0.3, far=1000.
const camera=new T.PerspectiveCamera(60,innerWidth/innerHeight,.3,1000);

// Exact Unity RenderSettings Flat Ambient [0.2363, 0.2738, 0.3456] * PI (cancelling Three.js RECIPROCAL_PI).
scene.add(new T.AmbientLight(new T.Color(0.2363,0.2738,0.3456),Math.PI));

// Exact Unity Directional light (node 466): color [1.0, 0.9393, 0.78125], direction [+0.5567, +0.7660, -0.3214],
// split 50/50 into shadow-casting + shadowless fill to reproduce Unity m_Shadows.m_Strength = 0.5 exactly.
const SUN_DIR=new T.Vector3(0.5566704,0.7660444,-0.3213938);
const sunColor=new T.Color(1.0,0.9393248,0.78125);
const sun=new T.DirectionalLight(sunColor,0.38*Math.PI);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-95;sun.shadow.camera.right=95;
sun.shadow.camera.top=95;sun.shadow.camera.bottom=-95;
sun.shadow.camera.near=1;sun.shadow.camera.far=260;
sun.shadow.bias=-0.0006;sun.shadow.normalBias=0.04;
scene.add(sun);scene.add(sun.target);

const sunFill=new T.DirectionalLight(sunColor,0.38*Math.PI);
sunFill.castShadow=false;
scene.add(sunFill);scene.add(sunFill.target);

function setShadowQualityForXR(xrActive){
 const sz=xrActive?1024:2048, half=xrActive?55:95;
 if(sun.shadow.mapSize.x===sz&&sun.shadow.camera.right===half)return;
 sun.shadow.mapSize.set(sz,sz);
 sun.shadow.camera.left=-half;sun.shadow.camera.right=half;
 sun.shadow.camera.top=half;sun.shadow.camera.bottom=-half;
 sun.shadow.camera.updateProjectionMatrix();
 if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}
}

function resize(){if(renderer.xr.isPresenting)return;renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
addEventListener('resize',resize);resize();

function geometry(m){
 if(m.primitive==='cube')return new T.BoxGeometry(1,1,1);
 if(m.primitive==='cylinder')return new T.CylinderGeometry(.5,.5,2,16);
 if(m.primitive==='capsule')return new T.CapsuleGeometry(.5,1,4,8);
 const g=new T.BufferGeometry(),p=m.positions.slice(),nrm=m.normals?.slice(),idx=m.indices.slice();
 for(let i=2;i<p.length;i+=3)p[i]*=-1; if(nrm)for(let i=2;i<nrm.length;i+=3)nrm[i]*=-1;
 for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));if(nrm?.length)g.setAttribute('normal',new T.Float32BufferAttribute(nrm,3));
 if(m.uv?.length)g.setAttribute('uv',new T.Float32BufferAttribute(m.uv,2));
 if(m.colors?.length){
  const rgb=new Float32Array((m.colors.length/4)*3);
  for(let i=0,j=0;i<m.colors.length;i+=4,j+=3){rgb[j]=m.colors[i];rgb[j+1]=m.colors[i+1];rgb[j+2]=m.colors[i+2];}
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 }
 g.setIndex(idx);if(!nrm?.length)g.computeVertexNormals();
 for(const a of m.groups??[])g.addGroup(a.start,a.count,a.materialIndex);
 g.computeBoundingBox();g.computeBoundingSphere();return g;
}

async function load(){
 const sceneData=await read('./assets/scene.json?v=og-12');
 map=compileMap(sceneData);
 const gs=new Map(Object.entries(sceneData.meshes).map(([id,g])=>[id,geometry(g)]));
 const mats=new Map(),textures=new Map(),loader=new T.TextureLoader();
 const [,greenTerrainTex]=await Promise.all([
  Promise.all(Object.entries(sceneData.textures).map(async([id,t])=>{
   const tx=await loader.loadAsync('./assets/'+t.url+'?v=og-12');
   tx.colorSpace=T.NoColorSpace;tx.wrapS=tx.wrapT=T.RepeatWrapping;
   tx.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
   textures.set(id,tx);
  })),
  loader.loadAsync('./assets/GridBox_Collider-59.png?v=og-12').catch(()=>null)
 ]);
 if(greenTerrainTex){
  greenTerrainTex.colorSpace=T.NoColorSpace;
  greenTerrainTex.wrapS=greenTerrainTex.wrapT=T.RepeatWrapping;
  greenTerrainTex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 }
 for(const[id,m]of Object.entries(sceneData.materials)){
  let tx=m.texture?textures.get(m.texture)?.clone():null;
  if(tx){tx.repeat.fromArray(m.textureScale||[1,1]);tx.offset.fromArray(m.textureOffset||[0,0]);tx.needsUpdate=true;}
  mats.set(id,new T.MeshLambertMaterial({
   color:new T.Color(m.color[0],m.color[1],m.color[2]),
   map:tx,
   vertexColors:!!m.vertexColors,
   side:T.FrontSide
  }));
 }
 const fallback=new T.MeshLambertMaterial({color:0xffffff,side:T.FrontSide});
 const terrainMaterial=new T.MeshLambertMaterial(greenTerrainTex?{color:0xffffff,map:greenTerrainTex,side:T.DoubleSide}:{color:0x52cd4a,side:T.DoubleSide});
 function buildTerrainSkirt(cg){
  const p=cg.attributes.position.array,box=cg.boundingBox;
  if(!p||!box)return null;
  const minX=box.min.x,maxX=box.max.x,minZ=box.min.z,maxZ=box.max.z;
  const north=[],south=[],west=[],east=[];
  for(let i=0;i<p.length;i+=3){
   const x=p[i],y=p[i+1],z=p[i+2];
   if(Math.abs(z-maxZ)<0.05)north.push([x,y,z]);
   if(Math.abs(z-minZ)<0.05)south.push([x,y,z]);
   if(Math.abs(x-minX)<0.05)west.push([x,y,z]);
   if(Math.abs(x-maxX)<0.05)east.push([x,y,z]);
  }
  north.sort((a,b)=>a[0]-b[0]);south.sort((a,b)=>a[0]-b[0]);
  west.sort((a,b)=>a[2]-b[2]);east.sort((a,b)=>a[2]-b[2]);
  const posOut=[],uvOut=[],idxOut=[];
  const pushQuad=(a,b,c,d)=>{
   const base=posOut.length/3;
   posOut.push(...a,...b,...c,...d);
   uvOut.push(a[0]/15,a[2]/15,b[0]/15,b[2]/15,c[0]/15,c[2]/15,d[0]/15,d[2]/15);
   idxOut.push(base,base+1,base+2,base,base+2,base+3);
  };
  const floorY=-2.5,seamY=1.48;
  for(let i=0;i+1<north.length;i++){
   const a=north[i],b=north[i+1];
   // Bridge the 0.5m z=-0.5..0.0 seam up to park floor slab 305 (world y=0 => local y=1.5) and drop vertical skirt
   if(a[0]>=0.4&&b[0]<=120.1)pushQuad(a,b,[b[0],Math.max(b[1],seamY),b[2]+0.52],[a[0],Math.max(a[1],seamY),a[2]+0.52]);
   pushQuad([a[0],floorY,a[2]],[b[0],floorY,b[2]],b,a);
  }
  for(const edge of [south,west,east]){
   for(let i=0;i+1<edge.length;i++){
    const a=edge[i],b=edge[i+1];
    pushQuad(a,b,[b[0],floorY,b[2]],[a[0],floorY,a[2]]);
   }
  }
  const sg=new T.BufferGeometry();
  sg.setAttribute('position',new T.Float32BufferAttribute(posOut,3));
  sg.setAttribute('uv',new T.Float32BufferAttribute(uvOut,2));
  sg.setIndex(idxOut);sg.computeVertexNormals();
  const sm=new T.Mesh(sg,terrainMaterial);sm.receiveShadow=true;
  return sm;
 }
 function visibleTerrain(g){
  const group=new T.Group();
  const surface=new T.Mesh(g,terrainMaterial);
  surface.receiveShadow=true;
  surface.castShadow=true;
  group.add(surface);
  const skirt=buildTerrainSkirt(g);
  if(skirt)group.add(skirt);
  return group;
 }
 for(const nd of sceneData.nodes){
  const o=new T.Group();o.name=nd.name;
  o.position.set(nd.position[0],nd.position[1],-nd.position[2]);
  o.quaternion.set(-nd.quaternion[0],-nd.quaternion[1],nd.quaternion[2],nd.quaternion[3]);
  o.scale.fromArray(nd.scale);o.userData.node=nd;worldNodes.set(nd.id,o);
 }
 for(const nd of sceneData.nodes){
  const o=worldNodes.get(nd.id);const par=worldNodes.get(nd.parent);(par||scene).add(o);
  o.visible=nd.activeInHierarchy!==false&&nd.category!=='ui'&&nd.category!=='trickHelper';
  if(nd.mesh&&nd.visible){
   const material=nd.materials?.length?(nd.materials.length===1?(mats.get(nd.materials[0])||fallback):nd.materials.map(x=>mats.get(x)||fallback)):fallback;
   const mesh=new T.Mesh(gs.get(nd.mesh),material);
   mesh.castShadow=true;
   mesh.receiveShadow=true;
   o.add(mesh);
   if(nd.category==='level')visuals.push(mesh);
  }
  if(nd.category==='level')for(const c of nd.colliders??[]){
   if(!c.enabled||c.trigger)continue;
   let cg;if(c.type==='mesh')cg=gs.get(c.mesh);else if(c.type==='box')cg=new T.BoxGeometry(...c.size);
   if(!cg)continue;
   const mesh=new T.Mesh(cg,fallback);
   if(c.center)mesh.position.set(c.center[0],c.center[1],-c.center[2]);
   mesh.visible=false;o.add(mesh);collisions.push(mesh);
   if(nd.name==='Terrain'&&!nd.visible){o.add(visibleTerrain(cg));document.body.dataset.terrainVisible='true';}
  }
 }
 player=worldNodes.get('340');
 player.visible=true;
 legacyDude=worldNodes.get('364');
 torso=worldNodes.get('380'); torsoQuat=torso?.quaternion.clone();
 pushLeg=worldNodes.get('311'); pushLegPos=pushLeg.position.clone(); pushLegQuat=pushLeg.quaternion.clone();
 backLeg=worldNodes.get('414'); backLegPos=backLeg.position.clone(); backLegQuat=backLeg.quaternion.clone();

 // Exact Unity CamPivot (node 470) + Main Camera (node 359) rig:
 camPivot=worldNodes.get('470')||new T.Group();
 if(!worldNodes.has('470'))scene.add(camPivot);
 camPivot.visible=true;
 const camNode=worldNodes.get('359');
 if(camNode){
  camera.position.copy(camNode.position);
  camera.quaternion.copy(camNode.quaternion);
 }else{
  camera.position.set(0,3.6807694,5.6107912);
  camera.quaternion.set(-0.11936112,0,0,0.99285096);
 }
 camPivot.add(camera);
 scene.updateMatrixWorld(true);
 if(!collisions.length)collisions=visuals.slice();
}

function sampleHumanInput(){
 if(lastPolledXR?.actionVec)return lastPolledXR.actionVec;
 const upKey=heldKeys.has('ArrowUp')||heldKeys.has('KeyW');
 const downKey=heldKeys.has('ArrowDown')||heldKeys.has('KeyS');
 const leftKey=heldKeys.has('ArrowLeft')||heldKeys.has('KeyA');
 const rightKey=heldKeys.has('ArrowRight')||heldKeys.has('KeyD');
 const rawJumpKey=heldKeys.has('Space')||heldKeys.has('KeyB');
 let jumpKey=rawJumpKey;
 if(jumpPressedLatch){jumpKey=true;jumpSimHeld=true;jumpPressedLatch=false;}
 else if(jumpReleasedLatch&&jumpSimHeld){jumpKey=false;jumpSimHeld=false;jumpReleasedLatch=false;}
 else{jumpSimHeld=rawJumpKey;if(!rawJumpKey)jumpReleasedLatch=false;}
 const shiftKey=heldKeys.has('ShiftLeft')||heldKeys.has('ShiftRight')||heldKeys.has('KeyE');
 const any=upKey||downKey||leftKey||rightKey||jumpKey||shiftKey;
 if(!any&&botEnabled)return null;
 const power=(upKey?1:0)-(downKey?1:0);
 const turn=(leftKey?1:0)-(rightKey?1:0);
 humanVec[0]=power;
 humanVec[1]=turn;
 humanVec[2]=jumpKey?1:0;
 humanVec[3]=turn*.85;
 humanVec[4]=upKey?.75:downKey?-.75:0;
 humanVec[5]=shiftKey?.85:0;
 return humanVec;
}

function updateControlUi(){
 const btn=$('bot-toggle'), msg=$('ctrl-mode');
 btn.dataset.active=String(botEnabled);
 btn.textContent=botEnabled?'Bot: ON (K)':'Bot: OFF (K)';
 const activeHuman=heldKeys.size>0;
 msg.textContent=botEnabled
  ?(activeHuman?'2-Controller Co-Op ACTIVE (Your keys + Bot summed!)':'Bot + You (WASD/Arrows blend · K toggles bot)')
  :'Solo Human Control (WASD/Arrows + Hold/Release Space · Press K for Bot)';
 document.body.dataset.botEnabled=String(botEnabled);
}

function setBotEnabled(v){
 botEnabled=v;
 if(!botEnabled&&run)run.action.fill(0);
 updateControlUi();
}

let randomSpot=null, spawnBank;
function parkSpot(){
 const around=[[1,0],[-1,0],[0,1],[0,-1]];
 spawnBank??=(()=>{
  const bank=[[],[],[]];
  for(let x=5.5;x<=109;x+=2)for(let z=-155;z<=74;z+=2){
   const f={...map.floor(x,z,15)},g=Math.hypot(f.gx,f.gz);
   if(f.y<-5||f.y>13||g>.73||map.blocked(x,z,f.y))continue;
   if(!around.every(([a,b])=>Math.abs(map.floor(x+a*.9,z+b*.9,f.y+.8).y-f.y)<.7))continue;
   const ledge=around.some(([a,b])=>{const y=map.floor(x+a*3.1,z+b*3.1,f.y+.8).y;return y>-9&&f.y-y>1&&f.y-y<8;});
   const category=!f.type&&g>.18?0:f.type&&ledge&&f.y>.5?1:g<.25?2:-1;
   if(category>=0)bank[category].push([x,z,f.y+.85]);
  }
  return bank;
 })();
 for(let i=0;i<40;i++){
  const k=Math.floor(Math.random()*3),bank=spawnBank[k];if(!bank.length)continue;
  const [x,z,h]=bank[Math.floor(Math.random()*bank.length)];
  const seed=40000+Math.floor(Math.random()*50000),at=[x,z,Math.random()*2*Math.PI,h];
  const p=newRun(map,seed,at);
  if(p.y>-12&&p.y<=h&&Math.abs(p.y-(h-.85))<.85&&!map.blocked(p.x,p.z,p.y))return {seed,at,region:['hill','ledge','park'][k]};
 }
 return null;
}

function computeRunQuat(state, outQ){
 if(state.hasQuat){
  return outQ.set(state.qx,state.qy,state.qz,state.qw).normalize();
 }
 surfQ.identity();
 if(state.grounded){n.set(-(state.gx??state.ground?.gx??0),1,-(state.gz??state.ground?.gz??0)).normalize();surfQ.setFromUnitVectors(up,n);}
 euler.set(state.pitch||0,(state.yaw||0)+(state.stanceYaw||0),state.roll||0);
 outQ.setFromEuler(euler);outQ.premultiply(surfQ);
 return outQ;
}

function snapCameraToPlayer(){
 pos.set(run.x,run.y+PLAYER_ORIGIN_Y,run.z);
 player.position.copy(pos);
 computeRunQuat(run,q);
 player.quaternion.copy(q);
 camPivot.position.copy(pos);
 camYaw=(run.yaw||0)+(run.stanceYaw||0);
 camUp.set(0,1,0);
 if(run.grounded){camUp.set(-(run.ground?.gx||0),1,-(run.ground?.gz||0)).normalize();}
 camTiltQ.setFromUnitVectors(up,camUp);
 camYawQ.setFromAxisAngle(up,camYaw);
 camPivot.quaternion.copy(camTiltQ).multiply(camYawQ);
}

function restart(useCarry=false){
 const model=champions[Number($('generation').value)];
 const classic=isClassicChampion(model);
 const ver=classic?1:(model.version??6);
 const physics=classic?'classic':(ver>=6?'unity':(model.physics||'footbrake'));
 const spawnMode=$('spawn').value;
 let spot=null;
 if(useCarry&&customCarryStart){
  spot={seed:0,at:customCarryStart,region:'carry'};
  customCarryStart=null;
 }else if(spawnMode==='random'){
  spot=(randomSpot??=parkSpot());
 }else if(spawnMode==='plaza'){
  spot={seed:model.seed??97,at:PLAZA_START,region:'plaza'};
 }else{
  spot={seed:model.seed??97,at:classic?PLAZA_START:GAME_START,region:classic?'plaza':'usual'};
 }
 run=newRun(map,spot?.seed??model.seed??97,spot?.at??GAME_START,false,physics,ver);
 document.body.dataset.spawn=spot?spot.region:'usual';
 document.body.dataset.spawnSeed=String(run.seed);
 hold=0;frames=0;shownEvents=0;pushPhase=0;
 snapCameraToPlayer();
 document.title='Tony Eagle VR';
 $('bot-gen').textContent='This is generation '+model.generation+'.';
 document.body.dataset.generation=model.run+':'+model.generation;
 $('move-list').replaceChildren();
 updateControlUi();
 update();
}

function update(){
 const model=champions[Number($('generation').value)];
 const stepDt=stepDuration(run), maxTicks=roundLimitTicks(run);
 $('score').textContent=Math.round(run.score).toLocaleString();
 const stepInfo=(run.counts.stepUps||0)>0?' ('+run.counts.stepUps+' up)':'';
 $('counts').textContent=(run.counts.ramps||0)+' ramp launches · '+run.counts.ledges+' ledges'+stepInfo+' · '+run.counts.carves+' hill carves · '+run.counts.bails+' bails';
 $('bot-gen').textContent='This is generation '+model.generation+'.';
 $('clock').textContent=botEnabled?Math.max(0,Math.ceil((maxTicks-run.frame)*stepDt))+'s':'FREE SKATE';
 while(shownEvents<(run.notableEvents?.length||0)){
  const ev=run.notableEvents[shownEvents++];
  const row=document.createElement('li'), amount=document.createElement('b');row.append(ev.tag);
  amount.textContent=(ev.pts>0?'+':'')+Math.round(ev.pts);row.append(amount);$('move-list').prepend(row);
  if($('move-list').children.length>5)$('move-list').lastChild.remove();
 }
}

function draw(dt,xrFrame=null,polledXR=null){
 const freeSkate=!botEnabled;
 const stepDt=stepDuration(run), maxTicks=roundLimitTicks(run);
 const alpha=(paused||(!freeSkate&&run.frame>=maxTicks))?1:Math.min(1,Math.max(0,hold/stepDt));
 const p0=run.prev||run;
 const rx=p0.x+(run.x-p0.x)*alpha, ry=p0.y+(run.y-p0.y)*alpha, rz=p0.z+(run.z-p0.z)*alpha;
 pos.set(rx,ry+PLAYER_ORIGIN_Y,rz);
 player.position.copy(pos);

 if(run.hasQuat&&p0.hasQuat){
  prevQ.set(p0.qx,p0.qy,p0.qz,p0.qw);
  currQ.set(run.qx,run.qy,run.qz,run.qw);
  q.slerpQuaternions(prevQ,currQ,alpha);
 }else{
  const ryaw=p0.yaw+wrapAngle(run.yaw-p0.yaw)*alpha;
  const rpitch=p0.pitch+wrapAngle(run.pitch-p0.pitch)*alpha;
  const rroll=p0.roll+wrapAngle(run.roll-p0.roll)*alpha;
  const rStance=(p0.stanceYaw??0)+wrapAngle((run.stanceYaw??0)-(p0.stanceYaw??0))*alpha;
  if(run.grounded){n.set(-(p0.gx+(run.ground.gx-p0.gx)*alpha),1,-(p0.gz+(run.ground.gz-p0.gz)*alpha)).normalize();tempQ.setFromUnitVectors(up,n);}
  else tempQ.identity();
  surfQ.slerp(tempQ,1-Math.exp(-dt*14));
  euler.set(rpitch,ryaw+rStance,rroll);
  q.setFromEuler(euler);q.premultiply(surfQ);
 }
 player.quaternion.copy(q);

 // Exact PlayerMove Torso (node 380) crouch/stretch scale [0.6, torsoY, 0.7] without shrinking legs!
 if(torso){
  const ty0=p0.torsoY??0.9, ty1=run.torsoY??0.9;
  const ty=run.hasQuat?(ty0+(ty1-ty0)*alpha):(0.9*(1-Math.min(5,(p0.charge??0)+((run.charge??0)-(p0.charge??0))*alpha)*.035));
  torso.scale.set(0.6,ty,0.7);
  if(torsoQuat){
   torso.quaternion.copy(torsoQuat);
   if(run.grounded&&!run.cool){
    const st=(p0.steer??0)+((run.steer??0)-(p0.steer??0))*alpha;
    torso.rotateZ(Math.max(-0.14,Math.min(0.14,-st*0.11)));
   }
  }
 }
 // Subtle Unity Animator (node 311) pushing kick when grounded and accelerating.
 if(pushLeg){
  pushLeg.position.copy(pushLegPos);
  pushLeg.quaternion.copy(pushLegQuat);
  const pushing=run.grounded&&!run.cool&&(run.pushing>0.05);
  if(pushing){
   pushPhase+=dt*Math.min(12,4+(run.v||0)*0.45);
   const swing=Math.sin(pushPhase)*0.28;
   pushLeg.position.z=pushLegPos.z+swing*0.18;
   pushLeg.position.y=pushLegPos.y+Math.max(0,-swing)*0.08;
   pushLeg.rotateX(swing);
  }
 }
 if(backLeg){
  backLeg.position.copy(backLegPos);
  backLeg.quaternion.copy(backLegQuat);
 }

 // Framerate-independent CamFollow damping + low-pass surface-normal filter so faceted triangles never kick camY.
 if(pos.distanceToSquared(camPivot.position)>36){
  snapCameraToPlayer();
 }else{
  camPivot.position.lerp(pos,1-Math.exp(-22*dt));
  if(run.grounded&&!run.cool){
   const gx=(p0.gx??0)+((run.ground?.gx??0)-(p0.gx??0))*alpha;
   const gz=(p0.gz??0)+((run.ground?.gz??0)-(p0.gz??0))*alpha;
   camTargetUp.set(-gx*0.55,1,-gz*0.55).normalize();
   camUp.lerp(camTargetUp,1-Math.exp(-5.5*dt)).normalize();
   const targetYaw=(run.yaw||0)+(run.hasQuat?0:(run.stanceYaw||0));
   camYaw+=wrapAngle(targetYaw-camYaw)*(1-Math.exp(-3.2*dt));
   camTiltQ.setFromUnitVectors(up,camUp);
   camYawQ.setFromAxisAngle(up,camYaw);
   camTargetQ.copy(camTiltQ).multiply(camYawQ);
   camPivot.quaternion.slerp(camTargetQ,1-Math.exp(-8*dt));
  }
 }

 sun.position.set(rx+SUN_DIR.x*110,ry+SUN_DIR.y*110,rz+SUN_DIR.z*110);
 sun.target.position.set(rx,ry,rz);sun.target.updateMatrixWorld();
 sunFill.position.copy(sun.position);
 sunFill.target.position.set(rx,ry,rz);sunFill.target.updateMatrixWorld();
 vrRig?.updateFrame({run,botEnabled,dt,xrFrame,polledXR});
 renderer.render(scene,camera);
}

function frame(t,xrFrame){
 const dt=Math.min(.08,(t-old)/1000||0);old=t;
 lastPolledXR=vrRig?.pollInputs(xrFrame,dt,run,botEnabled)||null;
 const stepDt=stepDuration(run), maxTicks=roundLimitTicks(run);
 const canStep=!paused&&(botEnabled?run.frame<maxTicks:true);
 if(canStep){
  hold+=dt;
  const model=champions[Number($('generation').value)];
  while(hold>=stepDt&&(botEnabled?run.frame<maxTicks:true)){
   const human=sampleHumanInput();
   policyStep(run,map,model.weights,human,botEnabled);
   hold-=stepDt;
  }
  if((frames++%5)===0||run.frame===maxTicks)update();
 }
 draw(dt,xrFrame,lastPolledXR);
}

function setPaused(v){paused=v;$('pause').textContent=v?'Resume':'Pause';if(v){heldKeys.clear();jumpPressedLatch=jumpReleasedLatch=jumpSimHeld=false;}}
const controlCodes=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','KeyB','ShiftLeft','ShiftRight','KeyE']);
window.addEventListener('keydown',e=>{
 if(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable]'))return;
 if(e.code==='Escape'){e.preventDefault();setPaused(!paused);return;}
 if(e.code==='KeyK'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();setBotEnabled(!botEnabled);if(paused)setPaused(false);return;}
 if(e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&vrRig&&!vrRig.isXRActive){e.preventDefault();vrRig.setFirstPersonPreview(!vrRig.isFirstPersonPreview);return;}
 if(e.code==='KeyR'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&vrRig?.isFirstPerson){e.preventDefault();vrRig.recenter();return;}
 if(controlCodes.has(e.code)){if(e.code.startsWith('Arrow')||e.code==='Space')e.preventDefault();if(!heldKeys.has(e.code)&&(e.code==='Space'||e.code==='KeyB'))jumpPressedLatch=true;heldKeys.add(e.code);updateControlUi();}
});
window.addEventListener('keyup',e=>{if(heldKeys.delete(e.code)){if(e.code==='Space'||e.code==='KeyB')jumpReleasedLatch=true;updateControlUi();}});
window.addEventListener('message',e=>{if(e.source===window.parent&&e.origin===location.origin&&e.data?.type==='tony-eagle:pause')setPaused(true);});
window.addEventListener('blur',()=>{heldKeys.clear();if(!vrRig?.isXRActive)setPaused(true);});
document.addEventListener('visibilitychange',()=>{if(document.hidden){heldKeys.clear();if(!vrRig?.isXRActive)setPaused(true);}});
$('bot-toggle').onclick=()=>{setBotEnabled(!botEnabled);$('game').focus();};
$('generation').onchange=()=>{restart(false);setPaused(false);$('game').focus();};
$('restart').onclick=$('spawn').onchange=()=>{randomSpot=null;restart(false);setPaused(false);$('game').focus();};
$('pause').onclick=()=>setPaused(!paused);

try{
 [champions]=await Promise.all([read('./champions.json?v=og-12',true),load()]);
 champions=orderChampions(champions.filter(c=>Array.isArray(c.weights)&&[WEIGHTS,1094,1126,1638].includes(c.weights.length)&&c.weights.every(x=>Number.isFinite(x))));
 if(!champions.length)throw Error('No trained skaters were saved.');
 const defaultIdx=defaultChampionIndex(champions);
 const hasModern=champions.some(c=>!isClassicChampion(c));
 let modernGroup=null, classicGroup=null;
 if(hasModern){
  modernGroup=document.createElement('optgroup');modernGroup.label='Authentic Unity Physics & OG Lineages';
  classicGroup=document.createElement('optgroup');classicGroup.label='Classic Archive (Ordered by Gen)';
  $('generation').append(modernGroup,classicGroup);
 }
 for(let i=0;i<champions.length;i++){
  const c=champions[i],o=document.createElement('option');o.value=i;
  o.textContent=formatChampionLabel(c,i===defaultIdx);
  if(i===defaultIdx)o.selected=true;
  if(hasModern)(isClassicChampion(c)?classicGroup:modernGroup).append(o);
  else $('generation').append(o);
 }
 $('generation').value=String(defaultIdx);
 $('generation').disabled=$('spawn').disabled=$('bot-toggle').disabled=$('restart').disabled=$('pause').disabled=false;
 if($('vr-enter'))$('vr-enter').disabled=false;
 if($('vr-fp-toggle'))$('vr-fp-toggle').disabled=false;
 if($('vr-settings-toggle'))$('vr-settings-toggle').disabled=false;
 if($('vr-comfort-toggle'))$('vr-comfort-toggle').disabled=false;
 vrRig=createVRRig({
  renderer,scene,camera,camPivot,player,legacyDude,
  onToggleBot:()=>{setBotEnabled(!botEnabled);if(paused)setPaused(false);},
  onXRVisibilityPause:p=>setPaused(p),
  onUnpause:()=>{if(paused)setPaused(false);},
  onXRStateChange:setShadowQualityForXR
 });
 function syncVRUi(st){
  if($('vr-enter')){
   $('vr-enter').dataset.active=String(st.xrActive);
   $('vr-enter').textContent=st.xrActive?'Exit VR':(st.xrSupported?'Enter VR (WebXR)':'Enter VR (No Headset)');
  }
  if($('vr-fp-toggle')){
   $('vr-fp-toggle').dataset.active=String(st.firstPersonPreview);
   $('vr-fp-toggle').textContent=st.firstPersonPreview?'3rd-Person (V)':'1st-Person (V)';
  }
  if($('vr-status'))$('vr-status').textContent=st.status;
  if($('vr-horizon'))$('vr-horizon').value=st.comfort.horizonLock;
  if($('vr-comfort-toggle')){
   const comfortOn=st.comfort.horizonLock==='full';
   $('vr-comfort-toggle').dataset.active=String(comfortOn);
   $('vr-comfort-toggle').textContent=comfortOn?'ON (Horizon-Level)':(st.comfort.horizonLock==='gentle'?'Gentle Slope':'OFF (Full-Flip 360°)');
  }
  if($('vr-snap'))$('vr-snap').value=String(st.comfort.snapTurnDeg);
  if($('vr-vignette'))$('vr-vignette').value=st.comfort.vignetteStrength;
  if($('vr-hand-balance'))$('vr-hand-balance').value=st.comfort.handBalanceControl?'on':'off';
  if($('vr-stance'))$('vr-stance').value=st.avatar.stance;
  if($('vr-height'))$('vr-height').value=String(st.avatar.heightM);
  if($('vr-height-val'))$('vr-height-val').textContent=Number(st.avatar.heightM).toFixed(2);
  if($('vr-jacket'))$('vr-jacket').value=st.avatar.jacketColor;
  if($('vr-pants'))$('vr-pants').value=st.avatar.pantsColor;
  document.body.dataset.vrMode=st.xrActive?'immersive-vr':(st.firstPersonPreview?'first-person-preview':'desktop');
 }
 vrRig.onChange(syncVRUi);
 if($('vr-enter'))$('vr-enter').onclick=async()=>{if(vrRig.isXRActive)await vrRig.exitVR();else await vrRig.enterVR();$('game').focus();};
 if($('vr-fp-toggle'))$('vr-fp-toggle').onclick=()=>{vrRig.setFirstPersonPreview(!vrRig.isFirstPersonPreview);$('game').focus();};
 if($('vr-settings-toggle'))$('vr-settings-toggle').onclick=()=>{if($('vr-panel'))$('vr-panel').hidden=!$('vr-panel').hidden;};
 if($('vr-panel-close'))$('vr-panel-close').onclick=()=>{if($('vr-panel'))$('vr-panel').hidden=true;$('game').focus();};
 if($('vr-horizon'))$('vr-horizon').onchange=e=>vrRig.setComfort({horizonLock:e.target.value});
 if($('vr-comfort-toggle'))$('vr-comfort-toggle').onclick=()=>{const cur=vrRig.getState().comfort.horizonLock;vrRig.setComfort({horizonLock:cur==='full'?'board':'full'});$('game').focus();};
 if($('vr-snap'))$('vr-snap').onchange=e=>vrRig.setComfort({snapTurnDeg:Number(e.target.value)});
 if($('vr-vignette'))$('vr-vignette').onchange=e=>vrRig.setComfort({vignetteStrength:e.target.value});
 if($('vr-hand-balance'))$('vr-hand-balance').onchange=e=>vrRig.setComfort({handBalanceControl:e.target.value==='on'});
 if($('vr-stance'))$('vr-stance').onchange=e=>vrRig.setAvatarConfig({stance:e.target.value});
 if($('vr-height'))$('vr-height').oninput=e=>vrRig.setAvatarConfig({heightM:Number(e.target.value)});
 if($('vr-jacket'))$('vr-jacket').onchange=e=>vrRig.setAvatarConfig({jacketColor:e.target.value});
 if($('vr-pants'))$('vr-pants').onchange=e=>vrRig.setAvatarConfig({pantsColor:e.target.value});
 if($('vr-recenter'))$('vr-recenter').onclick=()=>{vrRig.recenter();$('game').focus();};
 window.__tonyEagleVR={
  getState:()=>vrRig.getState(),
  enterVR:()=>vrRig.enterVR(),
  exitVR:()=>vrRig.exitVR(),
  setFirstPersonPreview:v=>vrRig.setFirstPersonPreview(v),
  setPreviewLook:(pitch,yaw)=>vrRig.setPreviewLook(pitch,yaw),
  setComfort:p=>vrRig.setComfort(p),
  setAvatarConfig:p=>vrRig.setAvatarConfig(p),
  recenter:()=>vrRig.recenter(),
  setBotEnabled:v=>setBotEnabled(v),
  setSpawn:mode=>{$('spawn').value=mode;randomSpot=null;restart(false);setPaused(false);},
  getShadowMapSize:()=>[sun.shadow.mapSize.x,sun.shadow.mapSize.y],
  getBoardWorldInfo:()=>{
   const board=worldNodes.get('378');
   if(!board||!player)return null;
   player.updateMatrixWorld(true);
   const c=new T.Vector3();board.getWorldPosition(c);
   const fwd=new T.Vector3(0,0,-1).applyQuaternion(player.quaternion).normalize();
   const right=new T.Vector3(1,0,0).applyQuaternion(player.quaternion).normalize();
   return {center:c.toArray(),forward:fwd.toArray(),right:right.toArray()};
  },
  getRunSummary:()=>run?{frame:run.frame,score:run.score,x:run.x,y:run.y,z:run.z,v:run.v,grounded:run.grounded,botEnabled,paused,physics:run.physics,totalPitchDeg:run.totalPitchDeg||0,braking:run.braking||0}:null
 };
 await vrRig.checkSupport();
 $('load').hidden=true;restart(true);
 if(window.parent!==window)window.parent.postMessage({type:'tony-eagle:ready'},location.origin);
 $('game').addEventListener('pointerdown',()=>{$('game').focus();if(window.parent!==window)window.parent.postMessage({type:'tony-eagle:focus'},location.origin);});
 renderer.setAnimationLoop(frame);
}catch(e){$('load').textContent=e.message;console.error(e);}
