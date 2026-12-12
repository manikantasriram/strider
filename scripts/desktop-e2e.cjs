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
    catch { await wait(500) }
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
  page.on('pageerror', e => errors.push(String(e)))
  const button = name => page.getByRole('button', { name, exact: true })
  const visible = value => page.getByText(value, { exact: true }).first().waitFor()
  const search = page.getByRole('combobox', { name: 'Find windows, layouts and settings' })
  try {
    await button('Quick search').waitFor()
    assert.equal(await page.locator('.preview-tag').count(), 0, 'Test must run in Tauri')
    await button('Pair windows').waitFor()
    const strip = page.locator('.strip-view').first()
    await strip.locator('.tile-view').nth(2).waitFor()
    console.log('PASS installed app found three real test windows')
    const slider = page.getByRole('slider', { name: 'Left window width' })
    await button('Wide left').click()
    await slider.press('ArrowLeft')
    await slider.press('ArrowLeft')
    await slider.press('ArrowLeft')
    assert.equal(await slider.inputValue(), '64')
    await button('Swap windows').click()
    await button('Pair windows').click()
    await strip.getByText('64%', { exact: true }).first().waitFor()
    await strip.getByText('36%', { exact: true }).first().waitFor()
    console.log('PASS native 64/36 Quick Pair')
    await button('Undo').click()
    await strip.getByText('64%', { exact: true }).waitFor({ state: 'hidden' })
    await button('Bento').click()
    await page.locator('.mode-pill').filter({ hasText: 'bento' }).first().waitFor()
    await button('Undo').click()
    await button('Pair windows').waitFor()
    console.log('PASS strip undo, Bento and restore')
    const input = page.getByLabel('Layout name', { exact: true })
    await input.fill('QA workspace')
    await button('Save current layout').click()
    const star = button('Favorite QA workspace')
    await star.click()
    assert.equal(await star.getAttribute('aria-pressed'), 'true')
    await input.fill('QA-workspace')
    await button('Save current layout').click()
    await button('Replace layout').waitFor()
    await button('Cancel').click()
    await button('Quick search').click()
    await search.fill('QA workspace')
    await page.getByRole('option', { name: /QA workspace/ }).click()
    await search.waitFor({ state:'hidden' })
    await button('Delete').click()
    await button('Delete layout').click()
    await star.waitFor({ state: 'hidden' })
    console.log('PASS saved layout, favorites, name collision, search, apply and delete')
    await button('General').click()
    await page.getByRole('button', { name: /Deep work/ }).click()
    await button('Restore previous look').click()
    await button('Quick search').click()
    await search.fill('hotkeys')
    await search.press('Enter')
    await page.getByRole('heading', { name: 'Hotkeys', exact: true }).waitFor()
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
