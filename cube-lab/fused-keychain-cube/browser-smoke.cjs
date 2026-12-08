// With Playwright installed, serve the repository root at the selected URL.
// CHROMIUM=/path/to/chromium node cube-lab/fused-keychain-cube/browser-smoke.cjs http://127.0.0.1:8528
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox','--disable-webgl']});
  try{
    for(const width of [1280,390,320]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      await page.goto((process.argv[2]||'http://127.0.0.1:8528')+'/cube-lab/fused-keychain-cube/');
      const status=page.locator('#cube-status'),canvas=page.locator('#cube-canvas');
      await page.waitForFunction(()=>document.querySelectorAll('#slices button').length===9);
      const [a,b]=await canvas.evaluate(async c=>{
        const model=await import('./model.mjs'),hitApi=await import('../canvas-turn-gesture.mjs?v=2'),rect=c.getBoundingClientRect(),w=rect.width,h=rect.height,yaw=-.66,pitch=.38,distance=8.2;
        const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
        const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=[-Math.sin(pitch)*Math.sin(yaw),Math.cos(pitch),-Math.sin(pitch)*Math.cos(yaw)];
        const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
        const corners=[-2,2].flatMap(x=>[-2,2].flatMap(y=>[-2,2].map(z=>[x,y,z])));
        let zoom=2.20,offsetY=0;
        if(w<680){
          const top=document.querySelector('.setup-dock').getBoundingClientRect().bottom-rect.top+8;
          const bottom=document.querySelector('.action-dock').getBoundingClientRect().top-rect.top-10;
          const extents=corners.map(p=>dot(p,up)/(distance-dot(p,look))),lo=Math.min(...extents),hi=Math.max(...extents);
          zoom=Math.min(1.9,w/h*2.52,Math.max(55,bottom-top)*2/(h*(hi-lo)));
          offsetY=1-(top+Math.max(55,bottom-top)/2)*2/h-(hi+lo)*zoom/2;
        }
        const project=p=>{const z=distance-dot(p,look);return [rect.left+w/2+dot(p,right)*zoom*h/(2*z),rect.top+(1-offsetY)*h/2-dot(p,up)*zoom*h/(2*z)];};
        const ctx=c.getContext('2d');
        const localTurn=(p,axis,t)=>{
          const a=(axis+1)%3,b=(axis+2)%3,q=p.slice();
          q[a]=p[a]*Math.cos(t)-p[b]*Math.sin(t);q[b]=p[a]*Math.sin(t)+p[b]*Math.cos(t);
          return q;
        };
        const delta=(p,core,axis)=>{
          const a=project(model.world(localTurn(p,axis,-.19),core));
          const b=project(model.world(localTurn(p,axis,.19),core));
          return [b[0]-a[0],b[1]-a[1]];
        };
        const hit=hitApi.canvasHitTest(w,h),eye=look.map(x=>x*distance);
        const projected=p=>{const z=distance-dot(p,look);return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+offsetY*z,z-2,z];};
        const faces=model.bodyCells.flatMap(({core,position})=>model.bodyFaces({core,position})
          .filter(f=>!f.other&&!f.fixed).map(f=>({...f,core,position})));
        for(const f of faces){
          const p=model.world(f.center,f.core),n=model.world(f.normal,f.core,true);
          if(dot(n,eye.map((v,i)=>v-p[i]))<=0)continue;
          hit.add(f.points.map(q=>projected(model.world(q,f.core))),f);
        }
        return [0,1].map(core=>{
          let best;
          for(const f of faces.filter(f=>f.core===core&&f.ink)){
            const p=f.center,point=project(model.world(p,core));
            if(hit.hit(point[0]-rect.left,point[1]-rect.top)!==f)continue;
            const [r,g,b,a]=ctx.getImageData(Math.round((point[0]-rect.left)*c.width/w),Math.round((point[1]-rect.top)*c.height/h),1,1).data;
            if(a<200||Math.max(r,g,b)<110)continue;
            const legal=model.moves.filter(m=>m.core===core&&m.turns===1&&f.position[m.axis]===m.layer);
            for(const {axis} of legal.filter(m=>core===1||m.layer===0)){
              const v=delta(p,core,axis),len=Math.hypot(...v);
              if(len<2)continue;
              const n=v.map(x=>x/len);
              const others=legal.filter(m=>m.axis!==axis).map(m=>delta(p,core,m.axis));
              const cost=Math.max(0,...others.map(q=>Math.abs(dot(n,q))/Math.max(.1,Math.hypot(...q))));
              if(!best||cost<best.cost)best={point,d:n.map(x=>43*x),cost};
            }
          }
          if(best)return best;
          throw Error('Rendered far-face sticker not found for chamber '+core);
        });
      });
      const drag=async({point:from,d},button='left')=>{
        await page.mouse.move(...from);await page.mouse.down({button});
        await page.mouse.move(from[0]+d[0],from[1]+d[1],{steps:7});await page.mouse.up({button});
      };
      await page.mouse.click(...a.point);assert.equal(await status.textContent(),'Solved');
      await drag(b,'right');assert.equal(await status.textContent(),'Solved');
      await page.locator('#view').click();
      await drag(a);
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
      const details=page.getByText('Import / export state',{exact:true});
      const identity=[54,54].map(n=>Array.from({length:n},(_,i)=>i));
      await details.click();
      await page.locator('#export-state').click();
      let snapshot=JSON.parse(await page.locator('#state-json').inputValue());
      assert.notDeepEqual(snapshot[0],identity[0]);
      assert.deepEqual(snapshot[1],identity[1]);
      const first=snapshot[0];
      const changedCenters=await page.evaluate(async snap=>{
        const {chambers}=await import('./model.mjs');
        return [...chambers[0].positions.values()].filter(p=>p.length===1).filter(([i])=>snap[i]!==i).length;
      },first);
      assert.equal(changedCenters,4,'A drag moved four actual center stickers in a middle slice');
      await details.click();
      await page.locator('#view').click();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await drag(b);
      await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='2');
      await details.click();await page.locator('#export-state').click();
      snapshot=JSON.parse(await page.locator('#state-json').inputValue());
      assert.notDeepEqual(snapshot[0],identity[0]);assert.notDeepEqual(snapshot[1],identity[1]);
      assert.deepEqual(snapshot[0],first,'B drag must leave all 3×3 stickers untouched');
      await page.locator('#reset').click();
      await page.locator('#state-json').fill(JSON.stringify(snapshot));await page.locator('#import-state').click();
      assert.equal(await page.locator('#moves-applied').textContent(),'0');
      await details.click();await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      if(width<680){
        assert.equal(await page.locator('.solution-panel').isVisible(),false);
        await page.locator('#toggle-solution').click();
        assert.ok(await page.locator('.solution-panel').isVisible());
        await page.locator('#toggle-solution').click();
      }else assert.ok(await page.locator('.solution-panel').isVisible());
      if(width===1280){
        await page.locator('#instant').click();await page.locator('#solve-instant').click();
        await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(errors,[]);
      if(process.env.FUSED_CUBES2_SCREENSHOTS)await page.screenshot({path:process.env.FUSED_CUBES2_SCREENSHOTS+'/'+width+'.png'});
      console.log(width+'px: both chamber drags, orbit, history-free import, animated and instant solve passed');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
