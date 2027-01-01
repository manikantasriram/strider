// Runs the tests that move real windows. Each one gets its own process, its
// own invisible Windows desktop and its own settings folder, so nothing the
// user has open is touched and all of them can run at the same time.
// Usage: node scripts/test-desktop.mjs [name filter]
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const filter = process.argv[2] ?? "";
let build;
// Right after a run, antivirus can still hold the last test program open, and
// the linker then can't replace it. One more try is enough.
for (let again = true; !build; again = false) try {
  build = execFileSync("cargo", ["build", "--locked", "--tests", "--bins", "--message-format=json-render-diagnostics",
    "-p", "strider-core", "-p", "strider-testwin", "-p", "strider-probe"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28 });
} catch {
  if (!again) {
    console.error("the build failed");
    process.exit(1);
  }
  await new Promise((done) => setTimeout(done, 4000));
}
const built = build.split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l)).filter((m) => m.executable);
const exe = (name, test) => built.find((m) => m.target.name === name && m.profile.test === test)?.executable;
const suite = exe("desktop", true);
const probe = exe("strider-probe", false);
const testwin = exe("strider-testwin", false);
if (!suite || !probe || !testwin) throw new Error("build output is missing a program");

const names = execFileSync(suite, ["--list", "--ignored"], { encoding: "utf8" })
  .split(/\r?\n/).filter((l) => l.endsWith(": test")).map((l) => l.slice(0, -6)).filter((n) => n.includes(filter));
if (!names.length) throw new Error(`no test matches "${filter}"`);

const runs = await Promise.all(names.map((name) => new Promise((done) => {
  const home = mkdtempSync(join(tmpdir(), "strider-desktop-"));
  const started = Date.now();
  execFile(probe, ["desktop", suite, "--exact", name, "--ignored", "--nocapture", "--test-threads=1"],
    { env: { ...process.env, STRIDER_HOME: home, STRIDER_TESTWIN: resolve(testwin) }, timeout: 75000, maxBuffer: 1 << 26 },
    (error, stdout, stderr) => {
      rmSync(home, { recursive: true, force: true });
      done({ name, ok: !error && /1 passed/.test(stdout), seconds: (Date.now() - started) / 1000, log: stdout + stderr });
    });
})));
for (const r of runs) console.log(`${r.ok ? "ok  " : "FAIL"} ${r.name} (${r.seconds.toFixed(1)}s)`);
const failed = runs.filter((r) => !r.ok);
for (const r of failed) console.log(`\n--- ${r.name}\n${r.log.split("\n").slice(-25).join("\n")}`);
console.log(failed.length ? `${failed.length} of ${runs.length} failed` : `all ${runs.length} desktop tests passed`);
process.exit(failed.length ? 1 : 0);
