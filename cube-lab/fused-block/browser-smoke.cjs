// With Playwright installed and a static server running in the repository:
// CHROMIUM=/path/to/chromium node cube-lab/fused-block/browser-smoke.cjs http://127.0.0.1:8526
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox','--disable-webgl']});
  try{
    for(const [slug,name,stripes] of [['fused-block','Fused Block',false],['fused-3-stripes','Fused, 3 Stripes',true]])
    for(const width of [1280,390,320]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      await page.goto((process.argv[2]||'http://127.0.0.1:8526')+'/cube-lab/'+slug+'/');
      assert.equal(await page.locator('#cube-dimensions').textContent(),name);
      const status=page.locator('#cube-status'),canvas=page.locator('#cube-canvas');
      const controls=page.getByText('Manual moves',{exact:true});
      await controls.click();
      for(const [face,legal] of [['L',false],['U',false],['B',false],['R',true],['D',stripes],['F',true]])
        assert.equal(await page.getByRole('button',{name:'Turn '+face+' face'}).isEnabled(),legal);
      await controls.click();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const [left,up,sample]=await canvas.evaluate((c,yaw)=>{
        const rect=c.getBoundingClientRect(),w=rect.width,h=rect.height,pitch=.38,distance=5.8;
        const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
        const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=[-Math.sin(pitch)*Math.sin(yaw),Math.cos(pitch),-Math.sin(pitch)*Math.cos(yaw)];
        const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
        const corners=[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>[x,y,z])));
        let zoom=2.65,offsetY=0;
        if(w<680){
          const top=document.querySelector('.setup-dock').getBoundingClientRect().bottom-rect.top+8;
          const bottom=document.querySelector('.action-dock').getBoundingClientRect().top-rect.top-10;
          const extents=corners.map(p=>dot(p,up)/(distance-dot(p,look))),lo=Math.min(...extents),hi=Math.max(...extents);
          zoom=Math.min(1.9,w/h*2.52,Math.max(55,bottom-top)*2/(h*(hi-lo)));
          offsetY=1-(top+Math.max(55,bottom-top)/2)*2/h-(hi+lo)*zoom/2;
        }
        const project=p=>{const z=distance-dot(p,look);return [rect.left+w/2+dot(p,right)*zoom*h/(2*z),rect.top+(1-offsetY)*h/2-dot(p,up)*zoom*h/(2*z)];};
        const l=project([.16,1,.15]),ctx=c.getContext('2d');
        const points=[0,.20,.59,-.20,-.59];
        for(const x of points)for(const z of points){
          const u=project([x,z,1]);
          const sample=Array.from(ctx.getImageData(Math.round((u[0]-rect.left)*c.width/w),Math.round((u[1]-rect.top)*c.height/h),1,1).data);
          if(sample[3]>200&&sample[0]>120&&sample[1]>120&&sample[2]>100)return [l,u,sample];
        }
        throw Error('Rendered F sticker not found');
      },.66);
      assert.ok(sample[3]>200&&Math.max(...sample.slice(0,3))>110,'rendered an actual colored sticker');
      const drag=async(from,button='left')=>{
        await page.mouse.move(...from);await page.mouse.down({button});
        await page.mouse.move(from[0]+34,from[1]+12,{steps:7});await page.mouse.up({button});
      };
      await page.mouse.click(...up);
      assert.equal(await status.textContent(),'Solved');
      await drag(left);
      assert.match(await page.locator('#status-message').textContent(),/U turn blocked/i);
      await drag(up,'right');
      assert.equal(await status.textContent(),'Solved');
      await page.locator('#view').click();
      await drag(up);
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
      await page.getByText('Import / export state',{exact:true}).click();
      await page.locator('#export-state').click();
      const snapshot=await page.locator('#state-json').inputValue();
      assert.equal(JSON.parse(snapshot).length,54);
      await page.locator('#reset').click();
      await page.locator('#state-json').fill(snapshot);
      await page.locator('#import-state').click();
      assert.equal(await page.locator('#moves-applied').textContent(),'0');
      await page.getByText('Import / export state',{exact:true}).click();
      await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      assert.ok(await page.locator('.solution-panel').isVisible());
      if(width===1280){
        await page.locator('#instant').click();await page.locator('#solve-instant').click();
        await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(errors,[]);
      if(process.env.FUSED_BLOCK_STRIPES_SCREENSHOTS)await page.screenshot({path:process.env.FUSED_BLOCK_STRIPES_SCREENSHOTS+'/'+slug+'-'+width+'.png'});
      console.log(slug+' '+width+'px: rendering, legal/blocked drag, orbit, import, and solved playback passed');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
