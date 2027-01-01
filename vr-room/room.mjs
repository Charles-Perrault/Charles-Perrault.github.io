import * as T from '/games/tony-eagle/vr/vendor/three.module.js';

export const seat = new T.Vector3(0, 1.155, .685);
export const center = new T.Vector3(0, 1.018, 0);
const tau = Math.PI * 2, half = Math.PI / 2;
const clamp = T.MathUtils.clamp;

function canvas(w,h,paint) {
  const c = document.createElement('canvas');
  c.width=w; c.height=h;
  paint(c.getContext('2d'),w,h);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// Round the edges of a box by projecting the outer strips onto a smaller core.
function casing(w,h,d,r) {
  const g=new T.BoxGeometry(w,h,d,r?3:1,r?3:1,r?3:1);
  if (!r) return g;
  const p=g.attributes.position,n=g.attributes.normal;
  const v=new T.Vector3(), c=new T.Vector3(), extent=new T.Vector3(w/2-r,h/2-r,d/2-r);
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    for (const k of ['x','y','z']) if(Math.abs(v[k])<extent[k]+r*.5) v[k]=Math.sign(v[k])*extent[k];
    c.copy(v).clamp(extent.clone().negate(),extent);
    v.sub(c).normalize();
    n.setXYZ(i,v.x,v.y,v.z);
    v.multiplyScalar(r).add(c);
    p.setXYZ(i,v.x,v.y,v.z);
  }
  return g;
}

export function furnish(scene, screenMap) {
  let seed=135;
  const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const positions=[], colors=[], indices=[];
  const v=new T.Vector3(), normal=new T.Vector3(), rgb=new T.Color();
  // Bake the blue skylight, desk lamp and monitor spill into one static batch.
  function add(g,color,x,y,z,rot=[],scale=[1,1,1]){
    const m=new T.Matrix4().compose(new T.Vector3(x,y,z),
      rot.isQuaternion?rot:new T.Quaternion().setFromEuler(new T.Euler(...rot)),new T.Vector3(...scale));
    const nm=new T.Matrix3().getNormalMatrix(m);
    const base=positions.length/3, p=g.attributes.position, n=g.attributes.normal;
    rgb.set(color);
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(m);
      normal.fromBufferAttribute(n,i).applyNormalMatrix(nm);
      positions.push(v.x,v.y,v.z);
      const dx=-.355-v.x,dy=1.18-v.y,dz=.105-v.z;
      const dist=Math.sqrt(dx*dx+dy*dy+dz*dz);
      const lamp= Math.max(0,(dx*normal.x+dy*normal.y+dz*normal.z)/dist+.1)
        * .21/(.045+dist*dist)*clamp(dy*8+.48,.16,1);
      const fill=.32+.16*normal.y+.24*normal.z;
      const sky=Math.max(0,-.72*normal.x+.52*normal.y-.35*normal.z);
      const spill=.015/(.06+v.x**2+(v.y-1)**2+v.z**2)*Math.max(0,-normal.z+.3);
      colors.push(rgb.r*(fill+lamp+.29*sky),rgb.g*(fill*.92+lamp*.62+.48*sky+spill),
        rgb.b*(fill*1.02+lamp*.29+sky+spill));
    }
    for (const i of g.index.array) indices.push(base+i);
    g.dispose();
  }
  function box(x,y,z,w,h,d,col,r=0,...rot){add(casing(w,h,d,r),col,x,y,z,rot)}
  function cyl(x,y,z,t,b,h,col,...rot){add(new T.CylinderGeometry(t,b,h,24),col,x,y,z,rot)}
  function oval(x,y,z,w,h,d,col,...rot){add(new T.SphereGeometry(1,16,10),col,x,y,z,rot,[w,h,d])}
  function rod(a,b,r,col){
    const start=new T.Vector3(...a), end=new T.Vector3(...b),mid=start.clone().lerp(end,.5);
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),end.clone().sub(start).normalize());
    add(new T.CylinderGeometry(r,r,start.distanceTo(end),10),col,mid.x,mid.y,mid.z,q);
  }
  function wire(points,r=.002,col=0x45373c){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    add(new T.TubeGeometry(curve,24,r,6,false),col,0,0,0);
  }
  function plane(map,x,y,z,w,h,rx=0,ry=0,rz=0,transparent=false){
    const mat=new T.MeshBasicMaterial({map,transparent,depthWrite:!transparent});
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),mat);
    mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,rz);scene.add(mesh);
    return mesh;
  }
  const ivory=0xe3d9bf,edge=0xaca18f,coal=0x25212c,dark=0x51434a,wood=0x895030;
  // Top surface, measured in metres, with oak grain, lamp pool and contact shadows.
  box(0,.713,.025,1.74,.056,.89,wood,.008);
  const oak=canvas(1536,768,(c,w,h)=>{
    const g=c.createRadialGradient(425,460,30,425,460,820);
    ['#f4b56b','#b36c3f','#78483a','#48313a'].forEach((s,i)=>g.addColorStop(i/3,s));
    c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let i=0;i<4300;i++){
      const x=rand()*w-250,y=rand()*h;
      c.strokeStyle=rand()>.45?'#38160e16':'#ffc8801a';c.lineWidth=rand()*2;
      c.beginPath(); c.moveTo(x,y);c.bezierCurveTo(x+170,y-6,x+145,y+6,x+rand()*700,y);c.stroke();
    }
    function shadow(x,z,a,b,blur,round=false){
      c.fillStyle='#28132390';c.shadowColor='#1d0a18'; c.shadowBlur=blur;
      c.beginPath();
      if(round)c.ellipse((x+.87)*w/1.74,(z+.42)*h/.89,a*w/3.48,b*h/1.78,0,0,tau);
      else c.roundRect((x+.87-a/2)*w/1.74,(z+.42-b/2)*h/.89,a*w/1.74,b*h/.89,12);
      c.fill();
    }
    shadow(.045,-.16,.39,.4,65,true);shadow(0,-.13,.34,.34,15,true);shadow(.46,-.15,.22,.49,37);
    shadow(-.5,.071,.16,.16,22,true);shadow(.005,.3,.472,.17,18);shadow(.368,.297,.205,.218,15);
    shadow(-.337,.286,.092,.09,16,true);shadow(-.657,.26,.2,.25,22);
    shadow(-.71,-.11,.17,.17,26,true);
  });
  plane(oak,0,.7412,.025,1.73,.88,-half);
  for(const x of [-.764,.764]){
    box(x,.34,0,.15,.69,.72,wood);
    for(let i=0;i<3;i++){
      box(x,.145+i*.202,.37,.145,.19,.024,0xa76847);
      box(x,.189+i*.202,.394,.082,.015,.028,coal);
    }
  }
  box(0,.54,-.34,1.53,.34,.05,wood);
  cyl(0,.754,-.13,.167,.17,.024,edge);
  cyl(0,.778,-.13,.113,.134,.029,ivory);
  box(0,.810,-.129,.215,.06,.199,edge,.014);
  box(0,1.015,-.245,.412,.367,.326,edge,.038);
  box(0,1.015,-.125,.465,.408,.19,ivory,.018);
  box(0,1.015,-.081,.468,.411,.011,edge);
  // The bezel is a continuous stepped ring around the glass.
  function ring(w,h,z,dw,dh,dz,color){
    const a=[],idx=[];
    for(const [W,H,Z] of [[w,h,z],[dw,dh,dz]]){
      for(let k=0;k<4;k++){
        for(let j=0;j<=6;j++){
          const t=(k+j/6)*half;
          a.push((k===0||k===3?1:-1)*(W/2-.02)+.02*Math.cos(t),
            1.018+(k<2?1:-1)*(H/2-.02)+.02*Math.sin(t),Z);
        }
      }
    }
    for(let i=0;i<28;i++){
      const j=(i+1)%28; idx.push(i,j,i+28,j,j+28,i+28);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setIndex(idx);g.computeVertexNormals();
    add(g,color,0,0,0);
  }
  ring(.46,.402,-.049,.455,.396,.018,ivory);
  ring(.455,.396,.018,.444,.385,.024,0xf6ebce);
  ring(.444,.385,.024,.405,.315,.024,ivory);
  ring(.405,.315,.024,.387,.297,.005,edge);
  ring(.387,.297,.005,.377,.287,-.002,coal);
  box(0,1.018,-.014,.398,.303,.024,0x10161a);
  const screen=plane(screenMap,0,1.018,0,.376,.282);
  box(.164,.845,.026,.035,.017,.006,edge,.002);
  box(.164,.845,.03,.03,.013,.004,ivory,.001);
  for(let i=0;i<4;i++) box(.062+.016*i,.844,.026,.011,.006,.006,dark,.001);
  for(let i=0;i<8;i++) box(-.073+.009*i,.845,.0245,.004,.012,.001,edge);
  const green=canvas(8,8,c=>{c.fillStyle='#9dff66';c.fillRect(0,0,8,8)});
  plane(green,.13,.845,.025,.009,.004);
  const badge=canvas(384,88,(c,w,h)=>{
    c.fillStyle='#3a3944';c.fillRect(0,0,w,h);c.fillStyle='#ffe9bd';c.font='italic bold 56px Arial';
    c.fillText('VISION',18,63);c.fillStyle='#80d9cd';c.fillText('95',278,63);
  });
  plane(badge,-.153,.845,.025,.074,.017);
  // Mini tower, drives and ventilation.
  box(.442,.98,-.171,.21,.476,.447,edge,.012);
  box(.442,.98,.053,.21,.475,.042,ivory,.009);
  for(let i=0;i<3;i++){
    const y=1.178-i*.049;
    box(.442,y,.075,.179,.044,.004,dark);
    box(.442,y,.078,.176,.042,.005,i===0?0xd6cbb0:ivory,.002);
    if(i!==1){
      box(.442,y+.005,.081,i?.111:.156,i?.006:.019,.002,i?coal:edge);
      box(.504,y-.012,.082,.018,.006,.004,dark);
      plane(green,.377,y-.01,.083,.007,.003);
    }
  }
  for(let i=0;i<12;i++)box(.442,.78+i*.011,.075,.162,.004,.002,dark);
  cyl(.48,.988,.077,.02,.02,.008,edge,half);
  cyl(.48,.988,.082,.016,.016,.01,ivory,half);
  plane(green,.4,.996,.075,.014,.005);
  for(let i=0;i<15;i++)box(.336,1.12,-.02-i*.012,.002,.063,.005,dark);
  const sticker=canvas(180,200,(c,w,h)=>{
    c.fillStyle='#112e80';c.fillRect(0,0,w,h);
    c.strokeStyle='white';c.lineWidth=6;c.beginPath();c.ellipse(90,82,80,53,-.45,0,tau);c.stroke();
    c.fillStyle='white';c.font='italic bold 54px Arial';c.fillText('x86',42,98);
    c.font='bold 25px Arial';c.fillText('166 MHz',40,175);
  });
  plane(sticker,.494,.935,.076,.036,.04);
  // Raised keycaps with a single transparent legend atlas.
  box(0,.754,.30,.474,.022,.171,edge,.005);
  box(0,.765,.30,.471,.012,.17,ivory,.005);
  box(0,.771,.31,.451,.002,.112,coal);
  const legends=canvas(1536,512,(c,w,h)=>{
    const rows=['Esc _ F1 F2 F3 F4 _ F5 F6 F7 F8 _ F9 F10 F11 F12','~ 1 2 3 4 5 6 7 8 9 0 - = Back','Tab Q W E R T Y U I O P [ ] |','Caps A S D F G H J K L : " Enter','Shift Z X C V B N M , . / Shift','Ctrl Alt Space Alt Ctrl'];
    const widths={Tab:1.5,Back:2,Caps:1.8,Enter:2.2,Shift:2,Ctrl:1.6,Alt:1.6,Space:8.6,_:.33};
    function key(x,z,label,units=1){
      const wide=.0196*units;
      if(label!=='_'){
        box(x+wide/2,.778,z,wide-.0015,.014,.0176,
          label.length>1&&label!=='Space'?0xb4a994:0xf4ead7,.0019);
        c.fillStyle='#322e36';c.font='bold 19px Arial';c.textAlign='center';
        if(label!=='Space')c.fillText(label,(x+wide/2+.237)*w/.474,(z-.215)*h/.17+6);
      }
      return x+wide;
    }
    rows.forEach((line,i)=>{
      let x=-.224;const z=i===0?.239:.27+.0195*(i-1);
      for(const label of line.split(' ')) x=key(x,z,label,i===0?(label==='_'?.3:1.06):widths[label]);
      if(i===1||i===2||i>=4) for(let k=0;k<3;k++){
        if(i!==4||k===1)key(.086+k*.0196,z,['Ins Del End','Pg Home Pg','',' ↑ ','← ↓ →'][i-1].split(' ')[k]);
      }
      if(i>0) ['7 8 9 +','4 5 6 -','1 2 3 /','0 . = *','Num / * -'][i%5].split(' ').forEach((s,k)=>key(.146+.0196*k,z,s));
    });
  });
  plane(legends,0,.7852,.30,.474,.17,-half,0,0,true);
  box(.368,.744,.297,.212,.005,.224,0x193755,.002);
  oval(.36,.76,.302,.036,.022,.061,ivory);
  for(let i=-1;i<=1;i++)oval(.36+i*.019,.771,.276,.011,.011,.026,edge,-.15);
  wire([[.36,.76,.25],[.337,.749,.2],[.27,.744,.13],[.272,.745,-.11],[.29,.74,-.42]]);
  wire([[-.165,.76,.216],[-.21,.746,.17],[-.245,.744,.12],[-.25,.744,-.42]]);
  // Articulated red enamel lamp.
  const red=0xb62c21;
  cyl(-.5,.754,.071,.067,.079,.024,red);
  cyl(-.5,.77,.071,.04,.067,.012,red);
  for(const side of [-.013,.013]){
    rod([-.5+side,.77,.07],[-.586+side,1.081,.076],.006,red);
    rod([-.586,1.081+side,.076],[-.414,1.292+side,.087],.006,red);
  }
  for(const p of [[-.586,1.081,.076],[-.414,1.292,.087],[-.5,.79,.07]]){
    cyl(...p,.021,.021,.036,red,half);cyl(p[0],p[1],p[2]+.02,.009,.009,.007,coal,half);
  }
  cyl(-.374,1.234,.096,.047,.094,.112,red,-.15,0,.575);
  cyl(-.414,1.292,.087,.034,.046,.064,red,-.15,0,.575);
  cyl(-.344,1.188,.103,.094,.094,.007,0xffad56,-.15,0,.575);
  const bulb=new T.Mesh(new T.SphereGeometry(.035,16,10),new T.MeshBasicMaterial({color:0xfff3ad}));
  bulb.position.set(-.344,1.187,.104);scene.add(bulb);
  const halo=canvas(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#ffdf8acc');g.addColorStop(.31,'#ffb55542');g.addColorStop(1,'#ff994400');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  const glow=new T.Sprite(new T.SpriteMaterial({map:halo,blending:T.AdditiveBlending,depthWrite:false}));
  glow.position.set(-.337,1.168,.143);glow.scale.setScalar(.32);scene.add(glow);
  // Coffee, floppy disks, books, and a puzzle.
  cyl(-.34,.799,.286,.047,.041,.112,0x20706a);
  cyl(-.34,.856,.286,.048,.048,.005,ivory);
  cyl(-.34,.859,.286,.043,.043,.003,0x351608);
  add(new T.TorusGeometry(.031,.007,8,20),0x20706a,-.385,.8,.286);
  const palette=[0x22486f,0xbd4736,0xe6aa48,0x256e65,0xe1caa2,0x733249];
  function books(x,y,z,count){
    for(let i=0;i<count;i++){
      const h=.195+rand()*.094;
      box(x,y+h/2,z,.043,h,.17,palette[i%6],.002);
      for(let j=0;j<3;j++)box(x,y+.02+j*.011,z+.085,.038,.004,.003,ivory);
      box(x,y+h-.061,z+.085,.01,.076,.003,edge);
      x+=.044;
    }
  }
  books(.607,.742,-.14,6);
  for(let i=0;i<3;i++){
    const y=.758+.036*i;
    box(-.65,y,.264,.19,.035,.237,palette[i]);
    box(-.643,y,.267,.18,.029,.235,ivory);
    const x=.595+i*.016,z=.31-i*.022;
    box(x,.746+i*.007,z,.09,.006,.094,i===2?0x38589f:coal,.002);
    box(x,.7493+i*.007,z+.016,.07,.001,.045,ivory);
    box(x-.009,.7493+i*.007,z-.033,.041,.001,.026,edge);
    box(x-.016,.75+i*.007,z-.033,.01,.001,.02,coal);
  }
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)for(let k=0;k<3;k++)
    box(-.68+.026*i,.863+.026*j,.235+.026*k,.025,.025,.025,palette[Math.floor(rand()*6)],.002);
  // Evening city out the window, broad plaster walls with baseboards.
  box(0,1.4,-.59,4.4,2.8,.08,0x77535a);
  box(0,1.4,3.35,4.4,2.8,.08,0x544b69);
  box(0,-.04,1.36,4.4,.08,4,0x544152);
  box(0,2.82,1.36,4.4,.08,4,0x8a859e);
  for(const s of [-1,1]){
    box(2.2*s,1.4,1.36,.08,2.8,4,0x6f5870);
    box(2.14*s,.071,1.36,.04,.142,4,wood);
    box(0,.071,1.38+s*1.91,4.4,.142,.05,wood);
  }
  const sky=canvas(1024,1024,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    ['#121839','#3d538d','#b67594','#ffb376','#352844'].forEach((s,i)=>g.addColorStop(i/4,s));
    c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let i=0;i<155;i++){
      c.fillStyle='#ffe6cd';c.fillRect(rand()*w,rand()*600,2,2);
    }
    c.fillStyle='#ffe5b2';c.beginPath();c.arc(758,442,54,0,tau);c.fill();
    for(let j=0;j<3;j++){
      for(let x=0;x<w;){
        const a=32+rand()*96,y=490+100*j+rand()*310;
        c.fillStyle=['#594572','#343456','#1b1e39'][j];
        c.fillRect(x,y,a,h);c.fillRect(x+a*.2,y-14,a*.3,20);
        if(rand()<.3)c.fillRect(x+a*.32,y-80,4,88);
        for(let i=x+8;i<x+a-8;i+=14)for(let k=y+13;k<h;k+=23){
          c.fillStyle=rand()<.22?'#ffcd82aa':'#20203855';c.fillRect(i,k,6,10);
        }
        x+=a;
      }
    }
  });
  plane(sky,-.93,1.53,-.535,1.56,1.48);
  for(const x of [-1.72,-.94,-.14])box(x,1.53,-.5,.045,1.55,.07,wood);
  for(const y of [.78,1.57,2.28])box(-.93,y,-.5,1.64,.05,.07,wood);
  box(-.93,.76,-.46,1.71,.04,.17,wood);
  for(let i=0;i<11;i++)box(-.93,2.24-.038*i,-.435,1.65,.009,.058,edge,0,.23);
  for(const x of [-1.52,-.32])rod([x,2.3,-.411],[x,1.83,-.411],.003,dark);
  // Poster and high shelf.
  const print=canvas(512,640,(c,w,h)=>{
    c.fillStyle='#e7caa2';c.fillRect(0,0,w,h); c.fillStyle='#292439';c.fillRect(19,19,474,602);
    c.fillStyle='#e86e47';c.beginPath();c.arc(289,260,155,0,tau);c.fill();
    for(let j=0;j<3;j++){
      c.fillStyle=['#b75849','#733d56','#24293c'][j];
      c.beginPath();c.moveTo(19,500);
      for(let i=0;i<=24;i++)c.lineTo(19+i*19.75,310+62*j+Math.sin(i*.47+j*4)*50+rand()*36);
      c.lineTo(493,500);c.fill();
    }
    c.fillStyle='#f7cd94';c.font='bold 61px Arial';c.fillText('A R I Z O N A',53,570,409);
  });
  plane(print,.465,1.575,-.514,.498,.623);
  for(const x of [.206,.724])box(x,1.575,-.51,.021,.66,.034,coal);
  for(const y of [1.25,1.9])box(.465,y,-.51,.54,.021,.034,coal);
  for(let j=0;j<4;j++){
    const y=.427+j*.391;
    box(1.376,y,-.34,.962,.049,.33,wood);
    books(.952,y+.026,-.277,10+j%3);
    for(let i=0;i<5;i++)box(1.67,y+.047+.045*i,-.299,.23,.042,.168,palette[(i+j)%6]);
  }
  for(const x of [.878,1.876])box(x,.855,-.34,.046,1.71,.33,wood);
  for(const x of [-.706,1.09]){
    const y=x<0?.743:1.626,z=x<0?-.106:-.33;
    cyl(x,y+.077,z,.092,.067,.154,0xa94f30);
    cyl(x,y+.147,z,.105,.105,.034,0xba663c);
    cyl(x,y+.166,z,.094,.094,.004,coal);
    for(let i=0;i<25;i++){
      const a=rand()*tau;
      oval(x+.08*Math.cos(a),y+.223+rand()*.095,z+.08*Math.sin(a),.033,.126,.026,
        i%2?0x487245:0x85a244,0,-a,(rand()-.96)*1.38);
    }
  }
  // Furniture behind the chair.
  box(.1,.01,1.56,2.45,.02,1.58,0x752e3b);
  for(let i=0;i<5;i++)for(const s of [-1,1]){
    box(.1,.021,1.56+s*(.744-.029*i),2.39,.001,.014,palette[i]);
    box(.1+1.163*s,.021,1.56,.019,.002,1.48,edge);
  }
  box(-.9,.165,2.727,2.18,.33,1.05,wood,.05);
  box(-.9,.405,2.727,2.18,.193,1.05,0xaf9c98,.06);
  box(-.66,.474,2.70,1.715,.158,1.107,0x225064,.056);
  box(-1.75,.546,2.74,.403,.153,.869,ivory,.07);
  for(let i=0;i<4;i++)box(-.02-i*.055,.554,2.7,.025,.004,1.02,edge);
  box(1.357,1.041,3.249,.9,2.082,.074,wood);
  for(const y of [.575,1.555])box(1.357,y,3.196,.75,.856,.044,0x62362c);
  oval(1.01,.97,3.136,.05,.05,.05,0xd8943d);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  scene.add(new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true})));
  return screen;
}
