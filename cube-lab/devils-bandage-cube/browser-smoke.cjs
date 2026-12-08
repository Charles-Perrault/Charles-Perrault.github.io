// With Playwright installed and a static server running in the repository:
// CHROMIUM=/path/to/chromium node cube-lab/devils-bandage-cube/browser-smoke.cjs http://127.0.0.1:8523
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox','--disable-webgl']});
  try{
    for(const width of [1280,390,320]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      await page.goto((process.argv[2]||'http://127.0.0.1:8523')+'/cube-lab/devils-bandage-cube/');
      const status=page.locator('#cube-status'),canvas=page.locator('#cube-canvas');
      const controls=page.getByText('Manual moves',{exact:true});
      await controls.click();
      for(const [face,legal] of [['L',false],['U',false],['B',true],['R',false],['D',false],['F',false],['M',false],['E',false],['S',false]])
        assert.equal(await page.getByRole('button',{name:'Turn '+face+' face'}).isEnabled(),legal);
      await controls.click();
      const [left,back,tangent,sample]=await canvas.evaluate(c=>{
        const rect=c.getBoundingClientRect(),w=rect.width,h=rect.height,yaw=-2.48,pitch=.38,distance=5.8;
        const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
        const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=[-Math.sin(pitch)*Math.sin(yaw),Math.cos(pitch),-Math.sin(pitch)*Math.cos(yaw)];
        const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
        const corners=[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>[x,y,z])));
        let zoom=2.65,offsetY=0;
        if(w<680){
          const top=document.querySelector('.setup-dock').getBoundingClientRect().bottom-rect.top+8;
          const bottom=document.querySelector('.action-dock').getBoundingClientRect().top-rect.top-10;
          const extents=corners.map(p=>dot(p,up)/(distance-dot(p,look))),lo=Math.min(...extents),hi=Math.max(...extents);
          zoom=Math.min(1.9,w/h*2.52,Math.max(55,bottom-top)*2/(h*(hi-lo)));
          offsetY=1-(top+Math.max(55,bottom-top)/2)*2/h-(hi+lo)*zoom/2;
        }
        const project=p=>{const z=distance-dot(p,look);return [rect.left+w/2+dot(p,right)*zoom*h/(2*z),rect.top+(1-offsetY)*h/2-dot(p,up)*zoom*h/(2*z)];};
        const l=project([-1,0,0]),ctx=c.getContext('2d');
        const rotate=(p,axis,angle)=>{
          const a=(axis+1)%3,b=(axis+2)%3,q=p.slice();
          q[a]=p[a]*Math.cos(angle)-p[b]*Math.sin(angle);
          q[b]=p[b]*Math.cos(angle)+p[a]*Math.sin(angle);
          return q;
        };
        const delta=(p,axis)=>{
          const a=project(rotate(p,axis,-.17)),b=project(rotate(p,axis,.17));
          return [b[0]-a[0],b[1]-a[1]];
        };
        let best;
        for(const x of [-.74,-.55,-.20,.18,.55,.74])for(const y of [-.74,-.49,-.20,.20,.52,.74]){
          const p=[x,y,-1],q=project(p),v=delta(p,2),len=Math.hypot(...v);
          const px=Math.round((q[0]-rect.left)*c.width/w),py=Math.round((q[1]-rect.top)*c.height/h);
          const rgba=Array.from(ctx.getImageData(px,py,1,1).data);
          if(rgba[3]<200||Math.max(...rgba.slice(0,3))<120||len<4)continue;
          const n=v.map(x=>x/len);
          const cost=Math.max(...[0,1].map(axis=>{
            const d=delta(p,axis);
            return Math.abs(dot(d,n))/Math.max(.1,Math.hypot(...d));
          }));
          if(!best||cost<best.cost)best={q,n,rgba,cost};
        }
        if(!best)throw Error('No colored back-face drag fixture was visible.');
        return [l,best.q,best.n.map(x=>52*x),best.rgba];
      });
      assert.ok(sample[3]>200&&Math.max(...sample.slice(0,3))>110,'rendered an actual colored sticker');
      const drag=async(from,button='left',d=[34,12])=>{
        await page.mouse.move(...from);await page.mouse.down({button});
        await page.mouse.move(from[0]+d[0],from[1]+d[1],{steps:7});await page.mouse.up({button});
      };
      await page.mouse.click(...back);
      assert.equal(await status.textContent(),'Solved');
      await drag(left);
      assert.match(await page.locator('#status-message').textContent(),/turn blocked/i);
      await drag(back,'right');
      assert.equal(await status.textContent(),'Solved');
      await page.locator('#view').click();
      await drag(back,'left',tangent);
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
      await page.getByText('Import / export state',{exact:true}).click();
      await page.locator('#export-state').click();
      const snapshot=await page.locator('#state-json').inputValue();
      assert.equal(JSON.parse(snapshot).length,54);
      await page.locator('#reset').click();
      await page.locator('#state-json').fill(snapshot);
      await page.locator('#import-state').click();
      assert.equal(await page.locator('#moves-applied').textContent(),'0');
      await page.getByText('Import / export state',{exact:true}).click();
      await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      assert.ok(await page.locator('.solution-panel').isVisible());
      if(width===1280){
        const fixture=await page.evaluate(async()=>{
          const m=await import('./model.mjs'),x=m.createState();
          for(const label of ["B'",'D2',"R'"])if(!m.turn(x,label))throw Error('invalid slice fixture');
          return JSON.stringify(Array.from(x));
        });
        await page.getByText('Import / export state',{exact:true}).click();
        await page.locator('#state-json').fill(fixture);
        await page.locator('#import-state').click();
        await page.getByText('Import / export state',{exact:true}).click();
        await controls.click();
        const slice=page.getByRole('button',{name:'Turn S face'});
        assert.equal(await slice.isEnabled(),true);
        await slice.click();
        await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='1');
        await controls.click();
        await page.locator('#solve-instant').click();
        await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
        await page.locator('#instant').click();await page.locator('#solve-instant').click();
        await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(errors,[]);
      if(process.env.DEVILS_BANDAGE_SCREENSHOTS)await page.screenshot({path:process.env.DEVILS_BANDAGE_SCREENSHOTS+'/'+width+'.png'});
      console.log(width+'px: rendering, legal/blocked drag, orbit, import, and solved playback passed');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
