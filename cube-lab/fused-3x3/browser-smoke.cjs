// With Playwright installed, serve the repository root at the selected URL.
// CHROMIUM=/path/to/chromium node cube-lab/fused-3x3/browser-smoke.cjs http://127.0.0.1:8527
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox','--disable-webgl']});
  try{
    for(const width of [1280,390,320]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      await page.goto((process.argv[2]||'http://127.0.0.1:8527')+'/cube-lab/fused-3x3/');
      const status=page.locator('#cube-status'),canvas=page.locator('#cube-canvas');
      await page.waitForFunction(()=>document.querySelectorAll('#slices button').length===6);
      const [a,b]=await canvas.evaluate(async c=>{
        const model=await import('./model.mjs'),rect=c.getBoundingClientRect(),w=rect.width,h=rect.height,yaw=.66,pitch=.38,distance=8.2;
        const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
        const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=[-Math.sin(pitch)*Math.sin(yaw),Math.cos(pitch),-Math.sin(pitch)*Math.cos(yaw)];
        const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
        const corners=[-2,2].flatMap(x=>[-2,2].flatMap(y=>[-2,2].map(z=>[x,y,z])));
        let zoom=2.20,offsetY=0;
        if(w<680){
          const top=document.querySelector('.setup-dock').getBoundingClientRect().bottom-rect.top+8;
          const bottom=document.querySelector('.action-dock').getBoundingClientRect().top-rect.top-10;
          const extents=corners.map(p=>dot(p,up)/(distance-dot(p,look))),lo=Math.min(...extents),hi=Math.max(...extents);
          zoom=Math.min(1.9,w/h*2.52,Math.max(55,bottom-top)*2/(h*(hi-lo)));
          offsetY=1-(top+Math.max(55,bottom-top)/2)*2/h-(hi+lo)*zoom/2;
        }
        const project=p=>{const z=distance-dot(p,look);return [rect.left+w/2+dot(p,right)*zoom*h/(2*z),rect.top+(1-offsetY)*h/2-dot(p,up)*zoom*h/(2*z)];};
        const ctx=c.getContext('2d');
        return [0,1].map(core=>{
          for(const y of [.2,-.18,0,.72,-.68])for(const z of [.2,-.19,0,.71,-.65]){
            const point=project(model.world([1.5,y,z],core));
            const [r,g,b,a]=ctx.getImageData(Math.round((point[0]-rect.left)*c.width/w),Math.round((point[1]-rect.top)*c.height/h),1,1).data;
            if(a>200&&(core===0?Math.min(r,g,b)>125:r>g+30&&g>b+25))return point;
          }
          throw Error('Rendered far-face sticker not found for chamber '+core);
        });
      });
      const drag=async(from,button='left')=>{
        await page.mouse.move(...from);await page.mouse.down({button});
        await page.mouse.move(from[0]+35,from[1]+17,{steps:7});await page.mouse.up({button});
      };
      await page.mouse.click(...a);assert.equal(await status.textContent(),'Solved');
      await drag(b,'right');assert.equal(await status.textContent(),'Solved');
      await page.locator('#view').click();
      await drag(a);
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
      const details=page.getByText('Import / export state',{exact:true});
      const identity=Array.from({length:54},(_,i)=>i);
      await details.click();
      await page.locator('#export-state').click();
      let snapshot=JSON.parse(await page.locator('#state-json').inputValue());
      assert.notDeepEqual(snapshot[0],identity);
      assert.deepEqual(snapshot[1],identity);
      await details.click();
      await page.locator('#view').click();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await drag(b);
      await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='2');
      await details.click();await page.locator('#export-state').click();
      snapshot=JSON.parse(await page.locator('#state-json').inputValue());
      assert.notDeepEqual(snapshot[0],identity);assert.notDeepEqual(snapshot[1],identity);
      await page.locator('#reset').click();
      await page.locator('#state-json').fill(JSON.stringify(snapshot));await page.locator('#import-state').click();
      assert.equal(await page.locator('#moves-applied').textContent(),'0');
      await details.click();await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      if(width<680){
        assert.equal(await page.locator('.solution-panel').isVisible(),false);
        await page.locator('#toggle-solution').click();
        assert.ok(await page.locator('.solution-panel').isVisible());
        await page.locator('#toggle-solution').click();
      }else assert.ok(await page.locator('.solution-panel').isVisible());
      if(width===1280){
        await page.locator('#instant').click();await page.locator('#solve-instant').click();
        await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(errors,[]);
      if(process.env.FUSED3_SCREENSHOTS)await page.screenshot({path:process.env.FUSED3_SCREENSHOTS+'/'+width+'.png'});
      console.log(width+'px: both chamber drags, orbit, history-free import, animated and instant solve passed');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
