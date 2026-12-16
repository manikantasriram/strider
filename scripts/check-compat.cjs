// Runs only on a disposable standard-user desktop with the validation MSIX.
// Check native HWND geometry, rather than inferring support from a UI label.
const { chromium } = require('playwright-core')
const { spawn, execFileSync } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const base = path.resolve(__dirname)
assert(fs.existsSync(path.join(base,'hosted-test.txt')))
const programs = [
  ['Windows PowerShell ISE','C:/Windows/System32/WindowsPowerShell/v1.0/PowerShell_ISE.exe', ['-NoProfile']],
  ['Notepad', 'C:/Windows/System32/notepad.exe', []],
  ['Paint', 'C:/Windows/System32/mspaint.exe', []],
  ['Chrome', 'Google/Chrome/Application/chrome.exe', ['--no-first-run','--no-default-browser-check','--user-data-dir='+path.join(base,'ChromeQA'),'about:blank']],
  ['Edge', 'Microsoft/Edge/Application/msedge.exe', ['--no-first-run','--no-default-browser-check','--user-data-dir='+path.join(base,'EdgeQA'),'about:blank']],
  ['Firefox','Mozilla Firefox/firefox.exe', ['-no-remote','-profile',path.join(base,'FoxQA'),'about:blank']],
  ['VS Code','Strider-QA-VSCode/Code.exe',['--disable-extensions','--disable-telemetry','--skip-welcome','--skip-release-notes','--user-data-dir='+path.join(base,'VSCodeQA'),'--new-window']],
]
// ISE loads WPF on a fresh Windows account. Wait for its actual main window,
// rather than starting our UI timeout at process creation or a splash screen.
function waitForEditor(pid) {
  assert(Number.isSafeInteger(pid) && pid>0)
  const script = [
    '$ErrorActionPreference="Stop"',
    '$p=Get-Process -Id '+pid,
    'if($p.ProcessName -ne "powershell_ise"){throw "Unexpected editor process"}',
    '$end=[DateTime]::UtcNow.AddSeconds(75)',
    'do { Start-Sleep -Milliseconds 400; $p.Refresh(); if($p.HasExited){throw "ISE exited during startup"} } while (($p.MainWindowHandle -eq [IntPtr]::Zero -or $p.MainWindowTitle -notmatch "PowerShell ISE" -or !$p.Responding) -and [DateTime]::UtcNow -lt $end)',
    'if($p.MainWindowHandle -eq [IntPtr]::Zero){throw "ISE did not create a main window"}',
    'Write-Output ("ISE main HWND " + $p.MainWindowHandle.ToInt64() + " responding " + $p.Responding)',
    '[void](New-Object -ComObject WScript.Shell).AppActivate($p.Id)'
  ].join('; ')
  console.log(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],
    {timeout:90000,encoding:'utf8'}).trim())
}

function rectangle(id) {
  assert(/^[0-9]+$/.test(id))
  const command = [
    '$ErrorActionPreference="Stop"',
    "Add-Type -Name StriderRect -Namespace QA -MemberDefinition '"+
    '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool GetWindowRect(System.IntPtr hwnd, [System.Runtime.InteropServices.Out] int[] rect);'+
    '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr hwnd,out uint processId);'+"'",
    '$rect = New-Object int[] 4; [uint32]$owner = 0',
    'if(![QA.StriderRect]::GetWindowRect([IntPtr]'+id+',$rect)) { throw "Window closed" }',
    '[void][QA.StriderRect]::GetWindowThreadProcessId([IntPtr]'+id+',[ref]$owner)',
    '$proc=Get-Process -Id $owner',
    '[PSCustomObject]@{exe=$proc.ProcessName;pid=$owner;file=$proc.Path;left=$rect[0];top=$rect[1];width=($rect[2]-$rect[0]);height=($rect[3]-$rect[1])} | ConvertTo-Json -Compress'
  ].join('; ')
  return JSON.parse(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{timeout:10000, encoding:'utf8'}))
}
async function run() {
  fs.mkdirSync(path.join(base,'FoxQA'),{recursive:true})
  fs.writeFileSync(path.join(base,'FoxQA','user.js'), [
    'user_pref("browser.shell.checkDefaultBrowser",false);',
    'user_pref("browser.aboutwelcome.enabled",false);',
    'user_pref("browser.startup.page",0);'
  ].join('\n'))
  const browser=await chromium.connectOverCDP('http://127.0.0.1:'+Number(process.argv[2]))
  let page
  for(let retry=0;retry<40 && !page;retry++){
    page=browser.contexts().flatMap(c=>c.pages()).find(p=>new URL(p.url()).hostname==='tauri.localhost')
    if(!page) await wait(250)
  }
  assert(page,'No desktop page')
  page.setDefaultTimeout(6500)
  const btn=name=>page.getByRole('button',{name,exact:true})
  const left=page.getByRole('combobox',{name:'Left window',exact:true})
  const right=page.getByRole('combobox',{name:'Right window',exact:true})
  const ids=()=>left.locator('option').evaluateAll(list=>list.map(e=>e.value).filter(Boolean))
  const verified=new Set()
  let failures=0
  try {
    await btn('Home').click()
    await left.waitFor()
    const initial=await ids()
    assert(initial.length>=3)
    const partner=initial[0]
    for (const [name,loc,args] of programs) {
      const file=[loc,...['C:/Program Files/','C:/Program Files (x86)/'].map(root=>root+loc)].find(f=>fs.existsSync(f))
      if(!file){console.log('NOT INSTALLED',name);continue}
      const before=await ids()
      // Real window measurements below must belong to this application.
      const exe=path.basename(file,'.exe').toLowerCase()
      const app=spawn(file,args,{stdio:'ignore',detached:true})
      app.on('error',e=>console.log('Launch issue',name,e.code))
      app.unref()
      try {
        let candidate, owner
        const expectedPath=path.resolve(file).toLowerCase()
        // Some launchers hand off to a second process from the same install.
        // Require a newly observed HWND and either our PID or that exact path.
        const matches=rect=>rect.exe.toLowerCase()===exe &&
          (rect.pid===app.pid || (rect.file && path.resolve(rect.file).toLowerCase()===expectedPath))
        // ISE can take longer to initialize its first .NET desktop window.
        if (name==='Windows PowerShell ISE') waitForEditor(app.pid)
        const attempts=name==='Windows PowerShell ISE'?48:24
        for(let i=0;i<attempts && !candidate;i++){
          // Opening a maximized app can occlude WebView2 and suspend Home's refresh.
          if (i===1 || i===7 || i===13 || i===30) await page.bringToFront()
          if (i===12) {
            // If the webview was suspended behind the new window, refresh Home
            // and require the exact same native HWND and process ownership checks.
            await btn('Workspaces').click()
            await btn('Home').click()
            await left.waitFor()
          }
          await wait(550)
          const add=(await ids()).filter(x=>!before.includes(x))
          if(add.length){
            await wait(1000)
            for(const id of add){
              if(!/^\d+$/.test(id)) continue
              try {
                const window=rectangle(id)
                if(matches(window)){candidate=id;owner=window.pid;break}
              } catch { /* e.g. a splash window closed */ }
            }
          }
        }
        if(!candidate){
          await btn('Automation').click()
          await btn('Refresh list').click()
          await wait(450)
          const reasons=await page.locator('.window-checks .row').allTextContents()
          console.log('Window classifications',reasons.map(s=>s.slice(0,120)))
          await btn('Home').click()
          await left.waitFor()
          console.log('INCONCLUSIVE',name,'no stable resizable main window seen', {
            exit: app.exitCode, visible: await page.evaluate(()=>document.visibilityState),
            before:before.length, after:(await ids()).length
          })
          continue
        }
        // Allow each real application to finish its own first-run layout.
        await wait(2800)
        await page.bringToFront()
        if (await left.inputValue()===partner) await left.selectOption(initial[2])
        if (await right.inputValue()===candidate) await right.selectOption(initial[1])
        await right.selectOption(partner)
        await left.selectOption(candidate)
        const sizes=[]
        console.log('TESTING', name)
        for(const preset of ['Equal','Wide left']){
          await btn(preset).click()
          await btn('Pair windows').click()
          await page.locator('.quick-pair [role=status]').filter({hasText:/Paired[.]/}).first().waitFor({timeout:3500})
          await wait(1700)
          let rect=rectangle(candidate)
          if (sizes.length && Math.abs(rect.width-sizes[0].width)<40) {
            // Wait for any outstanding asynchronous window-manager request.
            await wait(1600)
            rect=rectangle(candidate)
          }
          assert.equal(rect.pid,owner,'Window changed owners during the test')
          assert(matches(rect),'Launch identity changed during the test')
          assert(rect.width>0&&rect.height>0)
          sizes.push(rect)
        }
        const delta=sizes[1].width-sizes[0].width
        console.log('GEOMETRY',name,JSON.stringify(sizes))
        if(delta<40) {console.log('LIMITED',name,'did not accept both widths on the test display');failures++;continue}
        const [first,second]=sizes
        assert(Math.abs(first.left-second.left)<=20 && Math.abs(first.top-second.top)<=20,'Pair changed the window origin')
        assert(Math.abs(first.height-second.height)<=20,'Pair changed window height')
        assert(Math.abs(second.width/first.width-1.34)<0.12,'Unexpected preset ratio')
        verified.add(name)
        console.log('PASS native Quick Pair resize',name)
      }catch(e){
        console.log('ERROR TESTING',name,String(e).slice(0,215))
        failures++
      }finally{
        // Only the process we created with an isolated profile, never by name.
        if(app.pid && app.exitCode===null && !app.killed) app.kill()
      }
    }
    console.log('RESULT',verified.size,'apps resized,',failures,'require review')
    for(const [name] of programs) {
      assert(verified.has(name),name+' was not verified')
    }
    assert.equal(failures,0,'One or more applications need review')
  } finally {
    await browser.close()
  }
}
run().catch(e=>{console.error(e);process.exit(1)})
