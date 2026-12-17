"""Only in a throwaway hosted checkout. Never package or ship this predecessor."""
import os
from pathlib import Path

if os.getenv('RUNNER_ENVIRONMENT') != 'github-hosted' or os.getenv('GITHUB_JOB') != 'fixture':
    raise SystemExit('Requires the isolated fixture job')


def replace(path, before, after):
    file = Path(path)
    source = file.read_text(encoding='utf-8')
    assert source.count(before) == 1, path
    file.write_text(source.replace(before, after), encoding='utf-8')


# Leave the published key and binary untouched. The isolated app trusts only the
# one-use public key. Test staged bytes before publication and HTTPS after it.
build = int(Path('config/update-build.txt').read_text().strip())
Path('qa/previous.txt').write_text(str(build - 1))
replace('crates/core/src/updates.rs', '../../../config/update-key.txt', '../../../qa/modulus.txt')
replace('crates/core/src/updates.rs', '../../../config/update-build.txt', '../../../qa/previous.txt')
replace('crates/platform/src/net.rs', '    let (code, data) = request("striderwm.vercel.app", path,', '''
    let dir = std::env::var_os("STRIDER_QA_FIXTURE").ok_or("Isolated rehearsal only")?;
    if path == "/updates/stable.json" {
        let bytes = std::fs::read(std::path::PathBuf::from(dir).join("stable.json")).map_err(|_|"Missing QA manifest")?;
        if bytes.len() > limit { return Err("Oversized manifest".into()); }
        return Ok(bytes);
    }
    let path = if path.starts_with("/updates/stable/") && path.ends_with(".exe") {
        let staged = std::path::PathBuf::from(dir).join("candidate.exe");
        if staged.exists() {
            let bytes = std::fs::read(staged).map_err(|_|"Missing QA installer")?;
            if bytes.len() > limit { return Err("Oversized installer".into()); }
            return Ok(bytes);
        }
        "/windows/Strider_1.0.0_x64-setup.exe"
    } else { path };
    let (code, data) = request("striderwm.vercel.app", path,''')
# Only the monitor enumeration and arrival event are synthetic. Use the actual
# window manager, matching, snapshot and restore code with real Win32 windows.
replace('crates/platform/src/monitor.rs', '    list.sort_by_key', '''
    if let Some(dir) = std::env::var_os("STRIDER_QA_FIXTURE") {
        if let Some(mut second) = list.first().cloned() {
            if std::path::PathBuf::from(dir).join("docked").exists() {
                second.primary = false;
                second.name = "QA-Dock".to_string();
                second.handle = -902;
                second.rect.x += second.rect.w;
                second.work_area.x += second.rect.w;
                second.dpi = 144;
                list.push(second);
            }
        }
    }
    list.sort_by_key''')
replace('crates/core/src/wm.rs', '                Command::Report(reply) => {', '''
                Command::Report(reply) => {
                    if !self.paused && self.monitors.len() != monitor::monitors().len() {
                        self.recover();
                    }''')
