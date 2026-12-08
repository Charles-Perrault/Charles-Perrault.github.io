// Serve the repository root before running this Playwright smoke test.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    for (const [width, height] of [[1280, 820], [390, 844]]) {
      const page = await browser.newPage({ viewport: { width, height } });
      const failures = [];
      page.on('pageerror', e => failures.push(String(e)));
      const base = process.env.CUBE_LAB_URL || 'http://127.0.0.1:8533/cube-lab';
      // Legacy Square-2, Square-3, and established Square-4 URLs still work.
      for (const [query, order] of [['square2', 2], ['square3', 3], ['order=4', 4]]) {
        await page.goto(base + '/square-1/?' + query);
        await page.locator('h1').waitFor();
        assert.equal(await page.locator('#order').inputValue(), String(order));
        assert.equal(await page.locator('#order-note').textContent(), '');
      }
      await page.goto(base + '/square-1/?order=70#layers=5');
      assert.equal(await page.locator('#order').inputValue(), '70');
      assert.equal(await page.locator('#layers').inputValue(), '5');
      assert.match(await page.locator('#order-note').textContent(), /Generated geometry.*deeper positions.*bounded/i);
      assert.equal(await page.locator('#layer option').count(), 4);
      const light = page.getByRole('button', { name:'Light scramble' });
      await light.click({timeout: 3000});
      await page.waitForFunction(() => document.querySelector('#state')?.textContent === 'Scrambled');
      assert.match(await page.locator('#moves').textContent(), /^2 moves$/);
      await page.locator('#speed').fill('100');
      await page.getByRole('button',{name:'Solve',exact:true}).click();
      await page.waitForFunction(() => document.querySelector('#state')?.textContent === 'Solved',
        undefined, {timeout: 10000});
      // On both layouts a real pointer drag on a visible sticker must
      // produce a ring turn, which the state-based solver can undo.
      const canvas = page.locator('#puzzle');
      const box = await canvas.boundingBox();
      const center = await canvas.evaluate(el => {
        const width = el.clientWidth, mobile = width <= 740;
        const base = el.getBoundingClientRect().top;
        const roomTop = mobile ? Math.max(100, ...Array.from(
          document.querySelectorAll('.puzzle-switcher, .cube-display-bar, .lab-setup'),
          item => item.getBoundingClientRect().bottom - base + 8)) : 0;
        const room = mobile ? Math.max(42, document.querySelector('.controls')
          .getBoundingClientRect().top - base - roomTop) : el.clientHeight;
        return [width * (mobile ? .5 : .42), roomTop + room / 2];
      });
      await page.mouse.move(box.x + center[0], box.y + center[1] - 35);
      await page.mouse.down();
      await page.mouse.move(box.x + center[0] + 42, box.y + center[1] - 35, { steps: 5 });
      await page.mouse.up();
      await page.waitForFunction(() => document.querySelector('#state')?.textContent === 'Scrambled',
        undefined, {timeout: 3000});
      assert.match(await page.locator('#moves').textContent(), /^5 moves$/);
      await page.getByRole('button',{name:'Solve',exact:true}).click();
      await page.waitForFunction(() => document.querySelector('#state')?.textContent === 'Solved',
        undefined, {timeout: 10000});
      assert.deepEqual(failures, []);
      console.log(`Verified generated Square-70 and legacy routes at ${width}×${height}`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
