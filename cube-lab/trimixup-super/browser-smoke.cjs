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
   const base=process.env.CUBE_LAB_URL||'http://127.0.0.1:8542/cube-lab';
   await page.goto(base+'/trimixup-super/');
   await page.locator('#turn-speed').fill('20000');
   const wait=state=>page.waitForFunction(want=>document.querySelector('#cube-status').textContent===want,state,{timeout:45000});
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
   if(process.env.TRIMIXUP_CAPTURE)await page.screenshot({path:'/tmp/trimixup-super-'+viewport.width+'.png'});
   await page.getByText('Manual moves',{exact:true}).click();
   await page.getByRole('button',{name:'Top 40°',exact:true}).click();
   await wait('Scrambled');
   await page.getByText('Manual moves',{exact:true}).click();
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const canvas=page.locator('#cube-canvas'), box=await canvas.boundingBox();
   const [x,y,unit]=await canvas.evaluate(el=>{
    const w=el.clientWidth,mobile=w<=740,base=el.getBoundingClientRect().top;
    const top=mobile?Math.max(95,...Array.from(document.querySelectorAll('.puzzle-switcher,.setup-dock,.lab-setup'),
      n=>n.getBoundingClientRect().bottom-base+8)):0;
    const room=mobile?Math.max(60,document.querySelector('.moves-dock').getBoundingClientRect().top-base-top):el.clientHeight;
    return [w*(mobile?.5:.42),top+room*.5,Math.min(w*(mobile?.35:.21),room*(mobile?.33:.35))];
   });
   if(process.env.TRIMIXUP_CAPTURE)await page.screenshot({path:"/tmp/trimixup-super-turned-"+viewport.width+".png"});
   await page.mouse.move(box.x+x-unit*.4,box.y+y+unit*.40);await page.mouse.down();
   await page.mouse.move(box.x+x-unit*.4+40,box.y+y+unit*.40-10,{steps:4});await page.mouse.up();
   await wait('Scrambled');
   await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='2',null,{timeout:4000});
   await page.getByText('Manual moves',{exact:true}).click();
   await page.getByRole('button',{name:'Show state',exact:true}).click();
   assert.ok(JSON.parse(await page.locator('#state-input').inputValue()).every(pose=>pose<18));
   await page.getByText('Manual moves',{exact:true}).click();
   await page.getByRole('button',{name:'Solve',exact:true}).click();
   await wait('Solved');
   await page.getByRole('button',{name:'Reset',exact:true}).click();
   await page.getByText('Manual moves',{exact:true}).click();
   assert.equal(await page.getByRole('button',{name:'A+ 180°',exact:true}).isDisabled(),false);
   await page.getByRole('button',{name:'Top 40°',exact:true}).click();
   await wait('Scrambled');
   assert.equal(await page.getByRole('button',{name:'A+ 180°',exact:true}).isDisabled(),true);
   await page.getByRole('button',{name:'Top 40°',exact:true}).click({modifiers:['Shift']});
   await wait('Solved');
   await page.getByRole('button',{name:'Reset',exact:true}).click();
   await page.getByText('Manual moves',{exact:true}).click();
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const after=await canvas.boundingBox();
   if(process.env.TRIMIXUP_CAPTURE) {
     await page.screenshot({path:'/tmp/trimixup-super-aligned-'+viewport.width+'.png'});
     console.log('coordinates', viewport, x,y,after, await page.evaluate(([a,b])=>document.elementFromPoint(a,b)?.outerHTML.slice(0,80),[after.x+x+15,after.y+y+30]));
   }
   await page.mouse.move(after.x+x+15,after.y+y+30);await page.mouse.down();
   await page.mouse.move(after.x+x+17,after.y+y+68,{steps:4});await page.mouse.up();
   await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='1',null,{timeout:4000});
   await page.getByText('Manual moves',{exact:true}).click();
   await page.getByRole('button',{name:'Show state',exact:true}).click();
   assert.ok(JSON.parse(await page.locator('#state-input').inputValue()).some(pose=>pose>=18));
   await page.getByText('Manual moves',{exact:true}).click();
   await page.getByRole('button',{name:'Solve',exact:true}).click();
   await wait('Solved');
   assert.deepEqual(errors,[]);
   console.log(`Trimixup Super verified at ${viewport.width}×${viewport.height}`);
   await page.close();
  }
 } finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
