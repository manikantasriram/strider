// Every unit test, quickly: build the Rust tests once, then run each test
// program (and the Node tests) at the same time.
//
//   node scripts/test-fast.mjs
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))

function run(name, cmd, args) {
  return new Promise((resolve) => {
    const started = Date.now()
    const child = spawn(cmd, args, { cwd: root, windowsHide: true })
    let out = ''
    let log = ''
    child.stdout.on('data', (d) => { out += d; log += d })
    child.stderr.on('data', (d) => { log += d })
    child.on('error', (e) => resolve({ name, code: -1, out, log: log + e, ms: 0 }))
    child.on('close', (code) => resolve({ name, code, out, log, ms: Date.now() - started }))
  })
}

const seconds = (ms) => `${(ms / 1000).toFixed(1)}s`
const build = await run('build', 'cargo', ['test', '--workspace', '--locked', '--no-run', '--message-format=json-render-diagnostics'])
if (build.code !== 0) {
  console.error(build.log.split('\n').filter((l) => !l.startsWith('{')).join('\n'))
  process.exit(1)
}
const programs = build.out.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l))
  .filter((m) => m.reason === 'compiler-artifact' && m.profile.test && m.executable)
if (!programs.length) {
  console.error('No Rust test programs were built.')
  process.exit(1)
}
console.log(`built ${programs.length} test programs in ${seconds(build.ms)}`)

const results = await Promise.all([
  ...programs.map((m) => run(m.target.name, m.executable, [])),
  run('doc tests', 'cargo', ['test', '--workspace', '--locked', '--doc']),
  run('app types', process.execPath, ['app/node_modules/typescript/bin/tsc', '-p', 'app']),
  run('node', process.execPath, ['--test', 'scripts/workspace.test.mjs']),
])
let total = 0
for (const r of results) {
  const passed = [...r.log.matchAll(/(\d+) passed|pass (\d+)/g)].reduce((n, m) => n + Number(m[1] ?? m[2]), 0)
  total += passed
  console.log(`${r.code === 0 ? 'ok  ' : 'FAIL'} ${r.name}: ${passed} passed (${seconds(r.ms)})`)
  if (r.code !== 0) console.error(r.log)
}
const failed = results.filter((r) => r.code !== 0).length
console.log(failed ? `${failed} suite(s) FAILED` : `all ${total} tests passed`)
process.exit(failed ? 1 : 0)
