// Checks the built site (out/) in Microsoft Edge: every page, in both themes and
// several widths, its links, accessibility, the demo, and the shortcut list.
// Run `npm run build` first, then `npm run check`.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Playwright and axe are installed with the app.
const require = createRequire(new URL('../../app/package.json', import.meta.url));
const { chromium } = require('playwright-core');
const { AxeBuilder } = require('@axe-core/playwright');
const root = fileURLToPath(new URL('../out/', import.meta.url));
const shots = process.env.SITE_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml', '.json': 'application/json' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.startsWith('/_vercel/')) { res.writeHead(200, { 'content-type': 'text/javascript' }).end(); return; }
  let file = join(root, path);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  const ok = existsSync(file);
  res.writeHead(ok ? 200 : 404, { 'content-type': TYPES[extname(file)] ?? (path.includes('image') ? 'image/png' : 'text/html') }).end(readFileSync(ok ? file : join(root, '404.html')));
}).listen(0, '127.0.0.1');
await new Promise(done => server.once('listening', done));
const base = `http://127.0.0.1:${server.address().port}`;

const pages = readdirSync(root, { recursive: true }).map(f => '/' + f.split(sep).join('/')).filter(f => f.endsWith('/index.html') && !/\/(_|404)/.test(f)).map(f => f.slice(0, -10));
const problems = [];
const check = (ok, text) => { if (!ok) problems.push(text); };
const browser = await chromium.launch({ channel: 'msedge' });

// Links: every page and section that is linked to exists.
const ids = new Map(), links = [];
for (const path of pages) {
  const html = readFileSync(join(root, path, 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
  ids.set(path, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1])));
  for (const [, href] of html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) links.push([path, href]);
  check((html.match(/<h1/g) ?? []).length === 1, `${path}: needs exactly one h1`);
  check(/<meta name="description" content="[^"]{40,170}"/.test(html), `${path}: description missing or the wrong length`);
  check(!/free trial|trial build|buy now|checkout|proprietary|RC1|upcoming/i.test(html.replace(/<[^>]+>/g, ' ')) , `${path}: old purchase text`);
}
for (const [from, href] of links) {
  if (!/^[/#]/.test(href)) continue;
  const url = new URL(href, 'http://x' + from);
  check(ids.has(url.pathname), `${from}: dead link ${href}`);
  if (url.hash) check(ids.get(url.pathname)?.has(url.hash.slice(1)), `${from}: no section ${href}`);
}

// Every page: no errors, no sideways scrolling, no accessibility problems.
const jobs = pages.flatMap(path => ['light', 'dark'].map(theme => [path, theme]));
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let job; (job = jobs.pop());) {
    const [path, theme] = job;
    const context = await browser.newContext({ colorScheme: theme, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', e => problems.push(`${path} ${theme}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') problems.push(`${path} ${theme}: ${m.text()}`); });
    page.on('response', r => { if (r.status() >= 400) problems.push(`${path} ${theme}: ${r.status()} ${r.url()}`); });
    await page.goto(base + path, { waitUntil: 'networkidle' });
    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(over <= 0, `${path} ${theme}: ${over}px too wide at ${width}: ${over > 0 ? await page.evaluate(() => [...document.querySelectorAll('main *, footer *, header *')].filter(e => e.getBoundingClientRect().right > innerWidth && !e.closest('.screen, .mini, .scroll')).slice(0, 3).map(e => e.tagName + '.' + e.className + ' ' + e.textContent.slice(0, 20)).join('; ')) : ''}`);
      if (width !== 390 && width !== 1440) continue;
      const { violations } = await new AxeBuilder({ page }).analyze();
      for (const v of violations) problems.push(`${path} ${theme} ${width}: ${v.id} on ${v.nodes.slice(0, 3).map(n => n.target).join(', ')}`);
      for (const img of await page.locator('img:visible').all()) {
        await img.scrollIntoViewIfNeeded();
        check(await img.evaluate(async e => { await e.decode().catch(() => {}); return e.naturalWidth > 0; }), `${path} ${theme}: picture did not load: ${await img.getAttribute('src')}`);
      }
      if (shots) await page.screenshot({ path: join(shots, `${path.replaceAll('/', '_')}-${theme}-${width}.png`), fullPage: true });
    }
    await context.close();
  }
}));

// The demo does what the page says.
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
await page.goto(base);
const windows = page.locator('.stage .win');
const width = name => windows.filter({ has: page.locator('.title', { hasText: name }) }).first().evaluate(e => Math.round(e.getBoundingClientRect().width));
await page.waitForTimeout(900);
const [editor, count] = [await width('Editor'), await windows.count()];
await page.getByRole('button', { name: 'Open another window' }).click();
await page.waitForTimeout(900);
check(await width('Editor') === editor, 'demo: opening an app changed the editor’s width');
check(await windows.count() === count + 1, 'demo: the new app did not open');
await page.getByRole('button', { name: 'Previous window' }).click();
await page.getByRole('button', { name: 'Next window' }).click();
await page.locator('.demo-start').getByRole('button', { name: 'Grid' }).click();
await page.waitForTimeout(900);
const inside = await page.locator('.stage').evaluate(s => { const b = s.getBoundingClientRect(); return [...s.querySelectorAll('.win')].every(w => { const r = w.getBoundingClientRect(); return r.left >= b.left - 1 && r.right <= b.right + 1 && r.bottom <= b.bottom + 1; }); });
check(inside, 'demo: the grid leaves a window off screen');
await page.getByRole('button', { name: 'Dark theme' }).first().click();
await page.reload();
check(await page.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'the chosen theme is not remembered');

// Strider is blue: no yellow or amber in anything the pages draw with CSS.
for (const theme of ['light', 'dark']) {
  await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
  const yellow = await page.evaluate(() => {
    const found = new Set();
    for (const e of document.querySelectorAll('body, body *')) {
      const style = getComputedStyle(e);
      for (const name of ['color', 'backgroundColor', 'borderTopColor', 'outlineColor', 'boxShadow', 'backgroundImage', 'fill']) {
        for (const [, r, g, b] of style[name].matchAll(/rgba?\((\d+), (\d+), (\d+)/g)) {
          const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
          if (max - min > 70 && +r >= +g && +g > +b) {
            const hue = 60 * (g - b) / (max - min);
            if (hue > 30 && hue < 70) found.add(`${e.tagName}.${e.getAttribute('class')} ${name} ${r},${g},${b}`);
          }
        }
      }
    }
    return [...found].slice(0, 8);
  });
  check(!yellow.length, `${theme}: yellow on the home page: ${yellow.join('; ')}`);
}

// The shortcut page lists what the app really does.
const rust = readFileSync(new URL('../../crates/core/src/wm.rs', import.meta.url), 'utf8');
const { SHORTCUTS } = await import('../app/shortcuts-data.ts');
const sign = { '←': 'Left', '→': 'Right', '↑': 'Up', '↓': 'Down' };
function expand(combo) {
  const at = combo.lastIndexOf('+') === combo.length - 1 ? combo.length - 2 : combo.lastIndexOf('+');
  const [mods, keys] = [combo.slice(0, at), combo.slice(at + 1)];
  const run = keys.match(/^(F?)1 to F?9$/);
  return (run ? Array.from({ length: 9 }, (_, i) => `${run[1]}${i + 1}`) : keys.split(' / ')).map(k => `${mods}+${sign[k] ?? k}`);
}
const table = (start, end) => rust.slice(rust.indexOf(start), rust.indexOf(end, rust.indexOf(start)));
const MODS = { CA: 'Ctrl+Alt', CAS: 'Ctrl+Alt+Shift', CWA: 'Ctrl+Win+Alt' };
const real = {
  caps: [...table('pub const CAPS_LAYER', '];').matchAll(/\(0x\w+, "([^"]+)"/g)].map(m => 'CapsLock+' + m[1]),
  full: [...table('pub const BINDINGS', '\n];').matchAll(/Action::\w+(?:\(\d\))?,\s*(CA|CAS|CWA),\s*[^,]+,\s*"([^"]+)"/g)].map(m => `${MODS[m[1]]}+${m[2]}`),
};
const shown = SHORTCUTS.flatMap(([, items]) => items);
for (const [kind, at] of [['caps', 1], ['full', 2]]) {
  const listed = shown.flatMap(s => s[at] ? expand(s[at]) : []);
  assert(real[kind].length > 40, `could not read the ${kind} shortcuts`);
  for (const key of real[kind]) check(listed.includes(key), `shortcuts: ${key} is missing from the page`);
  for (const key of listed) check(real[kind].includes(key), `shortcuts: ${key} does nothing in the app`);
}

await browser.close();
server.close();
if (problems.length) { console.log(problems.join('\n')); process.exitCode = 1; }
console.log(`${problems.length ? 'FAILED' : 'Passed'}: ${pages.length} pages in two themes, ${links.length} links, the demo and ${real.caps.length + real.full.length} shortcuts`);
