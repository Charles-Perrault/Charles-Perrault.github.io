const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/tmp/chromium',args:['--no-sandbox','--disable-webgl']});
 try {
 const base=process.env.CUBE_LAB_TEST_URL || 'http://127.0.0.1:8533/cube-lab/';
 for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
 const page=await browser.newPage({viewport}); const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(base+'clover-pyraminx/');
 await page.waitForFunction(()=>document.querySelector('#cube-status')?.textContent==='Solved');
 assert.equal(await page.locator('.puzzle-switcher [data-puzzle-catalog]').getAttribute('aria-current'),'location');
 const cvs=page.locator('#cube-canvas');
 const box=await cvs.boundingBox();
 const colored=await cvs.evaluate(c=>{
  const b=c.getBoundingClientRect(),ctx=c.getContext('2d'),a=[];
  for(let y=Math.floor(b.height*.32);y<b.height*.67;y+=5)
   for(let x=Math.floor(b.width*.20);x<b.width*.7;x+=5){
    const [r,g,bl,alpha]=ctx.getImageData(Math.round(x*c.width/b.width),Math.round(y*c.height/b.height),1,1).data;
    if(alpha>200 && Math.max(r,g,bl)>110 && Math.max(r,g,bl)-Math.min(r,g,bl)>35) a.push([x,y]);}
  return a.at(Math.floor(a.length/2));
 });
 assert.ok(colored,'Rendered tetrahedron');
 const drag=async(x,y,button='left')=>{
  await page.mouse.move(x,y);await page.mouse.down({button});await page.mouse.move(x+48,y+17,{steps:8});await page.mouse.up({button});
 };
 const [x,y]=colored;
 await page.mouse.click(box.x+x,box.y+y);
 assert.equal(await page.locator('#cube-status').textContent(),'Solved');
 await drag(box.x+x,box.y+y,'right');
 assert.equal(await page.locator('#cube-status').textContent(),'Solved');
 await page.locator('#view').click();
 await drag(box.x+x,box.y+y);
 await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
 await page.locator('#solve').click();
 await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
 await page.screenshot({path:'/tmp/clover-before-'+viewport.width+'.png'});
 await page.locator('#instant').click();
 await page.screenshot({path:'/tmp/clover-after-'+viewport.width+'.png'});
 await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
 await page.locator('#solve').click();
 await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
 await page.locator('#reset').click();
 await page.locator('#light-scramble-count').fill('3');
 await page.locator('#light-scramble').click();
 await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
 assert.equal(await page.locator('#moves-applied').textContent(),'3');
 const green=await page.locator('#solve').evaluate(e=>getComputedStyle(e).backgroundColor);
 assert.ok(green);
 assert.deepEqual(errors,[]);
 await page.screenshot({path:'/tmp/clover-pyraminx-'+viewport.width+'.png'});
 console.log('OK',viewport.width,'drag vs orbit, catalog nav, scramble & solve worker',green);
 await page.close();
 }
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
