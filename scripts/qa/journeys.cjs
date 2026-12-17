// Test public controls only, on a disposable Windows desktop.
const {chromium} = require('playwright-core')
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const delay = ms => new Promise(r=>setTimeout(r,ms))
const run = process.env.STRIDER_QA_CASE
const port = Number(process.argv[2])
const ps = command => execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',command], { windowsHide:true, encoding:'utf8',timeout:18000 }).trim()
let page
async function main() {
  let session
  for (let i=0; i<60 && !session; i++) {
    try { session=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:2000}) }
    catch(e) { if(i===59) throw e; await delay(500) }
  }
  assert(session,'Missing WebView2 host')
  for (let i=0;i<60 && !page;i++) {
    page=session.contexts().flatMap(c=>c.pages()).find(p=>/tauri\.localhost|^tauri:/.test(p.url()))
    if (!page) await delay(250)
  }
  assert(page,'Missing Settings')
  page.setDefaultTimeout(16000)
  const button=name=>page.getByRole('button',{name,exact:true})
  async function setToggle(control, value) {
    if (await control.isChecked() !== value) await control.click()
    // Native settings are committed asynchronously and then echoed by Rust.
    for (let i=0; i<50; i++) {
      if (await control.isChecked() === value) return
      await delay(100)
    }
    assert.equal(await control.isChecked(), value)
  }
  const waitText=text=>page.getByText(text,{exact:true}).first().waitFor()
  const visit=async name=>button(name).click()
  await button('Home').waitFor()
  if (run==='restart'||run==='automatic') {
    await visit('Settings')
    await visit('About')
    await button('Check for updates').waitFor()
    for (const name of ['Check automatically','Download in the background','Install when I quit']) {
      assert(await page.getByLabel(name,{exact:true}).isChecked(),name)
    }
    if(run==='restart') await visit('Check for updates')
    await page.getByText(/Build \d+ will install when you quit Strider/).first().waitFor({timeout:62000})
    const source = fs.existsSync('candidate.exe') ? 'candidate' : 'production HTTPS'
    console.log('PASS '+run+' verified the signed manifest and staged the '+source+' installer')
    if (run==='automatic') await visit('General')
    const action = button(run==='automatic'?'Quit Strider':'Update and restart')
    await action.waitFor()
    try { await action.click() } catch(e) { if(!page.isClosed()) throw e }
    return
  }
  const tile = exe => page.locator('.tile-view').filter({hasText:exe}).first()
  await tile(/notepad/i).waitFor()
  await tile(/paint/i).waitFor()
  if (run==='reconnect') {
    const dock = page.locator('.display-section').filter({hasText:'QA-Dock'})
    await dock.getByText('No windows here yet.').waitFor()
    await tile(/notepad/i).click()
    await visit('Next display')
    await dock.locator('.tile-view').filter({hasText:/notepad/i}).first().waitFor()
    await visit('Automation')
    await visit('Displays')
    const dockLabel=page.getByText('QA-Dock',{exact:false}).first()
    await dockLabel.waitFor()
    fs.unlinkSync('docked')
    await dockLabel.waitFor({state:'hidden'})
    console.log('PASS simulated unplug after moving Notepad to the 150% display')
    fs.writeFileSync('docked','')
    const entries=page.locator('input[aria-label^="Restore "]')
    await entries.first().waitFor()
    const names=await entries.evaluateAll(ns=>ns.map(n=>n.getAttribute('aria-label')))
    assert(names.some(x=>/notepad/i.test(x)) && names.some(x=>/paint/i.test(x)),JSON.stringify(names))
    for(const name of names) if(!/notepad/i.test(name)) await page.getByLabel(name,{exact:true}).uncheck()
    await visit('Restore selected')
    await page.getByText(/Restored [1-9]/).first().waitFor()
    await visit('Home')
    await dock.locator('.tile-view').filter({hasText:/notepad/i}).first().waitFor()
    assert.equal(await dock.locator('.tile-view').filter({hasText:/paint/i}).count(),0)
    console.log('PASS simulated reconnect restored only the selected app on mixed-DPI displays')
    return
  }
  await visit('Settings')
  await visit('About')
  await visit('Check for updates')
  await waitText('You’re up to date.')
  const beta=page.getByLabel('Include preview builds',{exact:true})
  await setToggle(beta,true)
  await waitText('Channel changed. Check for updates.')
  await visit('Check for updates')
  await waitText('You’re up to date.')
  await setToggle(beta,false)
  console.log('PASS released Windows app checked the actual stable and beta HTTPS feeds')
  await visit('General')
  const meeting = page.getByLabel('Pause during calls and slides',{exact:true})
  await setToggle(meeting,true)
  const paused = page.getByLabel('Pause tiling',{exact:true})
  const chrome=await chromium.launch({channel:'chrome',headless:false})
  try {
    const call=await chrome.newPage()
    await call.setContent('<title>Meet - strider-qa</title><h1>Local meeting title test</h1>')
    await page.waitForFunction(()=>document.querySelector('[aria-label="Pause tiling"]').checked)
    await call.evaluate(()=>document.title='Project notes')
    await page.waitForFunction(()=>!document.querySelector('[aria-label="Pause tiling"]').checked)
    await call.evaluate(()=>document.title='Meet - second-qa')
    await page.waitForFunction(()=>document.querySelector('[aria-label="Pause tiling"]').checked)
    await setToggle(paused,false)
    await delay(6200)
    assert(!await paused.isChecked())
    console.log('PASS Chrome meeting titles paused and resumed tiling. Manual override persisted during a call')
  } finally { await chrome.close() }
  await setToggle(meeting,false)
  await visit('Home')
  await tile(/notepad/i).click()
  await visit('Mini window')
  await button('Return to strip').waitFor()
  await visit('Automation')
  await visit('Refresh list')
  await page.getByText(/Mini window.*Return it from Home/).first().waitFor()
  await visit('Home')
  await visit('Return to strip')
  await tile(/notepad/i).waitFor()
  console.log('PASS diagnostics explained the floating mini window and it returned to the strip')
  await visit('Workspaces')
  await page.getByLabel('Layout name',{exact:true}).fill('Desktop QA')
  await visit('Save current layout')
  await button('Favorite Desktop QA').waitFor()
  ps('Get-Process notepad -ErrorAction Stop | ForEach-Object { $_.CloseMainWindow() | Out-Null; if (!$_.WaitForExit(8000)) { throw "Notepad still open" } }')
  await visit('Start')
  const entries=page.getByLabel('Open folders and websites',{exact:false})
  const folder=path.join(process.cwd(),'QA folder')
  fs.mkdirSync(folder,{recursive:true})
  await entries.fill(Array.from({length:7},(_,n)=>'https://example.com/'+n).join('\n'))
  await visit('Start workspace')
  await page.getByText(/Use up to six/).first().waitFor()
  await entries.fill(folder+'\nhttps://striderwm.vercel.app/guide/')
  await visit('Start workspace')
  await page.getByText(/Arranged [1-9]/).first().waitFor({timeout:26000})
  assert.equal(ps('[bool](Get-Process notepad -ErrorAction SilentlyContinue)'),'True')
  await visit('Home')
  await tile(/notepad/i).waitFor()
  console.log('PASS workspace rejected seven links, reopened Notepad and accepted a local folder and HTTPS guide')
}
main().then(()=>{ console.log('COMPLETE '+run); process.exit(0) }).catch(async e=>{
  console.error(e.stack)
  if (page && !page.isClosed()) {
    console.error((await page.locator('.page').innerText().catch(()=>'' )).slice(0,1500))
    await page.screenshot({path:'results/failure.png',timeout:4000}).catch(()=>{})
  }
  process.exit(1)
})
