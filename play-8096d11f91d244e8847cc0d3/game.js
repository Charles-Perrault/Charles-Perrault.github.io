import * as THREE from './three.module.js';
const $=id=>document.getElementById(id),clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),V=(x,y,z)=>new THREE.Vector3(x,y,z);
let renderer;try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'})}catch(e){$('call').textContent='3D unavailable';$('sub').textContent='Open in a browser with WebGL support.';throw e}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(0x9bd3fc);$('screen').appendChild(renderer.domElement);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(46,1,.1,100),look=V(0,.7,-4),camPos=V(7.2,5.6,-13.4);scene.fog=new THREE.Fog(0x9bd3fc,48,100);
scene.add(new THREE.HemisphereLight(0xf0f8ff,0x9385ad,1.65));const sun=new THREE.DirectionalLight(0xffefda,1.96);sun.position.set(-12,24,-8);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-24;sun.shadow.camera.right=24;sun.shadow.camera.top=24;sun.shadow.camera.bottom=-24;scene.add(sun);
const mat=(c,r=.8)=>new THREE.MeshStandardMaterial({color:c,roughness:r});const grass=mat(0x217e60),grass2=mat(0x299168),dirt=mat(0xcc7750),white=mat(0xf6f4e8),blue=mat(0x1346ce),dark=mat(0x10243c),red=mat(0xcc263f),wood=mat(0xcf9a62),water=mat(0x7bbaff);
function mesh(g,m,x=0,y=0,z=0,parent=scene){let o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
function box(x,y,z,w,h,d,m,parent=scene){return mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,parent)}
function sphere(x,y,z,sx,sy,sz,m,parent=scene){let o=mesh(new THREE.SphereGeometry(1,22,14),m,x,y,z,parent);o.scale.set(sx,sy,sz);return o}
function line(a,b,r,m,parent=scene){let d=b.clone().sub(a),o=mesh(new THREE.CylinderGeometry(r,r,d.length(),10),m,0,0,0,parent);o.position.copy(a.clone().add(b).multiplyScalar(.5));o.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return o}
box(0,-.15,0,70,.3,70,grass);for(let i=-6;i<=6;i++){box(0,.007,i*4,68,.014,2,grass2)}
const base=[V(0,.03,-8),V(-8,.03,0),V(0,.03,8),V(8,.03,0)];
let infield=box(0,.025,0,11.4,.05,11.4,dirt);infield.rotation.y=Math.PI/4;const mound=mesh(new THREE.CylinderGeometry(1.85,2,.15,48),dirt,0,.07,0);
for(let i=0;i<4;i++){let a=base[i],b=base[(i+1)%4];line(a.clone().setY(.085),b.clone().setY(.085),.055,white);let pad=box(a.x,.1,a.z,.82,.16,.82,white);pad.rotation.y=Math.PI/4}
const pathmat=mat(0xffe173);for(let i=0;i<2;i++){let a=base[i],b=base[i+1];for(let j=1;j<9;j++){let p=a.clone().lerp(b,j/9);let d=box(p.x,.11,p.z,.17,.035,.17,pathmat);d.rotation.y=Math.PI/4}}
// Dusk over the ballpark. Paint the crowd and architecture once.
function paint(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 draw(c.getContext('2d'));const map=new THREE.CanvasTexture(c);
 map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;return map
}
let seed=23
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
function grain(g,w,h,n){
 for(let i=0;i<n;i++){g.fillStyle=rand()<.5?'#20143a22':'#fff5ca2b';g.fillRect(rand()*w,rand()*h,1+rand()*2,2)}
}
scene.fog=new THREE.FogExp2(0x9b83b9,.013)
scene.background=paint(4,1024,g=>{
 let sky=g.createLinearGradient(0,0,0,1024)
 for(let [at,c] of [[0,'#101846'],[.23,'#4449a5'],[.47,'#e77a90'],[.65,'#ffcc88'],[1,'#f59a75']])sky.addColorStop(at,c)
 g.fillStyle=sky;g.fillRect(0,0,4,1024)
})
const rim=new THREE.DirectionalLight(0xffbc74,2.4);rim.position.set(6,4,8);scene.add(rim)
sun.shadow.bias=-.0004;sun.shadow.normalBias=.018
function surface(m,c,size){
 m.map=paint(512,512,g=>{g.fillStyle=c;g.fillRect(0,0,512,512);grain(g,512,512,85000)})
 m.map.wrapS=m.map.wrapT=THREE.RepeatWrapping;m.map.repeat.set(size,size)
}
surface(grass,'#ffffff',14);surface(grass2,'#ffffff',12);surface(dirt,'#fff5e9',3)
const inner=box(0,.057,0,8.5,.012,8.5,grass)
inner.rotation.y=Math.PI/4
for(let a of base)mesh(new THREE.CylinderGeometry(1.45,1.45,.06,48),dirt,a.x,.037,a.z)
for(let s of [-1,1])line(V(0,.08,8),V(s*22,.08,-14),.04,white)
function bowl(r,y,h,map,repeat){
 map.wrapS=THREE.RepeatWrapping;map.repeat.set(-repeat,1)
 let wall=mesh(new THREE.CylinderGeometry(r,r,h,128,1,true),new THREE.MeshBasicMaterial({map,side:THREE.BackSide}),0,y,0)
 wall.castShadow=false
}
const crowd=paint(2048,512,g=>{
 g.fillStyle='#101939';g.fillRect(0,0,2048,512)
 for(let row=0;row<16;row++){
  let y=row*32;g.fillStyle='#26315a';g.fillRect(0,y,2048,5)
  for(let x=0;x<2048;x+=20){
   if(x%512<40||rand()<.08)continue
   let j=y+rand()*8
   g.fillStyle=['#ff9477','#516fe0','#efe7dc','#324186','#273367','#f9bf67','#172555'][Math.floor(rand()*7)]
   g.beginPath();g.arc(x,j+26,10,Math.PI,Math.PI*2);g.fill()
   g.fillStyle=rand()<.6?'#d59b84':'#764657';g.fillRect(x-5,j+6,10,11)
   g.fillStyle=rand()<.55?'#151335':'#5976fb';g.fillRect(x-6,j+3,13,6)
  }
 }
})
bowl(28,3.65,3.4,crowd,8);bowl(31,7.7,3.6,crowd.clone(),9)
function ribbon(r,y,h,words,bg,fg){
 bowl(r,y,h,paint(2048,96,g=>{
  g.fillStyle=bg;g.fillRect(0,0,2048,96);g.fillStyle=fg
  g.fillRect(0,0,2048,4);g.fillRect(0,92,2048,4)
  g.font='italic 900 58px Arial';g.textAlign='center'
  for(let i=0;i<4;i++)g.fillText(words[i%words.length],256+i*512,69,475)
 }),6)
}
ribbon(26,1,2,['★  LOS ANGELES','ASTRA  FIELD','★  LOS ANGELES','PLAY  BALL'],'#092457','#dfefff')
ribbon(27.8,5.65,1.14,['◆   REVERSE','BASEBALL   ◆'],'#144be4','#83fff4')
ribbon(30.9,9.55,.4,['★   ★   ★'],'#331f56','#ffa05e')
const halo=paint(128,128,g=>{
 let f=g.createRadialGradient(64,64,0,64,64,64)
 f.addColorStop(0,'white');f.addColorStop(.24,'#c4eaff80');f.addColorStop(1,'#84aaff00')
 g.fillStyle=f;g.fillRect(0,0,128,128)
})
function glow(parent,x,y,z,w,h,color){
 let sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:halo,color,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}))
 sprite.position.set(x,y,z);sprite.scale.set(w,h,1);parent.add(sprite)
}
const bulbs=paint(512,128,g=>{
 g.fillStyle='#243565';g.fillRect(0,0,512,128)
 g.fillStyle='white';for(let i=0;i<16;i++)for(let j=0;j<4;j++){g.beginPath();g.arc(16+i*32,16+j*32,13,0,Math.PI*2);g.fill()}
})
for(let i=0;i<12;i++){
 let a=i*Math.PI/6+.135,pole=new THREE.Group();scene.add(pole)
 pole.position.set(27*Math.sin(a),0,27*Math.cos(a));pole.lookAt(0,0,0)
 box(0,8,0,.26,7,.26,dark,pole)
 mesh(new THREE.PlaneGeometry(7,1.75),new THREE.MeshBasicMaterial({map:bulbs}),0,10.5,.18,pole).castShadow=false
 glow(pole,0,10.5,.35,14,6,0xdceaff)
}
const plush=new THREE.Group();scene.add(plush);plush.position.copy(base[0]);
// Wrap both the print and the embroidery around the curved fabric.
const fabric=paint(1024,1024,g=>{
 g.fillStyle='#fffaf1';g.fillRect(0,0,1024,1024)
 g.lineCap='round'
 for(let s of [-1,1]){
  g.strokeStyle='#c32543';g.lineWidth=6
  for(let j=0;j<35;j++){
   let y=j*29,x=512+s*(132+28*Math.cos(y*.011))
   g.beginPath();g.moveTo(x-17,y-5);g.lineTo(x,y+6);g.lineTo(x+17,y-5);g.stroke()
  }
  g.strokeStyle='#14112a';g.lineWidth=15
  let x=512+s*60
  g.beginPath();g.moveTo(x-32,139);g.quadraticCurveTo(x,182,x+32,139);g.stroke()
 }
 g.lineWidth=6;g.beginPath();g.moveTo(495,190);g.quadraticCurveTo(510,216,531,193);g.stroke()
 g.translate(512,565);g.rotate(-Math.PI/2);g.fillStyle='#1345b0'
 g.font='900 94px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText('LOS ANGELES',0,0,585)
 g.resetTransform();grain(g,1024,1024,200000)
})
const cloth=mat(0xffffff,1);cloth.map=fabric;cloth.bumpMap=fabric;cloth.bumpScale=.002
const bodyGeo=new THREE.CylinderGeometry(1,1,1,72,64,true)
const pos=bodyGeo.attributes.position,uv=bodyGeo.attributes.uv
for(let i=0;i<pos.count;i++){
 let v=uv.getY(i),a=2*Math.PI*uv.getX(i),r=(.369+.079*Math.cos(v*7.15-.9))*Math.sqrt(clamp(Math.min(v,1-v)*10,0,1)**.75)
 pos.setXYZ(i,.091*Math.sin(v*7)+r*Math.sin(a),.15+1.89*v,r*Math.cos(a))
}
bodyGeo.computeVertexNormals();mesh(bodyGeo,cloth,0,0,0,plush)
const hat=new THREE.Group();hat.position.set(.02,1.94,0);hat.rotation.z=-.09;plush.add(hat)
sphere(0,.045,0,.482,.335,.465,blue,hat)
sphere(0,.39,0,.054,.036,.054,blue,hat)
sphere(0,-.022,-.403,.445,.054,.35,blue,hat).rotation.x=-.08
let la=mesh(new THREE.PlaneGeometry(.35,.244),new THREE.MeshBasicMaterial({map:paint(256,180,g=>{
 g.fillStyle='white';g.font='bold 150px Georgia';g.fillText('L',37,121);g.fillText('A',99,161)
}),transparent:true}),0,.151,-.453,hat)
la.rotation.y=Math.PI;la.rotation.x=.29;la.castShadow=false
const arms=[]
for(let s of [-1,1]){
 let a=new THREE.Group();a.position.set(s*.22,1.27,0);plush.add(a)
 let path=new THREE.CatmullRomCurve3([V(0,0,0),V(s*.24,-.13,0),V(s*.36,s>0?-.15:-.32,-.105)])
 mesh(new THREE.TubeGeometry(path,18,.097,12),blue,0,0,0,a)
 sphere(s*.36,s>0?-.15:-.32,-.105,.13,.14,.125,blue,a);arms.push(a)
}
const shadow=mesh(new THREE.PlaneGeometry(2.6,1.55),new THREE.MeshBasicMaterial({map:halo,color:0x130b29,transparent:true,opacity:.8,depthWrite:false}),0,.19,0)
shadow.rotation.x=-Math.PI/2;shadow.castShadow=false
let feet=[];for(let side of [-1,1])feet.push(sphere(side*.17,.095,-.08,.18,.12,.24,blue,plush));
let ball=new THREE.Group();scene.add(ball);sphere(0,0,0,.28,.28,.28,white,ball);for(let side of [-1,1]){let points=[];for(let j=0;j<=35;j++){let th=j/35*Math.PI*2;points.push(V(.13*side,.25*Math.cos(th),.25*Math.sin(th)))}for(let j=0;j<35;j+=2)line(points[j],points[j+1],.012,red,ball)}
const pitcher=new THREE.Group();pitcher.position.set(0,.12,0);scene.add(pitcher);sphere(0,.94,0,.23,.26,.23,mat(0xe5b28b),pitcher);sphere(0,.52,0,.29,.34,.21,blue,pitcher);sphere(0,1.12,0,.25,.09,.24,blue,pitcher);box(0,1.10,-.19,.35,.035,.22,blue,pitcher);for(let s of [-1,1]){line(V(s*.13,.34,0),V(s*.18,.04,0),.075,white,pitcher);line(V(s*.22,.68,0),V(s*.39,.49,-.05),.065,blue,pitcher)}
let bat=new THREE.Group();scene.add(bat);let bgeo=new THREE.LatheGeometry([[0,-.82],[.075,-.82],[.075,-.68],[.045,-.65],[.062,-.30],[.11,.18],[.16,.56],[.15,.78],[.07,.85],[0,.85]].map(p=>new THREE.Vector2(...p)),24);mesh(bgeo,wood,0,0,0,bat);mesh(new THREE.CylinderGeometry(.072,.072,.29,18),dark,0,-.56,0,bat);
for(let y of [.38,.45,.52])mesh(new THREE.CylinderGeometry(.166,.166,.038,24),red,0,y,0,bat);const zone=new THREE.Group();scene.add(zone);const targetMat=new THREE.MeshBasicMaterial({color:0x82eaa0,transparent:true,opacity:.72});targetMat.depthTest=false;let ring=mesh(new THREE.TorusGeometry(.43,.045,8,32),targetMat,0,1.15,-8,zone);ring.renderOrder=4;ring.castShadow=false;let groundMark=mesh(new THREE.RingGeometry(.3,.38,32),new THREE.MeshBasicMaterial({color:0xffe173,side:THREE.DoubleSide}),0,.13,-8);groundMark.rotation.x=-Math.PI/2;
const defenders=[];
const defenseMat=mat(0xb92343),defensePants=mat(0xf4e9d5),defenseCap=mat(0x5c1539);
function fieldPlayer(name,x,z){let g=new THREE.Group();scene.add(g);g.position.set(x,.08,z);let head=sphere(0,1.31,0,.27,.29,.27,mat(0xd6a681),g);sphere(0,1.53,0,.29,.105,.29,defenseCap,g);box(0,1.49,-.23,.42,.045,.27,defenseCap,g);sphere(0,.83,0,.34,.38,.25,defenseMat,g);let legs=[];for(let k of [-1,1]){let leg=new THREE.Group();leg.position.set(k*.16,.56,0);g.add(leg);line(V(0,0,0),V(k*.03,-.38,0),.105,defensePants,leg);sphere(k*.03,-.43,-.06,.14,.09,.18,dark,leg);legs.push(leg);line(V(k*.28,1.02,0),V(k*.45,.70,-.12),.09,defenseMat,g);sphere(k*.45,.70,-.12,.115,.13,.1,mat(0xd6a681),g)}sphere(-.48,.66,-.18,.2,.15,.12,wood,g);
const lbl=paint(256,64,ctx=>{ctx.fillStyle='#11182fe8';ctx.fillRect(0,6,256,52);ctx.fillStyle='#fff';ctx.font='900 32px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(name,128,32)});let tag=new THREE.Sprite(new THREE.SpriteMaterial({map:lbl,depthTest:false,transparent:true}));tag.position.set(0,1.92,0);tag.scale.set(1.9,.48,1);g.add(tag);return {g,home:V(x,.08,z),legs,name}}
for(let [name,x,z] of [['LF',-9,-13],['CF',0,-17],['RF',9,-13],['3B',-7.2,.4],['1B',7.2,.4],['CATCHER',.9,8.65],['SHORTSTOP',-4,-4]])defenders.push(fieldPlayer(name,x,z));
let fielder=defenders[0],fieldTarget=V(0,0,0);const catcher=defenders[5],throwBall=sphere(0,0,0,.15,.15,.15,white);throwBall.visible=false;
function resetDefense(){for(let f of defenders){f.g.position.copy(f.home);f.g.rotation.set(0,0,0);for(let leg of f.legs)leg.rotation.x=0}fielder=defenders[0];throwBall.visible=false}
function chaseDefense(){let ht=2.35;fieldTarget.copy(hitStart).addScaledVector(hitVelocity,ht);fieldTarget.y=.08;fielder=defenders.slice(0,3).reduce((a,b)=>a.home.distanceTo(fieldTarget)<b.home.distanceTo(fieldTarget)?a:b)}
function advanceDefense(){let outT=Math.min(1,runTime/(deadline*.57));fielder.g.position.lerpVectors(fielder.home,fieldTarget,outT);fielder.g.lookAt(fieldTarget.x,.08,fieldTarget.z);for(let j=0;j<2;j++)fielder.legs[j].rotation.x=outT<1?.55*Math.sin(runTime*12+j*Math.PI):0;for(let f of defenders)if(f!==fielder&&f!==catcher){let target=f.home.clone().lerp(fieldTarget,.17);f.g.position.lerp(target,.025);f.g.lookAt(fieldTarget.x,.08,fieldTarget.z)}catcher.g.lookAt(fielder.g.position.x,.08,fielder.g.position.z);
if(outT>=1){bat.position.copy(fielder.g.position).add(V(0,.8,0));bat.rotation.set(0,0,-.5)}
if(runTime>deadline*.57){throwBall.visible=true;let f=clamp((runTime-deadline*.57)/(deadline*.43),0,1);throwBall.position.lerpVectors(fielder.g.position,catcher.g.position,f);throwBall.position.y=.8+2*Math.sin(Math.PI*f)}}
const teamNames=['#01 LA PLUSH','#07 BLUEBERRY','#12 BUNNY','#24 BIG LEAGUE'];let batterIndex=0,firstOccupied=true,thirdOccupied=false,stopThird=false,teamThirdActive=false,teamThirdScored=false,teamFirstProgress=0,teamThirdProgress=0;
function teammate(color){let g=plush.clone(true);g.traverse(o=>{if(o.isMesh&&o.material===blue){o.material=blue.clone();o.material.color.setHex(color)}});g.scale.setScalar(.77);scene.add(g);return g}
const runnerFirst=teammate(0x2466c9),runnerThird=teammate(0x1696a8),onDeck=teammate(0x26458e);
onDeck.position.set(2.8,.08,-9.3);onDeck.rotation.y=.2;onDeck.scale.setScalar(.66);
const lineupCaps=[0x1346ce,0x753dc8,0x1085a4,0xca682c];
const activeCapMaterials=[];hat.traverse(o=>{if(o.isMesh&&o.material===blue){o.material=blue.clone();activeCapMaterials.push(o.material)}});
function teamUI(){$('batterName').textContent=teamNames[batterIndex];$('baseFirst').classList.toggle('loaded',firstOccupied);$('baseThird').classList.toggle('loaded',thirdOccupied);$('basesLabel').textContent=firstOccupied&&thirdOccupied?'BASES LOADED':thirdOccupied?'Runner on third':firstOccupied?'Runner on first':'Bases empty'}
function resetTeamPositions(){teamThirdActive=false;teamThirdScored=false;teamFirstProgress=teamThirdProgress=0;runnerFirst.visible=firstOccupied;runnerThird.visible=thirdOccupied;runnerFirst.position.copy(base[3]).add(V(.7,0,0));runnerThird.position.copy(base[1]).add(V(-.7,0,0));runnerFirst.rotation.y=-.8;runnerThird.rotation.y=1.1;stopThird=false;$('holdThird').classList.remove('selected');$('holdThird').textContent='STOP AT THIRD';teamUI()}
function nextBatter(){batterIndex=(batterIndex+1)%teamNames.length;for(let m of activeCapMaterials)m.color.setHex(lineupCaps[batterIndex]);firstOccupied=true;teamUI()}
function scoreRun(){runs++;best=Math.max(best,runs);try{localStorage.setItem('reverseBaseballBest',best)}catch{}$('runs').textContent=runs;$('best').textContent=best}
function animateTeam(dt){if(firstOccupied){teamFirstProgress=Math.min(1,teamFirstProgress+dt*.48);runnerFirst.position.copy(base[3].clone().lerp(base[0],teamFirstProgress));runnerFirst.position.y=.06+.09*Math.abs(Math.sin(runTime*14));runnerFirst.rotation.y=-Math.PI*.25}
if(teamThirdActive&&!teamThirdScored){teamThirdProgress=Math.min(1,teamThirdProgress+dt*.48);runnerThird.position.copy(base[1].clone().lerp(base[2],teamThirdProgress));runnerThird.position.y=.06+.09*Math.abs(Math.sin(runTime*14));runnerThird.rotation.y=-Math.PI*.76;if(teamThirdProgress===1){teamThirdScored=true;thirdOccupied=false;runnerThird.visible=false;scoreRun();teamUI()}}}
function stopOnThird(){if(state!=='run')return;endCut();$('race').classList.remove('close-play');sfx('safe');thirdOccupied=true;state='result';holding=false;endedFromState='';clearDogs();throwBall.visible=false;runnerThird.visible=true;runnerThird.position.copy(base[1]).add(V(-.7,0,0));$('dodge').classList.add('hidden');$('holdThird').classList.add('hidden');$('outcome').classList.add('safe');$('resultTitle').textContent='SAFE AT 3RD!';$('resultReason').textContent=teamThirdScored?'Teammate scored. You are safe at third.':'Runner parked safely at third.';$('resultDetail').textContent='Next teammate bats · load the bases.';$('outcome').classList.remove('hidden');$('main').textContent='NEXT BATTER';teamUI()}

const dogs=[],launchers=[];const bun=mat(0xeab66e),sausage=mat(0xb94f32),mustard=mat(0xffde49);
for(let i=0;i<4;i++){let g=new THREE.Group();g.position.set(i%2?-22:22,2.5,i<2?-12:12);scene.add(g);g.lookAt(0,0,0);box(0,-.35,0,1.1,.6,1.1,blue,g);let tube=mesh(new THREE.CylinderGeometry(.23,.36,1.15,16),blue,0,.28,0,g);tube.rotation.x=Math.PI/2;let lip=mesh(new THREE.TorusGeometry(.25,.075,10,20),white,0,.28,.59,g);launchers.push(g)}
const warning=mesh(new THREE.RingGeometry(.48,.65,32),new THREE.MeshBasicMaterial({color:0xff5d3a,transparent:true,opacity:.9,side:THREE.DoubleSide}),0,.14,0);warning.rotation.x=-Math.PI/2;warning.visible=false;
function makeDog(chili=false){let g=new THREE.Group();scene.add(g);sphere(0,0,0,.40,.17,.20,bun,g);sphere(0,.085,0,.37,.115,.106,sausage,g);for(let j=0;j<8;j++)line(V(-.31+j*.088,.196,((j%2)*2-1)*.035),V(-.31+(j+1)*.088,.196,(((j+1)%2)*2-1)*.035),.02,mustard,g);if(chili){glow(g,0,0,0,2.8,2.8,0xff2700);mesh(new THREE.TorusGeometry(.55,.048,8,32),new THREE.MeshBasicMaterial({color:0xff2413}),0,0,0,g);sphere(0,.16,0,.36,.12,.12,mat(0x8b271f),g);for(let j=0;j<5;j++)sphere(-.26+j*.13,.235,.03*Math.sin(j),.045,.035,.045,mat(0xf5cc42),g)}return g}
let knocked=0,dodge=0,dodgeDir=1,sideOffset=0,nextDog=0,dodgeCooldown=0,warningTime=0,warningChili=false,invuln=0,warningTarget=V(0,0,0);
const dogPool={regular:[],chili:[]};let hotDogLaunches=0;
function acquireDog(chili){let pool=chili?dogPool.chili:dogPool.regular,o=pool.pop()||makeDog(chili);scene.add(o);o.visible=true;return o}
function releaseDog(d){scene.remove(d.mesh);d.mesh.visible=false;(d.chili?dogPool.chili:dogPool.regular).push(d.mesh)}
function clearDogs(){for(let d of dogs)releaseDog(d);dogs.length=0;warning.visible=false;knocked=dodge=sideOffset=dodgeCooldown=warningTime=invuln=0}
function fireDog(targetPoint=warningTarget,chili=warningChili){hotDogLaunches++;let launcher=launchers[Math.floor(Math.random()*launchers.length)],o=acquireDog(chili),from=launcher.position.clone();o.position.copy(from);let target=targetPoint.clone().setY(.65),flight=1.15;dogs.push({mesh:o,start:from,target,age:0,flight,chili});warning.visible=false}
function dodgeNow(){if(state==='run'&&knocked===0&&dodgeCooldown<=0){sfx('dodge');dodgeDir*=-1;dodge=.54;dodgeCooldown=.72;ui('DODGE!','Avoid the hot dogs.','HOLD TO RUN')}}
const toppingMeshes=new THREE.Group();plush.add(toppingMeshes);
let toppingOrder=[],revives=0,reviveEarned=false,endedFromState='',chiliOpen=false;
function drawToppings(){for(let o of [...toppingMeshes.children])toppingMeshes.remove(o);for(let i=0;i<toppingOrder.length;i++){let top=toppingOrder[i],x=-.22+i*.22,y=2.18;if(top==='pickle'){let o=box(x,y,0,.13,.07,.25,mat(0x58a43b),toppingMeshes);o.rotation.y=i*.6;}else if(top==='onion'){let o=mesh(new THREE.TorusGeometry(.095,.034,9,18),mat(0xe8b6ed),x,y,0,toppingMeshes);o.rotation.x=-Math.PI/2;}else{sphere(x,y,.01,.10,.065,.10,red,toppingMeshes)}}}
function updateRevive(){$('reviveBadge').textContent=revives+' revive'+(revives===1?'':'s');$('revive').classList.toggle('hidden',!(state==='result'&&revives>0&&endedFromState));}
function updateToppings(){$('toppingOrder').textContent=toppingOrder.length?toppingOrder.map(x=>x==='tomato'?'TOMATOES':x.toUpperCase()).join(' → '):'No toppings yet';drawToppings();if(toppingOrder.join(',')==='pickle,onion,tomato'&&!reviveEarned){revives=1;reviveEarned=true;$('chiliStatus').textContent='CORRECT ORDER! One free revive earned.';}else $('chiliStatus').textContent=reviveEarned?'Revive earned for this game.':'Pickle → onion → tomatoes = one free revive.';updateRevive()}
function toggleChili(open){if(open&&state!=='ready'&&state!=='result')return;chiliOpen=open;$('chiliPanel').classList.toggle('hidden',!open)}
let state='ready',runs=0,outs=0,best=0,strikes=0,strikeRetry=false;try{best=Number(localStorage.getItem('reverseBaseballBest')||0)}catch{}$('best').textContent=best;
let t=0,dur=1.4,targetX=0,targetY=1.15,playerX=0,swingAt=-10,hitPower=0,batStart=V(0,1.3,0),hitStart=V(0,1.3,-8),hitVelocity=V(0,0,0),runDistance=0,runTime=0,deadline=0,tapTime=-1,stamina=0,holding=false,resultWait=0;
const segment=base[0].distanceTo(base[1]),total=segment*2,clock=new THREE.Clock();let pointerStart=null;
// Short, original synthesized stadium cues; audio never starts before a player tap.
let audioCtx=null,soundEnabled=true,crowdNoise=null;
try{soundEnabled=localStorage.getItem('reverseBaseballSound')!=='off'}catch{}
function unlockSound(){if(!soundEnabled)return;try{if(!audioCtx){let A=window.AudioContext||window.webkitAudioContext;if(!A)return;audioCtx=new A()}if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{})}catch{}}
function chirp(f1,f2,len,volume=.08,type='sine',delay=0){if(!audioCtx||!soundEnabled||audioCtx.state!=='running')return;try{let at=audioCtx.currentTime+delay,o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type=type;o.frequency.setValueAtTime(f1,at);o.frequency.exponentialRampToValueAtTime(Math.max(20,f2),at+len);g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(volume,at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g).connect(audioCtx.destination);o.start(at);o.stop(at+len+.04);o.onended=()=>{o.disconnect();g.disconnect()}}catch{}}
function playCrowd(vol=.11,len=.62){if(!audioCtx||!soundEnabled||audioCtx.state!=='running')return;try{if(!crowdNoise){crowdNoise=audioCtx.createBuffer(1,Math.ceil(audioCtx.sampleRate*.9),audioCtx.sampleRate);let a=crowdNoise.getChannelData(0),smooth=0;for(let i=0;i<a.length;i++){smooth=.93*smooth+.07*(Math.random()*2-1);a[i]=smooth}}let at=audioCtx.currentTime,s=audioCtx.createBufferSource(),filter=audioCtx.createBiquadFilter(),gain=audioCtx.createGain();s.buffer=crowdNoise;filter.type='bandpass';filter.frequency.value=1050;filter.Q.value=.6;gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(vol,at+.045);gain.gain.exponentialRampToValueAtTime(.0001,at+len);s.connect(filter).connect(gain).connect(audioCtx.destination);s.start(at);s.stop(at+len+.03);s.onended=()=>{s.disconnect();filter.disconnect();gain.disconnect()}}catch{}}
function sfx(kind){if(kind==='pitch')chirp(380,110,.19,.035,'triangle');if(kind==='swing')chirp(220,65,.13,.04,'triangle');if(kind==='hit'){chirp(175,38,.2,.14,'triangle');chirp(780,140,.08,.08,'sawtooth');playCrowd(.14,.75)}if(kind==='perfect'){chirp(300,75,.25,.15,'triangle');chirp(1140,240,.12,.07,'square');playCrowd(.25,.82);chirp(660,880,.2,.055,'triangle',.20)}if(kind==='safe'){playCrowd(.23,.85);[523,659,784].forEach((f,i)=>chirp(f,f,.22,.06,'triangle',i*.12))}if(kind==='out'){chirp(280,100,.32,.08,'triangle');playCrowd(.07,.42)}if(kind==='strike')chirp(360,170,.15,.05,'triangle');if(kind==='dog')chirp(240,55,.19,.09,'triangle');if(kind==='dodge')chirp(420,740,.13,.04,'sine');if(kind==='close')chirp(650,480,.16,.07,'triangle')}
$('soundToggle').textContent=soundEnabled?'SOUND ON':'SOUND OFF';$('soundToggle').setAttribute('aria-pressed',String(soundEnabled));$('soundToggle').onclick=()=>{soundEnabled=!soundEnabled;try{localStorage.setItem('reverseBaseballSound',soundEnabled?'on':'off')}catch{}$('soundToggle').textContent=soundEnabled?'SOUND ON':'SOUND OFF';$('soundToggle').setAttribute('aria-pressed',String(soundEnabled));unlockSound()};
let pitchNumber=0,pitchCurve=0,pitchLob=.65,pitchName='STRAIGHT BAT',cutRemaining=0,cutElapsed=0,cutOrigin=V(0,0,0),closeCalled=false,impactTime=0;
const sparkCount=26,sparkPositions=new Float32Array(sparkCount*3),sparkVelocities=Array.from({length:sparkCount},()=>V(0,0,0));const sparkGeom=new THREE.BufferGeometry();sparkGeom.setAttribute('position',new THREE.BufferAttribute(sparkPositions,3));const sparkMat=new THREE.PointsMaterial({color:0xffdf73,size:.12,transparent:true,opacity:1,depthWrite:false});const sparks=new THREE.Points(sparkGeom,sparkMat);sparks.visible=false;sparks.frustumCulled=false;scene.add(sparks);
function burst(origin,power){impactTime=.45;sparks.visible=true;for(let i=0;i<sparkCount;i++){let j=i*3;sparkPositions[j]=origin.x;sparkPositions[j+1]=origin.y;sparkPositions[j+2]=origin.z;let a=i/sparkCount*Math.PI*2,p=.9+Math.random()*power*2;sparkVelocities[i].set(Math.cos(a)*p,Math.random()*2.5,Math.sin(a)*p)}sparkGeom.attributes.position.needsUpdate=true}
function advanceSparks(dt){if(impactTime<=0){sparks.visible=false;return}impactTime=Math.max(0,impactTime-dt);sparkMat.opacity=impactTime/.45;for(let i=0;i<sparkCount;i++){let j=i*3,v=sparkVelocities[i];v.y-=dt*3;sparkPositions[j]+=v.x*dt;sparkPositions[j+1]+=v.y*dt;sparkPositions[j+2]+=v.z*dt}sparkGeom.attributes.position.needsUpdate=true}
function beginCut(){cutRemaining=1.15;cutElapsed=0;cutOrigin.copy(hitStart);$('cinemaText').textContent=hitPower>.86?'PERFECT CONTACT':'BIG HIT';$('cinemaTag').classList.remove('hidden')}
function endCut(){cutRemaining=0;$('cinemaTag').classList.add('hidden')}
function ui(call,sub,button){$('call').textContent=call;$('sub').textContent=sub;$('main').textContent=button}
function ready(){endCut();closeCalled=false;$('race').classList.remove('close-play');strikeRetry=false;$('outcome').classList.remove('strike');$('strikes').textContent=strikes;endedFromState='';updateRevive();$('outcome').classList.add('hidden');clearDogs();$('dodge').classList.add('hidden');runDistance=0;state='ready';t=0;swingAt=-10;playerX=0;plush.position.copy(base[0]);plush.rotation.set(0,0,0);bat.visible=true;bat.position.copy(batStart);bat.rotation.set(0,0,-.6);zone.visible=true;throwBall.visible=false;resetDefense();resetTeamPositions();$('holdThird').classList.add('hidden');$('meter').classList.remove('hidden');$('race').style.display='none';$('help').textContent='Drag or use arrows to line up. Tap SWING as the bat crosses the zone.';ui('START ON SECOND','Pitch a bat. Swing a baseball. Run home.','PITCH BAT')}
function pitch(){unlockSound();sfx('pitch');state='pitch';t=0;pitchNumber++;pitchCurve=0;pitchLob=.65;pitchName='STRAIGHT BAT';
if(pitchNumber>1){let style=(pitchNumber-1)%4;if(style===1){pitchName='FAST BAT';dur=1.05+Math.random()*.18;pitchLob=.33}else if(style===2){pitchName='CURVE BAT';dur=1.42+Math.random()*.3;pitchCurve=(Math.random()<.5?-1:1)*1.45}else if(style===3){pitchName='LOBBED BAT';dur=1.7+Math.random()*.3;pitchLob=1.45}else dur=1.25+Math.random()*.35}else dur=1.4+Math.random()*.2;
targetX=(Math.random()-.5)*2.0;targetY=.95+Math.random()*.45;swingAt=-10;bat.visible=true;ring.position.set(targetX,targetY,-8);groundMark.position.x=targetX;$('needle').style.left='0%';ui(pitchName+' INCOMING','Line up with the ring. Swing when the meter hits green.','SWING BALL')}
function doSwing(){if(state==='pitch'&&t-swingAt>.45){swingAt=t;sfx('swing');ui('SWING!','Timing matters.','SWING BALL')}}
function missPitch(){sfx('strike');strikes++;$('strikes').textContent=strikes;if(strikes>=3){strikeRetry=false;finish(false,'Strike three! Batter struck out.');return}state='result';resultWait=0;strikeRetry=true;endedFromState='';holding=false;zone.visible=false;groundMark.visible=false;clearDogs();$('outcome').classList.remove('safe','hidden');$('outcome').classList.add('strike');$('resultTitle').textContent='STRIKE '+strikes+'!';$('resultReason').textContent=(3-strikes)+' strike'+(strikes===2?'':'s')+' left for this batter.';$('resultDetail').textContent='No out yet. Tap NEXT PITCH.';$('main').textContent='NEXT PITCH';updateRevive()}
function contact(){const timing=Math.abs((swingAt+.12)-dur);const align=Math.abs(playerX-targetX);if(timing>.28||align>.95)return false;hitPower=clamp(1-timing/.34-align*.36,.18,1);strikes=0;$('strikes').textContent=0;hitStart.copy(bat.position);hitVelocity.set(-2.1+playerX*1.4,4+hitPower*6,-7-hitPower*8);chaseDefense();teamThirdActive=thirdOccupied;teamThirdScored=false;teamFirstProgress=teamThirdProgress=0;stopThird=false;$('holdThird').classList.remove('hidden');state='run';runTime=0;runDistance=0;closeCalled=false;$('race').classList.remove('close-play');burst(hitStart,hitPower);sfx(hitPower>.70?'perfect':'hit');if(hitPower>=.70)beginCut();deadline=4.8+hitPower*3.2;nextDog=.7;clearDogs();$('dodge').classList.remove('hidden');stamina=.7;tapTime=0;zone.visible=false;$('meter').classList.add('hidden');$('race').style.display='block';$('help').textContent='Hold RUN to sprint. Tap DODGE to avoid hot dogs.';ui(hitPower>.86?'PERFECT CONTACT!':hitPower>=.70?'BIG HIT!':'FAIR HIT!','Watch for hot dogs from the stands.','HOLD TO RUN');return true}
function finish(safe,reason){endCut();$('race').classList.remove('close-play');sfx(safe?'safe':'out');$('outcome').classList.remove('strike');$('holdThird').classList.add('hidden');const endedFrom=state;endedFromState=safe?'':endedFrom;clearDogs();$('dodge').classList.add('hidden');state='result';resultWait=0;holding=false;throwBall.visible=false;if(safe){scoreRun();ui('SAFE AT HOME!','Run scored.','NEXT PITCH');$('outcome').classList.add('safe');$('resultTitle').textContent='SAFE!';$('resultReason').textContent='Run scored at home plate.';$('resultDetail').textContent='Tap NEXT PITCH below.';$('outcome').classList.remove('hidden')}else{outs++;$('outs').textContent=outs;ui(outs>=3?'THREE OUTS':'YOU’RE OUT',outs>=3?'Final score: '+runs+' runs':'Try again.',outs>=3?'PLAY AGAIN':'NEXT PITCH');$('outcome').classList.remove('safe','hidden');$('resultTitle').textContent=outs>=3?'3 OUTS!':'OUT!';$('resultReason').textContent=reason||(endedFrom==='pitch'?'Missed the pitched bat.':'The fielder beat you home.');$('resultDetail').textContent=outs>=3?'Final score '+runs+' runs · Tap PLAY AGAIN.':'Out '+outs+' of 3 · Tap NEXT PITCH.';updateRevive()}}
function action(){if(chiliOpen)return;if(state==='ready')pitch();else if(state==='pitch')doSwing();else if(state==='run'){if(knocked>0){if(knocked<=.6){knocked=0;plush.rotation.z=0;ui('BACK UP!','Keep running!','HOLD TO RUN')}return}tapTime=runTime;stamina=clamp(stamina+.32,0,1)}else if(state==='result'){if(strikeRetry){ready();return}strikes=0;$('strikes').textContent=0;if(outs>=3){runs=outs=0;thirdOccupied=false;firstOccupied=true;batterIndex=0;for(let m of activeCapMaterials)m.color.setHex(lineupCaps[0]);revives=0;reviveEarned=false;toppingOrder=[];updateToppings();$('runs').textContent='0';$('outs').textContent='0'}else nextBatter();ready()}}
function step(d){if(state==='run'){if(knocked===0&&dodgeCooldown<=0){dodgeDir=d>0?-1:1;dodgeNow()}return}if(state==='ready'||state==='pitch')playerX=clamp(playerX-d,-1.9,1.9)}
$('main').addEventListener('pointerdown',e=>{e.preventDefault();holding=true;action();try{e.target.setPointerCapture(e.pointerId)}catch{}});
$('main').addEventListener('pointerup',()=>holding=false);$('main').addEventListener('pointercancel',()=>holding=false);$('main').addEventListener('click',e=>{if(e.detail===0)action()});
$('chiliButton').onclick=()=>toggleChili(true);$('closeChili').onclick=()=>toggleChili(false);$('clearToppings').onclick=()=>{toppingOrder=[];updateToppings()};document.querySelectorAll('[data-top]').forEach(b=>b.onclick=()=>{if(toppingOrder.length===3)toppingOrder=[];if(!toppingOrder.includes(b.dataset.top))toppingOrder.push(b.dataset.top);updateToppings()});
$('revive').onclick=()=>{if(state!=='result'||!revives||!endedFromState)return;let origin=endedFromState;revives--;strikes=0;$('strikes').textContent=0;outs=Math.max(0,outs-1);$('outs').textContent=outs;endedFromState='';updateRevive();$('outcome').classList.add('hidden');if(origin==='run'){state='run';$('holdThird').classList.remove('hidden');deadline=Math.max(deadline,runTime+3.1);knocked=0;invuln=1.3;stamina=.65;nextDog=runTime+1.3;plush.rotation.z=0;$('dodge').classList.remove('hidden');ui('REVIVED!','Get home!','HOLD TO RUN')}else ready()};
$('holdThird').onclick=()=>{if(state==='run'&&runDistance<segment){stopThird=!stopThird;$('holdThird').classList.toggle('selected',stopThird);$('holdThird').textContent=stopThird?'STOPPING AT THIRD · TAP TO RUN HOME':'STOP AT THIRD'}};$('dodge').onclick=dodgeNow;$('left').onclick=()=>step(-.25);$('right').onclick=()=>step(.25);$('reset').onclick=()=>{pitchNumber=0;endCut();strikes=0;runs=outs=0;thirdOccupied=false;firstOccupied=true;batterIndex=0;for(let m of activeCapMaterials)m.color.setHex(lineupCaps[0]);revives=0;reviveEarned=false;toppingOrder=[];updateToppings();$('runs').textContent=$('outs').textContent=0;ready()};
renderer.domElement.addEventListener('pointerdown',e=>{pointerStart={x:e.clientX,p:playerX};renderer.domElement.setPointerCapture(e.pointerId)});renderer.domElement.addEventListener('pointermove',e=>{if(pointerStart&&(state==='ready'||state==='pitch'))playerX=clamp(pointerStart.p-(e.clientX-pointerStart.x)*.018,-1.9,1.9)});renderer.domElement.addEventListener('pointerup',()=>pointerStart=null);renderer.domElement.addEventListener('pointercancel',()=>pointerStart=null);
addEventListener('keydown',e=>{if(e.code==='KeyD')dodgeNow();if(e.code==='ArrowLeft')step(-.12);if(e.code==='ArrowRight')step(.12);if(e.code==='Space'){e.preventDefault();if(!e.repeat)action();holding=true}});addEventListener('keyup',e=>{if(e.code==='Space')holding=false});
function resize(){let screen=$('screen'),w=screen.clientWidth||innerWidth,h=screen.clientHeight||innerHeight;renderer.setPixelRatio(Math.min(devicePixelRatio,(w<650||h<560)?1.35:1.65));renderer.setSize(w,h);camera.aspect=w/h;camera.fov=h>w?52:44;camera.updateProjectionMatrix()}addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);let lastScreenSize='';const screenResize=new ResizeObserver(entries=>{let c=entries[0]?.contentRect,key=c?Math.round(c.width)+'x'+Math.round(c.height):'';if(key&&key!==lastScreenSize){lastScreenSize=key;resize()}});screenResize.observe($('screen'));resize();ready();
function frame(){requestAnimationFrame(frame);let realDt=Math.min(.12,clock.getDelta()),cinematic=cutRemaining>0&&state==='run';if(cinematic){cutElapsed+=realDt;cutRemaining=Math.max(0,cutRemaining-realDt);if(cutRemaining===0)endCut()}let dt=cinematic?realDt*.28:realDt;advanceSparks(dt);t+=dt;if(document.body.dataset.phase!==state)document.body.dataset.phase=state;let isRun=state==='run';if(state==='ready'||state==='pitch'){plush.position.x=THREE.MathUtils.lerp(plush.position.x,playerX,Math.min(1,dt*16));plush.position.z=-8;plush.position.y=.045;let facing=state==='pitch'?Math.PI:0;plush.rotation.y=THREE.MathUtils.lerp(plush.rotation.y,facing,Math.min(1,dt*14));let phase=t-swingAt;if(phase>=0&&phase<.36){let angle=Math.sin(phase/.36*Math.PI)*Math.PI;ball.position.set(plush.position.x+(state==='pitch'?-1:1)*.72*Math.cos(angle),1.15+.2*Math.sin(angle),-8+(state==='pitch'?1:-1)*.50*Math.sin(angle));arms[1].rotation.y=-angle}else{ball.position.set(plush.position.x+(state==='pitch'?-.72:.72),1.13,state==='pitch'?-7.85:-8.15);arms[1].rotation.y=0}}
if(state==='pitch'){let p=clamp(t/dur,0,1.15);bat.position.set(targetX*p+pitchCurve*Math.sin(Math.PI*p),1.35+(targetY-1.35)*p+pitchLob*Math.sin(Math.PI*p),-8*p);bat.rotation.set(t*9,t*4.3,t*6.5);$('needle').style.left=(clamp(p,0,1)*97)+'%';if(t>=dur){if(!contact()&&t>dur+.17)missPitch()}}
if(state==='run'){runTime+=dt;stamina=clamp(stamina+(holding?dt*3:-dt*1.6),0,1);let speed=2.3+3.05*stamina;
if(knocked>0){knocked=Math.max(0,knocked-dt);speed=0;if(knocked===0){plush.rotation.z=0;ui('BACK UP!','Keep running!','HOLD TO RUN')}}
invuln=Math.max(0,invuln-dt);dodgeCooldown=Math.max(0,dodgeCooldown-dt);dodge=Math.max(0,dodge-dt);sideOffset=THREE.MathUtils.lerp(sideOffset,dodge>0?dodgeDir*1.28:0,dt*14);
runDistance=Math.min(stopThird?segment:total,runDistance+speed*dt);animateTeam(dt);let p=runDistance<segment?base[0].clone().lerp(base[1],runDistance/segment):base[1].clone().lerp(base[2],(runDistance-segment)/segment);plush.position.copy(p);plush.position.x+=sideOffset*.707;plush.position.z+=sideOffset*(runDistance<segment?.707:-.707);plush.position.y=knocked>0?.28:.07+.12*Math.abs(Math.sin(runTime*12));plush.rotation.z=THREE.MathUtils.lerp(plush.rotation.z,knocked>0?Math.PI*.47:dodge>0?dodgeDir*.23:0,dt*12);
if(nextDog<=runTime&&warningTime===0&&dogs.length<2&&runTime<deadline-1.2){let future=Math.min(total,runDistance+speed*1.7);let cp=future<segment?base[0].clone().lerp(base[1],future/segment):base[1].clone().lerp(base[2],(future-segment)/segment);warningTarget.copy(cp);warningChili=Math.random()<.12;warning.material.color.setHex(warningChili?0xc91a24:0xff8f38);if(warningChili)ui('CHILI DOG INCOMING!','A hit is an instant out.','HOLD TO RUN');warning.position.set(cp.x,.14,cp.z);warning.visible=true;warningTime=.65;nextDog=runTime+1.8+Math.random()*.4;}
if(warningTime>0){warningTime=Math.max(0,warningTime-dt);if(warningTime===0)fireDog()}
for(let k=dogs.length-1;k>=0;k--){let d=dogs[k];d.age+=dt;let u=Math.min(1,d.age/d.flight);d.mesh.position.lerpVectors(d.start,d.target,u);d.mesh.position.y+=3.2*4*u*(1-u);d.mesh.rotation.set(d.age*5,d.age*7,d.age*3);if(d.age>d.flight-.15&&d.mesh.position.distanceTo(plush.position.clone().setY(.8))<.74&&knocked===0&&dodge===0&&invuln===0&&runDistance<(stopThird?segment:total)){if(d.chili){releaseDog(d);dogs.splice(k,1);finish(false,'Rare chili dog hit — instant out.');break}sfx('dog');knocked=1.2;invuln=1.9;stamina=0;holding=false;ui('HOT DOG HIT!','Tap GET UP when you can.','GET UP');releaseDog(d);dogs.splice(k,1)}else if(d.age>d.flight+.22){releaseDog(d);dogs.splice(k,1)}}
plush.rotation.y=runDistance<segment?Math.PI*.76:-Math.PI*.76;for(let j=0;j<2;j++){feet[j].position.z=-.08+Math.sin(runTime*12+j*Math.PI)*.16;arms[j].rotation.x=.45*Math.sin(runTime*12+j*Math.PI)}ball.visible=false;
let ht=Math.min(runTime,2.35);bat.position.copy(hitStart).addScaledVector(hitVelocity,ht);bat.position.y=Math.max(.2,hitStart.y+hitVelocity.y*ht-4.9*ht*ht);bat.rotation.x+=dt*9;bat.rotation.z+=dt*5;
advanceDefense();
if(deadline-runTime<1.25&&!closeCalled&&runDistance<(stopThird?segment:total)){closeCalled=true;$('race').classList.add('close-play');if(knocked===0){sfx('close');ui('CLOSE PLAY!','Beat the throw!','HOLD TO RUN')}}$('you').style.width=(100*runDistance/total)+'%';$('them').style.width=(100*clamp(runTime/deadline,0,1))+'%';$('raceText').textContent=(runDistance<segment?'SECOND → THIRD':stopThird?'HOLDING THIRD':'THIRD → HOME')+'  ·  '+Math.max(0,deadline-runTime).toFixed(1)+'s';if(state==='run'){if(stopThird&&runDistance>=segment&&(!teamThirdActive||teamThirdScored))stopOnThird();else if(runDistance>=total)finish(true);else if(runTime>=deadline&&runDistance<(stopThird?segment:total))finish(false)}}
else if(state!=='result'){ball.visible=true;for(let j=0;j<2;j++){feet[j].position.z=-.08;arms[j].rotation.x=0}}
if(state==='result')resultWait+=dt;if(state==='ready'){ball.visible=true;plush.rotation.y=0}
const running=state==='run'||(state==='result'&&runDistance>0)
const portrait=camera.aspect<.85
const idle=state==='ready'
const follow=playerX*(portrait?.75:.38)
let wantedCam=running?(portrait?V(-9,27,-7):V(13,20,-11)):
 V(follow+(idle?-1.23:-2.7),idle?1.47:3.45,-8-(idle?5.05:6.1)*(portrait?1:1.12))
let wantedLook=running?V(-1,.1,-3):V(follow+(idle?.24:0),idle?1.16:1.05,-7.95)
if(cinematic){let q=bat.position.clone();wantedCam=q.clone().add(V(2.8+cutElapsed*.25,1.65,-3.1));wantedLook=q.clone().lerp(cutOrigin,.2)}let ease=camPos.y===5.6?1:1-Math.exp(-realDt*(cinematic?18:running?9:5))
camPos.lerp(wantedCam,ease);look.lerp(wantedLook,ease)
camera.position.copy(camPos);camera.lookAt(look)
shadow.position.set(plush.position.x,.193,plush.position.z)
zone.visible=groundMark.visible=state==='pitch'
if(idle)plush.rotation.y=.24+.045*Math.sin(t*2)
renderer.render(scene,camera)}
frame();window.gameDebug={get state(){return state},get metrics(){return {runs,outs,strikes,playerX,targetX,dur,t,hitPower,runDistance,deadline,firstOccupied,thirdOccupied,stopThird,batterIndex,teamThirdScored,hotDogLaunches,activeDogs:dogs.length,pitchName,cutRemaining}},pitch,step,swing:doSwing,ready};
