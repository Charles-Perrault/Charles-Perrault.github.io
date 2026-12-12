import * as T from './vendor/three.module.js';
import {compileMap} from './map.mjs?v=og-7';
import {
  newRun, policyStep, DT, WEIGHTS, OUTPUTS,
  GAME_START, PLAZA_START,
  isClassicChampion, orderChampions, defaultChampionIndex, formatChampionLabel
} from './style-sim.mjs?v=og-7';

const $=id=>document.getElementById(id);
const read=async(url,noCache=false)=>{const res=await fetch(url,noCache?{cache:'no-cache'}:undefined);if(!res.ok)throw Error('Could not load '+url);return res.json();};
const WHEEL_OFFSET=1.14, wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const params=new URLSearchParams(location.search);
let customCarryStart=(()=>{
  const x=Number(params.get('x')),y=Number(params.get('y')),z=Number(params.get('z'));
  return Number.isFinite(x)&&Number.isFinite(z)&&params.has('x')&&params.has('z')
    ?[x,z,-Math.PI/2,Number.isFinite(y)?y+1.2:6.0]
    :null;
})();

let player,dudePivot,torso,torsoScale,backLeg,backLegPos,backLegQuat;
let worldNodes=new Map(),collisions=[],visuals=[],run,map,champions;
let paused=false,botEnabled=params.get('mode')!=='solo',hold=0,old=0,camYaw=0,camLift=0,shownEvents=0,frames=0;
const heldKeys=new Set(),humanVec=new Float64Array(OUTPUTS);
const pos=new T.Vector3(),pivotPos=new T.Vector3(),want=new T.Vector3(),q=new T.Quaternion(),surfQ=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ'),n=new T.Vector3(),focus=new T.Vector3(),tempQ=new T.Quaternion(),up=new T.Vector3(0,1,0);

const renderer=new T.WebGLRenderer({canvas:$('game'),antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0x66f2f7);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene();scene.background=new T.Color(0x66f2f7);
const camera=new T.PerspectiveCamera(60,innerWidth/innerHeight,.3,1000);
scene.add(new T.HemisphereLight(0xffffff,0x7d8a96,1.85));
const sun=new T.DirectionalLight(0xfff0c8,1.85);sun.position.set(-35,70,25);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-75;sun.shadow.camera.right=75;sun.shadow.camera.top=75;sun.shadow.camera.bottom=-75;sun.shadow.camera.far=190;sun.shadow.normalBias=.035;scene.add(sun);scene.add(sun.target);
const shadow=new T.Mesh(new T.CircleGeometry(.65,24),new T.MeshBasicMaterial({color:0x1f2b2e,transparent:true,opacity:.20,depthWrite:false}));shadow.rotation.x=-Math.PI/2;scene.add(shadow);
function resize(){renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}addEventListener('resize',resize);resize();

function geometry(m){
 if(m.primitive==='cube')return new T.BoxGeometry(1,1,1);
 if(m.primitive==='cylinder')return new T.CylinderGeometry(.5,.5,2,12);
 if(m.primitive==='capsule')return new T.CapsuleGeometry(.5,1,4,8);
 const g=new T.BufferGeometry(),p=m.positions.slice(),nrm=m.normals?.slice(),idx=m.indices.slice();
 for(let i=2;i<p.length;i+=3)p[i]*=-1; if(nrm)for(let i=2;i<nrm.length;i+=3)nrm[i]*=-1;
 for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));if(nrm?.length)g.setAttribute('normal',new T.Float32BufferAttribute(nrm,3));
 if(m.uv?.length)g.setAttribute('uv',new T.Float32BufferAttribute(m.uv,2));if(m.colors?.length)g.setAttribute('color',new T.Float32BufferAttribute(m.colors,4));g.setIndex(idx);if(!nrm?.length)g.computeVertexNormals();
 for(const a of m.groups??[])g.addGroup(a.start,a.count,a.materialIndex);g.computeBoundingBox();g.computeBoundingSphere();return g;
}

async function load(){
 const sceneData=await read('./assets/scene.json?v=og-7');
 map=compileMap(sceneData);
 const gs=new Map(Object.entries(sceneData.meshes).map(([id,g])=>[id,geometry(g)]));const mats=new Map(),textures=new Map(),loader=new T.TextureLoader();
 const [,greenTerrainTex]=await Promise.all([
  Promise.all(Object.entries(sceneData.textures).map(async([id,t])=>{const tx=await loader.loadAsync('./assets/'+t.url);tx.colorSpace=T.SRGBColorSpace;tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());textures.set(id,tx);})),
  loader.loadAsync('./assets/GridBox_Collider-59.png?v=og-7').catch(()=>null)
 ]);
 if(greenTerrainTex){greenTerrainTex.colorSpace=T.SRGBColorSpace;greenTerrainTex.wrapS=greenTerrainTex.wrapT=T.RepeatWrapping;greenTerrainTex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}
 for(const[id,m]of Object.entries(sceneData.materials)){
   let tx=m.texture?textures.get(m.texture)?.clone():null;if(tx){tx.repeat.fromArray(m.textureScale||[1,1]);tx.offset.fromArray(m.textureOffset||[0,0]);tx.needsUpdate=true;}
   mats.set(id,new T.MeshLambertMaterial({color:new T.Color(...m.color.slice(0,3)),map:tx,vertexColors:!!m.vertexColors,side:T.DoubleSide}));
 }
 const fallback=new T.MeshLambertMaterial({color:0xeeeeea,side:T.DoubleSide});
 const terrainMaterial=new T.MeshLambertMaterial(greenTerrainTex?{color:0xffffff,map:greenTerrainTex,vertexColors:true,side:T.DoubleSide}:{color:0x52cd4a,vertexColors:true,side:T.DoubleSide});
 function visibleTerrain(g) {
  const painted=g.clone(), vertices=painted.getAttribute('position'), rgb=[];
  for(let i=0;i<vertices.count;i++){
   const y=vertices.getY(i);
   const v=Math.min(1,.90+.008*Math.max(0,y));
   rgb.push(v,v,v);
  }
  painted.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const surface=new T.Mesh(painted,terrainMaterial);
  surface.receiveShadow=true;return surface;
 }
 for(const nd of sceneData.nodes){const o=new T.Group();o.name=nd.name;o.position.set(nd.position[0],nd.position[1],-nd.position[2]);o.quaternion.set(-nd.quaternion[0],-nd.quaternion[1],nd.quaternion[2],nd.quaternion[3]);o.scale.fromArray(nd.scale);o.userData.node=nd;worldNodes.set(nd.id,o);}
 for(const nd of sceneData.nodes){const o=worldNodes.get(nd.id);const par=worldNodes.get(nd.parent);(par||scene).add(o);o.visible=nd.activeInHierarchy!==false&&nd.category!=='ui'&&nd.category!=='trickHelper';
   if(nd.mesh&&nd.visible){const palette={'341':0xd8aa88,'380':0x237c80,'319':0xd8aa88,'464':0xd8aa88,'311':0x293b50,'414':0x293b50,'378':0x212c31,'324':0xe1ca82,'338':0xe1ca82,'396':0xe1ca82,'428':0xe1ca82};const material=nd.category==='player'&&palette[nd.id]?new T.MeshLambertMaterial({color:palette[nd.id]}):(nd.materials.length?nd.materials.map(x=>mats.get(x)||fallback):fallback);const mesh=new T.Mesh(gs.get(nd.mesh),material);mesh.castShadow=nd.category==='player';mesh.receiveShadow=true;o.add(mesh);if(nd.category==='level')visuals.push(mesh);}
   if(nd.category==='level')for(const c of nd.colliders??[]){if(!c.enabled||c.trigger)continue;let cg;if(c.type==='mesh')cg=gs.get(c.mesh);else if(c.type==='box')cg=new T.BoxGeometry(...c.size);if(!cg)continue;const mesh=new T.Mesh(cg,fallback);if(c.center)mesh.position.set(c.center[0],c.center[1],-c.center[2]);mesh.visible=false;o.add(mesh);collisions.push(mesh);
     if(nd.name==='Terrain'&&!nd.visible){o.add(visibleTerrain(cg));document.body.dataset.terrainVisible='true';}
   }
 }
 player=worldNodes.get('340');
 const dudeNode=worldNodes.get('364');
 // OG Tony Eagle full-body rig: skater + board rotate together as one solid unit, with clean switch-stance pivot.
 dudePivot=new T.Group();
 player.remove(dudeNode); dudePivot.add(dudeNode); player.add(dudePivot);
 torso=dudeNode; torsoScale=torso.scale.clone();
 backLeg=worldNodes.get('414'); backLegPos=backLeg.position.clone(); backLegQuat=backLeg.quaternion.clone();
 scene.updateMatrixWorld(true);
 if(!collisions.length)collisions=visuals.slice();
 const base=new T.Mesh(new T.PlaneGeometry(1200,1200),new T.MeshLambertMaterial({color:0x52cd4a}));base.rotation.x=-Math.PI/2;base.position.y=-8;base.receiveShadow=true;scene.add(base);
}

function sampleHumanInput(){
 const upKey=heldKeys.has('ArrowUp')||heldKeys.has('KeyW');
 const downKey=heldKeys.has('ArrowDown')||heldKeys.has('KeyS');
 const leftKey=heldKeys.has('ArrowLeft')||heldKeys.has('KeyA');
 const rightKey=heldKeys.has('ArrowRight')||heldKeys.has('KeyD');
 const jumpKey=heldKeys.has('Space')||heldKeys.has('KeyB');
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
  :'Solo Human Control (WASD/Arrows + Space · Press K for Bot)';
 document.body.dataset.botEnabled=String(botEnabled);
}

function setBotEnabled(v){
 botEnabled=v;
 if(!botEnabled&&run)run.action.fill(0);
 updateControlUi();
}

const roundTicks=2200;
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

function snapCameraToPlayer(){
 pos.set(run.x,run.y+WHEEL_OFFSET,run.z);
 pivotPos.copy(pos);
 player.position.copy(pos);
 surfQ.identity();
 if(run.grounded){n.set(-run.ground.gx,1,-run.ground.gz).normalize();surfQ.setFromUnitVectors(up,n);}
 camYaw=run.yaw;camLift=0;
 camera.position.set(pivotPos.x+Math.sin(camYaw)*5.8,pivotPos.y+3.55,pivotPos.z+Math.cos(camYaw)*5.8);
 focus.set(pivotPos.x,pivotPos.y+1.35,pivotPos.z);
 camera.lookAt(focus);
}

function restart(useCarry=false){
 const model=champions[Number($('generation').value)];
 const classic=isClassicChampion(model);
 const physics=classic?'classic':(model.physics||'footbrake');
 const spawnMode=$('spawn').value;
 let spot=null;
 if(useCarry&&customCarryStart){
  spot={seed:model.seed??97,at:customCarryStart,region:'carry'};
  customCarryStart=null;
 }else if(spawnMode==='random'){
  spot=(randomSpot??=parkSpot());
 }else if(spawnMode==='plaza'){
  spot={seed:model.seed??97,at:PLAZA_START,region:'plaza'};
 }else{
  spot={seed:model.seed??97,at:classic?PLAZA_START:GAME_START,region:classic?'plaza':'usual'};
 }
 run=newRun(map,spot?.seed??model.seed??97,spot?.at??GAME_START,false,physics,model.version??5);
 document.body.dataset.spawn=spot?spot.region:'usual';
 document.body.dataset.spawnSeed=String(run.seed);
 hold=0;frames=0;shownEvents=0;
 snapCameraToPlayer();
 document.title='Tony Eagle AI';
 $('bot-gen').textContent='This is generation '+model.generation+'.';
 document.body.dataset.generation=model.run+':'+model.generation;
 $('move-list').replaceChildren();
 updateControlUi();
 update();
}

function update(){
 const model=champions[Number($('generation').value)];
 $('score').textContent=Math.round(run.score).toLocaleString();
 const stepInfo=(run.counts.stepUps||0)>0?' ('+run.counts.stepUps+' up)':'';
 $('counts').textContent=(run.counts.ramps||0)+' ramp launches · '+run.counts.ledges+' ledges'+stepInfo+' · '+run.counts.carves+' hill carves · '+run.counts.bails+' bails';
 $('bot-gen').textContent='This is generation '+model.generation+'.';
 $('clock').textContent=botEnabled?Math.max(0,Math.ceil((roundTicks-run.frame)*DT))+'s':'FREE SKATE';
 while(shownEvents<(run.notableEvents?.length||0)){
  const ev=run.notableEvents[shownEvents++];
  const row=document.createElement('li'), amount=document.createElement('b');row.append(ev.tag);
  amount.textContent=(ev.pts>0?'+':'')+Math.round(ev.pts);row.append(amount);$('move-list').prepend(row);
  if($('move-list').children.length>5)$('move-list').lastChild.remove();
 }
}

function draw(dt){
 const freeSkate=!botEnabled;
 const alpha=(paused||(!freeSkate&&run.frame>=roundTicks))?1:Math.min(1,Math.max(0,hold/DT));
 const p0=run.prev||run;
 const rx=p0.x+(run.x-p0.x)*alpha, ry=p0.y+(run.y-p0.y)*alpha, rz=p0.z+(run.z-p0.z)*alpha;
 const ryaw=p0.yaw+wrapAngle(run.yaw-p0.yaw)*alpha;
 const rpitch=p0.pitch+wrapAngle(run.pitch-p0.pitch)*alpha;
 const rroll=p0.roll+wrapAngle(run.roll-p0.roll)*alpha;
 const rStance=(p0.stanceYaw??0)+wrapAngle((run.stanceYaw??0)-(p0.stanceYaw??0))*alpha;
 const rcharge=(p0.charge??0)+((run.charge??0)-(p0.charge??0))*alpha;
 const rBraking=(p0.braking??0)+((run.braking??0)-(p0.braking??0))*alpha;
 const rPivot=(p0.pivoting??0)+((run.pivoting??0)-(p0.pivoting??0))*alpha;
 const rSteer=(p0.steer??0)+((run.steer??0)-(p0.steer??0))*alpha;
 const rSpeed=(p0.v??run.v??0)+((run.v??0)-(p0.v??run.v??0))*alpha;

 pos.set(rx,ry+WHEEL_OFFSET,rz);
 player.position.copy(pos);
 if(run.grounded){n.set(-(p0.gx+(run.ground.gx-p0.gx)*alpha),1,-(p0.gz+(run.ground.gz-p0.gz)*alpha)).normalize();tempQ.setFromUnitVectors(up,n);}
 else tempQ.identity();
 surfQ.slerp(tempQ,1-Math.exp(-dt*14));

 // Pure OG Tony Eagle rigid full-body rotation in air + grounded carve body-lean.
 const kickturnLift=run.grounded?rPivot*.14:0;
 const carveLean=run.grounded?-rSteer*Math.min(1,rSpeed/9)*.24:0;
 euler.set(rpitch+kickturnLift,ryaw+rStance,rroll);
 dudePivot.rotation.set(0,0,carveLean);
 q.setFromEuler(euler);q.premultiply(surfQ);
 player.quaternion.copy(q);

 torso.scale.copy(torsoScale);
 if(run.grounded)torso.scale.y*=1-Math.min(5,rcharge)*.035-rBraking*.04;
 if(backLeg){
  backLeg.position.set(backLegPos.x+rBraking*.12,backLegPos.y-rBraking*.22,backLegPos.z+rBraking*.28);
  backLeg.quaternion.copy(backLegQuat);
  if(rBraking>.01)backLeg.rotateX(.38*rBraking);
 }

 if(pos.distanceToSquared(pivotPos)>25){pivotPos.copy(pos);camYaw=ryaw;camLift=0;}
 else pivotPos.lerp(pos,1-Math.exp(-dt*36));
 if(run.grounded)camYaw+=wrapAngle(ryaw-camYaw)*(1-Math.exp(-dt*2.0));
 want.set(pivotPos.x+Math.sin(camYaw)*5.8,pivotPos.y+3.55,pivotPos.z+Math.cos(camYaw)*5.8);
 const groundUnderCam=map.floor(want.x,want.z,pivotPos.y+4.0).y;
 const targetLift=groundUnderCam>-900?Math.max(0,groundUnderCam+1.15-want.y):0;
 camLift+=(targetLift-camLift)*(1-Math.exp(-dt*6));
 want.y+=camLift;
 camera.position.copy(want);
 focus.set(pivotPos.x,pivotPos.y+1.35,pivotPos.z);
 camera.lookAt(focus);
 const f=map.floor(rx,rz,ry+.6);shadow.visible=f.y>-998;
 shadow.position.set(rx,f.y+.025,rz);
 sun.position.set(rx-35,ry+54,rz+25);sun.target.position.copy(pos);sun.target.updateMatrixWorld();
 renderer.render(scene,camera);
}

function frame(t){
 requestAnimationFrame(frame); const dt=Math.min(.08,(t-old)/1000||0);old=t;
 const canStep=!paused&&(botEnabled?run.frame<roundTicks:true);
 if(canStep){
  hold+=dt;
  const model=champions[Number($('generation').value)];
  const human=sampleHumanInput();
  while(hold>=DT&&(botEnabled?run.frame<roundTicks:true)){
   policyStep(run,map,model.weights,human,botEnabled);
   hold-=DT;
  }
  if((frames++%5)===0||run.frame===roundTicks)update();
 }
 draw(dt);
}

function setPaused(v){paused=v;$('pause').textContent=v?'Resume':'Pause';if(v)heldKeys.clear();}
const controlCodes=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','KeyB','ShiftLeft','ShiftRight','KeyE']);
window.addEventListener('keydown',e=>{
 if(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable]'))return;
 if(e.code==='Escape'){e.preventDefault();setPaused(!paused);return;}
 if(e.code==='KeyK'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();setBotEnabled(!botEnabled);if(paused)setPaused(false);return;}
 if(controlCodes.has(e.code)){if(e.code.startsWith('Arrow')||e.code==='Space')e.preventDefault();heldKeys.add(e.code);updateControlUi();}
});
window.addEventListener('keyup',e=>{if(heldKeys.delete(e.code))updateControlUi();});
window.addEventListener('message',e=>{if(e.source===window.parent&&e.origin===location.origin&&e.data?.type==='tony-eagle:pause')setPaused(true);});
window.addEventListener('blur',()=>{heldKeys.clear();setPaused(true);});
document.addEventListener('visibilitychange',()=>{if(document.hidden){heldKeys.clear();setPaused(true);}});
$('bot-toggle').onclick=()=>{setBotEnabled(!botEnabled);$('game').focus();};
$('generation').onchange=()=>{restart(false);setPaused(false);$('game').focus();};
$('restart').onclick=$('spawn').onchange=()=>{randomSpot=null;restart(false);setPaused(false);$('game').focus();};
$('pause').onclick=()=>setPaused(!paused);

try{
 [champions]=await Promise.all([read('./champions.json?v=og-7',true),load()]);
 champions=orderChampions(champions.filter(c=>Array.isArray(c.weights)&&[WEIGHTS,1094,1126,1638].includes(c.weights.length)&&c.weights.every(x=>Number.isFinite(x))));
 if(!champions.length)throw Error('No trained skaters were saved.');
 const defaultIdx=defaultChampionIndex(champions);
 const hasModern=champions.some(c=>!isClassicChampion(c));
 let modernGroup=null, classicGroup=null;
 if(hasModern){
  modernGroup=document.createElement('optgroup');modernGroup.label='Latest & OG-Style Lineages';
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
 $('load').hidden=true;restart(true);
 if(window.parent!==window)window.parent.postMessage({type:'tony-eagle:ready'},location.origin);
 $('game').addEventListener('pointerdown',()=>{$('game').focus();if(window.parent!==window)window.parent.postMessage({type:'tony-eagle:focus'},location.origin);});
 requestAnimationFrame(frame);
}catch(e){$('load').textContent=e.message;console.error(e);}
