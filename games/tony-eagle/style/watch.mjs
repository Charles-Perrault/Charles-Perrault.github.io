import * as T from './vendor/three.module.js';
import {compileMap} from './map.mjs';
import {newRun,policyStep,DT,WEIGHTS,NORMAL_START} from './style-sim.mjs?v=ledge-lines-1';
const $=id=>document.getElementById(id);
const read=async url=>{const res=await fetch(url);if(!res.ok)throw Error('Could not load '+url);return res.json();};
let player,torso,torsoScale,worldNodes=new Map(),collisions=[],visuals=[],regions=[],run,map,champions,paused=false,hold=0,old=0,camYaw=0,lastEvent,frames=0;
const pos=new T.Vector3(),q=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ'),n=new T.Vector3(),focus=new T.Vector3();
const renderer=new T.WebGLRenderer({canvas:$('game'),antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0xc3dbcf);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene();scene.background=new T.Color(0xc3dbcf);scene.fog=new T.Fog(0xc3dbcf,95,260);
const camera=new T.PerspectiveCamera(60,innerWidth/innerHeight,.1,500);
scene.add(new T.HemisphereLight(0xffffff,0x788e6b,2.2));
const sun=new T.DirectionalLight(0xfff5dc,2);sun.position.set(-35,70,25);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-65;sun.shadow.camera.right=65;sun.shadow.camera.top=65;sun.shadow.camera.bottom=-65;sun.shadow.camera.far=160;sun.shadow.normalBias=.035;scene.add(sun);scene.add(sun.target);
const ray=new T.Raycaster(), down=new T.Vector3(0,-1,0), normalMatrix=new T.Matrix3(),tmp=new T.Vector3(),tempQ=new T.Quaternion(),up=new T.Vector3(0,1,0);
const shadow=new T.Mesh(new T.CircleGeometry(.65,24),new T.MeshBasicMaterial({color:0x25342d,transparent:true,opacity:.18,depthWrite:false}));shadow.rotation.x=-Math.PI/2;scene.add(shadow);
function resize(){renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}addEventListener('resize',resize);resize();
function geometry(m){
 if(m.primitive==='cube')return new T.BoxGeometry(1,1,1);
 if(m.primitive==='cylinder')return new T.CylinderGeometry(.5,.5,2,12);
 if(m.primitive==='capsule')return new T.CapsuleGeometry(.5,1,4,8);
 const g=new T.BufferGeometry(),p=m.positions.slice(),n=m.normals?.slice(),idx=m.indices.slice();
 for(let i=2;i<p.length;i+=3)p[i]*=-1; if(n)for(let i=2;i<n.length;i+=3)n[i]*=-1;
 for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));if(n?.length)g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
 if(m.uv?.length)g.setAttribute('uv',new T.Float32BufferAttribute(m.uv,2));if(m.colors?.length)g.setAttribute('color',new T.Float32BufferAttribute(m.colors,4));g.setIndex(idx);if(!n?.length)g.computeVertexNormals();
 for(const a of m.groups??[])g.addGroup(a.start,a.count,a.materialIndex);g.computeBoundingBox();g.computeBoundingSphere();return g;
}
async function load(){
 const sceneData=await read('./assets/scene.json');
 map=compileMap(sceneData);
 const gs=new Map(Object.entries(sceneData.meshes).map(([id,g])=>[id,geometry(g)]));const mats=new Map(),textures=new Map(),loader=new T.TextureLoader();
 await Promise.all(Object.entries(sceneData.textures).map(async([id,t])=>{const tx=await loader.loadAsync('./assets/'+t.url);tx.colorSpace=T.SRGBColorSpace;tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());textures.set(id,tx);}));
 for(const[id,m]of Object.entries(sceneData.materials)){
   let tx=m.texture?textures.get(m.texture)?.clone():null;if(tx){tx.repeat.fromArray(m.textureScale||[1,1]);tx.offset.fromArray(m.textureOffset||[0,0]);tx.needsUpdate=true;}
   mats.set(id,new T.MeshLambertMaterial({color:new T.Color(...m.color.slice(0,3)),map:tx,vertexColors:!!m.vertexColors,side:T.DoubleSide}));
 }
 const fallback=new T.MeshLambertMaterial({color:0xeeeeea,side:T.DoubleSide});
 const terrainMaterial=new T.MeshLambertMaterial({color:0x9caa7d,vertexColors:true,side:T.DoubleSide});
 function visibleTerrain(g) {
  const painted=g.clone(), vertices=painted.getAttribute('position'), rgb=[];
  for(let i=0;i<vertices.count;i++){
   const x=vertices.getX(i), y=vertices.getY(i), z=vertices.getZ(i);
   const v=.88+.10*Math.sin(y*.82)+.035*Math.sin(x*.12+z*.11);
   rgb.push(v,v,v);
  }
  painted.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const surface=new T.Mesh(painted,terrainMaterial);
  surface.receiveShadow=true;return surface;
 }
 for(const n of sceneData.nodes){const o=new T.Group();o.name=n.name;o.position.set(n.position[0],n.position[1],-n.position[2]);o.quaternion.set(-n.quaternion[0],-n.quaternion[1],n.quaternion[2],n.quaternion[3]);o.scale.fromArray(n.scale);o.userData.node=n;worldNodes.set(n.id,o);}
 for(const n of sceneData.nodes){const o=worldNodes.get(n.id);const par=worldNodes.get(n.parent);(par||scene).add(o);o.visible=n.activeInHierarchy!==false&&n.category!=='ui'&&n.category!=='trickHelper';
   if(n.mesh&&n.visible){const palette={'341':0xd8aa88,'380':0x237c80,'319':0xd8aa88,'464':0xd8aa88,'311':0x293b50,'414':0x293b50,'378':0x212c31,'324':0xe1ca82,'338':0xe1ca82,'396':0xe1ca82,'428':0xe1ca82};const material=n.category==='player'&&palette[n.id]?new T.MeshLambertMaterial({color:palette[n.id]}):(n.materials.length?n.materials.map(x=>mats.get(x)||fallback):fallback);const mesh=new T.Mesh(gs.get(n.mesh),material);mesh.castShadow=n.category==='player';mesh.receiveShadow=true;o.add(mesh);if(n.category==='level')visuals.push(mesh);}
   if(n.category==='level')for(const c of n.colliders??[]){if(!c.enabled||c.trigger)continue;let cg;if(c.type==='mesh')cg=gs.get(c.mesh);else if(c.type==='box')cg=new T.BoxGeometry(...c.size);if(!cg)continue;const mesh=new T.Mesh(cg,fallback);if(c.center)mesh.position.set(c.center[0],c.center[1],-c.center[2]);mesh.visible=false;o.add(mesh);collisions.push(mesh);
     if(n.name==='Terrain'&&!n.visible){o.add(visibleTerrain(cg));document.body.dataset.terrainVisible='true';}
   }
 }
 player=worldNodes.get('340');torso=worldNodes.get('364');torsoScale=torso.scale.clone();scene.updateMatrixWorld(true);
 const sphere=null;if(sphere){const inverse=sphere.matrixWorld.clone().invert();for(const n of sceneData.nodes.filter(n=>n.category==='trickHelper'&&(n.colliders??[]).length)){const o=worldNodes.get(n.id);const p=o.getWorldPosition(new T.Vector3()).applyMatrix4(inverse);if(p.length()>.01)regions.push({name:n.name,direction:p.normalize()});}}
 if(!collisions.length)collisions=visuals.slice();
 const base=new T.Mesh(new T.PlaneGeometry(1200,1200),new T.MeshLambertMaterial({color:0xa8b6a2}));base.rotation.x=-Math.PI/2;base.position.y=-8;base.receiveShadow=true;scene.add(base);
}

const roundTicks=2200;
let randomSpot=null, spawnBank;
function parkSpot(){
 const around=[[1,0],[-1,0],[0,1],[0,-1]];
 spawnBank??=(()=>{
  const bank=[[],[],[]];
  for(let x=5.5;x<=109;x+=2)for(let z=-30.5;z<=74;z+=2){
   const f={...map.floor(x,z,15)},g=Math.hypot(f.gx,f.gz);
   if(f.y<-5||f.y>13||g>.73)continue;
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
  if(p.y>-12&&p.y<=h&&Math.abs(p.y-(h-.85))<.85)return {seed,at,region:['hill','ledge','park'][k]};
 }
 return null;
}
function restart(){
 const model=champions[Number($('generation').value)];
 const spot=$('spawn').value==='random'?(randomSpot??=parkSpot()):null;
 run=newRun(map,spot?.seed??model.seed??97,spot?.at??NORMAL_START);
 document.body.dataset.spawn=spot?spot.region:'usual';
 document.body.dataset.spawnSeed=String(run.seed);
 camYaw=run.yaw;hold=0;frames=0;lastEvent=null;
 pos.set(run.x,run.y+.86,run.z);
 player.position.copy(pos);
 camera.position.set(run.x+Math.sin(camYaw)*6,run.y+4.1,run.z+Math.cos(camYaw)*6);
 document.title='Tony Eagle AI';
 $('bot-gen').textContent='This is generation '+model.generation+'.';
 document.body.dataset.generation=model.run+':'+model.generation;
 $('move-list').replaceChildren();
 update();
}
function update(){
 $('score').textContent=Math.round(run.score).toLocaleString();
 $('counts').textContent=run.counts.ledges+' ledge jumps · '+run.counts.carves+' S-carves · '+run.counts.circuits+' linked · '+run.counts.bails+' bails';
 $('clock').textContent= Math.max(0,Math.ceil((roundTicks-run.frame)*DT))+'s';
 if(run.lastEvent&&lastEvent!==run.lastEvent&&run.lastEvent.tag!=='New spot'){
  lastEvent=run.lastEvent;
  const row=document.createElement('li'), amount=document.createElement('b');row.append(run.lastEvent.tag);
  amount.textContent=(run.lastEvent.pts>0?'+':'')+Math.round(run.lastEvent.pts);row.append(amount);$('move-list').prepend(row);
  if($('move-list').children.length>5)$('move-list').lastChild.remove();
 }
}
function draw(dt){
 pos.set(run.x,run.y+.86,run.z);
 player.position.lerp(pos,1-Math.exp(-dt*46));
 euler.set(run.pitch,run.yaw,run.roll);q.setFromEuler(euler);
 if(run.grounded){n.set(-run.ground.gx,1,-run.ground.gz).normalize();tempQ.setFromUnitVectors(up,n).multiply(q);q.copy(tempQ);}
 player.quaternion.slerp(q,1-Math.exp(-dt*35));
 torso.scale.copy(torsoScale);if(run.grounded)torso.scale.y*=1-Math.min(5,run.charge||0)*.035;
 if(run.grounded)camYaw+=Math.atan2(Math.sin(run.yaw-camYaw),Math.cos(run.yaw-camYaw))*(1-Math.exp(-dt*2.6));
 const want=new T.Vector3(Math.sin(camYaw)*7,4.4,Math.cos(camYaw)*7).add(pos);
 focus.copy(pos).y+=.65;
 // Pull in the chase camera before it enters a ramp or a wall.
 ray.set(focus,want.clone().sub(focus).normalize());ray.far=want.distanceTo(focus);
 const hits=ray.intersectObjects(collisions,false);
 if(hits.length)want.copy(ray.ray.at(Math.max(2,hits[0].distance-.38),tmp));
 camera.position.lerp(want,1-Math.exp(-dt*8));camera.lookAt(focus);
 const f=map.floor(run.x,run.z,run.y+1);shadow.visible=f.y>-998;
 shadow.position.set(run.x,f.y+.025,run.z);
 sun.position.set(run.x-35,run.y+54,run.z+25);sun.target.position.copy(pos);sun.target.updateMatrixWorld();
 renderer.render(scene,camera);
}
function frame(t){
 requestAnimationFrame(frame); const dt=Math.min(.08,(t-old)/1000||0);old=t;
 if(!paused&&run.frame<roundTicks){
  hold+=dt;
  const model=champions[Number($('generation').value)];
  while(hold>=DT&&run.frame<roundTicks){policyStep(run,map,model.weights);hold-=DT;}
  if((frames++%5)===0||run.frame===roundTicks)update();
 }
 draw(dt);
}
function setPaused(v){paused=v;$('pause').textContent=v?'Resume':'Pause';}
window.addEventListener('keydown',e=>{if(e.code==='Escape'){e.preventDefault();setPaused(!paused);}});
window.addEventListener('message',e=>{if(e.source===window.parent&&e.origin===location.origin&&e.data?.type==='tony-eagle:pause')setPaused(true);});
window.addEventListener('blur',()=>setPaused(true));document.addEventListener('visibilitychange',()=>{if(document.hidden)setPaused(true);});
$('generation').onchange=()=>{restart();setPaused(false);};$('restart').onclick=$('spawn').onchange=()=>{randomSpot=null;restart();setPaused(false);};$('pause').onclick=()=>setPaused(!paused);
try{
 [champions]=await Promise.all([read('./champions.json?v=ledge-lines-1'),load()]);
 champions=champions.filter(c=>Array.isArray(c.weights)&&[WEIGHTS,1638].includes(c.weights.length)&&c.weights.every(x=>Number.isFinite(x)));
 if(!champions.length)throw Error('No trained skaters were saved.');
 for(let i=0;i<champions.length;i++){
  const c=champions[i],o=document.createElement('option');o.value=i;
  o.textContent=(i===0?'Featured · ':'')+(c.name?c.name+' · ':'')+'Gen '+c.generation+' / Run '+c.run;$('generation').append(o);
 }
 $('generation').disabled=$('spawn').disabled=$('restart').disabled=$('pause').disabled=false;
 $('load').hidden=true;restart();
 if(window.parent!==window)window.parent.postMessage({type:'tony-eagle:ready'},location.origin);
 $('game').addEventListener('pointerdown',()=>{if(window.parent!==window)window.parent.postMessage({type:'tony-eagle:focus'},location.origin);});
 requestAnimationFrame(frame);
}catch(e){$('load').textContent=e.message;console.error(e);}
