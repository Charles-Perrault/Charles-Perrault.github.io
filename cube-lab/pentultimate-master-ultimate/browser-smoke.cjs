// Run against a local checkout served with python -m http.server.
// Set CHROMIUM to use an existing Chromium build rather than Playwright's.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async()=>{
  const base=process.env.PENTULTIMATE_MASTER_ULTIMATE_URL || 'http://127.0.0.1:8527/cube-lab/';
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
  try{
    const {PentultimateMasterUltimate}=await import('./model.mjs');
    for(const viewport of [{width:1280,height:820},{width:390,height:844},{width:320,height:720}]){
      const page=await browser.newPage({viewport,hasTouch:viewport.width<500});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      await page.goto(base+'pentultimate-master-ultimate/');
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
      const drag=async([x,y],button='left')=>{
        if(viewport.width<500&&button==='left'){
          const cdp=await page.context().newCDPSession(page);
          const touch=(type,px,py)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:px,y:py}]});
          await touch('touchStart',box.x+x,box.y+y);
          for(let k=1;k<=8;k++)await touch('touchMove',box.x+x+k*45/8,box.y+y+k*13/8);
          await touch('touchEnd');return;
        }
        await page.mouse.move(box.x+x,box.y+y);await page.mouse.down({button});
        await page.mouse.move(box.x+x+45,box.y+y+13,{steps:8});await page.mouse.up({button});
      };
      let playable=false;
      for(const pos of colored.slice(0,25)){
        const [x,y]=pos;
        await page.mouse.click(box.x+x,box.y+y);
        assert.equal(await ready(),'Solved');
        await drag(pos,'right');assert.equal(await ready(),'Solved');
        await page.locator('#view').click();
        await drag(pos);
        try{
          await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled',null,{timeout:600});
          playable=true;break;
        }catch{}
        await page.locator('#view').click();
      }
      assert.ok(playable,'Expected direct piece drag to turn');
      await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      await page.getByText('Manual moves',{exact:true}).click();
      await page.getByRole('button',{name:'Turn Middle slice 1',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
      await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      await page.getByText('Manual moves',{exact:true}).click();
      await page.locator('#instant').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
      await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved',null,{timeout:50000});
      const work=new PentultimateMasterUltimate();
      const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
      let seed=1952;
      work.scramble(random,98).forEach(m=>work.turn(m));
      await page.locator('#import-state').setInputFiles({name:'state.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(work.snapshot()))});
      await page.waitForFunction(()=>document.querySelector('#status-message').textContent.startsWith('Imported state'));
      assert.equal(await page.locator('#moves-applied').textContent(),'0');
      await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved',null,{timeout:50000});

      assert.deepEqual(errors,[]);
      if(process.env.PENTULTIMATE_MASTER_ULTIMATE_SHOTS)await page.screenshot({path:`/tmp/pentultimate-${viewport.width}.png`});
      await page.close();
      console.log('PentultimateMasterUltimate drag, orbit, import, worker and replay:',viewport.width,'px passed');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
