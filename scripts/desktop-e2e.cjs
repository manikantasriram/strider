// Exercise the packaged WebView2 UI on an isolated Windows CI desktop.
// No private application state or test commands are exposed in the release.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
async function run() {
  const port = Number(process.argv[2])
  assert(Number.isInteger(port) && port > 1024 && port < 65536)
  let session
  for (let attempt = 0; attempt < 40 && !session; attempt++) {
    try { session = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 3000 }) }
    catch(e) { if (attempt === 39) console.error(String(e).slice(0,330)); await wait(500) }
  }
  assert(session, 'The installed settings view did not start')
  let page
  for (let i = 0; i < 40 && !page; i++) {
    page = session.contexts().flatMap(context => context.pages()).find(p => /tauri\.localhost|^tauri:/.test(p.url()))
    if (!page) await wait(250)
  }
  assert(page, 'Missing desktop settings page')
  page.setDefaultTimeout(12000)
  const errors = []
  const screens = require('node:path').join(__dirname, 'screens')
  require('node:fs').mkdirSync(screens, {recursive:true})
  async function capture(name) {
    const viewport = await page.context().newCDPSession(page)
    try {
      await viewport.send('Emulation.setDeviceMetricsOverride', {width:1440,height:900,deviceScaleFactor:1,mobile:false})
      await page.waitForTimeout(400)
      if (name === 'general-spacing') {
        const cards = await page.locator('.page > .section').evaluateAll(nodes => nodes.map(n => {
          const { left, top, bottom } = n.getBoundingClientRect()
          return { left, top, bottom }
        }))
        assert(new Set(cards.map(c => c.left)).size === 2, 'expected two settings columns')
        const ends = new Map()
        for (const card of cards) {
          if (ends.has(card.left)) {
            const gap = card.top - ends.get(card.left)
            assert(gap >= 10 && gap <= 24, 'unexpected settings gap ' + gap)
          }
          ends.set(card.left, card.bottom)
        }
      }
      await page.screenshot({path:require('node:path').join(screens,name+'.png')})
    } finally {
      await viewport.send('Emulation.clearDeviceMetricsOverride')
      await viewport.detach()
    }
  }
  page.on('pageerror', e => errors.push(String(e)))
  const button = name => page.getByRole('button', { name, exact: true })
  const visible = value => page.getByText(value, { exact: true }).first().waitFor()
  const search = page.getByRole('combobox', { name: 'Find windows, layouts and settings' })
  try {
    await button('Search').waitFor()
    assert.equal(await page.locator('.preview-tag').count(), 0, 'Test must run in Tauri')
    await button('Pair windows').waitFor()
    const strip = page.locator('.strip-view').first()
    await strip.locator('.tile-view').nth(2).waitFor()
    console.log('PASS installed app found three real test windows')
    await button('Full screen').click()
    await button('Exit full screen').waitFor()
    await page.keyboard.press('Escape')
    await button('Full screen').waitFor()
    const filter = page.getByRole('searchbox', { name: 'Filter windows' })
    await filter.fill('no-such-test-window-849')
    await visible('No matching windows.')
    await filter.press('Escape')
    assert.equal(await filter.inputValue(), '')
    assert.ok(await page.locator('.pick-window').count() >= 3)
    await page.locator('.pick-window').first().click()
    await button('Close window controls').click()
    console.log('PASS native fullscreen, Escape, filter and window inspector')
    const cdp = await page.context().newCDPSession(page)
    try {
      for (const [width,height] of [[420,400],[640,520],[1366,768],[1920,1080]]) {
        await cdp.send('Emulation.setDeviceMetricsOverride', {width,height,deviceScaleFactor:1,mobile:false})
        await page.waitForFunction(w => innerWidth === w, width)
        await button(width < 760 ? 'Expand sidebar' : 'Collapse sidebar').waitFor()
        await page.waitForFunction(() => [...document.querySelectorAll('.content,.page,.strip-view,.card,.quick-pair')].every(e => e.scrollWidth <= e.clientWidth + 2))
        assert.equal(await page.locator('.desk-grid').evaluate(e => e.children[1].getBoundingClientRect().left > e.children[0].getBoundingClientRect().left + 50), width >= 1366)
      }
    } finally {
      await cdp.send('Emulation.clearDeviceMetricsOverride')
      await cdp.detach()
    }
    await capture('home')
    await page.emulateMedia({ colorScheme:'dark', reducedMotion:'reduce' })
    await capture('home-dark')
    assert.equal(await page.locator('.split-preview').first().evaluate(el=>getComputedStyle(el).transitionDuration),'0s')
    await page.emulateMedia({ colorScheme:'light', reducedMotion:'no-preference' })
    console.log('PASS dark theme and reduced CSS motion')
    await button('Collapse sidebar').click()
    await button('Expand sidebar').click()
    console.log('PASS compact and wide WebView layouts and navigation')
    const sizing = await page.context().newCDPSession(page)
    try {
      const pages = [
        ['Workspaces','workspaces'], ['Automation','rules'], ['Displays','displays'],
        ['Settings','general'], ['Licence','license'], ['About','about'], ['Home','windows']
      ]
      for (const [name, view] of pages) {
        await button(name).click()
        await page.locator('[data-view="'+view+'"]').waitFor()
        for (const width of [420,600,759,760,960,1280,1440,1920,2560]) {
          await sizing.send('Emulation.setDeviceMetricsOverride', {width,height:800,deviceScaleFactor:1,mobile:false})
          await page.waitForFunction(w => innerWidth === w, width)
          await page.waitForTimeout(160)
          if (view==='rules') {
            const heights=await page.locator('.rule-form input, .rule-form select').evaluateAll(items=>items.map(e=>e.getBoundingClientRect().height))
            assert(heights.length >= 3 && heights.every(h=>h>=30 && h<=44), 'Unexpected rule control size '+heights)
          }
          const overflow = await page.evaluate(() => [...document.querySelectorAll('.content,.page,.card,.share-layout')].filter(e=>e.scrollWidth > e.clientWidth+3).map(e=>[e.className,e.scrollWidth-e.clientWidth]))
          assert.deepEqual(overflow,[],view+' at '+width+'px overflows '+JSON.stringify(overflow))
        }
      }
      console.log('PASS 63 WebView width checks across seven screens')
    } finally {
      await sizing.send('Emulation.clearDeviceMetricsOverride')
      await sizing.detach()
    }
    const slider = page.getByRole('slider', { name: 'Left window width' })
    for (const [label,ratio] of [['Wide right',33],['Equal',50],['Wide left',67]]) {
      await button(label).click()
      await page.waitForFunction(n => {
        const el=document.querySelector('.split-preview')
        const divider=el.querySelector('.split-pane').getBoundingClientRect().width + 3
        return Math.abs(divider - el.getBoundingClientRect().width*n/100) < 1
      },ratio)
    }
    console.log('PASS preset transition settles at the correct split')
    await slider.press('ArrowLeft')
    await slider.press('ArrowLeft')
    await slider.press('ArrowLeft')
    assert.equal(await slider.inputValue(), '64')
    await button('Swap windows').click()
    await button('Pair windows').click()
    await strip.getByText('64%', { exact: true }).first().waitFor()
    await strip.getByText('36%', { exact: true }).first().waitFor()
    console.log('PASS native 64/36 Quick Pair')
    await page.locator('.history summary').first().click()
    await page.getByRole('button',{name:/Before pair windows/}).first().click()
    await strip.getByText('64%', { exact: true }).waitFor({ state: 'hidden' })
    await button('Pair windows').click()
    await strip.getByText('64%', { exact: true }).first().waitFor()
    console.log('PASS timeline restore and repeat pair')
    await button('Undo').click()
    await strip.getByText('64%', { exact: true }).waitFor({ state: 'hidden' })
    await button('Bento').click()
    await page.locator('.mode-pill').filter({ hasText: 'bento' }).first().waitFor()
    await button('Undo').click()
    await button('Pair windows').waitFor()
    console.log('PASS strip undo, Bento and restore')
    await button('Focus').click()
    await button('Exit Focus').click()
    await button('Focus').waitFor()
    await strip.locator('.tile-view').first().click()
    await button('Mini window').click()
    await button('Return to strip').click()
    await button('Return to strip').waitFor({state:'hidden'})
    await strip.locator('.tile-view').nth(2).waitFor()
    console.log('PASS mini window and return to strip')
    await button('Hide window titles').click()
    assert.equal(await button('Hide window titles').getAttribute('aria-pressed'), 'true')
    await button('Hide window titles').click()
    for(const mins of [25,5]){
      await button('Start '+mins+'m timer').click()
      await button('Stop timer').click()
    }
    await button('Workspaces').click()
    await page.getByRole('button',{name:/Development/}).click()
    await page.getByLabel('Template split').press('ArrowRight')
    await button('Apply split').click()
    await page.getByRole('dialog').waitFor({state:'hidden'})
    console.log('PASS Focus, privacy control, timers and pair template')
    const input = page.getByLabel('Layout name', { exact: true })
    await input.fill('QA workspace')
    await button('Save current layout').click()
    const star = button('Favorite QA workspace')
    await star.click()
    assert.equal(await star.getAttribute('aria-pressed'), 'true')
    await button('Pin QA workspace').click()
    await button('Pin workspace').click()
    await button('Unpin QA workspace').waitFor()
    await capture('workspaces')
    await button('Start').click()
    const extras = page.getByLabel('Open folders and websites', {exact:false})
    await extras.fill('file:///wrong.exe')
    await button('Start workspace').click()
    await page.getByText(/Choose an HTTPS website/).waitFor()
    await extras.fill('')
    await button('Start workspace').click()
    await page.getByText(/Arranged [1-9]/).first().waitFor()
    console.log('PASS native pin, start and restore already-open apps')
    await button('Export layout').click()
    await visible('Review the app names before sharing.')
    const payload = JSON.parse(await page.getByLabel('Workspace data').inputValue())
    assert(payload.columns.length > 0)
    assert(!/title|hwnd|desktop|monitor|https:/.test(JSON.stringify(payload)))
    await page.getByLabel('Imported workspace name').fill('QA portable')
    await button('Import layout').click()
    await button('Favorite QA portable').waitFor()
    await page.locator('.row').filter({has:button('Favorite QA portable')}).getByRole('button',{name:'Delete',exact:true}).click()
    await button('Delete layout').click()
    await button('Favorite QA portable').waitFor({state:'hidden'})
    console.log('PASS share, import and remove private-data-free layouts')
    await button('Home').click()
    await button('Apply QA workspace').click()
    await page.locator('.rail-note').filter({ hasText:/Arranged [1-9]/ }).waitFor()
    await button('Workspaces').click()
    console.log('PASS Quick restore from Home')
    await button('Automation').click()
    await page.getByLabel('Trigger app').fill('Code.exe')
    await page.getByLabel('App workspace').selectOption('QA workspace')
    await button('Link app').click()
    await button('Apply now for code.exe').click()
    await page.locator('.rail-note').filter({ hasText:/Arranged [1-9]/ }).waitFor()
    await capture('automation')
    await button('Remove link for code.exe').click()
    await page.getByLabel('App', {exact:true}).fill('Code.exe')
    await page.getByLabel('Rule', {exact:true}).selectOption('adaptive')
    await page.getByLabel('Title contains').fill('Client')
    await page.getByLabel('Target display').selectOption({index:1})
    await button('Add rule').click()
    await visible('Title includes “Client”')
    await button('Refresh list').click()
    await visible('Window diagnostics')
    await page.locator('[data-rule="Code.exe"]').getByText('Adaptive width').waitFor()
    await page.locator('[data-rule="Code.exe"]').getByRole('button',{name:'Remove'}).click()
    await button('Displays').click()
    const reconnect = page.locator('input[aria-label="Review before restoring"]')
    await reconnect.check()
    await reconnect.uncheck()
    await page.getByLabel('Display workspace').selectOption('QA workspace')
    await button('Link displays').click()
    await visible('This setup')
    await capture('displays')
    await page.getByRole('button',{name:/Remove link for/}).first().click()
    await button('Workspaces').click()
    console.log('PASS named workspace triggers, adaptive sizing and linked displays')
    await input.fill('QA-workspace')
    await button('Save current layout').click()
    await button('Replace layout').waitFor()
    await button('Cancel').click()
    await button('Search').click()
    await search.fill('QA workspace')
    await page.getByRole('listbox',{name:'Results'}).getByRole('option', { name: /QA workspace/ }).click()
    await search.waitFor({ state:'hidden' })
    await button('Delete').click()
    await button('Delete layout').click()
    await star.waitFor({ state: 'hidden' })
    console.log('PASS saved layout, favorites, name collision, search, apply and delete')
    await button('Settings').click()
    await button('Back up').click()
    await button('Update backup').waitFor()
    await page.getByRole('button', { name: /Deep work/ }).click()
    await button('Restore previous look').click()
    await button('Restore').click()
    await button('Confirm restore').click()
    await button('Search').click()
    await search.fill('hotkeys')
    await search.press('Enter')
    await page.getByRole('heading', { name: 'Shortcuts', exact: true }).waitFor()
    await page.getByLabel('Filter shortcuts').fill('command-bar')
    await page.locator('[data-action="command-bar"]').waitFor()
    assert.equal(await page.locator('.hk').count(),1)
    await button('Layouts').click()
    await page.getByRole('slider',{name:'Grid rows'}).waitFor()
    await button('Automation').click()
    await button('Displays').click()
    await button('Appearance').click()
    await button('Settings').click()
    await button('Quit Strider').waitFor()
    await capture('general-spacing')
    await page.getByLabel('Preset name',{exact:true}).fill('QA look')
    await button('Save current').click()
    await button('Remove QA look').click()
    const meetings = page.locator('input[aria-label="Pause during calls and slides"]')
    await meetings.check()
    await meetings.uncheck()
    await button('15 min').click()
    await page.waitForFunction(() => document.querySelector('input[aria-label="Pause tiling"]')?.checked)
    await page.locator('input[aria-label="Pause tiling"]').click()
    await page.waitForFunction(() => !document.querySelector('input[aria-label="Pause tiling"]')?.checked)
    await button('About').click()
    await visible('1.0.0')
    await visible('Strider for Windows')
    await button('Release notes').waitFor()
    await button('Privacy').waitFor()
    await button('Licence').click()
    await page.getByRole('heading', { name: '7 days left in trial', exact:true }).waitFor()
    await page.getByLabel('Licence key').fill('bad')
    await button('Activate on this PC').click()
    await page.getByText(/doesn't look like a licence key/).waitFor()
    await button('About').click()
    if (process.argv[3]) {
      const {execFileSync} = require('node:child_process')
      execFileSync('powershell.exe',['-NoProfile','-Command',
        "$p=Get-AppxPackage Strider.Desktop.Validation; Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId Strider -Command (Join-Path $p.InstallLocation 'strider-app.exe') -Args '--cmd command-bar'"], { timeout:15000 })
      let bar
      for (let i=0; i<50 && !bar; i++) {
        bar=session.contexts().flatMap(ctx => ctx.pages()).find(p=>p.url().endsWith('#command'))
        if (!bar) await wait(200)
      }
      assert(bar,'command window did not open')
      const entry = bar.getByRole('combobox',{name:'Find windows, layouts and settings'})
      await entry.fill('workspaces')
      // Enter opens Workspaces and immediately destroys the command WebView.
      // On Windows that can close the CDP connection before keyup returns.
      const closed = bar.waitForEvent('close', {timeout:12000})
      await Promise.all([
        closed,
        entry.press('Enter').catch(error => {
          if (!/Target page, context or browser has been closed/.test(error.message)) throw error
        }),
        page.getByRole('heading',{name:'Workspaces',exact:true}).waitFor()
      ])
      console.log('PASS separate command bar window and return to settings')
    }
    assert.deepEqual(errors, [])
    console.log('PASS workspace presets, restore and keyboard navigation')
  } catch (e) {
    console.log('Settings state:', (await page.locator('main').innerText().catch(() => '')).slice(0, 430))
    throw e
  } finally {
    await session.close()
  }
}
run().catch(e => { console.error(e); process.exit(1) })
