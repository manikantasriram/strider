// Installs, upgrades, breaks, repairs and removes Strider on an invisible desktop,
// under a test name ("Strider Test") that can't touch a real copy.
//   node scripts/test-installer.mjs <new exe> [old exe]
// Both must be built with: npx tauri build --no-bundle --config '{"identifier":"app.strider.test"}'
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const target = process.env.CARGO_TARGET_DIR ?? join(root, 'target')
const tool = name => join(target, 'debug', `strider-${name}.exe`)
const LOCAL = process.env.REAL_LOCALAPPDATA ?? process.env.LOCALAPPDATA
const dir = join(LOCAL, 'Programs', 'Strider Test'), app = join(dir, 'strider-app.exe')
const shortcut = join(process.env.APPDATA, 'Microsoft/Windows/Start Menu/Programs/Strider Test.lnk')
const UNINSTALL = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\app.strider.test_is1'
const SCHEME = 'HKCU\\Software\\Classes\\strider-test'
const sleep = ms => new Promise(done => setTimeout(done, ms))
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex')
function reg(key, value) {
  const r = spawnSync('reg', ['query', key, ...(value ? ['/v', value] : ['/ve'])], { encoding: 'utf8' })
  return r.status === 0 ? r.stdout.match(/REG_\w+\s+(.*)/)?.[1].trim() ?? '' : null
}
/** Process ids of the installed test copy, by full path. */
const running = () => execFileSync('pwsh', ['-NoProfile', '-Command', `(Get-Process strider-app -ErrorAction SilentlyContinue | Where-Object Path -eq '${app}').Id -join ' '`], { encoding: 'utf8' }).trim().split(' ').filter(Boolean).map(Number)
async function until(what, test, ms = 10000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await test()) return
  assert.fail(`waited ${ms / 1000} s for: ${what}`)
}

const PHASES = {
  async 'install and upgrade'(s) {
    const first = s.old ?? s.new
    setup(s, first, 'install')
    assert.equal(sha(app), first.sha); assert(existsSync(shortcut)); assert.equal(reg(UNINSTALL, 'DisplayVersion'), first.version)
    assert(reg(SCHEME + '\\shell\\open\\command').includes(app))
    console.log(`  Installed ${first.version} in ${s.seconds} s`)
    spawn(app, [], { stdio: 'ignore' }); await until('the tray program', () => running().length === 1); await sleep(2500)
    const before = readFileSync(s.settings, 'utf8')
    writeFileSync(s.settings, JSON.stringify({ ...JSON.parse(before), innerGap: 17, hotkeys: { overview: 'Ctrl+Alt+F8' } }))
    writeFileSync(s.layout, s.layoutText)
    const [pid] = running()
    setup(s, s.new, 'upgrade')
    assert(!running().includes(pid), 'the old program is still running'); assert.equal(sha(app), s.new.sha)
    assert.equal(reg(UNINSTALL, 'DisplayVersion'), s.new.version)
    console.log(`  Upgraded to ${s.new.version} while running in ${s.seconds} s`)
    setup(s, s.new, 'update', '/STRIDERUPDATE=1', '/STRIDEROPEN=1')
    assert.match(log(s, 'update'), /health check passed/); assert.equal(running().length, 1, 'Strider did not reopen')
    await sleep(1500)
    const kept = JSON.parse(readFileSync(s.settings, 'utf8'))
    assert.equal(kept.innerGap, 17, 'a setting was lost'); assert.equal(kept.hotkeys.overview, 'Ctrl+Alt+F8', 'a shortcut was lost')
    assert.equal(readFileSync(s.layout, 'utf8'), s.layoutText, 'a saved layout changed')
    console.log('  Updated itself, reopened, and kept settings, shortcut and layout')
  },
  async 'broken update'(s) {
    if (!running().length) { spawn(app, [], { stdio: 'ignore' }); await until('the tray program', () => running().length === 1); await sleep(1500) }
    const code = setup(s, s.broken, 'broken', '/STRIDERUPDATE=1')
    assert.match(log(s, 'broken'), /Restored the previous executable/); assert.equal(sha(app), s.new.sha, 'the working version was not put back')
    console.log(`  A version that does not start was undone (setup ended with ${code})`)
  },
  async 'uninstall'(s) {
    const win = spawn(tool('testwin'), ['2'], { stdio: 'ignore' }); await sleep(600)
    const places = () => execFileSync(tool('probe'), ['list', '--all'], { encoding: 'utf8' }).split('\n').filter(l => /testwin/i.test(l)).sort().join('\n')
    const before = places(); assert(before, 'no test windows')
    spawn(app, [], { stdio: 'ignore' }); await until('the tray program', () => running().length === 1); await until('tiling', () => places() !== before)
    await sleep(800); remove(s)
    await until('Strider to close', () => running().length === 0); await until('windows to go back', () => places() === before, 5000)
    clean(); assert(existsSync(s.settings), 'uninstalling deleted the settings')
    console.log(`  Uninstalled while running in ${s.seconds} s: windows back, nothing left behind, settings kept`)
    setup(s, s.new, 'again'); assert.equal(sha(app), s.new.sha); remove(s); clean(); win.kill()
    console.log('  Installed again and uninstalled while closed')
  },
}
function timed(s, run) { const t = Date.now(); const r = run(); s.seconds = ((Date.now() - t) / 1000).toFixed(1); return r }
const log = (s, name) => readFileSync(join(s.work, name + '.log'), 'utf8')
function setup(s, version, name, ...args) {
  const r = timed(s, () => spawnSync(version.installer, ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', `/LOG=${join(s.work, name + '.log')}`, ...args], { timeout: 60000 }))
  if (version !== s.broken) assert.equal(r.status, 0, `${name}: setup ended with ${r.status}\n${log(s, name).split('\n').slice(-12).join('\n')}`)
  return r.status
}
function remove(s) {
  const exe = reg(UNINSTALL, 'UninstallString').replaceAll('"', '')
  assert.equal(resolve(exe, '..'), resolve(dir))
  assert.equal(timed(s, () => spawnSync(exe, ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'], { timeout: 40000 })).status, 0)
}
function clean() {
  for (const path of [app, shortcut]) assert(!existsSync(path), `left behind: ${path}`)
  for (const key of [UNINSTALL, SCHEME]) assert.equal(spawnSync('reg', ['query', key]).status, 1, `left behind: ${key}`)
}

if (process.env.STRIDER_INSTALL_PHASE) {
  const s = JSON.parse(readFileSync(process.env.STRIDER_INSTALL_STATE, 'utf8'))
  try { await PHASES[process.env.STRIDER_INSTALL_PHASE](s); process.exit(0) } catch (e) { console.error(e); process.exit(1) }
}

const [newExe, oldExe] = process.argv.slice(2)
assert(newExe, 'Name the program to test, built with the test identifier.')
assert(!existsSync(dir), `${dir} exists already. Uninstall “Strider Test” first.`)
const work = mkdtempSync(join(tmpdir(), 'strider-install-')), home = join(work, 'home')
mkdirSync(home)
const iscc = [join(LOCAL, 'Programs/Inno Setup 6/ISCC.exe'), 'C:/Program Files (x86)/Inno Setup 6/ISCC.exe'].find(existsSync)
assert(iscc, 'Inno Setup 6 is not installed.')
function make(exe, version) {
  const out = join(work, version)
  execFileSync(iscc, ['/Q', `/O${out}`, `/DExe=${resolve(exe)}`, '/DAppIdent=app.strider.test', '/DAppTitle=Strider Test', '/DScheme=strider-test', `/DAppVersion=${version}`, join(root, 'packaging/windows/Strider.iss')], { stdio: 'inherit' })
  return { version, sha: sha(exe), installer: join(out, `Strider Test_${version}_x64-setup.exe`) }
}
const s = { work, settings: join(home, 'settings.json'), layout: join(home, 'layouts', 'Writing.json'), layoutText: '{"name":"Writing","monitors":[]}' }
mkdirSync(join(home, 'layouts'))
s.new = make(newExe, '1.1.0'); s.old = oldExe && make(oldExe, '1.0.0'); s.broken = make(tool('probe'), '9.9.9') // exits at once
console.log(`Installer: ${(statSync(s.new.installer).size / 1048576).toFixed(1)} MB`)
writeFileSync(join(work, 'state.json'), JSON.stringify(s))
let failed = false
for (const phase of Object.keys(PHASES)) {
  console.log(phase)
  const r = spawnSync(tool('probe'), ['desktop', process.execPath, fileURLToPath(import.meta.url)], { stdio: 'inherit', env: { ...process.env, STRIDER_HOME: home, STRIDER_INSTALL_PHASE: phase, STRIDER_INSTALL_STATE: join(work, 'state.json') } })
  if (r.status) { failed = true; break }
}
if (failed) { console.log(`FAILED. Logs: ${work}`); process.exit(1) }
await sleep(1000)
for (const path of [work, join(LOCAL, 'app.strider.test')]) try { rmSync(path, { recursive: true, force: true }) } catch { console.log(`left behind: ${path}`) }
console.log('Installer: all passed')
