const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',
   args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 const {pieces}=await import('./model.mjs'),{add,average,cross,dot,scale}=await import('../hexashift/solid.mjs');
 try{
  for(const path of ['spherical-tetrahexaminx/'])for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
   const isTouch=viewport.width<680,p=await b.newPage({viewport,hasTouch:isTouch}),errors=[];
   const cdp=isTouch?await p.context().newCDPSession(p):null;
   p.on('pageerror',e=>{errors.push(String(e));console.error(e);});
   const base=process.env.CUBE_LAB_TEST_URL||'http://127.0.0.1:8554/cube-lab/';
   await p.goto(base+path);
   await p.waitForFunction(()=>document.querySelectorAll('.face-buttons button').length===14);
   const canvas=p.locator('#cube-canvas'),box=await canvas.boundingBox();
   assert.ok(await canvas.evaluate(c=>c.getContext('webgl2')));
   assert.equal(await p.locator('#cube-status').textContent(),'Solved');
   assert.equal(await p.locator('.face-buttons button:enabled').count(),14);
   const facing=[Math.sin(.32)*Math.cos(.19),Math.cos(.32)*Math.cos(.19),Math.sin(.19)];
   const right=[Math.cos(.32),-Math.sin(.32),0],up=cross(right,facing),wide=box.width>=680,zoom=wide?2.0:Math.min(1.45,box.width/box.height*2.05);
   const candidates=pieces.flatMap(({center,faces})=>faces.filter(f=>f.color!==null&&dot(f.normal,facing)>.18).map(f=>{
     const point=add(scale(average(f.points),.976),scale(center,.024)),z=4.8-dot(facing,point);
     return {x:box.x+box.width/2+dot(point,right)*zoom*box.height/(2*z),
       y:box.y+(1-(dot(point,up)*zoom+(wide?0:.36*z))/z)*box.height/2,r:Math.hypot(point[0],point[1])};
   })).filter(({y})=>!isTouch||y<380).sort((a,b)=>b.r-a.r).slice(0,100);
   await p.screenshot({path:'/tmp/spherical-tetrahex-start-'+viewport.width+'.png'});
   if(isTouch)await p.touchscreen.tap(candidates[0].x,candidates[0].y);
   else await p.mouse.click(candidates[0].x,candidates[0].y);
   assert.equal(await p.locator('#cube-status').textContent(),'Solved');
   for(const {x,y} of candidates){
    if(cdp){
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
     for(let i=1;i<=6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+36*i/6,y:y+18*i/6}]});
     await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+40,y+24,{steps:6});await p.mouse.up();}
    await p.waitForTimeout(125);
    if(await p.locator('#cube-status').textContent()==='Scrambled')break;
    await p.locator('#view').click();
   }
   await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
   await p.locator('#solve').click();
   await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
   await p.locator('#reset').click();
   await p.locator('#light-scramble-count').fill('3');await p.locator('#light-scramble').click();
   await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
   assert.equal(await p.locator('#moves-applied').textContent(),'3');
   await p.locator('#solve').click();
   await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
   await p.locator('.moves-dock summary').click();
   const tetrahedral=await canvas.screenshot();
   await p.getByRole('button',{name:'X+',exact:true}).click();
   await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
   assert(!tetrahedral.equals(await canvas.screenshot()),'The visible sticker arrangement must change after a Cartesian move');
   await p.locator('#solve').click();
   await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
   assert.deepEqual(errors,[]);
   console.log('Spherical Tetrahexaminx',viewport.width,'drag, WebGL, exact neighboring turn and worker replay passed');
   await p.close();
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
