// Real key presses and mouse movement, and a real hang.
// Windows sends input only to the desktop on screen, so the first part shows a
// test desktop for about 30 seconds, then gives the screen back. It refuses to
// start unless the PC has been idle for 3 minutes. Run test-app.mjs first: this
// uses the programs it builds.
//   node scripts/test-input.mjs [keys | hang]
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const bin = (name) => join(process.env.CARGO_TARGET_DIR ?? join(root, "target"), "debug", `strider-${name}.exe`);
const part = process.env.STRIDER_INPUT_TEST;
if (!part) {
  let failed = 0;
  for (const which of process.argv[2] ? [process.argv[2]] : ["hang", "keys"]) {
    const home = mkdtempSync(join(tmpdir(), "strider-input-"));
    const run = spawnSync(bin("probe"), [which === "keys" ? "screen" : "desktop", process.execPath, fileURLToPath(import.meta.url)],
      { stdio: "inherit", env: { ...process.env, STRIDER_INPUT_TEST: which, STRIDER_HOME: home, APPDATA: home, LOCALAPPDATA: home } });
    if (run.status) failed = run.status;
    await new Promise((r) => setTimeout(r, 500));
    try { rmSync(home, { recursive: true, force: true }); } catch { console.log(`left behind: ${home}`); }
  }
  process.exit(failed);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const probe = (...args) => execFileSync(bin("probe"), args, { encoding: "utf8" }).trim();
const KEY = { CapsLock: "14", Ctrl: "11", Alt: "12", Shift: "10", Left: "25", Right: "27", Home: "24", F2: "71", F1: "70", F5: "74", F6: "75", F7: "76", F9: "78" };
const press = (combo) => probe("press", ...combo.split("+").map((k) => KEY[k] ?? k.charCodeAt(0).toString(16)));
const all = () => probe("list", "--all").split(/\r?\n/).filter((l) => l.includes("Strider test ")).map((l) => {
  const m = /(-?\d+),(-?\d+) (\d+)x(\d+)/.exec(l);
  return { title: /Strider test \d/.exec(l)[0], x: +m[1], y: +m[2], w: +m[3], h: +m[4] };
});
const focus = () => probe("focus");
const of = (title) => all().find((w) => w.title === title);
async function until(what, test, ms = 4000) {
  let last;
  for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) if ((last = await test())) return last;
  throw Error(`timed out: ${what}. Focus: ${focus()}. Windows: ${JSON.stringify(all())}`);
}
let failed = 0;
async function step(name, run) {
  try { await run(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
}
const settings = join(process.env.STRIDER_HOME, "settings.json");
writeFileSync(settings, JSON.stringify({ settingsVersion: 3, tourDone: true, hintShown: true, animMs: 0, focusFollowsMouse: part === "keys", extraHotkeys: { bento: "Ctrl+Alt+F9" },
  // A running Strider already owns the default keys, and Windows gives each key to one program.
  hotkeys: { "toggle-full": "Ctrl+Alt+Shift+F5", "pop-out-all": "Ctrl+Alt+Shift+F6", quit: "Ctrl+Alt+Shift+F7" } }));
const windows = spawn(bin("testwin"), ["4"], { stdio: "ignore" });
await sleep(500);
const start = all();
const app = spawn(bin("app"), ["--only", "strider-testwin.exe"], { stdio: "ignore" });
const ended = new Promise((r) => app.on("exit", r));
await until("tiling", () => JSON.stringify(all()) !== JSON.stringify(start), 10000);
await sleep(600);
const [, , screenW, screenH] = /(-?\d+),(-?\d+) (\d+)x(\d+)/.exec(probe("monitors")).slice(1).map(Number);
const shown = (w) => w.x >= -40 && w.x + w.w / 2 < screenW && w.y + w.h / 2 < screenH;

if (part === "keys") {
  await step("CapsLock with an arrow goes to the next window", async () => {
    press("CapsLock+Home"); await sleep(250);
    const first = focus(); press("CapsLock+Right");
    await until("focus to move", () => focus() !== first);
    const second = focus(); press("CapsLock+Left"); await until("focus to come back", () => focus() === first);
    assert.notEqual(second, first);
  });
  await step("a CapsLock key and a Ctrl+Alt key change the width", async () => {
    const name = focus(), { w } = of(name);
    press("CapsLock+F"); await until("full width", () => of(name).w > screenW * 0.9);
    press("Ctrl+Alt+Shift+F5"); await until("the old width", () => Math.abs(of(name).w - w) < 4);
  });
  await step("CapsLock+D moves the window and CapsLock+U undoes it", async () => {
    const name = focus(); const order = () => all().filter((w) => w.w).sort((a, b) => a.x - b.x).map((w) => w.title).join();
    const was = order(); press("CapsLock+D"); await until("a new order", () => order() !== was);
    press("CapsLock+U"); await until("the old order", () => order() === was); assert.equal(focus(), name);
  });
  await step("a second shortcut works", async () => {
    press("Ctrl+Alt+F9"); await until("the grid", () => all().every(shown));
    press("Ctrl+Alt+Shift+F6"); await until("the strip", () => !all().every(shown));
  });
  await step("CapsLock+F2 and F1 switch workspace", async () => {
    press("CapsLock+F2"); await until("an empty workspace", () => !all().some(shown));
    press("CapsLock+F1"); await until("the windows back", () => all().some(shown));
  });
  await step("CapsLock+I makes a scratchpad and CapsLock+P hides and shows it", async () => {
    press("CapsLock+Home"); await sleep(250);
    const name = focus(); press("CapsLock+I"); await sleep(400);
    if (shown(of(name))) { press("CapsLock+P"); await until("hidden", () => !shown(of(name))); }
    press("CapsLock+P"); await until("shown", () => shown(of(name)) && focus() === name);
    press("CapsLock+P"); await until("hidden again", () => !shown(of(name)));
    press("CapsLock+P"); await until("shown", () => shown(of(name)));
    press("CapsLock+I"); await sleep(400);
  });
  await step("focus follows the mouse", async () => {
    press("CapsLock+V"); await sleep(500);
    const [a, b] = all().filter((w) => shown(w) && w.w > 100).sort((l, r) => l.x - r.x);
    for (const w of [a, b, a]) {
      probe("mouse", String(w.x + 60), String(w.y + 200)); await sleep(80);
      probe("mouse", String(w.x + 90), String(w.y + 240));
      await until(`${w.title} to get focus`, () => focus() === w.title);
    }
  });
  await step("the quit shortcut puts every window back", async () => {
    press("Ctrl+Alt+Shift+F7"); await until("Strider to close", () => app.exitCode !== null, 8000);
    await until("old places", () => JSON.stringify(all().map(({ title, x, y, w, h }) => [title, x, y, w, h]).sort()) === JSON.stringify(start.map(({ title, x, y, w, h }) => [title, x, y, w, h]).sort()));
  });
} else {
  await step("if the window manager hangs, a new copy takes over", async () => {
    const t = Date.now(); probe("freeze", "StriderHost");
    await Promise.race([ended, sleep(55000).then(() => { throw Error("the stuck copy never closed"); })]);
    console.log(`     noticed and closed after ${Math.round((Date.now() - t) / 1000)} s`);
    await until("a new copy to tile", () => all().some((w) => w.y < 60 && w.h > screenH * 0.7), 10000);
    execFileSync(bin("app"), ["--cmd", "quit"]);
    await until("windows back in place", () => start.every((s) => { const w = of(s.title); return w.x === s.x && w.y === s.y && w.w === s.w; }), 6000);
  });
}
const crash = join(process.env.STRIDER_HOME, "crash.log");
if (existsSync(crash)) { failed++; console.log(`FAIL Strider crashed\n${readFileSync(crash, "utf8")}`); }
windows.kill(); app.kill();
console.log(failed ? `${failed} FAILED` : `${part}: all passed`);
process.exit(failed ? 1 : 0);
