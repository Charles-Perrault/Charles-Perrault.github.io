// Usage: node cube-lab/latch-cube/browser-smoke.cjs http://127.0.0.1:8748
// Optional: CHROMIUM=/path/to/chromium; requires Playwright to be installed.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    for (const width of [1280,390,320]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: width < 680, hasTouch: width < 680 });
      const problems = [];
      page.on('pageerror', error => problems.push(error.message));
      page.on('response', response => { if (!response.ok()) problems.push(response.status() + ' ' + response.url()); });
      await page.goto((process.argv[2] || 'http://127.0.0.1:8748') + '/cube-lab/latch-cube/');
      await page.getByText('Manual moves',{ exact:true }).click();
      assert.equal(await page.getByRole('button',{name:'U clockwise',exact:true}).isEnabled(),true);
      assert.equal(await page.getByRole('button',{name:'U counterclockwise',exact:true}).isEnabled(),false);
      assert.equal(await page.getByRole('button',{name:'D clockwise',exact:true}).isEnabled(),false);
      assert.equal(await page.getByRole('button',{name:'D counterclockwise',exact:true}).isEnabled(),true);
      await page.getByText('Manual moves',{ exact:true }).click();
      const [start, delta] = await page.locator('#cube-canvas').evaluate(canvas => {
        const {left,top,width:w,height:h}=canvas.getBoundingClientRect();
        const yaw=.66, pitch=.43, distance=5.7, look=[Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), Math.cos(yaw)*Math.cos(pitch)];
        const right=[Math.cos(yaw),0,-Math.sin(yaw)], up=[-Math.sin(pitch)*Math.sin(yaw),Math.cos(pitch),-Math.sin(pitch)*Math.cos(yaw)];
        const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), zoom=w>=680?2.65:Math.min(1.85,w/h*2.35);
        const project=p=>{ const z=distance-dot(p,look); return [left+w/2+dot(p,right)*zoom*h/(2*z),top+(1-(w>=680?0:.32))*h/2-dot(p,up)*zoom*h/(2*z)]; };
        const p=[-2/3,0,1], a=project(p), b=project([p[0]*Math.cos(.22),-p[0]*Math.sin(.22),1]);
        const d=b.map((x,i)=>x-a[i]), n=Math.hypot(...d);
        return [a,d.map(x=>26*x/n)];
      });
      const drag = async (from, amount, button = 'left') => {
        await page.mouse.move(...from);
        await page.mouse.down({button});
        await page.mouse.move(from[0]+amount[0],from[1]+amount[1],{steps:8});
        await page.mouse.up({button});
      };
      await drag(start,delta.map(x=>-x));
      await page.waitForFunction(() => /F can only turn clockwise/.test(document.querySelector('#status-message').textContent));
      assert.equal(await page.locator('#moves-applied').textContent(),'0');
      await drag(start,delta);
      await page.waitForFunction(() => document.querySelector('#moves-applied').textContent === '1');
      await page.waitForFunction(() => document.querySelector('#cube-status').textContent === 'Scrambled');
      await drag(start,delta,'right');
      assert.equal(await page.locator('#moves-applied').textContent(),'1');
      await page.getByText('Import / export state',{ exact:true }).click();
      await page.locator('#export-state').click();
      const snapshot=await page.locator('#state-json').inputValue();
      assert.equal(JSON.parse(snapshot).length,54);
      await page.locator('#reset').click();
      await page.locator('#state-json').fill(snapshot);
      await page.locator('#import-state').click();
      await page.waitForFunction(() => document.querySelector('#status-message').textContent === 'State imported');
      assert.equal(await page.locator('#moves-applied').textContent(),'0');
      await page.getByText('Import / export state',{ exact:true }).click();
      await page.locator('#solve').click();
      await page.waitForFunction(() => document.querySelector('#cube-status').textContent === 'Solved');
      assert.ok(Number(await page.locator('#moves-applied').textContent()) >= 1);
      assert.equal(await page.locator('.solution-panel').isVisible(),true);
      await page.locator('#instant').click();
      assert.equal(await page.locator('#cube-status').textContent(),'Scrambled');
      await page.locator('#solve-instant').click();
      await page.waitForFunction(() => document.querySelector('#cube-status').textContent === 'Solved');
      assert.deepEqual(problems,[]);
      const horizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(horizontalScroll,false);
      console.log(width + 'px: legal/blocked drag, orbit, history-free import, animated and instant solves passed');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
