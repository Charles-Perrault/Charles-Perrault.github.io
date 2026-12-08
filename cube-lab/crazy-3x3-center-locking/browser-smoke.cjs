// CHROMIUM=/path/to/chromium node browser-smoke.cjs [http://localhost:8752]
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const width of [1280,390]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
      await page.goto((process.argv[2]||'http://127.0.0.1:8752')+'/cube-lab/crazy-3x3-center-locking/');
      const expect=(selector,text)=>page.waitForFunction(([id,t])=>document.querySelector(id)?.textContent===t,[selector,text]);
      await expect('#cube-status','Solved');
      await page.screenshot({path:'/tmp/crazy-lock-'+width+'.png'});
      const {from,to}=await page.locator('#cube-canvas').evaluate(c=>{
        const {left,top,width:w,height:h}=c.getBoundingClientRect(),yaw=.58,pitch=.51;
        const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
        const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.sin(pitch)*Math.cos(yaw)];
        const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),zoom=w>=680?2.65:Math.min(1.85,w/h*1.48);
        const project=p=>{const z=5.4-dot(p,look);return [left+w/2+dot(p,right)*zoom*h/(2*z),top+(w>=680?.50:.275)*h-dot(p,up)*zoom*h/(2*z)];};
        const from=project([-.71,0,1.002]);return {from,to:[from[0],from[1]-27]};
      });
      await page.mouse.click(...from);
      await expect('#moves-applied','0');
      await page.mouse.move(...from);await page.mouse.down();await page.mouse.move(...to,{steps:7});await page.mouse.up();
      await expect('#moves-applied','1');
      await page.locator('#solve').click();
      await expect('#cube-status','Solved');
      await page.locator('#instant').click();
      await expect('#cube-status','Scrambled');
      await page.getByText('Import / export state',{exact:true}).click();
      await page.locator('#export-state').click();
      assert.equal(JSON.parse(await page.locator('#state-json').inputValue()).inner.length,24);
      await page.locator('#reset').click();
      await expect('#cube-status','Solved');
      await page.locator('#import-state').click();
      await expect('#cube-status','Scrambled');
      await expect('#moves-applied','0');
      await page.locator('#solve-instant').click();
      await expect('#cube-status','Solved');
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,'desktop/mobile drag, animated solve, state-only full solve passed');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
