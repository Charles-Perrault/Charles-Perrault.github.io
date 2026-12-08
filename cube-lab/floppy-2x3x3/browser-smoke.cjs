// Serve the repo root before invoking this real Chromium smoke.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
  const variants=[['2x3x3','2×3×3',18],['2x2x3','2×2×3',12],['2x2x2','2×2×2',8]];
  const base=process.env.CUBE_LAB_URL||'http://127.0.0.1:8546/cube-lab';
  for(const [mode,label,count] of variants){
   const snapshot=execFileSync(process.execPath,['--input-type=module','-e',`
globalThis.location={search:'?mode=${mode}'};
const {home,scramble,turn}=await import('./model.mjs');
let seed=8294;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
console.log(JSON.stringify(scramble(home(),180,random).reduce(turn,home())));
   `],{cwd:__dirname,encoding:'utf8'}).trim();
   assert.equal(JSON.parse(snapshot).length,count);
   for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
    const page=await browser.newPage({viewport}), errors=[];
    page.on('pageerror', error=>errors.push(String(error)));
    await page.goto(base+'/floppy-2x3x3/?mode='+mode);
    await page.waitForFunction(expected=>document.querySelector('#cube-dimensions').textContent.includes(expected),label);
    assert.equal(await page.locator('#layout').inputValue(),mode);
    await page.locator('#turn-speed').fill('20000');
    const wait=text=>page.waitForFunction(expected=>document.querySelector('#cube-status').textContent===expected,text,{timeout:18000});
    await page.getByRole('button',{name:'Instant scramble'}).click();
    await wait('Scrambled');
    await page.getByRole('button',{name:'Solve',exact:true}).click();
    await wait('Solved');
    await page.getByRole('button',{name:'Reset',exact:true}).click();
    await page.getByText('Manual moves',{exact:true}).click();
    await page.locator('#state-input').fill(snapshot);
    await page.getByRole('button',{name:'Import state'}).click();
    await page.waitForFunction(()=>document.querySelector('#status-message').textContent==='Imported pose validated');
    await page.getByText('Manual moves',{exact:true}).click();
    await page.getByRole('button',{name:'Solve',exact:true}).click();
    await wait('Solved');
    await page.getByRole('button',{name:'Reset',exact:true}).click();
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    if(process.env.VACANCY_CAPTURE)await page.screenshot({path:`/tmp/floppy-vacancy-${mode}-${viewport.width}.png`});
    const canvas=page.locator('#cube-canvas'),box=await canvas.boundingBox();
    const [x,y,unit]=await canvas.evaluate(el=>{
     const w=el.clientWidth,mobile=w<=740,base=el.getBoundingClientRect().top;
     const top=mobile?Math.max(95,...Array.from(document.querySelectorAll('.puzzle-switcher,.setup-dock,.lab-setup'),
       n=>n.getBoundingClientRect().bottom-base+8)):0;
     const room=mobile?Math.max(60,document.querySelector('.moves-dock').getBoundingClientRect().top-base-top):el.clientHeight;
     return [w*(mobile?.5:.42),top+room*.5,Math.min(w*(mobile?.22:.14),room*.20)];
    });
    await page.mouse.move(box.x+x+unit*.23,box.y+y-unit*.47);await page.mouse.down();
    await page.mouse.move(box.x+x+unit*.23+36,box.y+y-unit*.47+24,{steps:5});await page.mouse.up();
    await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='1',null,{timeout:4000});
    await page.getByText('Manual moves',{exact:true}).click();
    await page.getByRole('button',{name:'Show state',exact:true}).click();
    assert.ok(JSON.parse(await page.locator('#state-input').inputValue()).some(pose=>pose!==0));
    await page.getByText('Manual moves',{exact:true}).click();
    await page.getByRole('button',{name:'Solve',exact:true}).click();
    await wait('Solved');
    assert.deepEqual(errors,[]);
    console.log(`Floppy Vacancy ${label} verified at ${viewport.width}×${viewport.height}`);
    await page.close();
   }
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
