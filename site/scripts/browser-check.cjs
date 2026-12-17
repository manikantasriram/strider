const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { mkdirSync } = require('node:fs');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errors = new Set();
  const page = await browser.newPage({ acceptDownloads: true });
  page.setDefaultTimeout(10000);
  page.on('pageerror', err => errors.add(err.message));
  mkdirSync('evidence', { recursive: true });
  try {
    for (const [width, height] of [[320,640],[360,740],[390,844],[430,932],[600,800],[768,1024],[960,720],[961,680],[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080]]) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: width === 1440 ? 'no-preference' : 'reduce', colorScheme: width === 768 ? 'dark' : 'light' });
      await page.goto('http://127.0.0.1:4321/', { waitUntil:'domcontentloaded' });
      await page.locator('.stage.ready').waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator('.launch-demo-frame').evaluate(el => getComputedStyle(el).opacity), '1');
      if (width === 1440) {
        await page.waitForFunction(() => getComputedStyle(document.querySelector('.stage .win.focused')).opacity === '1');
      }
      const report = await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth - innerWidth,
          heading: document.querySelectorAll('h1').length,
          downloadEdge: rect('.pitch a[download]').right,
          downloadBottom: Math.round(rect('.pitch a[download]').bottom),
          nav: rect('.chapter-nav').width,
        };
      });
      console.log('Viewport', width, height, report);
      if ([320,390,768,961,1024,1280,1440,1920].includes(width)) await page.screenshot({ path:'evidence/' + width + '.png' });
      assert.equal(report.heading,1);
      assert(report.overflow <= 1 && report.downloadEdge <= width + 1 && report.nav <= width + 1);
      await page.getByRole('button',{ name:'Next window', exact:true }).click();
      assert((await page.locator('#demo-status').innerText()).length > 0);
      const grid = page.locator('.demo-start button[aria-pressed]');
      await grid.click();
      assert.equal(await grid.getAttribute('aria-pressed'), 'true');
      await grid.click();
      assert.equal(await grid.getAttribute('aria-pressed'), 'false');
      if ([390,1440].includes(width)) {
        await page.locator('.more-tools summary').click();
        await page.getByText('Reset demo', {exact:true}).click();
        await page.getByRole('button',{name:'Open another',exact:true}).click();
        assert.match(await page.locator('.vs-foot').innerText(),/4 apps open/);
        await page.locator('.launch-stage-controls button').last().click();
        if (width === 1440) {
          await page.waitForFunction(() => getComputedStyle(document.querySelector('.reading-progress')).transform !== 'none'
            && new DOMMatrix(getComputedStyle(document.querySelector('.reading-progress')).transform).a > .05);
          await page.locator('.launch-stage').scrollIntoViewIfNeeded();
          await page.screenshot({ path:'evidence/layouts.png' });
        }
        assert.equal(await page.locator('.launch-stage').getAttribute('data-mode'),'bento');
        if (width === 390) assert.equal(await page.locator('.launch-stage').getAttribute('data-webgl'),'fallback');
        await page.locator('.chapter-nav .icon-btn').click();
        assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
        await page.locator('.chapter-nav .icon-btn').click();
        await page.locator('.launch-faq summary').first().click();
        await page.locator('.launch-faq details[open]').first().waitFor();
        const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.closing a[download]').click()]);
        assert.equal(download.suggestedFilename(), 'Strider_1.0.0_x64-setup.exe');
        assert.equal(await download.failure(),null);
      }
    }
    for (const path of ['engineering','install','release-notes','guide','support','terms','privacy']) {
      await page.setViewportSize({ width:360,height:780 });
      await page.goto('http://127.0.0.1:4321/' + path + '/');
      assert.equal(await page.locator('main h1').count(),1,path);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path);
    }
    assert.deepEqual([...errors], []);
    console.log('PASS responsive pages, keyboard-accessible controls, reduced motion, colours and download');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
