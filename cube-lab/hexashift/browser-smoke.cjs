const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',
    args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const {capture,home,options,pieces}=await import('./model.mjs');
  const {average,add,dot,cross,scale}=await import('./solid.mjs');
  try{
    {const path="hexashift/";
      for(const viewport of [{width:1280,height:820},{width:390,height:844}]){
        const p=await b.newPage({viewport}), errors=[];
        p.on('pageerror',e=>errors.push(String(e)));
        const base=process.env.CUBE_LAB_TEST_URL||'http://127.0.0.1:8546/cube-lab/';
        await p.goto(base+path);
        const canvas=p.locator('#cube-canvas');
        await p.waitForFunction(n=>document.querySelectorAll('.face-buttons button').length===n,8);
        const box=await canvas.boundingBox();
        assert.ok(await canvas.evaluate(c=>c.getContext('webgl2')));
        assert.equal(await p.locator('#cube-status').textContent(),'Solved');
        const facing=[Math.sin(.64)*Math.cos(.85),Math.cos(.64)*Math.cos(.85),Math.sin(.85)],
          right=[Math.cos(.64),-Math.sin(.64),0],up=cross(right,facing);
        const wide=box.width>=680,zoom=wide?1.75:Math.min(1.6,box.width/box.height*2.5);
        assert.equal(await p.locator('.face-buttons button:enabled').count(),2);
        const cap=capture(home(),{axis:0,layer:-1});
        const targets=cap.flatMap(i=>pieces[i].faces.filter(f=>f.normal[2]>.999&&f.color===7).map(f=>{
          const v=add(scale(average(f.points),.976),scale(average(pieces[i].vertices),.024));
          const z=4.8-dot(facing,v);
          const x=box.x+box.width/2+dot(v,right)*zoom*box.height/(2*z);
          const y=box.y+(1-(dot(v,up)*zoom+(wide?0:.24*z))/z)*box.height/2;
          return {x,y,r:Math.hypot(v[0],v[1])};
        })).sort((a,b)=>b.r-a.r);
        await p.screenshot({path:'/tmp/hexashift-start-'+viewport.width+'.png'});
        await p.mouse.click(targets[0].x,targets[0].y);
        assert.equal(await p.locator('#cube-status').textContent(),'Solved');
        for(const {x,y} of targets){
          await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+43,y+30,{steps:7});await p.mouse.up();
          await p.waitForTimeout(125);
          if(await p.locator('#cube-status').textContent()==='Scrambled')break;
          await p.locator('#view').click();
        }
        await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
        await p.locator('#solve').click();await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
        await p.locator('#reset').click();
        await p.locator('#light-scramble-count').fill('2');await p.locator('#light-scramble').click();
        await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
        assert.equal(await p.locator('#moves-applied').textContent(),'2');
        await p.locator('#solve').click();await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
        await p.locator('.moves-dock summary').click();
        await p.getByRole('button',{name:'V−',exact:true}).click();
        await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
        await p.getByRole('button',{name:'V+',exact:true}).click();
        await p.waitForFunction(()=>document.querySelectorAll('.face-buttons button:enabled').length===8);
        await p.getByRole('button',{name:'E+',exact:true}).click();
        await p.waitForFunction(()=>document.querySelectorAll('.face-buttons button:enabled').length===2);
        await p.locator('#turn-speed').fill('1000');
        await p.locator('#solve').click();
        await p.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved',{},{timeout:45000});
        assert.deepEqual(errors,[]);
        console.log('Hexashift',viewport.width,'direct drag, light scramble, worker and replay passed');
        await p.screenshot({path:'/tmp/hexashift-'+viewport.width+'.png'});
        await p.close();
      }
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
