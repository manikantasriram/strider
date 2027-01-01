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
    console.log(`FAIL ${name}\n     ${String(e.message).split("\n").slice(0, 14).join("\n     ")}`);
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
  const tab = (name) => page.locator(".section-switch").getByRole("button", { name, exact: true }).click();
  const dialog = page.getByRole("dialog");
  const windows = page.locator(".tile-view");
  const pills = page.locator(".workspace-pills button");
  const inspector = page.getByRole("region", { name: "Selected window" });
  const shot = (name) => shots ? page.screenshot({ path: join(shots, `${name}.png`) }) : null;

  await step("the home page shows four real windows", async () => {
    await until("four windows", async () => await windows.count() === 4);
    console.log(`     window ready ${Date.now() - before} ms after launch (debug build)`);
    assert.equal(await page.locator(".preview-tag").count(), 0);
    await page.getByText("4 windows on 1 display").waitFor();
    await shot("home");
  });
  await step("a width button changes the real window", async () => {
    await windows.first().click();
    const title = (await inspector.locator(".insp-title").textContent()).trim();
    await inspector.locator(".segmented label", { hasText: "¼" }).click();
    const narrow = await until("quarter width", () => { const r = rects().find((x) => x.title === title); return Math.abs(r.w / screen.w - 0.25) < 0.04 && r; });
    await inspector.locator(".segmented label", { hasText: "¾" }).click();
    await until("three quarters", () => rects().find((x) => x.title === title).w > narrow.w * 2.6);
  });
  await step("move, pin, stack, tabs, pop out and full width", async () => {
    const press = (name) => inspector.getByRole("button", { name, exact: true }).click();
    const where = async (part) => until(part, async () => (await inspector.locator(".insp-exe").textContent()).includes(part));
    await press("Move right"); await where("column 2");
    await press("Move left"); await where("column 1");
    await press("Pin left"); await where("pinned left");
    await press("Pin left"); await until("unpinned", async () => !(await inspector.locator(".insp-exe").textContent()).includes("pinned"));
    await press("Into right");
    await until("three columns", async () => await page.locator(".col-view").count() === 3);
    await press("Tabs");
    await until("one tab on top", async () => await windows.count() === 3);
    await press("Tabs");
    await until("both again", async () => await windows.count() === 4);
    await press("Pop out");
    await until("four columns", async () => await page.locator(".col-view").count() === 4);
    await press("Full width"); await where("100% wide");
    await press("Full width"); await until("narrower", async () => !(await inspector.locator(".insp-exe").textContent()).includes("100% wide"));
    await press("Center");
    await press("Bring to front");
  });
  await step("bento, overview, undo and focus", async () => {
    await button("Bento").click();
    await button("Side by side").waitFor();
    const r = await until("all four on screen", () => { const a = rects(); return a.every(visible) && a; });
    assert.equal(r.length, 4);
    await button("Undo").click();
    await button("Bento").waitFor();
    await button("Focus").click();
    await button("Exit Focus").click();
    await button("Focus").waitFor();
  });
  await step("pairing two windows puts them side by side", async () => {
    await page.getByRole("slider", { name: "Left window width" }).fill("60");
    await button("Pair windows").click();
    await page.getByText("Paired. Save this setup in Workspaces.").waitFor();
    await until("60 and 40", async () => (await page.locator(".col-meta > span:last-child").allTextContents()).slice(0, 2).join() === "60%,40%");
    await button("Equal").click();
    assert.equal(await page.getByRole("slider", { name: "Left window width" }).inputValue(), "50");
  });
  await step("the timeline goes back to before the pair", async () => {
    await page.locator(".history summary").click();
    await page.locator(".history button").first().click();
    await until("no longer 60 and 40", async () => (await page.locator(".col-meta > span:last-child").allTextContents()).slice(0, 2).join() !== "60%,40%");
    await page.locator(".history summary").click();
  });
  await step("open windows: filter, choose and hide titles", async () => {
    const list = page.locator(".window-list .found");
    // Choosing the selected window again closes its controls, so start with none.
    if (await inspector.isVisible()) await button("Close window controls").click();
    await page.getByRole("searchbox", { name: "Filter windows" }).fill("strider test 3");
    await until("one match", async () => await list.count() === 1);
    await list.first().locator(".pick-window").click();
    assert.equal((await inspector.locator(".insp-title").textContent()).trim(), "Strider test 3");
    await page.getByRole("searchbox", { name: "Filter windows" }).fill("");
    await button("Hide window titles").click();
    await until("no titles", async () => !/Strider test/.test(await page.locator("#main").textContent()));
    await button("Hide window titles").click();
    await until("titles again", async () => /Strider test/.test(await page.locator("#main").textContent()));
  });
  await step("sidebar, timer and full screen", async () => {
    await button("Collapse sidebar").click();
    await page.locator(".shell.compact-nav").waitFor();
    await button("Expand sidebar").click();
    await button("5m timer").click();
    await page.getByText(/^[45]:\d\d$/).waitFor();
    await button("Stop timer").click();
    await page.keyboard.press("F11");
    await button("Exit full screen").waitFor();
    await page.keyboard.press("Escape");
    await button("Full screen").waitFor();
  });
  await step("workspaces: name one, switch away and back, send a window", async () => {
    await open("Workspaces");
    await page.getByLabel("Name of workspace 2").fill("Research");
    await until("the name is saved", () => saved().workspaceNames[2] === "Research");
    const cards = page.locator(".workspace-grid li");
    await button("Show workspace 2").click();
    await until("workspace 2 is showing", async () => /Showing/.test(await cards.nth(1).textContent()));
    assert.match(await cards.nth(0).textContent(), /4 windows/);
    await button("Show workspace 1").click();
    await until("workspace 1 is back", async () => /Showing/.test(await cards.nth(0).textContent()));
    await shot("workspaces");
    await open("Home");
    await windows.first().click();
    await page.getByLabel("Send to workspace").selectOption("3");
    await until("three left here", async () => await windows.count() === 3);
    await pills.filter({ hasText: "3" }).click();
    await until("one window on workspace 3", async () => await windows.count() === 1);
    if (!await inspector.count()) await windows.first().click();
    await page.getByLabel("Send to workspace").selectOption("1");
    await pills.filter({ hasText: "1" }).click();
    await until("four windows again", async () => await windows.count() === 4);
  });
  await step("a mini window leaves the strip and comes back", async () => {
    if (!await inspector.count()) await windows.first().click();
    await inspector.getByRole("button", { name: "Mini window" }).click();
    await until("three in the strip", async () => await windows.count() === 3);
    await button("Return to strip").click();
    await until("four windows again", async () => await windows.count() === 4);
  });
  await step("scratchpad: choose, hide, show and tile again", async () => {
    await open("Workspaces");
    await page.getByLabel("Window for the scratchpad").selectOption({ label: "Strider test 2" });
    const pad = () => rects().find((r) => r.title === "Strider test 2");
    await button("Use as scratchpad").click();
    await button("Return to strip").waitFor();
    await until("it is out of sight", () => !visible(pad()));
    await button("Show").last().click();
    await until("it is showing", () => visible(pad()));
    await button("Hide").click();
    await until("it is hidden", () => !visible(pad()));
    await button("Return to strip").click();
    await page.getByLabel("Window for the scratchpad").waitFor();
    await open("Home");
    await until("four windows again", async () => await windows.count() === 4);
  });
  await step("layouts: save, replace warning, arrange, favorite, pin, delete", async () => {
    await open("Workspaces");
    await page.getByLabel("Layout name").fill("Coding");
    await button("Save current layout").click();
    await until("the file exists", () => existsSync(join(home, "layouts")));
    await button("Apply Coding").click();
    await page.getByText("Arranged 4 windows").waitFor();
    await button("Favorite Coding").click();
    await button("Pin Coding").click();
    await button("Pin layout").click();
    await dialog.waitFor({ state: "detached" });
    assert.equal(await button("Pin Coding").getAttribute("aria-pressed"), "true");
    await button("Pin Coding").click();
    await page.getByText("Shortcut cleared").waitFor();
    await page.getByLabel("Layout name").fill("coding");
    await button("Save current layout").click();
    await button("Replace layout").click();
    await dialog.waitFor({ state: "detached" });
    await open("Home");
    await page.locator(".recent").getByRole("button", { name: "Apply Coding" }).click();
    await page.getByText("Arranged 4 windows").waitFor();
    await open("Workspaces");
    await button("Delete Coding").click();
    await button("Delete layout").click();
    await page.getByText("No saved layouts yet.").waitFor();
  });
  await step("a template pairs two windows", async () => {
    await page.locator(".template", { hasText: "Development" }).click();
    await dialog.getByRole("slider").fill("70");
    await dialog.getByRole("button", { name: "Apply split" }).click();
    await page.getByText("Windows paired.", { exact: false }).waitFor();
    await open("Home");
    await until("70 and 30", async () => (await page.locator(".col-meta > span:last-child").allTextContents()).slice(0, 2).join() === "70%,30%");
  });
  await step("zones and the theme are saved", async () => {
    await open("Layouts");
    await page.locator(".zcard", { hasText: "2 x 2 grid" }).click();
    await until("zone layout", () => saved().zoneLayout === "grid-2x2");
    await page.getByRole("slider", { name: "Columns" }).fill("4");
    await until("custom grid", () => saved().zoneLayout === "grid-2x4");
    await shot("layouts");
    await open("Appearance");
    for (const theme of ["Light", "Dark"]) {
      await page.locator(".segmented label", { hasText: theme }).click();
      await page.locator(`html[data-theme=${theme.toLowerCase()}]`).waitFor();
      await until("theme", () => saved().theme === theme.toLowerCase());
      await shot(`look-${theme}`);
    }
    assert.equal(saved().borderColor, "#2B8CFF");
  });
  await step("looks: use one, go back, and keep your own", async () => {
    await open("Settings");
    await page.getByRole("slider", { name: "Gap between windows" }).fill("20");
    await until("gap", () => saved().innerGap === 20);
    await page.getByLabel("Preset name").fill("Mine");
    await button("Save current").click();
    await page.locator(".profile-grid button", { hasText: "Compact" }).click();
    await until("compact", () => saved().innerGap !== 20);
    await button("Restore previous look").click();
    await until("the old look", () => saved().innerGap === 20);
    await button("Remove Mine").click();
    await page.getByLabel("New width in percent").fill("40");
    await button("Add").click();
    await until("a new width", () => saved().widthPresets.includes(40));
    await button("Remove 40%").click();
    await until("width removed", () => !saved().widthPresets.includes(40));
  });
  await step("shortcuts: change, record, add and remove a second", async () => {
    await open("Shortcuts");
    await page.getByRole("searchbox").fill("bento");
    const row = page.locator("[data-action=bento]");
    const { bento: _, ...others } = saved().hotkeys;
    // Bento plus Shift belongs to another action, which must keep it.
    await row.getByRole("button", { name: "Shift", exact: true }).click();
    await page.getByText("already does this", { exact: false }).waitFor();
    await row.getByLabel(/^Key for/).selectOption("F6");
    await until("key changed", () => /^Ctrl\+(Win\+)?Alt\+F6$/.test(saved().hotkeys.bento));
    await row.getByRole("button", { name: "Shift", exact: true }).click();
    await until("Shift added", () => /Alt\+Shift\+F6$/.test(saved().hotkeys.bento));
    for (const [id, combo] of Object.entries(others)) assert.equal(saved().hotkeys[id], combo, `${id} changed too`);
    await row.getByRole("button", { name: /^Record/ }).click();
    await page.keyboard.press("Control+Alt+Shift+y");
    await button("Save shortcut").click();
    await until("saved", () => saved().hotkeys.bento === "Ctrl+Alt+Shift+Y");
    await row.getByRole("button", { name: /second shortcut for/ }).click();
    await dialog.locator(".chip", { hasText: "Ctrl" }).click();
    await dialog.locator(".chip", { hasText: "Win" }).click();
    await dialog.getByLabel("Key").selectOption("Y");
    await button("Save shortcut").click();
    await until("second saved", () => saved().extraHotkeys.bento === "Ctrl+Win+Y");
    await row.getByRole("button", { name: /^Remove/ }).click();
    await until("second removed", () => !saved().extraHotkeys.bento);
  });
  await step("rules: add one and remove it", async () => {
    await open("Automation");
    await page.getByLabel("App", { exact: true }).fill("Example.exe");
    await page.getByLabel("What to do").selectOption("width");
    await page.getByLabel("Width in %").fill("40");
    await button("Add rule").click();
    await until("saved", () => saved().rules[0]?.value === 40);
    await button("Remove the rule for Example").click();
    await until("removed", () => saved().rules.length === 0);
  });
  await step("quick search finds a window, a page and nothing", async () => {
    await page.keyboard.press("Control+k");
    await page.getByRole("combobox", { name: /find/i }).fill("strider test 2");
    assert.match(await page.locator("[aria-selected=true]").textContent(), /Strider test 2/);
    await page.getByRole("combobox", { name: /find/i }).fill("zzzz");
    await page.getByText("No matches for", { exact: false }).waitFor();
    await page.getByRole("combobox", { name: /find/i }).fill("backup");
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: "Settings", exact: true }).waitFor();
  });
  await step("pausing puts windows back, resuming tiles them", async () => {
    await page.getByRole("switch", { name: "Pause tiling" }).click();
    await page.locator(".brand-sub", { hasText: "Paused" }).waitFor();
    await until("all visible", () => rects().every(visible));
    await open("Home");
    await button("Resume tiling").click();
    await page.locator(".brand-sub", { hasText: "Tiling active" }).waitFor();
    await until("four windows again", async () => await windows.count() === 4);
  });
  await step("the tour runs on real windows", async () => {
    await open("Settings");
    await tab("About");
    await button("Start tour").click();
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
    nextFile(file);
    await button("Save to a file").click();
    await until("the backup", () => existsSync(file));
    const backup = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(backup.settings.innerGap, 20);
    assert.deepEqual(backup.layouts.map((l) => l.name), ["From the tour"]);
    assert(!readFileSync(file, "utf8").includes("Strider test"), "a window title is in the backup");
    await page.getByRole("slider", { name: "Gap between windows" }).fill("4");
    await until("another gap", () => saved().innerGap === 4);
    await button("Open a file").click();
    await button("Choose the file").click();
    await page.getByText("Settings restored", { exact: false }).waitFor();
    await until("the old gap", () => saved().innerGap === 20);
    assert.equal(saved().hotkeys.bento, "Ctrl+Alt+Shift+Y");
  });
  await step("share a layout as a file and open it, from the page and the command line", async () => {
    await open("Workspaces");
    nextFile(join(home, "Shared.json"));
    await button("Save as a file").click();
    await until("the layout file", () => existsSync(join(home, "Shared.json")));
    await button("Open a layout file").click();
    await button("Apply Shared").waitFor();
    writeFileSync(join(home, "From a script.json"), readFileSync(join(home, "Shared.json")));
    execFileSync(bin("strider-app.exe"), ["--layout-file", join(home, "From a script.json")]);
    await until("the notice on screen", () => execFileSync(bin("strider-probe.exe"), ["list", "--all"], { encoding: "utf8" }).includes("StriderToast"));
    await open("Home"); await open("Workspaces");
    await button("Apply From a script").waitFor();
  });
  await step("every page passes the accessibility check in both themes", async () => {
    const found = [];
    for (const theme of ["Light", "Dark"]) {
      await open("Appearance");
      await page.locator(".segmented label", { hasText: theme }).click();
      await page.locator(`html[data-theme=${theme.toLowerCase()}]`).waitFor();
      for (const [name, part] of [["Home"], ["Workspaces"], ["Layouts"], ["Shortcuts"], ["Automation"], ["Automation", "Displays"], ["Appearance"], ["Settings"], ["Settings", "About"], ["Diagnostics"]]) {
        await open(name);
        if (part) await tab(part);
        await page.waitForTimeout(450);
        const { violations } = await new AxeBuilder({ page }).setLegacyMode().analyze();
        found.push(...violations.flatMap((v) => v.nodes.map((n) => `${theme} ${part ?? name}: ${v.id} ${n.target}`)));
      }
    }
    assert.deepEqual([...new Set(found)], []);
  });
  await step("no errors were logged", async () => assert.deepEqual(errors, []));
  await step("quitting ends the app and every window is on screen", async () => {
    await open("Settings");
    await button("Quit Strider").click();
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
