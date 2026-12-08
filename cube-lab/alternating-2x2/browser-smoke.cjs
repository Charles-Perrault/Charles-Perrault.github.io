// Serve the repository root before invoking this real Chromium smoke.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try {
  const {home,scramble,turn}=await import('./model.mjs');
  let seed=8174;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const snapshot=JSON.stringify(scramble(home(),200,random).reduce(turn,home()));
  for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
   const touch=viewport.width<500;
   const page=await browser.newPage({viewport,hasTouch:touch}), errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   const base=process.env.CUBE_LAB_URL||'http://127.0.0.1:8548/cube-lab';
   await page.goto(base+'/alternating-2x2/');
   await page.locator('#turn-speed').fill('20000');
   const wait=text=>page.waitForFunction(expected=>document.querySelector('#cube-status').textContent===expected,text,{timeout:25000});
   async function solve(){await page.getByRole('button',{name:'Solve',exact:true}).click();await wait('Solved');}
   const manual=()=>page.getByText('Manual moves',{exact:true}).click();
   const reset=()=>page.getByRole('button',{name:'Reset',exact:true}).click();
   await page.getByRole('button',{name:'Instant scramble'}).click();
   await wait('Scrambled');await solve();await reset();
   await manual();
   await page.locator('#state-input').fill(snapshot);
   await page.getByRole('button',{name:'Import state'}).click();
   await page.waitForFunction(()=>document.querySelector('#status-message').textContent==='Imported pose validated');
   assert.equal(await page.locator('#moves-applied').textContent(),'0');
   await manual();await solve();await reset();
   if(process.env.ALTERNATING_CAPTURE)await page.screenshot({path:`/tmp/alternating-${viewport.width}.png`});
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const canvas=page.locator('#cube-canvas'),box=await canvas.boundingBox();
   const [start,end]=await canvas.evaluate(async(el,path)=>{
     const {perspectiveCamera}=await import(path+'/perspective-camera.mjs');
     const w=el.clientWidth,h=el.clientHeight,mobile=w<=740,base=el.getBoundingClientRect().top;
     const top=mobile?Math.max(95,...Array.from(document.querySelectorAll('.puzzle-switcher,.setup-dock,.lab-setup'),
       n=>n.getBoundingClientRect().bottom-base+8)):0;
     const room=mobile?Math.max(60,document.querySelector('.moves-dock').getBoundingClientRect().top-base-top):h;
     const view=perspectiveCamera(-2.73,.53,5.7,1,Math.min(w*(mobile?.21:.13),room*(mobile?.165:.15)),w*(mobile?.5:.42),top+room*.5);
     return [view.project([1.15,.68,-1.963]),view.project([1.15-.13,.68+.23,-1.963])];
   },base);
   const tangent=end.map((v,i)=>v-start[i]), length=Math.hypot(...tangent);
   const x=box.x+start[0],y=box.y+start[1],scale=38/length;
   async function drag(dir){
    const target=[x+dir*scale*tangent[0],y+dir*scale*tangent[1]];
    if(!touch){
     await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(...target,{steps:5});await page.mouse.up();
    }else{
     const cdp=await page.context().newCDPSession(page);
     const dispatch=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{x:point[0],y:point[1]}]:[]});
     await dispatch('touchStart',[x,y]);await dispatch('touchMove',target);await dispatch('touchEnd');await cdp.detach();
    }
   }
   await drag(-1);
   assert.equal(await page.locator('#moves-applied').textContent(),'0');
   await drag(1);
   await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='1',null,{timeout:4000});
   await manual();
   await page.getByRole('button',{name:'Show state',exact:true}).click();
   const state=JSON.parse(await page.locator('#state-input').inputValue());
   assert.equal(state.poses.filter(Boolean).length,4);
   assert.equal(state.sense,-1);
   assert.ok(await page.getByRole('button',{name:'U',exact:true}).isDisabled());
   assert.ok(await page.getByRole('button',{name:'U′',exact:true}).isEnabled());
   await manual();
   await drag(1);
   assert.equal(await page.locator('#moves-applied').textContent(),'1');
   await drag(-1);
   await wait('Solved');
   assert.deepEqual(errors,[]);
   console.log(`Alternating 2×2×2 verified at ${viewport.width}×${viewport.height}`);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
