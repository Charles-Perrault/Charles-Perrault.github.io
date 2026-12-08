// With Playwright installed, serve the repository root at the selected URL.
// CHROMIUM=/path/to/chromium node cube-lab/siamese-3x3-fully-functional/browser-smoke.cjs http://127.0.0.1:8529
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox','--disable-webgl']});
  try{
    for(const width of [1280,390,320]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      await page.goto((process.argv[2]||'http://127.0.0.1:8529')+'/cube-lab/siamese-3x3-fully-functional/');
      const status=page.locator('#cube-status'),canvas=page.locator('#cube-canvas');
      await page.waitForFunction(()=>document.querySelectorAll('#slices button').length===11);
      const tests=await canvas.evaluate(async c=>{
        const m=await import('./model.mjs'),g=await import('./geometry.mjs'),hitApi=await import('../canvas-turn-gesture.mjs?v=2');
        const rect=c.getBoundingClientRect(),w=rect.width,h=rect.height,yaw=.49,pitch=.68,distance=12.7;
        const look=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
        const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=m.cross(look,right),eye=m.scale(look,distance);
        const display=([x,y,z])=>[x,z,-y], dot=m.dot, corners=[-5.08,5.08].flatMap(x=>[-m.H,m.H].flatMap(y=>[-5.08,5.08].map(z=>[x,y,z])));
        let zoom=1.42,offsetY=0;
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
        const ctx=c.getContext('2d'),top=g.hubGeometry.filter(f=>f.id===m.ARM_COUNT+2&&!f.wall&&f.painted),arm=g.armGeometry.flatMap(c=>c.faces.filter(f=>f.ink));
        return [top,arm,arm,arm].map((faces,k)=>{
          let best;
          for(const {center:center0,id,n,points} of faces)for(const center of [center0,...points.map(p=>p.map((v,i)=>(v+center0[i])/2))]){
            if(dot(display(n),m.sub(eye,display(center)))<0)continue;
            const point=project(display(center));
            if(hit.hit(point[0]-rect.left,point[1]-rect.top)!==id)continue;
            const [r,g,b,a]=ctx.getImageData(Math.round((point[0]-rect.left)*c.width/w),Math.round((point[1]-rect.top)*c.height/h),1,1).data;
            if(a<200||Math.max(r,g,b)<100)continue;
            const allowed=m.moves.filter(move=>move.direction<0&&m.selects(id,move));
            const delta=move=>{
              const a=project(display(m.spin(center,move,-.14))),b=project(display(m.spin(center,move,.14)));
              return [b[0]-a[0],b[1]-a[1]];
            };
            for(const move of allowed.filter(move=>k===0?move.axis===m.HUB+2:k===1?move.axis<4:k===2?move.axis===m.HUB+1:(move.axis>=4&&move.axis<m.HUB))){
              const v=delta(move),len=Math.hypot(...v);if(len<2)continue;
              const u=v.map(x=>x/len);
              const cost=Math.max(0,...allowed.filter(g=>g.axis!==move.axis).map(g=>{
                const d=delta(g);return Math.abs(dot(u,d))/Math.max(.1,Math.hypot(...d));
              }));
              if(!best||cost<best.cost)best={point,d:u.map(x=>43*x),cost};
            }
          }
          if(best)return best;
          throw Error('No visible '+(k===0?'hub':'arm')+' turn fixture was rendered.');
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
      assert.equal(hubOnly.filter((v,i)=>v!==i).length,36);
      assert.ok(hubOnly.slice(0,46).some(v=>v>=46)&&hubOnly.slice(46).some(v=>v<46));
      await details.click();await page.locator('#view').click();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await drag(arm);
      await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='2');
      await details.click();await page.locator('#export-state').click();
      const both=JSON.parse(await page.locator('#state-json').inputValue());
      assert.equal(both.filter((v,i)=>v!==hubOnly[i]).length,20);
      await details.click();await page.locator('#view').click();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await drag(ring);
      await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='3');
      await details.click();await page.locator('#export-state').click();
      const three=JSON.parse(await page.locator('#state-json').inputValue());
      const affected=await page.evaluate(async ({before,after})=>{
        const m=await import('./model.mjs');
        return [...new Set(m.stickers.filter((s,i)=>before[i]!==after[i]).map(({id})=>m.cells[id].p[2]))].sort();
      },{before:both,after:three});
      assert.deepEqual(affected,[0],'central Ring drag must move only the real central sheet');
      await details.click();await page.locator('#view').click();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await drag(middle);
      await page.waitForFunction(()=>document.querySelector('#moves-applied').textContent==='4');
      await details.click();await page.locator('#export-state').click();
      const four=JSON.parse(await page.locator('#state-json').inputValue());
      const centerChanges=await page.evaluate(async ({before,after})=>{
        const m=await import('./model.mjs');
        return m.stickers.filter(({id},i)=>m.cells[id].p.filter(Boolean).length===1&&before[i]!==after[i]).length;
      },{before:three,after:four});
      assert.equal(centerChanges,4,'local middle quarter-turn must cycle four actual centers');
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
      console.log(width+'px: coupled top/ring drags and outer/middle quarter turns, orbit, history-free import, and solve passed');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
