// Start a server in the repo root, then run with Playwright installed:
// CHROMIUM=/path/to/chromium node cube-lab/pyraminx-duo-ultimate/browser-smoke.cjs http://127.0.0.1:8522
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox','--disable-webgl']});
  try{
    for(const [variant,route,name] of [
      ['ultimate','pyraminx-duo-ultimate/','Pyraminx Duo Ultimate'],
      ['ii','pyraminx-duo-ii/','Pyraminx Duo II'],
      ['iii','pyraminx-duo-iii/','Pyraminx Duo III'],
    ])for(const width of [1280,390,320]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      await page.goto((process.argv[2]||'http://127.0.0.1:8522')+'/cube-lab/'+route);
      assert.equal(await page.locator('#cube-dimensions').textContent(),name);
      assert.equal(await page.locator('[data-mode="'+variant+'"]').getAttribute('aria-current'),'page');
      const canvas=page.locator('#cube-canvas'),box=await canvas.boundingBox();
      const samples=await canvas.evaluate(c=>{
        const bounds=c.getBoundingClientRect(),ctx=c.getContext('2d'), pixels=[];
        for(let y=Math.floor(bounds.height*.2);y<bounds.height*.8;y+=5)
          for(let x=Math.floor(bounds.width*.3);x<bounds.width*.73;x+=5){
            const [r,g,b,a]=ctx.getImageData(Math.round(x*c.width/bounds.width),Math.round(y*c.height/bounds.height),1,1).data;
            if(a>200&&Math.max(r,g,b)>100)pixels.push([x,y]);
          }
        return pixels;
      });
      assert.ok(samples.length>12,'Pyraminx Duo has rendered stickers');
      const [x,y]=samples.at(Math.floor(samples.length/2));
      const status=page.locator('#cube-status');
      const drag=async button=>{
        await page.mouse.move(box.x+x,box.y+y);
        await page.mouse.down({button});await page.mouse.move(box.x+x+43,box.y+y-17,{steps:8});await page.mouse.up({button});
      };
      await page.mouse.click(box.x+x,box.y+y);
      assert.equal(await status.textContent(),'Solved');
      await drag('right');assert.equal(await status.textContent(),'Solved');
      await page.locator('#view').click();
      await drag('left');
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
      await page.getByText('Import / export state',{exact:true}).click();
      await page.locator('#export-state').click();
      const imported=await page.locator('#state-json').inputValue();
      assert.equal(JSON.parse(imported).paint.length,48);
      await page.locator('#reset').click();
      await page.locator('#state-json').fill(imported);
      await page.locator('#import-state').click();
      assert.equal(await page.locator('#moves-applied').textContent(),'0');
      await page.getByText('Import / export state',{exact:true}).click();
      await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      assert.equal(await page.locator('.solution-panel').isVisible(),true);
      if(width===1280){
        await page.locator('#instant').click();
        assert.equal(await status.textContent(),'Scrambled');
        await page.locator('#solve-instant').click();
        await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved',{},{timeout:45000});
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(errors,[]);
      if(process.env.DUO_ULTIMATE_SCREENSHOTS)await page.screenshot({path:process.env.DUO_ULTIMATE_SCREENSHOTS+'/'+variant+'-'+width+'.png'});
      console.log(variant+' '+width+'px: rendering, click / drag / orbit, history-free import, and solve playback passed');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
