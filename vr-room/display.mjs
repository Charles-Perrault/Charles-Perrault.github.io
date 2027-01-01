import * as T from '/games/tony-eagle/vr/vendor/three.module.js';

const routes = [
  ['Beast Mode','/quest/','/assets/beast-mode.png'],
  ['Tony Eagle','/games/tony-eagle/vr/','/assets/tony-eagle.png'],
  ['Cube Playground','/cube-lab/vr/','/assets/cube-lab-icon.png'],
  ['Fairy Chess','/fairy-chess/vr/','/fairy-chess/icon.png']
];

function timeoutSignal(ms){
  if(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function')return AbortSignal.timeout(ms);
  const ctrl=new AbortController();
  setTimeout(()=>ctrl.abort(),ms);
  return ctrl.signal;
}

export async function available(path) {
  try {
    let response=await fetch(path,{method:'HEAD',cache:'no-store',redirect:'error',signal:timeoutSignal(5500)});
    if(response.status===405||response.status===501){
      response=await fetch(path,{method:'GET',cache:'no-store',redirect:'error',signal:timeoutSignal(5500)});
    }
    const ct=String(response.headers.get('content-type')||'');
    return response.status===200 && /^text\/html\b/i.test(ct);
  } catch {return false}
}

export function desktop({open,focus,quit,dirty}){
  const surface=document.createElement('canvas');
  surface.width=800;surface.height=600;
  const c=surface.getContext('2d');
  const texture=new T.CanvasTexture(surface);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const images=new Map(), live=new Set();
  let menu=false, app='About Me', page=0, large=false, scheduled=false;
  let hits=[], pages=[];
  const apps=[
    ['My Computer','computer'],['About Me','browser'],['Notepad','notepad','/?notepad=leaderboard'],
    ['Photos','photos','/?app=photos'],['Recycle Bin','recycle-full'],
    ['gurt','/assets/gurt-icon.png'],
    ['Resume','document','/Charles_Perrault_Resume_v1.2.4.pdf'],
    ['GitHub','browser','https://github.com/charles-perrault'],
    ['Bench Press Study','/assets/bench-press-study.png','/?app=bench-press-study'],
    ['Squat Protocol','/assets/squat-protocol.png','/?app=squat-protocol'],
    ['BADASS MAGNET IMPLANT!','/assets/magnet-implant.png','/?app=magnet-implant'],
    ['Formal Proofs','/mathematical-proofs/icon.png','/mathematical-proofs/'],
    ['Quant Larp','/quant-larp/jane-street-icon.svg','/quant-larp/'],
    ['Tony Eagle',routes[1][2],'/games/tony-eagle/'],
    ['Cube Playground',routes[2][2],'/cube-lab/'],['Fairy Chess Engine',routes[3][2],'/fairy-chess/'],
    ['NEATs','/assets/neats-icon.png','/neats/']
  ];
  function schedule(){
    if(!scheduled)requestAnimationFrame(()=>{scheduled=false;draw()});
    scheduled=true;
  }
  function load(src){
    if(!images.has(src)){
      const img=new Image();
      img.onload=schedule; img.src=src;images.set(src,img);
    }
    return images.get(src);
  }
  function picture(src,x,y,size=32){
    const img=load(src.startsWith('/')?src:'/assets/icons/win95/'+src+'-32.png');
    if(!img.naturalWidth)return;
    const scale=Math.min(size*1.48/img.naturalWidth,size/img.naturalHeight);
    const w=Math.round(img.naturalWidth*scale),h=Math.round(img.naturalHeight*scale);
    c.imageSmoothingEnabled=img.naturalWidth>size*2;
    c.drawImage(img,x+Math.round((size-w)/2),y+Math.round((size-h)/2),w,h);
  }
  function rect(x,y,w,h,color){
    c.fillStyle=color;c.fillRect(x,y,w,h);
  }
  function label(str,x,y,size=17,color='#111',bold=false,align='left',width=800){
    c.font=(bold?'bold ':'')+size+'px Arial';c.textAlign=align;c.fillStyle=color;c.fillText(str,x,y,width);
  }
  function panel(x,y,w,h,down=false){
    rect(x,y,w,h,down?'white':'black');
    rect(x,y,w-2,h-2,down?'#444':'white');
    rect(x+2,y+2,w-4,h-4,down?'#dedede':'#c0c0c0');
  }
  function target(x,y,w,h,fn){
    hits.push({x,y,w,h,fn});
  }
  function btn(text,x,y,w,h,fn,down=false){
    panel(x,y,w,h,down);label(text,x+w/2,y+h/2+6,18,'black',true,'center',w-10);
    target(x,y,w,h,fn);
  }
  function choose([name,,path]){
    menu=false;page=0;
    if(path)open(path,name);
    else app=name;
    draw();
  }
  function icon(item,x,y){
    const [name,src]=item;
    picture(src,x+27,y,42);
    let lines=[''];
    for(const word of name.split(' ')){
      if((lines.at(-1)+word).length>10&&lines.at(-1))lines.push('');
      lines[lines.length-1]+=(lines.at(-1)?' ':'')+word;
    }
    lines.forEach((s,i)=>{
      label(s,x+49,y+61+18*i,17,'#003938',true,'center',95);
      label(s,x+48,y+60+18*i,17,'white',true,'center',95);
    });
    target(x,y-5,96,95,()=>choose(item));
  }
  // Read text only. Never run the host page's scripts or inject its HTML.
  async function readHome(){
    const response=await fetch('/');
    if(!response.ok)return;
    const html=await response.text();
    const template=document.createElement('template');
    template.innerHTML=html;
    const article=template.content.querySelector('.content');
    if(!article)return;
    let lines=[];
    for(const el of article.querySelectorAll('.lede,li,legend,.entry-title,.entry-date,.entry-sub,.entry-desc')){
      const heading=el.matches('legend,.entry-title');
      const str=el.textContent.trim().replace(/\s+/g,' ');
      const link=el.querySelector('a');
      const dest=link && apps.find(([n])=>link.textContent.includes(n));
      c.font=(heading?'bold ':'')+'19px Arial';
      const block=[''];
      for(const word of str.split(' ')){
        if(c.measureText(block.at(-1)+word).width>415)block.push('');
        block[block.length-1]+=word+' ';
      }
      if(lines.length+block.length>13){pages.push(lines);lines=[]}
      block.forEach(s=>lines.push({s,heading,dest}));
      lines.push(null);
    }
    if(lines.length)pages.push(lines);
    schedule();
  }
  function window95(){
    const x=108,y=47;
    panel(x,y,520,462);
    target(x,y,520,462,()=>{});
    rect(x+5,y+5,510,36,'#000080');
    picture(app==='About Me'?'browser':app==='My Computer'?'computer':'recycle-full',x+12,y+10,25);
    label(app==='About Me'?'Charles Perrault — Home Page':app,x+46,y+30,19,'white',true);
    btn('_',x+435,y+8,36,30,()=>{app=''});
    btn('×',x+474,y+8,37,30,()=>{app=''});
    panel(x+9,y+47,502,359,true);
    rect(x+12,y+50,496,352,'#fff');
    if(app==='About Me'){
      label('Charles',x+29,y+95,37,'#16171f',true);
      label('Perrault',x+174,y+95,37,'#000080',true);
      rect(x+28,y+108,455,2,'#aaa');
      (pages[page]||[]).forEach((line,i)=>{
        if(!line)return;
        const yy=y+136+i*20;
        label(line.s,x+31,yy,19,line.dest||line.heading?'#000080':'#111',line.heading);
        if(line.dest)target(x+22,yy-17,465,20,()=>choose(line.dest));
      });
      btn('◀',x+14,y+412,58,40,()=>scroll(-1));
      label((page+1)+' / '+Math.max(1,pages.length),x+119,y+439,18,'black',false,'center');
      btn('▶',x+165,y+412,58,40,()=>scroll(1));
      btn('Home Page',x+349,y+412,155,40,()=>open('/','Home Page'));
    }else if(app==='My Computer'){
      [apps[1],apps[2],...games()].forEach((item,i)=>{
        const yy=y+65+i*52;
        picture(item[1],x+34,yy);label(item[0],x+85,yy+23,20);
        target(x+12,yy-6,490,48,()=>choose(item));
      });
    }else{
      ['Negative attitudes.txt','Distractions.txt','A full fish skeleton.png','Your mom.zip','Laziness.txt'].forEach((s,i)=>{
        picture(i===2?'photos':i===3?'folder':'document',x+31,y+70+i*54);
        label(s,x+83,y+92+i*54,20);
      });
      label('5 objects',x+23,y+438);
    }
  }
  function games(){
    return routes.filter(([,path])=>live.has(path)).map(([name,path,img])=>[name+' VR',img,path]);
  }
  function draw(){
    hits=[];
    rect(0,0,800,600,'#008080');
    const list=[...apps.slice(0,5),...games(),...apps.slice(5)];
    // Put VR launchers in their own column even while the home window is open.
    list.forEach((item,i)=>{
      if(!app||i<10)icon(item,[5,690,113,223,333,443][Math.floor(i/5)],19+108*(i%5));
    });
    if(app)window95();
    rect(0,550,800,50,'#c0c0c0');rect(0,550,800,3,'white');
    panel(5,556,112,40,menu);
    picture('windows',13,561,30);label('Start',50,584,22,'black',true);
    target(0,551,123,49,()=>{menu=!menu});
    btn('About Me',128,556,171,40,()=>choose(apps[1]),app==='About Me');
    btn(large?'Room':'Zoom',310,556,112,40,toggle,large);
    btn('Exit',433,556,89,40,quit);
    panel(611,556,184,40,true);picture('speaker',623,562,27);
    label(new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}),664,583,19);
    if(menu){
      panel(4,37,638,514);
      target(4,37,638,514,()=>{});
      rect(8,41,44,505,'#747474');
      c.save();c.translate(42,529);c.rotate(-Math.PI/2);
      label('Windows 95',0,0,31,'white',true);c.restore();
      const entries=[...games(),...apps];
      const rows=Math.max(10,Math.ceil(entries.length/2));
      const step=Math.floor(496/rows);
      entries.forEach((item,i)=>{
        const x=61+285*Math.floor(i/rows),y=47+(i%rows)*step;
        picture(item[1],x+4,y+Math.floor((step-30)/2),30);
        label(item[0],x+48,y+Math.floor(step/2)+6,17,'black',false,'left',232);
        target(x,y,284,step,()=>choose(item));
      });
    }
    if(app==='gurt'){
      const img=load('/assets/photos/portrait-01.png');
      if(img.naturalWidth)for(let i=0;i<9;i++)for(let j=0;j<3;j++)c.drawImage(img,800*i/9,200*j,90,200);
      hits=[];target(0,0,800,600,()=>{app=''});
    }
    texture.needsUpdate=true;dirty();
  }
  function scroll(step){
    if(app!=='About Me'||menu||!pages.length)return;
    page=T.MathUtils.clamp(page+step,0,pages.length-1);draw();
  }
  function click(x,y){
    let hit=null;
    for(let i=hits.length-1;i>=0;i--){
      const b=hits[i];
      if(x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h){hit=b;break}
    }
    if(menu && (x>642||y<37||y>=551&&x>123))menu=false;
    else hit?.fn();
    draw();
  }
  draw();readHome().catch(()=>{});
  const ready=Promise.all(routes.map(([,path])=>available(path).then(ok=>{if(ok){live.add(path);schedule()}})));
  setInterval(draw,60000);
  function toggle(){large=!large;focus(large);menu=false;draw()}
  return {texture,click,scroll,toggle,ready,reset(){large=false;menu=false;focus(false);draw()}};
}
