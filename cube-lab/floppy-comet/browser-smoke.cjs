const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',
    args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const {createPuzzle,add,dot,cross,scale}=await import('./model.mjs');
  try{
    for(const [variant,path] of [['classic','floppy-comet/'],['plus','floppy-comet-plus/']]) {
      for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
        const p=await b.newPage({viewport}), errors=[];
        p.on('pageerror',e=>errors.push(String(e)));
        const base=process.env.CUBE_LAB_TEST_URL||'http://127.0.0.1:8546/cube-lab/';
        await p.goto(base+path);
        const puzzle=createPuzzle(variant), canvas=p.locator('#cube-canvas');
        await p.waitForFunction(n=>document.querySelectorAll('.face-buttons button').length===n,puzzle.axes.length);
        const box=await canvas.boundingBox();
        assert.ok(await canvas.evaluate(c=>c.getContext('webgl2')));
        assert.equal(await p.locator('#cube-status').textContent(),'Solved');
        const facing=[Math.sin(.64)*Math.cos(.85),Math.cos(.64)*Math.cos(.85),Math.sin(.85)],
          right=[Math.cos(.64),-Math.sin(.64),0],up=cross(right,facing);
        const wide=box.width>=680,zoom=wide?1.75:Math.min(1.6,box.width/box.height*2.5);
        const point=puzzle.pieces.find(({index,center})=>puzzle.capture(puzzle.home(),0).includes(index)&&center[1]>.16).center;
        const target=add(point,[0,0,.988*puzzle.config.h]),z=4.8-dot(facing,target);
        const x=box.x+box.width/2+dot(target,right)*zoom*box.height/(2*z);
        const y=box.y+(1-(dot(target,up)*zoom+(wide?0:.24*z))/z)*box.height/2;
        await p.mouse.click(x,y);
        assert.equal(await p.locator('#cube-status').textContent(),'Solved');
        await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+43,y+30,{steps:7});await p.mouse.up();
        await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
        await p.locator('#solve').click();await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
        await p.locator('#reset').click();
        await p.locator('#light-scramble-count').fill('3');await p.locator('#light-scramble').click();
        await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
        assert.equal(await p.locator('#moves-applied').textContent(),'3');
        await p.locator('#solve').click();await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
        assert.deepEqual(errors,[]);
        console.log(variant,viewport.width,'direct drag, light scramble, worker and replay passed');
        await p.screenshot({path:'/tmp/floppy-comet-'+variant+'-'+viewport.width+'.png'});
        await p.close();
      }
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
