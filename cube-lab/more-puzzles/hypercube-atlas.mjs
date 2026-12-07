import { projectionBasis, zonotopeEdges } from './high-cube-zonotope.mjs';

const names=['X','Y','Z','W','V','U','T','S','R','Q'];
const ink='#101824',dim='#9ab1c9',bright='#dceaf8';
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const signed=facet=>(facet%2?'−':'+')+names[facet>>1];

export function facetAxes(dimensions,facet){
  const normal=facet>>1;
  return Array.from({length:dimensions},(_,axis)=>axis).filter(axis=>axis!==normal);
}
export function facetTurn(n,dimensions,facet){
  const [a,b]=facetAxes(dimensions,facet);
  return {a,b,c:facet>>1,layer:facet%2?0:n-1};
}
export function facetStickerIndex(n,dimensions,facet,coordinates){
  let offset=0;
  for(let axis=0;axis<dimensions;axis++)if(axis!==(facet>>1))offset=offset*n+coordinates[axis];
  return facet*n**(dimensions-1)+offset;
}
export function facetRanges(n,capacity){
  const count=Math.min(n,Math.max(1,Math.floor(capacity)));
  return Array.from({length:count},(_,i)=>{
    const start=Math.floor(i*n/count), end=Math.floor((i+1)*n/count);
    return {start:start/n,end:end/n,index:Math.floor((start+end-1)/2)};
  });
}

const bits=[-1,1];
const corners=bits.flatMap(x=>bits.flatMap(y=>bits.map(z=>[x,y,z])));
export function tesseractEdges(tilt=0){
  const vertices=Array.from({length:16},(_,mask)=>{
    const p=Array.from({length:4},(_,axis)=>(mask&(1<<axis))?1:-1);
    const x=p[0],w=p[3],c=Math.cos(tilt),s=Math.sin(tilt);
    p[0]=c*x-s*w;p[3]=s*x+c*w;
    const flatScale=2.6/(2.6-p[3]);
    return p.slice(0,3).map(value=>value*flatScale);
  });
  return vertices.flatMap((from,mask)=>Array.from({length:4},(_,axis)=>axis).filter(axis=>!(mask&(1<<axis)))
    .map(axis=>({from,to:vertices[mask|(1<<axis)],axis,layer:mask>>3})));
}
function outlineEdges(dimensions,axis,tilt){
  if(dimensions===4)return tesseractEdges(tilt);
  const edges=zonotopeEdges(projectionBasis(dimensions,axis,tilt)),out=[];
  for(let i=0;i<edges.length;i+=6)out.push({from:[...edges.subarray(i,i+3)],to:[...edges.subarray(i+3,i+6)]});
  return out;
}

function cameraOf({yaw,pitch}){
  const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)];
  return {look,right,up:cross(look,right)};
}
function setCanvas(canvas){
  const width=canvas.clientWidth,height=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  const ctx=canvas.getContext('2d');
  if(canvas.width!==Math.max(1,Math.round(width*dpr))||canvas.height!==Math.max(1,Math.round(height*dpr))){
    canvas.width=Math.max(1,Math.round(width*dpr));canvas.height=Math.max(1,Math.round(height*dpr));
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,width,height);return {ctx,width,height};
}
function fitProject(points,w,h,camera,zoom=1){
  const {look,right,up}=camera, flat=p=>[dot(p,right),-dot(p,up),dot(p,look)];
  const projected=points.map(flat);
  const minX=Math.min(...projected.map(p=>p[0])),maxX=Math.max(...projected.map(p=>p[0]));
  const minY=Math.min(...projected.map(p=>p[1])),maxY=Math.max(...projected.map(p=>p[1]));
  const scale=Math.min(Math.max(1,w-24)/(maxX-minX||1),Math.max(1,h-24)/(maxY-minY||1))*zoom;
  return p=>{
    const [x,y,z]=flat(p);
    return [w/2+scale*(x-(minX+maxX)/2),h/2+scale*(y-(minY+maxY)/2),z];
  };
}
function polygon(ctx,points,color,stroke='#101824'){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  if(color){ctx.fillStyle=color;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
}
function paintOutline(canvas,dimensions,view){
  const {ctx,width:w,height:h}=setCanvas(canvas);
  const edges=outlineEdges(dimensions,view.axis,view.tilt);
  const project=fitProject(edges.flatMap(({from,to})=>[from,to]),w,h,cameraOf(view),view.zoom);
  const lines=edges.map(edge=>({...edge,a:project(edge.from),b:project(edge.to)}));
  lines.sort((a,b)=>(a.a[2]+a.b[2])-(b.a[2]+b.b[2]));
  const deepest=Math.max(1e-6,...lines.map(({a,b})=>Math.abs((a[2]+b[2])/2)));
  for(const {a,b,axis,layer} of lines){
    const shade=clamp((a[2]+b[2])/(4*deepest)+.5,0,1);
    ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);
    ctx.globalAlpha=.37+shade*.63;
    ctx.lineWidth=axis===3?1.5:1.25;
    ctx.strokeStyle=axis===3?'#b69ae7':layer===1?'#e5f1ff':'#7fa8d1';ctx.stroke();
  }
  ctx.globalAlpha=1;
}
function paintVolume(canvas,cube,dimensions,cell,axes,slices,colors,view){
  const {ctx,width:w,height:h}=setCanvas(canvas), camera=cameraOf(view);
  const project=fitProject(corners,w,h,camera,view.zoom),ranges=facetRanges(cube.n,Math.min(78,Math.min(w,h)/2.7));
  ctx.lineWidth=ranges.length>25?.35:.9;
  const coords=slices.slice();
  for(let plane=0;plane<3;plane++){
    const sign=camera.look[plane]>=0?1:-1,[a,b]=[0,1,2].filter(axis=>axis!==plane);
    coords[axes[plane]]=sign>0?cube.n-1:0;
    const point=(u,v)=>{const p=[];p[plane]=sign;p[a]=2*u-1;p[b]=2*v-1;return project(p);};
    for(const x of ranges)for(const y of ranges){
      coords[axes[a]]=x.index;
      coords[axes[b]]=y.index;
      const color=colors[cube.state[facetStickerIndex(cube.n,dimensions,cell,coords)]];
      const patch=[point(x.start,y.start),point(x.end,y.start),point(x.end,y.end),point(x.start,y.end)];
      polygon(ctx,patch,color);
      ctx.globalAlpha=[.14,0,.065][plane];polygon(ctx,patch,ink,null);ctx.globalAlpha=1;
    }
    ctx.lineWidth=1.35;
    polygon(ctx,[point(0,0),point(1,0),point(1,1),point(0,1)],null,'#21354a');
    ctx.lineWidth=ranges.length>25?.35:.9;
  }
  return ranges.length;
}
function paintSlice(canvas,cube,dimensions,cell,coords,colors){
  const n=cube.n,[a,b]=facetAxes(dimensions,cell), ranges=facetRanges(n,Math.min(64,canvas.width));
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  ctx.fillStyle=ink;ctx.fillRect(0,0,w,h);
  const p=coords.slice(),gap=ranges.length<=12?.85:ranges.length<=32?.32:0;
  for(const x of ranges)for(const y of ranges){
    p[a]=x.index;p[b]=n-1-y.index;
    ctx.fillStyle=colors[cube.state[facetStickerIndex(n,dimensions,cell,p)]];
    const left=Math.round(x.start*w),right=Math.round(x.end*w);
    const top=Math.round(y.start*h),bottom=Math.round(y.end*h);
    ctx.fillRect(left+gap,top+gap,Math.max(0,right-left-2*gap),Math.max(0,bottom-top-2*gap));
  }
}

function make(tag,props={},children=[]){
  const el=document.createElement(tag);
  for(const [key,value] of Object.entries(props)){
    if(key==='text')el.textContent=value;
    else if(key==='className')el.className=value;
    else el.setAttribute(key,String(value));
  }
  el.append(...children);return el;
}

export function createHypercubeAtlas(main,dimensions,colors,{turn=()=>false}={}){
  const view={yaw:.61,pitch:.45,zoom:1,tilt:0,axis:Math.min(dimensions-1,3)};
  let model, source, visible=false, focused=-1, cards=[], slices=[], sliceUIKey='', frame=0, version, painted=null, canTurn=true;
  const camera=make('canvas',{tabindex:0,'aria-label':'Boundary outline. Drag or use arrow keys to orbit; scroll or use plus and minus to zoom.'});
  const heading=make('h2',{text:dimensions===4?'Tesseract outline':dimensions+'D boundary outline'});
  const description=make('p',{className:'atlas-description'});
  const showOutline=make('button',{type:'button',text:'Back to outline',className:'atlas-outline'});
  const reset=make('button',{type:'button',text:'Reset camera',className:'atlas-reset'});
  const axisSelect=make('select',{'aria-label':'Projection tilt plane'});
  for(let i=3;i<dimensions;i++)axisSelect.append(make('option',{value:i,text:'X ↔ '+names[i]}));
  const tiltSign=make('label',{className:'atlas-tilt',text:'Tilt plane '},[axisSelect]);
  const controls=make('div',{className:'atlas-camera-controls'},[showOutline,reset,tiltSign]);
  const clockwise=make('button',{type:'button',text:'Turn ↻','aria-label':'Turn the displayed slice clockwise'});
  const counterClockwise=make('button',{type:'button',text:'Turn ↺','aria-label':'Turn the displayed slice counterclockwise'});
  const turns=make('div',{className:'atlas-turns'},[counterClockwise,clockwise]);
  const renderPane=make('section',{className:'atlas-visual','aria-label':'3D boundary or facet projection'},[heading,description,camera,controls,turns]);
  const grid=make('div',{className:'atlas-grid'}), fields=make('div',{className:'atlas-fields'});
  const coordinates=make('details',{className:'atlas-coordinates'},[make('summary',{text:'Slice coordinates'}),fields]);
  const total=make('span',{className:'atlas-total'});
  const legend=make('section',{className:'atlas-list','aria-label':'Boundary facet slices'},[
    make('div',{className:'atlas-list-heading'},[make('h2',{text:'Facet atlas'}),total]),
    make('p',{className:'atlas-description atlas-guide',text:'Click a facet to inspect. Circle-drag a grid to turn.'}),grid,coordinates]);
  const host=make('section',{className:'hypercube-atlas',hidden:'','aria-label':dimensions+'-dimensional cube boundary'},[renderPane,legend]);
  main.append(host);

  function schedule(){
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;render();});
  }
  function fit(){
    if(!visible)return;
    const rect=main.getBoundingClientRect();
    const bar=main.querySelector('.hypercube-dimensions')??main.querySelector('.puzzle-switcher');
    const setup=main.querySelector('.lab-setup'), actions=main.querySelector('.lab-actions');
    const phone=rect.width<=700;
    let top=(bar?.getBoundingClientRect().bottom??rect.top+100)-rect.top+12;
    if(setup)top=Math.max(top,setup.getBoundingClientRect().bottom-rect.top+10);
    let bottom=phone?Math.max(46,rect.bottom-(actions?.getBoundingClientRect().top??rect.bottom-80)+9):42;
    // Very short landscapes keep a scrollable atlas instead of hiding it.
    bottom=Math.min(bottom,Math.max(40,rect.height-top-122));
    const right=phone?12:Math.max(12,rect.right-(main.querySelector('.controls')?.getBoundingClientRect().left??rect.right)+12);
    Object.assign(host.style,{top:top+'px',right:right+'px',bottom:bottom+'px'});
  }
  function controlsFor(cube){
    const key=cube.n+'/'+focused;
    if(sliceUIKey===key)return;
    sliceUIKey=key;
    fields.replaceChildren();
    const excluded=focused<0?[]:[focused>>1];
    names.slice(0,dimensions).forEach((name,axis)=>{
      if(excluded.includes(axis))return;
      const input=make('input',{type:'number',min:1,max:cube.n,'aria-label':name+' slice'});
      input.value=slices[axis]+1;
      input.oninput=()=>{if(input.validity.valid&&input.value){slices[axis]=+input.value-1;render();}};
      fields.append(make('label',{text:name},[input]));
    });
  }
  function render(){
    if(!visible||!model)return;
    fit();controlsFor(model);
    const {n}=model, axes=focused<0?[]:facetAxes(dimensions,focused).slice(0,3);
    showOutline.hidden=focused<0;tiltSign.hidden=focused>=0;turns.hidden=focused<0;
    clockwise.disabled=counterClockwise.disabled=!canTurn;
    heading.textContent=focused<0?(dimensions===4?'Tesseract outline':dimensions+'D boundary outline'):'Facet '+signed(focused);
    if(focused<0){
      description.textContent=dimensions===4?'Two cubes connected along W. Labels and sticker slices stay fixed as you orbit.':'Projected boundary edges. The atlas keeps all '+2*dimensions+' original facets separate.';
      paintOutline(camera,dimensions,view);
    }else{
      const count=paintVolume(camera,model,dimensions,focused,axes,slices,colors,view);
      description.textContent=axes.map(i=>names[i]).join(' × ')+' cubical slice'+(count<n?' · '+count+' sampled grid lines per axis':'')+'.';
    }
    total.textContent=`${2*dimensions} facets · ${model.state.length.toLocaleString()} stickers`+(n>64?' · sampled preview':'');
    const key=version+'/'+slices.join(',');
    const repaint=painted!==key;
    painted=key;
    for(const {cell,button,canvas,hint} of cards){
      button.setAttribute('aria-pressed',String(cell===focused));
      const [a,b]=facetAxes(dimensions,cell);
      hint.textContent=names[a]+' × '+names[b];
      if(repaint)paintSlice(canvas,model,dimensions,cell,slices,colors);
    }
  }
  function resetView(){
    Object.assign(view,{yaw:.61,pitch:.45,zoom:1,tilt:0,axis:3});
    axisSelect.value=3;
    schedule();
  }
  function moveFacet(cell,direction){
    if(!model||!canTurn||cell<0)return false;
    return turn(facetTurn(model.n,dimensions,cell),direction);
  }
  clockwise.onclick=()=>moveFacet(focused,-1);
  counterClockwise.onclick=()=>moveFacet(focused,1);
  reset.onclick=resetView;
  showOutline.onclick=()=>{focused=-1;resetView();};
  axisSelect.onchange=()=>{view.axis=Number(axisSelect.value);view.tilt=0;schedule();};
  let drag=null;
  camera.onpointerdown=e=>{drag=[e.clientX,e.clientY];camera.setPointerCapture(e.pointerId);};
  camera.onpointermove=e=>{
    if(!drag)return;
    const x=(e.clientX-drag[0])*.009,y=(e.clientY-drag[1])*.009;drag=[e.clientX,e.clientY];
    if(e.shiftKey&&focused<0)view.tilt+=x;
    else{view.yaw+=x;view.pitch=clamp(view.pitch+y,-1.48,1.48);}
    schedule();
  };
  camera.onpointerup=camera.onpointercancel=()=>{drag=null;};
  camera.onwheel=e=>{e.preventDefault();view.zoom=clamp(view.zoom*Math.exp(-e.deltaY*.001),.6,2.4);schedule();};
  camera.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight')view.yaw+=e.key==='ArrowLeft'?.14:-.14;
    else if(e.key==='ArrowUp'||e.key==='ArrowDown')view.pitch=clamp(view.pitch+(e.key==='ArrowUp'?.14:-.14),-1.48,1.48);
    else if(['+','=','-'].includes(e.key))view.zoom=clamp(view.zoom*(e.key==='-'?.88:1.14),.6,2.4);
    else return;
    e.preventDefault();schedule();
  };
  const resizer=new ResizeObserver(schedule);
  resizer.observe(main);resizer.observe(camera);
  const setup=main.querySelector('.lab-setup'),actions=main.querySelector('.lab-actions');
  if(setup)resizer.observe(setup);if(actions)resizer.observe(actions);
  return {
    toggle(enabled){
      if(visible===enabled)return;
      visible=enabled;host.hidden=!enabled;main.classList.toggle('atlas-active',enabled);
      if(enabled)schedule();
    },
    update(cube,revision,enabled=true){
      model=cube;version=revision;canTurn=enabled;
      if(source!==cube){
        source=cube;slices=Array(dimensions).fill(Math.floor((cube.n-1)/2));painted=null;
        sliceUIKey='';
        cards=Array.from({length:2*dimensions},(_,cell)=>{
          const stripe=make('span',{className:'atlas-swatch'});stripe.style.backgroundColor=colors[cell];
          const label=make('strong',{text:signed(cell)}), hint=make('small',{});
          const canvas=make('canvas',{width:84,height:84,'aria-hidden':'true'});
          const button=make('button',{type:'button',className:'atlas-facet',
            'aria-label':'Inspect facet '+signed(cell),'aria-pressed':'false'},[
            make('span',{className:'atlas-facet-label'},[stripe,label,hint]),canvas]);
          let gesture=null, suppressClick=false;
          button.onpointerdown=event=>{
            if(event.pointerType!=='mouse'||event.button!==0||event.target!==canvas)return;
            const r=canvas.getBoundingClientRect();
            gesture={x:event.clientX,y:event.clientY,cx:r.x+r.width/2,cy:r.y+r.height/2,radius:Math.min(r.width,r.height)/2};
            button.setPointerCapture(event.pointerId);
          };
          button.onpointerup=event=>{
            if(!gesture)return;
            const {x,y,cx,cy,radius}=gesture;gesture=null;
            const dx=event.clientX-x,dy=event.clientY-y,rx=x-cx,ry=y-cy,travel=Math.hypot(dx,dy);
            if(travel<7)return;
            suppressClick=true;
            const tangent=ry*dx-rx*dy;
            if(Math.hypot(rx,ry)>=radius*.18&&Math.abs(tangent)>=radius*travel*.16)moveFacet(cell,Math.sign(tangent));
            setTimeout(()=>{suppressClick=false;},0);
          };
          button.onpointercancel=()=>{gesture=null;suppressClick=false;};
          button.onclick=()=>{if(suppressClick){suppressClick=false;return;}focused=cell;resetView();};
          return {cell,button,canvas,hint};
        });
        grid.replaceChildren(...Array.from({length:dimensions},(_,i)=>make('div',{className:'atlas-pair'},[cards[2*i].button,cards[2*i+1].button])));
      }
      // Sync the browser's next paint with the turn/replay commit.
      schedule();
    },
    reset:resetView,
  };
}
