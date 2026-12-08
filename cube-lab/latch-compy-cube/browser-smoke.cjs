// Run against a local checkout served with python -m http.server.
// Set CHROMIUM to use an existing Chromium build rather than Playwright's.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async()=>{
  const base=process.env.LATCH_COMPY_URL || 'http://127.0.0.1:8527/cube-lab/latch-compy-cube/';
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
  try{
    for(const viewport of [{width:1280,height:820},{width:390,height:844},{width:320,height:720}]){
      const page=await browser.newPage({viewport});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      await page.goto(base);
      await page.waitForFunction(()=>!document.querySelector('#instant').disabled);
      await page.locator('#turn-speed').fill('1000');
      const canvas=page.locator('#cube-canvas');
      const box=await canvas.boundingBox();
      const colored=await canvas.evaluate(c=>{
        const ctx=c.getContext('2d'),b=c.getBoundingClientRect();
        const pixels=ctx.getImageData(0,0,c.width,c.height).data;
        const out=[];
        for(let y=Math.floor(b.height*.32);y<b.height*.69;y+=11)
          for(let x=Math.floor(b.width*.18);x<b.width*.72;x+=11){
            const p=(Math.round(y*c.height/b.height)*c.width+Math.round(x*c.width/b.width))*4;
            if(pixels[p+3]>200&&Math.max(pixels[p],pixels[p+1],pixels[p+2])>120)out.push([x,y]);
          }
        return out.filter((_,i)=>i%3===0);
      });
      assert.ok(colored.length,'Expected rendered colored stickers');
      const ready=()=>page.locator('#cube-status').textContent();
      const drag=async([x,y],button='left',dx=45,dy=13)=>{
        await page.mouse.move(box.x+x,box.y+y);await page.mouse.down({button});
        await page.mouse.move(box.x+x+dx,box.y+y+dy,{steps:8});await page.mouse.up({button});
      };
      let playable=false;
      for(const pos of colored.slice(0,28)){
        const [x,y]=pos;
        await page.mouse.click(box.x+x,box.y+y);
        assert.equal(await ready(),'Solved');
        await drag(pos,'right');assert.equal(await ready(),'Solved');
        await page.locator('#view').click();
        for(const [dx,dy] of [[45,13],[-45,-13],[7,45],[-7,-45]]){
          await drag(pos,'left',dx,dy);
          try {
            await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled',null,{timeout:135});
            playable=true;break;
          } catch {}
          await page.locator('#view').click();
        }
        if(playable)break;
      }
      assert.ok(playable,'Expected direct piece drag to turn');
      const undo=page.getByRole('button',{name:'Reverse scramble'});
      if(await undo.count()){
        await undo.click();
        await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
        await drag(colored[0],'right');
        await page.locator('#view').click();
        await page.locator('#instant').click();
      }
      await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      await page.locator('#instant').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
      await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved',null,{timeout:20000});
      assert.deepEqual(errors,[]);
      if(process.env.LATCH_SHOTS)await page.screenshot({path:'/tmp/latchcompy-'+viewport.width+'.png'});
      await page.close();
      console.log('Latch Compy drag vs orbit, actual worker/replay:',viewport.width,'px passed');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
