// Serve the repository root, then run with Playwright and Chromium.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
(async()=> {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  try {
    for(const viewport of [{width:1280,height:820},{width:390,height:844}]) {
      const page=await browser.newPage({viewport}), errors=[];
      page.on('pageerror',error=>errors.push(String(error)));
      const base=process.env.CUBE_LAB_URL || 'http://127.0.0.1:8537/cube-lab';
      await page.goto(base+'/floppy-super-square-1/');
      await page.locator('#turn-speed').fill('100');
      await page.getByRole('button',{name:'Instant scramble'}).click();
      const state=()=>page.locator('#cube-status').textContent();
      const waitState=text=>page.waitForFunction(expected=>document.querySelector('#cube-status').textContent===expected,text,{timeout:10000});
      assert.equal(await state(),'Scrambled');
      await page.getByRole('button',{name:'Solve',exact:true}).click();
      await waitState('Solved');
      await page.getByRole('button',{name:'Reset',exact:true}).click();
      if(process.env.SQUARE_CAPTURE) await page.screenshot({path:'/tmp/floppy-square-'+viewport.width+'.png'});
      const canvas=page.locator('#cube-canvas');
      const box=await canvas.boundingBox();
      const point=await canvas.evaluate(el=>{
        const w=el.clientWidth,mobile=w<=740,start=el.getBoundingClientRect().top;
        const t=mobile?Math.max(100,...Array.from(document.querySelectorAll('.puzzle-switcher,.lab-setup,.setup-dock'),n=>n.getBoundingClientRect().bottom-start+6)):0;
        const room=mobile?Math.max(60,document.querySelector('.moves-dock').getBoundingClientRect().top-start-t):el.clientHeight;
        return [w*(mobile?.5:.42),t+room*.5,Math.min(w*(mobile?.32:.215),room*.37)];
      });
      const drag=async (x,y,dx,dy)=>{
        await page.mouse.move(box.x+x,box.y+y);await page.mouse.down();
        await page.mouse.move(box.x+x+dx,box.y+y+dy,{steps:5});await page.mouse.up();
      };
      // The top face of the movable core cap lies just above the projection origin.
      await drag(point[0]+point[2]*.02,point[1]-point[2]*.22,36,10);
      await waitState('Scrambled');
      assert.equal(await page.locator('#moves-applied').textContent(),'1');
      await page.getByRole('button',{name:'Solve',exact:true}).click();
      await waitState('Solved');
      await page.getByRole('button',{name:'Reset',exact:true}).click();
      // Outside the center cap the same gesture must rotate the ring.
      await drag(point[0]+point[2]*.65,point[1]+point[2]*.17,20,31);
      await waitState('Scrambled');
      assert.equal(await page.locator('#moves-applied').textContent(),'1');
      await page.getByRole('button',{name:'Solve',exact:true}).click();
      await waitState('Solved');
      assert.deepEqual(errors,[]);
      console.log(`Floppy Super Square-1 scramble, solve and drags at ${viewport.width}×${viewport.height}`);
      await page.close();
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
