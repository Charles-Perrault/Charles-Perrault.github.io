// Run against a local HTTP server rooted at the repository.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try {
  const checks=[['base','BiCopter'],['ban1','BiCopter Ban1'],['ban2','BiCopter Ban2'],['plus','BiCopter Plus']];
  {
    const page=await browser.newPage();
    const base=process.env.CUBE_LAB_URL||'http://127.0.0.1:8539/cube-lab';
    for(const [variant] of checks.slice(1)){
      await page.goto(base+'/bicopter/?variant='+variant);
      assert.equal(await page.locator('#cube-dimensions').textContent(),'BiCopter');
    }
    await page.close();
  }
  for(const [variant,title] of process.env.BICOPTER_BASE_ONLY ? checks.slice(0,1) : checks)
  for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
   const page=await browser.newPage({viewport}),errors=[];
   page.on('pageerror',error=>errors.push(String(error)));
   const base=process.env.CUBE_LAB_URL||'http://127.0.0.1:8539/cube-lab';
   await page.addInitScript(()=>{
     let seed=0x0bc29;
     Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   });
   await page.goto(base+'/bicopter/?variant='+variant+(variant!=='base'?'&research=1':''));
   assert.equal(await page.locator('#cube-dimensions').textContent(),title+(variant!=='base'?' · Research':''));
   await page.locator('#turn-speed').fill('20000');
   const wait=state=>page.waitForFunction(want=>document.querySelector('#cube-status').textContent===want,state,{timeout:25000});
   await page.getByRole('button',{name:'Instant scramble'}).click();
   await wait('Scrambled');
   await page.getByRole('button',{name:'Solve',exact:true}).click();
   await wait('Solved');
   await page.getByRole('button',{name:'Reset',exact:true}).click();
   if(process.env.BICOPTER_CAPTURE)await page.screenshot({path:'/tmp/bicopter-'+variant+'-'+viewport.width+'.png'});
   const canvas=page.locator('#cube-canvas'), box=await canvas.boundingBox();
   const [x,y]=await canvas.evaluate(el=>{
    const w=el.clientWidth,mobile=w<=740,base=el.getBoundingClientRect().top;
    const top=mobile?Math.max(95,...Array.from(document.querySelectorAll('.puzzle-switcher,.setup-dock,.lab-setup'),
      n=>n.getBoundingClientRect().bottom-base+8)):0;
    const room=mobile?Math.max(60,document.querySelector('.moves-dock').getBoundingClientRect().top-base-top):el.clientHeight;
    return [w*(mobile?.5:.42),top+room*.5];
   });
   await page.mouse.move(box.x+x+9,box.y+y+8);await page.mouse.down();
   await page.mouse.move(box.x+x+49,box.y+y-18,{steps:4});await page.mouse.up();
   await wait('Scrambled');
   assert.equal(await page.locator('#moves-applied').textContent(),'1');
   await page.getByRole('button',{name:'Solve',exact:true}).click();
   await wait('Solved');
   assert.deepEqual(errors,[]);
   console.log(`${title} verified at ${viewport.width}×${viewport.height}`);
   await page.close();
  }
 } finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
