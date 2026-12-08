// Run against a local HTTP server rooted at the repository.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try {
  const {home, scramble, turn}=await import('./model.mjs');
  let seed=8294;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const snapshot=JSON.stringify(scramble(home(),180,random).reduce(turn,home()));
  for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
   const page=await browser.newPage({viewport}),errors=[];
   page.on('pageerror',error=>errors.push(String(error)));
   const base=process.env.CUBE_LAB_URL||'http://127.0.0.1:8544/cube-lab';
   await page.goto(base+'/triangular-circle-floppy-prism/');
   await page.locator('#turn-speed').fill('20000');
   const wait=state=>page.waitForFunction(want=>document.querySelector('#cube-status').textContent===want,state,{timeout:25000});
   await page.getByRole('button',{name:'Instant scramble'}).click();
   await wait('Scrambled');
   await page.getByRole('button',{name:'Solve',exact:true}).click();
   await wait('Solved');
   await page.getByRole('button',{name:'Reset',exact:true}).click();
   await page.getByText('Manual moves',{exact:true}).click();
   await page.locator('#state-input').fill(snapshot);
   await page.getByRole('button',{name:'Import state'}).click();
   await page.waitForFunction(()=>document.querySelector('#status-message').textContent==='Imported pose validated');
   assert.equal(await page.locator('#moves-applied').textContent(),'0');
   await page.getByText('Manual moves',{exact:true}).click();
   await page.getByRole('button',{name:'Solve',exact:true}).click();
   await wait('Solved');
   await page.getByRole('button',{name:'Reset',exact:true}).click();
   if(process.env.CIRCLE_FLOPPY_CAPTURE)await page.screenshot({path:'/tmp/triangular-circle-floppy-prism-'+viewport.width+'.png'});
   const canvas=page.locator('#cube-canvas'), box=await canvas.boundingBox();
   const [x,y,unit]=await canvas.evaluate(el=>{
    const w=el.clientWidth,mobile=w<=740,base=el.getBoundingClientRect().top;
    const top=mobile?Math.max(95,...Array.from(document.querySelectorAll('.puzzle-switcher,.setup-dock,.lab-setup'),
      n=>n.getBoundingClientRect().bottom-base+8)):0;
    const room=mobile?Math.max(60,document.querySelector('.moves-dock').getBoundingClientRect().top-base-top):el.clientHeight;
    return [w*(mobile?.5:.42),top+room*.5,Math.min(w*(mobile?.43:.22),room*(mobile?.38:.35))];
   });
   await page.mouse.move(box.x+x+unit*.40,box.y+y+unit*.33);await page.mouse.down();
   await page.mouse.move(box.x+x+unit*.40+39,box.y+y+unit*.33+4,{steps:5});await page.mouse.up();
   await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='1',null,{timeout:4000});
   await page.getByText('Manual moves',{exact:true}).click();
   await page.getByRole('button',{name:'Show state',exact:true}).click();
   let poses=JSON.parse(await page.locator('#state-input').inputValue());
   assert.ok(poses.slice(0,7).some(pose=>pose!==0)&&poses.slice(7).every(pose=>pose===0));
   await page.getByText('Manual moves',{exact:true}).click();
   await page.getByRole('button',{name:'Solve',exact:true}).click();
   await wait('Solved');
   await page.getByRole('button',{name:'Reset',exact:true}).click();
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   await page.mouse.move(box.x+x+unit*.26,box.y+y-unit*.18);await page.mouse.down();
   await page.mouse.move(box.x+x+unit*.26+13,box.y+y-unit*.18+38,{steps:5});await page.mouse.up();
   await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='1',null,{timeout:4000});
   await page.getByText('Manual moves',{exact:true}).click();
   await page.getByRole('button',{name:'Show state',exact:true}).click();
   poses=JSON.parse(await page.locator('#state-input').inputValue());
   assert.ok(poses.slice(7).some(pose=>pose>=3));
   await page.getByText('Manual moves',{exact:true}).click();
   await page.getByRole('button',{name:'Solve',exact:true}).click();
   await wait('Solved');
   assert.deepEqual(errors,[]);
   console.log(`Triangular Circle Floppy Prism verified at ${viewport.width}×${viewport.height}`);
   await page.close();
  }
 } finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
