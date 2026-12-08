// With Playwright installed, serve the repository root at the selected URL.
// CHROMIUM=/path/to/chromium node cube-lab/triple-fused-3x3-master/browser-smoke.cjs http://127.0.0.1:8529
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox','--disable-webgl']});
  try{
    for(const width of [1280,390,320]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      await page.goto((process.argv[2]||'http://127.0.0.1:8529')+'/cube-lab/triple-fused-3x3-master/');
      const status=page.locator('#cube-status'),canvas=page.locator('#cube-canvas');
      await page.waitForFunction(()=>document.querySelectorAll('#slices button').length===15);
      const tests=await canvas.evaluate(async c=>{
        const m=await import('./model.mjs'),g=await import('./geometry.mjs'),hitApi=await import('../canvas-turn-gesture.mjs?v=2');
        const rect=c.getBoundingClientRect(),w=rect.width,h=rect.height,yaw=.49,pitch=.68,distance=11.8;
        const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
        const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=m.cross(look,right),eye=m.scale(look,distance);
        const display=([x,y,z])=>[x,z,-y], dot=m.dot, corners=[-4.3,4.3].flatMap(x=>[-m.H,m.H].flatMap(y=>[-4.3,4.3].map(z=>[x,y,z])));
        let zoom=2.20,offsetY=0;
        if(w<680){
          const top=document.querySelector('.setup-dock').getBoundingClientRect().bottom-rect.top+8;
          const bottom=document.querySelector('.action-dock').getBoundingClientRect().top-rect.top-10;
          const extents=corners.map(p=>dot(p,up)/(distance-dot(p,look))),lo=Math.min(...extents),hi=Math.max(...extents);
          zoom=Math.min(1.9,w/h*2.52,Math.max(55,bottom-top)*2/(h*(hi-lo)));
          offsetY=1-(top+Math.max(55,bottom-top)/2)*2/h-(hi+lo)*zoom/2;
        }
        const project=p=>{const z=distance-dot(p,look);return [rect.left+w/2+dot(p,right)*zoom*h/(2*z),rect.top+(1-offsetY)*h/2-dot(p,up)*zoom*h/(2*z)];};
        const hit=hitApi.canvasHitTest(w,h);
        const clip=raw=>{
          const p=display(raw),z=distance-dot(p,look);
          return [dot(p,right)*zoom*h/w,dot(p,up)*zoom+offsetY*z,z-2,z];
        };
        const visible=f=>dot(display(f.n),m.sub(eye,display(f.center)))>0;
        for(const f of [...g.armGeometry.flatMap(c=>c.faces).filter(f=>f.neighbor===undefined),...g.hubGeometry.filter(f=>!f.internal)]){
          if(visible(f))hit.add(f.points.map(clip),f.id);
        }
        const ctx=c.getContext('2d'),ring=g.hubGeometry.filter(f=>f.id>=m.ARM_COUNT+3&&f.id<m.ARM_COUNT+6&&f.wall),top=g.hubGeometry.filter(f=>f.id>=m.ARM_COUNT+6&&!f.wall&&f.painted),arm=g.armGeometry.flatMap(c=>c.faces.filter(f=>f.ink));
        return [top,arm,ring,arm].map((faces,k)=>{
          let best;
          for(const {center,id,n} of faces){
            if(dot(display(n),m.sub(eye,display(center)))<0)continue;
            const point=project(display(center));
            if(hit.hit(point[0]-rect.left,point[1]-rect.top)!==id)continue;
            const [r,g,b,a]=ctx.getImageData(Math.round((point[0]-rect.left)*c.width/w),Math.round((point[1]-rect.top)*c.height/h),1,1).data;
            if(a<200||(k!==2&&(Math.max(r,g,b)<100||Math.max(r,g,b)-Math.min(r,g,b)<35)))continue;
            const allowed=m.moves.filter(move=>move.direction<0&&m.selects(id,move));
            const delta=move=>{
              const a=project(display(m.spin(center,move,-.14))),b=project(display(m.spin(center,move,.14)));
              return [b[0]-a[0],b[1]-a[1]];
            };
            for(const move of allowed.filter(move=>k===0?move.axis===m.HUB+2:k===1?move.axis<6:k===2?move.axis===m.HUB+1:(move.axis>=6&&move.axis<m.HUB))){
              const v=delta(move),len=Math.hypot(...v);if(len<2)continue;
              const u=v.map(x=>x/len);
              const cost=Math.max(0,...allowed.filter(g=>g.axis!==move.axis).map(g=>{
                const d=delta(g);return Math.abs(dot(u,d))/Math.max(.1,Math.hypot(...d));
              }));
              if(!best||cost<best.cost)best={point,d:u.map(x=>43*x),cost};
            }
          }
          if(best)return best;
          throw Error('No visible '+(k===0?'hub':k===1?'arm':'ring')+' turn fixture was rendered.');
        });
      });
      const [hub,arm,ring,middle]=tests;
      const drag=async({point:p,d},button='left')=>{
        await page.mouse.move(...p);await page.mouse.down({button});
        await page.mouse.move(p[0]+d[0],p[1]+d[1],{steps:7});await page.mouse.up({button});
      };
      await page.mouse.click(...hub.point);assert.equal(await status.textContent(),'Solved');
      await drag(arm,'right');assert.equal(await status.textContent(),'Solved');
      await page.locator('#view').click();
      await drag(hub);
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Scrambled');
      const details=page.getByText('Import / export state',{exact:true});
      await details.click();await page.locator('#export-state').click();
      const hubOnly=JSON.parse(await page.locator('#state-json').inputValue());
      assert.equal(hubOnly.filter((v,i)=>v!==i).length,57);
      assert.ok(hubOnly.slice(144).some((v,i)=>v!==144+i));
      await details.click();await page.locator('#view').click();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await drag(arm);
      await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='2');
      await details.click();await page.locator('#export-state').click();
      const both=JSON.parse(await page.locator('#state-json').inputValue());
      assert.ok(both.filter((v,i)=>v!==hubOnly[i]).length>14);
      assert.deepEqual(both.slice(138),hubOnly.slice(138));
      await details.click();await page.locator('#view').click();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await drag(ring);
      await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='3');
      await details.click();await page.locator('#export-state').click();
      const three=JSON.parse(await page.locator('#state-json').inputValue());
      assert.notDeepEqual(three.slice(141,144),both.slice(141,144));
      assert.deepEqual(three.slice(144),both.slice(144));
      await details.click();await page.locator('#view').click();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await drag(middle);
      await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='4');
      await details.click();await page.locator('#export-state').click();
      const four=JSON.parse(await page.locator('#state-json').inputValue());
      assert.deepEqual(four.slice(138),three.slice(138));
      const centerChanges=await page.evaluate(async ({before,after})=>{
        const m=await import('./model.mjs');
        return m.stickers.filter(({id},i)=>m.cells[id].p.filter(Boolean).length===1&&before[i]!==after[i]).length;
      },{before:three,after:four});
      assert.equal(centerChanges,4,'middle drag must cycle its own four real centers');
      await page.locator('#reset').click();await page.locator('#state-json').fill(JSON.stringify(four));
      await page.locator('#import-state').click();assert.equal(await page.locator('#moves-applied').textContent(),'0');
      await details.click();await page.locator('#solve').click();
      await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      if(width<680){
        assert.equal(await page.locator('.solution-panel').isVisible(),false);
        await page.locator('#toggle-solution').click();assert.ok(await page.locator('.solution-panel').isVisible());
        await page.locator('#toggle-solution').click();
      }else{
        assert.ok(await page.locator('.solution-panel').isVisible());
        await page.locator('#instant').click();await page.locator('#solve-instant').click();
        await page.waitForFunction(()=>document.querySelector('#cube-status').textContent==='Solved');
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(errors,[]);
      if(process.env.TRIPLE_DOMINO_SCREENSHOTS)await page.screenshot({path:process.env.TRIPLE_DOMINO_SCREENSHOTS+'/'+width+'.png'});
      console.log(width+'px: coupled top and ring drags, quarter-turn outer and middle arm drags, orbit, history-free import, and solve passed');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
