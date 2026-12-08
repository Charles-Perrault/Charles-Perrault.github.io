// Serve the repository root before invoking this real Chromium smoke.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try {
  const {home,scramble,turn,tracks}=await import('./model.mjs');
  let seed=8174;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const snapshot=JSON.stringify(scramble(home(),200,random).reduce(turn,home()));
  for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
   const touch=viewport.width<500;
   const page=await browser.newPage({viewport,hasTouch:touch}), errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   const base=process.env.CUBE_LAB_URL||'http://127.0.0.1:8548/cube-lab';
   await page.goto(base+'/volleyball/');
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
   if(process.env.VOLLEY_CAPTURE)await page.screenshot({path:`/tmp/volleyball-${viewport.width}.png`});
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const canvas=page.locator('#cube-canvas'),box=await canvas.boundingBox();
   async function drag(slot,id){
    const [start,end]=await canvas.evaluate(async(el,{path,slot,id})=>{
     const {perspectiveCamera}=await import(path+'/perspective-camera.mjs');
     const {moves,slots}=await import(path+'/volleyball/model.mjs');
     const w=el.clientWidth,h=el.clientHeight,mobile=w<=740,base=el.getBoundingClientRect().top;
     const top=mobile?Math.max(95,...Array.from(document.querySelectorAll('.puzzle-switcher,.setup-dock,.lab-setup'),
       n=>n.getBoundingClientRect().bottom-base+8)):0;
     const room=mobile?Math.max(60,document.querySelector('.moves-dock').getBoundingClientRect().top-base-top):h;
     const view=perspectiveCamera(.47,.55,3.3,1,Math.min(w*(mobile?.212:.105),room*(mobile?.235:.18)),w*(mobile?.5:.42),top+room*.5);
     const [x,y,z]=slots[slot], q=id===0?[x,z+.13*y,-y+.13*z]:id===2?[x+.13*z,z-.13*x,-y]:[x-.13*y,z,-y-.13*x];
     return [view.project([x,z,-y]),view.project(q)];
    },{path:base,slot,id});
    const tangent=end.map((v,i)=>v-start[i]), length=Math.hypot(...tangent);
    const x=box.x+start[0],y=box.y+start[1],scale=37/length;
    const target=[x+scale*tangent[0],y+scale*tangent[1]];
    if(!touch){
     await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(...target,{steps:5});await page.mouse.up();
    }else{
     const cdp=await page.context().newCDPSession(page);
     const dispatch=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{x:point[0],y:point[1]}]:[]});
     await dispatch('touchStart',[x,y]);await dispatch('touchMove',target);await dispatch('touchEnd');await cdp.detach();
    }
   }
   function applied(n){return page.waitForFunction(n=>document.querySelector('#moves-applied').textContent===String(n),n,{timeout:4000});}
   async function state(){
    await manual();await page.getByRole('button',{name:'Show state',exact:true}).click();
    const value=JSON.parse(await page.locator('#state-input').inputValue());await manual();return value;
   }
   let expected=home(),count=0;
   for(const [slot,id] of [[tracks[0][1],0],[tracks[1][11],2],[tracks[2][0],4]]){
    await page.evaluate(()=>window.scrollTo(0,0));
    await drag(slot,id);await applied(++count);
    expected=turn(expected,id);
    assert.deepEqual(await state(),expected);
   }
   await solve();
   assert.deepEqual(errors,[]);
   console.log(`Volleyball verified at ${viewport.width}×${viewport.height}`);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
