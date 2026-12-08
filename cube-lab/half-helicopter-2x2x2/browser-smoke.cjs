// Serve the repository root before invoking this real Chromium smoke.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try {
  const {home,scramble,turn}=await import('./model.mjs');
  let seed=8174;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const snapshot=JSON.stringify(scramble(home(),180,random).reduce(turn,home()));
  for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
   const page=await browser.newPage({viewport}), errors=[];
   page.on('pageerror',err=>errors.push(String(err)));
   const base=process.env.CUBE_LAB_URL||'http://127.0.0.1:8547/cube-lab';
   await page.goto(base+'/half-helicopter-2x2x2/');
   await page.locator('#turn-speed').fill('20000');
   const wait=text=>page.waitForFunction(expected=>document.querySelector('#cube-status').textContent===expected,text,{timeout:20000});
   async function solve(){await page.getByRole('button',{name:'Solve',exact:true}).click();await wait('Solved');}
   const manual=()=>page.getByText('Manual moves',{exact:true}).click();
   const reset=()=>page.getByRole('button',{name:'Reset',exact:true}).click();
   await page.getByRole('button',{name:'Instant scramble'}).click();
   await wait('Scrambled');await solve();await reset();
   await manual();
   assert.equal(await page.getByRole('button',{name:'X+Y− 180°',exact:true}).isDisabled(),false);
   assert.equal(await page.getByRole('button',{name:'X+Z+ 180°',exact:true}).isDisabled(),true);
   await page.locator('#state-input').fill(snapshot);
   await page.getByRole('button',{name:'Import state'}).click();
   await page.waitForFunction(()=>document.querySelector('#status-message').textContent==='Imported pose validated');
   assert.equal(await page.locator('#moves-applied').textContent(),'0');
   await manual();await solve();await reset();
   if(process.env.HALF_HELI_CAPTURE)await page.screenshot({path:`/tmp/half-helicopter-${viewport.width}.png`});
   const canvas=page.locator('#cube-canvas');
   async function drag(point,axis) {
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const box=await canvas.boundingBox();
    const [start,end]=await canvas.evaluate(async(el,[point,axis,path])=>{
     const {perspectiveCamera}=await import(path+'/perspective-camera.mjs');
     const w=el.clientWidth,h=el.clientHeight,mobile=w<=740,base=el.getBoundingClientRect().top;
     const top=mobile?Math.max(95,...Array.from(document.querySelectorAll('.puzzle-switcher,.setup-dock,.lab-setup'),
       n=>n.getBoundingClientRect().bottom-base+8)):0;
     const room=mobile?Math.max(60,document.querySelector('.moves-dock').getBoundingClientRect().top-base-top):h;
     const view=perspectiveCamera(.57,.64,1.76,1,Math.min(w*(mobile?.33:.19),room*(mobile?.30:.32)),w*(mobile?.5:.42),top+room*.5);
     const [x,y,z]=point, [a,b,c]=axis.map(v=>v/Math.hypot(...axis));
     const delta=[b*z-c*y,c*x-a*z,a*y-b*x];
     const scene=([x,y,z])=>[x,z,-y];
     return [view.project(scene(point)),view.project(scene(point.map((v,i)=>v+.2*delta[i])))];
    },[point,axis,base]);
    const vector=end.map((v,i)=>v-start[i]), length=Math.hypot(...vector);
    await page.mouse.move(box.x+start[0],box.y+start[1]);await page.mouse.down();
    await page.mouse.move(box.x+start[0]+38*vector[0]/length,box.y+start[1]+38*vector[1]/length,{steps:5});await page.mouse.up();
    await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='1',null,{timeout:4500});
    await manual();
    await page.getByRole('button',{name:'Show state',exact:true}).click();
    const pose=JSON.parse(await page.locator('#state-input').inputValue());
    await manual();
    return pose.filter(x=>x!==0).length;
   }
   assert.equal(await drag([.23,-.27,1],[0,0,1]),8);
   await solve();await reset();
   assert.equal(await drag([1,-.83,.43],[1,-1,0]),2);
   await solve();
   assert.deepEqual(errors,[]);
   console.log(`Half Helicopter 2×2×2 verified at ${viewport.width}×${viewport.height}`);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
