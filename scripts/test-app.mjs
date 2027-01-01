// Drives the real Strider app: the built strider-app.exe, its real window and
// real test windows, all on an invisible Windows desktop with its own data
// folder. Your desktop, settings and installed Strider are not touched.
// Usage: node scripts/test-app.mjs [--keep-build]
import { execFileSync, spawn, spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bin = (name) => join(root, "target", "debug", name);

if (!process.env.STRIDER_APP_TEST) {
  if (!process.argv.includes("--keep-build")) {
    // Its own identity, so it never talks to an installed Strider.
    const cli = join(root, "app", "node_modules", "@tauri-apps", "cli", "tauri.js");
    execFileSync(process.execPath, [cli, "build", "--debug", "--no-bundle", "--config", '{"identifier":"app.strider.test"}'],
      { cwd: join(root, "app"), stdio: ["ignore", "ignore", "inherit"] });
    execFileSync("cargo", ["build", "--locked", "-p", "strider-testwin", "-p", "strider-probe"], { cwd: root, stdio: "inherit" });
  }
  const home = mkdtempSync(join(tmpdir(), "strider-app-"));
  const run = spawnSync(bin("strider-probe.exe"), ["desktop", process.execPath, fileURLToPath(import.meta.url)],
    { cwd: root, stdio: "inherit", env: { ...process.env, STRIDER_APP_TEST: "1", STRIDER_HOME: home, APPDATA: home, LOCALAPPDATA: home } });
  await new Promise((r) => setTimeout(r, 800)); // WebView2 lets go of its files
  try { rmSync(home, { recursive: true, force: true }); } catch { console.log(`left behind: ${home}`); }
  process.exit(run.status ?? 1);
}

// ---- from here on we are on the invisible desktop --------------------------
const require = createRequire(join(root, "app", "package.json"));
const { chromium } = require("playwright-core");
const { default: AxeBuilder } = require("@axe-core/playwright");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const home = process.env.STRIDER_HOME;
const shots = process.env.STRIDER_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const port = await new Promise((done) => {
  const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); });
});
const testwin = spawn(bin("strider-testwin.exe"), ["4"], { stdio: "ignore" });
await sleep(500);
const before = Date.now();
const app = spawn(bin("strider-app.exe"), ["--settings", "--only", "strider-testwin.exe"], {
  stdio: "ignore",
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-address=127.0.0.1 --remote-debugging-port=${port}`,
    WEBVIEW2_USER_DATA_FOLDER: join(home, "webview") },
});
const exited = new Promise((r) => app.on("exit", (code) => r(code)));

/** Real positions of the test windows, straight from Windows. */
function rects() {
  const out = execFileSync(bin("strider-probe.exe"), ["list", "--all"], { encoding: "utf8" });
  return out.split(/\r?\n/).filter((l) => l.includes("Strider test ")).map((l) => {
    const m = /(-?\d+),(-?\d+) (\d+)x(\d+)/.exec(l);
    return { title: /Strider test \d/.exec(l)[0], x: +m[1], y: +m[2], w: +m[3], h: +m[4] };
  }).sort((a, b) => a.title.localeCompare(b.title));
}
async function until(what, test, ms = 7000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < ms) {
    try { last = await test(); if (last) return last; } catch (e) { last = e.message; }
    await sleep(100);
  }
  throw Error(`timed out: ${what} (last: ${JSON.stringify(last)})`);
}
const saved = () => JSON.parse(readFileSync(join(home, "settings.json"), "utf8"));
// At least half of it on the display. Parked windows wait just past an edge.
let screen;
const visible = (r) => {
  const across = Math.min(r.x + r.w, screen.w) - Math.max(r.x, 0);
  const down = Math.min(r.y + r.h, screen.h) - Math.max(r.y, 0);
  return across > r.w / 2 && down > r.h / 2;
};

let failed = 0;
let page;
async function step(name, run) {
  try { await run(); console.log(`ok   ${name}`); } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${String(e.message).split("\n").slice(0, 4).join("\n     ")}`);
    await page?.screenshot({ path: join(tmpdir(), `strider-app-fail-${failed}.png`) }).catch(() => {});
    await page?.keyboard.press("Escape").catch(() => {});
  }
}
try {
  const session = await until("the app window", () => chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 2500 }), 25000);
  page = await until("the page", () => session.contexts().flatMap((c) => c.pages()).find((p) => /tauri\.localhost/.test(p.url())));
  page.setDefaultTimeout(6000);
  screen = await page.evaluate(() => ({ w: screen.width * devicePixelRatio, h: screen.height * devicePixelRatio }));
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const button = (name, exact = true) => page.getByRole("button", { name, exact });
  const open = async (name) => { await page.getByRole("navigation").getByRole("button", { name, exact: true }).click(); };
  const windows = page.locator(".window");
  const shot = (name) => shots ? page.screenshot({ path: join(shots, `${name}.png`) }) : null;

  await step("the home page shows four real windows", async () => {
    await until("four windows", async () => await windows.count() === 4);
    console.log(`     window ready ${Date.now() - before} ms after launch (debug build)`);
    assert.equal(await page.locator(".sample").count(), 0);
    await shot("home");
  });
  await step("a width button changes the real window", async () => {
    await windows.first().click();
    const title = (await windows.first().locator(".window-title").textContent()).trim();
    await page.locator(".inspector .choice label", { hasText: "¼" }).click();
    const narrow = await until("quarter width", () => { const r = rects().find((x) => x.title === title); return Math.abs(r.w / screen.w - 0.25) < 0.04 && r; });
    await page.locator(".inspector .choice label", { hasText: "¾" }).click();
    await until("three quarters", () => rects().find((x) => x.title === title).w > narrow.w * 2.6);
  });
  await step("grid, undo and focus mode", async () => {
    await button("Grid").click();
    await button("Side by side").waitFor();
    const r = await until("all four on screen", () => { const a = rects(); return a.every(visible) && a; });
    assert.equal(r.length, 4);
    await button("Undo").first().click();
    await button("Grid").waitFor();
    await button("Focus mode").click();
    await button("Leave focus mode").click();
    await button("Focus mode").waitFor();
  });
  await step("pairing two windows puts them side by side", async () => {
    await button("Choose windows").click();
    await page.getByRole("slider", { name: "Left window width" }).fill("60");
    await page.getByRole("dialog").getByRole("button", { name: "Pair windows" }).click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await until("60 and 40", async () => (await page.locator(".bar small").allTextContents()).slice(0, 2).join() === "60%,40%");
  });
  await step("workspaces: name one, switch away and back, send a window", async () => {
    await open("Workspaces");
    await page.getByLabel("Name of workspace 2").fill("Research");
    await until("the name is saved", () => saved().workspaceNames[2] === "Research");
    const cards = page.locator(".workspace-grid li");
    await cards.nth(1).getByRole("button", { name: "Show" }).click();
    await until("workspace 2 is showing", async () => /Showing/.test(await cards.nth(1).textContent()));
    assert.match(await cards.nth(0).textContent(), /4 windows/);
    await cards.nth(0).getByRole("button", { name: "Show" }).click();
    await until("workspace 1 is back", async () => /Showing/.test(await cards.nth(0).textContent()));
    await shot("workspaces");
    await open("Home");
    await page.getByLabel("Send to workspace").selectOption("3");
    await until("three left here", async () => await windows.count() === 3);
    await page.locator(".pills button", { hasText: "3" }).click();
    await until("one window on workspace 3", async () => await windows.count() === 1);
    await page.getByLabel("Send to workspace").selectOption("1");
    await page.locator(".pills button", { hasText: "1" }).first().click();
    await until("four windows again", async () => await windows.count() === 4);
  });
  await step("scratchpad: choose, hide, show and tile again", async () => {
    const title = (await page.locator(".inspector h2").textContent()).trim();
    const pad = () => rects().find((r) => r.title === title);
    await page.locator(".tile", { hasText: "Scratchpad" }).getByRole("button").click();
    await until("three in the strip", async () => await windows.count() === 3);
    const tile = page.locator(".tile", { hasText: "Scratchpad" });
    await until("it is out of sight", () => !visible(pad()));
    await tile.getByRole("button", { name: "Show it" }).click();
    await until("it is showing", () => visible(pad()));
    await tile.getByRole("button", { name: "Hide it" }).click();
    await tile.getByRole("button", { name: "Show it" }).waitFor();
    await tile.getByRole("button", { name: "Tile it again" }).click();
    await until("four windows again", async () => await windows.count() === 4);
  });
  await step("layouts: save, replace warning, arrange, favorite, delete", async () => {
    await button("Save this layout").click();
    await page.getByRole("dialog").getByLabel("Name").fill("Coding");
    await button("Save layout").click();
    await until("the file exists", () => existsSync(join(home, "layouts")));
    await open("Layouts");
    await button("Arrange open windows like Coding").click();
    await page.getByText("4 windows arranged").waitFor();
    await button("Favorite Coding").click();
    await button("Save current layout").click();
    await page.getByRole("dialog").getByLabel("Name").fill("coding");
    await button("Save layout").click();
    await button("Replace layout").click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await button("Delete Coding").click();
    await button("Delete layout").click();
    await page.getByText("Nothing saved yet.", { exact: false }).waitFor();
    await shot("layouts");
  });
  await step("zones and the theme are saved", async () => {
    await page.locator(".zone-cards label", { hasText: "Quarters" }).click();
    await until("zone layout", () => saved().zoneLayout === "grid-2x2");
    await open("Appearance");
    for (const theme of ["Light", "Dark"]) {
      await page.locator(".choice label", { hasText: theme }).click();
      await page.locator(`html[data-theme=${theme.toLowerCase()}]`).waitFor();
      await until("theme", () => saved().theme === theme.toLowerCase());
      await shot(`look-${theme}`);
    }
    await page.getByRole("slider", { name: "Gap between windows" }).fill("20");
    await until("gap", () => saved().innerGap === 20);
  });
  await step("shortcuts: record a new one, add and remove a second", async () => {
    await open("Shortcuts");
    await page.getByRole("searchbox").fill("bento");
    const row = page.locator("[data-action=bento]");
    await row.getByRole("button", { name: /Change$/ }).click();
    await page.keyboard.press("Control+Alt+Shift+y");
    await button("Save shortcut").click();
    await until("saved", () => saved().hotkeys.bento === "Ctrl+Alt+Shift+Y");
    await row.getByRole("button", { name: /second shortcut for/ }).click();
    await page.getByRole("dialog").getByLabel("Ctrl").check({ force: true });
    await page.getByRole("dialog").getByLabel("Win").check({ force: true });
    await page.getByRole("dialog").getByLabel("Key").selectOption("Y");
    await button("Save shortcut").click();
    await until("second saved", () => saved().extraHotkeys.bento === "Ctrl+Win+Y");
    await row.getByRole("button", { name: /^Remove/ }).click();
    await until("second removed", () => !saved().extraHotkeys.bento);
  });
  await step("rules: add one and remove it", async () => {
    await open("Rules");
    await page.getByLabel("App", { exact: true }).first().fill("Example.exe");
    await page.getByLabel("What to do").selectOption("width");
    await page.getByLabel("Width in %").fill("40");
    await button("Add rule").click();
    await until("saved", () => saved().rules[0]?.value === 40);
    await button("Remove the rule for Example").click();
    await until("removed", () => saved().rules.length === 0);
  });
  await step("command palette finds a window, a page and nothing", async () => {
    await page.keyboard.press("Control+k");
    await page.getByRole("combobox", { name: /find/i }).fill("strider test 2");
    assert.match(await page.locator("[aria-selected=true]").textContent(), /Strider test 2/);
    await page.getByRole("combobox", { name: /find/i }).fill("zzzz");
    await page.getByText("Nothing matches", { exact: false }).waitFor();
    await page.getByRole("combobox", { name: /find/i }).fill("backup");
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: "Settings", exact: true }).waitFor();
  });
  await step("pausing puts windows back, resuming tiles them", async () => {
    await page.getByRole("switch", { name: "Pause tiling" }).click();
    await button("Paused").waitFor();
    await until("all visible", () => rects().every(visible));
    await button("Paused").click();
    await button("Tiling on").waitFor();
  });
  await step("the tour runs on real windows", async () => {
    await open("Settings");
    await button("Updates and help").click();
    await button("Start tour").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("Welcome").waitFor();
    await button("Next").click();
    await button("Slide to the next window").click();
    await page.getByText("That was the next window in the strip.").waitFor();
    await button("Next").click();
    await button("Show the grid").click();
    await button("Undo the grid").click();
    await button("Show the grid").waitFor();
    await button("Next").click();
    await button("Next").click();
    await dialog.getByLabel("Layout name").fill("From the tour");
    await button("Save layout").click();
    await page.getByText("Saved From the tour.").waitFor();
    await button("Finish").click();
    await until("tour done", () => saved().tourDone === true);
  });
  const nextFile = (path) => writeFileSync(join(home, "next-file.txt"), path);
  await step("backup: save a file, change things, restore it", async () => {
    const file = join(home, "My backup.json");
    await open("Settings");
    await button("General settings").click().catch(() => {});
    nextFile(file);
    await button("Save to a file").click();
    await until("the backup", () => existsSync(file));
    const backup = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(backup.settings.innerGap, 20);
    assert.deepEqual(backup.layouts.map((l) => l.name), ["From the tour"]);
    assert(!readFileSync(file, "utf8").includes("Strider test"), "a window title is in the backup");
    await open("Appearance");
    await page.getByRole("slider", { name: "Gap between windows" }).fill("4");
    await until("another gap", () => saved().innerGap === 4);
    await open("Settings");
    await button("Open a file").click();
    await button("Choose the file").click();
    await page.getByText("Settings restored", { exact: false }).waitFor();
    await until("the old gap", () => saved().innerGap === 20);
    assert.equal(saved().hotkeys.bento, "Ctrl+Alt+Shift+Y");
  });
  await step("share a layout as a file and open it, from the page and the command line", async () => {
    await open("Layouts");
    nextFile(join(home, "Shared.json"));
    await button("Share From the tour as a file").click();
    await until("the layout file", () => existsSync(join(home, "Shared.json")));
    await button("Open a layout file").click();
    await button("Arrange open windows like Shared").waitFor();
    writeFileSync(join(home, "From a script.json"), readFileSync(join(home, "Shared.json")));
    execFileSync(bin("strider-app.exe"), ["--layout-file", join(home, "From a script.json")]);
    await until("the notice on screen", () => execFileSync(bin("strider-probe.exe"), ["list", "--all"], { encoding: "utf8" }).includes("StriderToast"));
    await open("Home"); await open("Layouts");
    await button("Arrange open windows like From a script").waitFor();
  });
  await step("every page passes the accessibility check in the real app", async () => {
    for (const name of ["Home", "Workspaces", "Layouts", "Shortcuts", "Rules", "Appearance", "Settings", "Displays", "Diagnostics", "Updates and help"]) {
      if (["Displays", "Diagnostics", "Updates and help"].includes(name)) await button(name).click(); else await open(name);
      await page.waitForTimeout(300);
      const { violations } = await new AxeBuilder({ page }).setLegacyMode().analyze();
      assert.deepEqual(violations.map((v) => `${name}: ${v.id} ${v.nodes[0].target}`), []);
    }
  });
  await step("no errors were logged", async () => assert.deepEqual(errors, []));
  await step("quitting ends the app and every window is on screen", async () => {
    await open("Settings");
    await button("Quit").click();
    const code = await Promise.race([exited, sleep(9000).then(() => "still running")]);
    assert.equal(code, 0);
    const r = rects();
    assert.equal(r.length, 4);
    assert(r.every(visible), JSON.stringify(r));
  });
} catch (e) { failed++; console.log(`FAIL ${e.message}`); }
app.kill();
testwin.kill();
console.log(failed ? `${failed} failed` : "the app passed every step");
process.exit(failed ? 1 : 0);
