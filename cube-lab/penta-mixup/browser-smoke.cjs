const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',
   args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 const {makePuzzle}=await import('./model.mjs'),{add,average,cross,dot,scale}=await import('../hexashift/solid.mjs');
 try{
  for(const [variant,path] of [['regular','penta-mixup/'],['wall','penta-mixup-wall/']])for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
   const p=await b.newPage({viewport}),errors=[];
   p.on('pageerror',e=>{errors.push(String(e));console.error(e);});
   const base=process.env.CUBE_LAB_TEST_URL||'http://127.0.0.1:8554/cube-lab/';
   await p.goto(base+path);
   await p.waitForFunction(()=>document.querySelectorAll('.face-buttons button').length===8);
   const canvas=p.locator('#cube-canvas'),box=await canvas.boundingBox();
   assert.ok(await canvas.evaluate(c=>c.getContext('webgl2')));
   assert.equal(await p.locator('#cube-status').textContent(),'Solved');
   assert.equal(await p.locator('.face-buttons button:enabled').count(),variant==='regular'?8:3);
   const puzzle=makePuzzle(variant),facing=[Math.sin(.64)*Math.cos(.85),Math.cos(.64)*Math.cos(.85),Math.sin(.85)];
   const right=[Math.cos(.64),-Math.sin(.64),0],up=cross(right,facing),wide=box.width>=680,zoom=wide?1.75:Math.min(1.6,box.width/box.height*2.5);
   const candidates=puzzle.pieces.flatMap(({center,faces})=>faces.filter(f=>f.color===6).map(f=>{
     const point=add(scale(average(f.points),.976),scale(center,.024)),z=4.8-dot(facing,point);
     return {x:box.x+box.width/2+dot(point,right)*zoom*box.height/(2*z),
       y:box.y+(1-(dot(point,up)*zoom+(wide?0:.24*z))/z)*box.height/2,r:Math.hypot(point[0],point[1])};
   })).sort((a,b)=>b.r-a.r);
   await p.screenshot({path:'/tmp/penta-mixup-start-'+variant+'-'+viewport.width+'.png'});
   await p.mouse.click(candidates[0].x,candidates[0].y);
   assert.equal(await p.locator('#cube-status').textContent(),'Solved');
   for(const {x,y} of candidates){
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+40,y+24,{steps:6});await p.mouse.up();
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
   if(variant==='wall'){
    await p.locator('.moves-dock summary').click();
    await p.getByRole('button',{name:'M 18°',exact:true}).click();
    await p.waitForFunction(()=>document.querySelectorAll('.face-buttons button:enabled').length===8);
    await p.getByRole('button',{name:'A2',exact:true}).click();
    await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
    await p.locator('#solve').click();
    await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
   }
   assert.deepEqual(errors,[]);
   console.log(variant,viewport.width,'drag, WebGL, exact neighboring turn and worker replay passed');
   await p.close();
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
