/* Run with Playwright installed and an HTTP server rooted at the repository.
   BASE_URL=http://127.0.0.1:8571 CHROMIUM_PATH=/path/to/chromium node cube-lab/curvy-copter-times/browser-smoke.cjs */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.BASE_URL??'http://127.0.0.1:8571';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
      const page=await browser.newPage({viewport});
      const errors=[];
      page.on('pageerror',e=>errors.push(String(e)));
      await page.goto(base+'/cube-lab/curvy-copter-times/');
      await page.waitForFunction(()=>document.querySelector('#axis').options.length===20);
      const canvas=page.locator('#puzzle'), bounds=await canvas.boundingBox();
      const x=bounds.x+(viewport.width>740?(bounds.width-275)/2:bounds.width/2),y=bounds.y+bounds.height*(viewport.width>740?.43:.245);
      async function drag(button){
        await page.mouse.move(x,y);
        await page.mouse.down({button});
        await page.mouse.move(x+36,y-25,{steps:8});
        await page.mouse.up({button});
      }
      await page.mouse.click(x,y);
      assert.equal(await page.locator('#moves').textContent(),'0 moves');
      await drag('right');
      assert.equal(await page.locator('#moves').textContent(),'0 moves');
      await page.locator('#view').click();
      await drag('left');
      await page.waitForFunction(()=>document.querySelector('#state').textContent==='Scrambled',{},{timeout:5000});
      assert.equal(await page.locator('#moves').textContent(),'1 move');
      await page.locator('#turn-speed').evaluate(input=>{input.value='120';input.dispatchEvent(new Event('input'));});
      await page.locator('#reset').click();
      await page.locator('#axis').selectOption('12');
      await page.locator('#angle').selectOption('1');
      await page.locator('#turn').click();
      await page.waitForFunction(()=>document.querySelector('#state').textContent==='Scrambled');
      assert.equal(await page.locator('#moves').textContent(),'1 move');
      await page.locator('#reset').click();
      await page.locator('#axis').selectOption('0');
      await page.locator('#angle').selectOption('1');
      await page.locator('#turn').click();
      await page.waitForFunction(()=>document.querySelector('#state').textContent==='Scrambled');
      assert.equal(await page.locator('#moves').textContent(),'1 move');
      await page.locator('#instant-scramble').click();
      await page.waitForFunction(()=>!document.querySelector('#solve').disabled);
      const saved=page.waitForEvent('download');
      await page.locator('#export-state').click();
      const download=await saved;
      await page.locator('#reset').click();
      await page.locator('#state-file').setInputFiles(await download.path());
      await page.waitForFunction(()=>document.querySelector('#state').textContent==='Scrambled');
      assert.equal(await page.locator('#moves').textContent(),'0 moves');
      await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#state').textContent==='Solved',{},{timeout:60000});
      await page.screenshot({path:'/tmp/curvy-copter-times-'+viewport.width+'.png'});
      assert.deepEqual(errors,[]);
      console.log('PASS',viewport.width,'click/orbit do not turn, drag does, fresh import solves and replays');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
