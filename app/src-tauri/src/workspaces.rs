//! Local workspace actions. Only exact, built-in executable identities are launchable.
//! Links and folders appear only in the explicit Start dialog. Imports and hotkeys cannot supply them.
use super::*;
use std::{fs, path::PathBuf, thread, time::Duration};
use strider_core::layouts;

static STARTING: Mutex<()> = Mutex::new(());
const CATALOG: &[(&str, &str, &str)] = &[
    ("notepad.exe", "SystemRoot", r"System32\notepad.exe"),
    ("mspaint.exe", "SystemRoot", r"System32\mspaint.exe"),
    ("msedge.exe", "ProgramFiles(x86)", r"Microsoft\Edge\Application\msedge.exe"),
    ("msedge.exe", "ProgramFiles", r"Microsoft\Edge\Application\msedge.exe"),
    ("chrome.exe", "ProgramFiles", r"Google\Chrome\Application\chrome.exe"),
    ("chrome.exe", "ProgramFiles(x86)", r"Google\Chrome\Application\chrome.exe"),
    ("firefox.exe", "ProgramFiles", r"Mozilla Firefox\firefox.exe"),
    ("code.exe", "ProgramFiles", r"Microsoft VS Code\Code.exe"),
    ("code.exe", "LOCALAPPDATA", r"Programs\Microsoft VS Code\Code.exe"),
    ("winword.exe", "ProgramFiles", r"Microsoft Office\root\Office16\WINWORD.EXE"),
    ("excel.exe", "ProgramFiles", r"Microsoft Office\root\Office16\EXCEL.EXE"),
    ("powerpnt.exe", "ProgramFiles", r"Microsoft Office\root\Office16\POWERPNT.EXE"),
    ("outlook.exe", "ProgramFiles", r"Microsoft Office\root\Office16\OUTLOOK.EXE"),
    ("vlc.exe", "ProgramFiles", r"VideoLAN\VLC\vlc.exe"),
    ("obs64.exe", "ProgramFiles", r"obs-studio\bin\64bit\obs64.exe"),
    ("slack.exe", "LOCALAPPDATA", r"slack\slack.exe"),
    ("spotify.exe", "APPDATA", r"Spotify\Spotify.exe"),
];

fn installed(exe: &str) -> Option<PathBuf> {
    CATALOG.iter().filter(|(key,_,_)| key.eq_ignore_ascii_case(exe))
        .find_map(|(_,base,relative)| {
            let path = PathBuf::from(std::env::var_os(base)?).join(relative);
            (path.is_absolute() && path.is_file()).then_some(path)
        })
}

fn pin_path() -> PathBuf {
    Settings::path().with_file_name("pinned-workspace.json")
}

fn apps(name: &str) -> Result<Vec<String>, String> {
    let layout = layouts::load(name).filter(|l| l.name == name)
        .ok_or("This workspace changed. Save it again.")?;
    let mut apps: Vec<_> = layout.session.screens.iter()
        .flat_map(|s| &s.columns).flat_map(|c| &c.tiles)
        .map(|t| t.exe.to_ascii_lowercase()).filter(|e| !e.is_empty()).collect();
    apps.sort();
    apps.dedup();
    Ok(apps)
}

#[tauri::command]
pub fn pinned_workspace() -> Option<String> {
    let data = fs::read(pin_path()).ok()?;
    let (name, saved): (String,Vec<String>) = serde_json::from_slice(&data).ok()?;
    (apps(&name).ok()? == saved).then_some(name)
}

#[tauri::command]
pub fn pin_workspace(name: Option<String>) -> Result<(),String> {
    let path = pin_path();
    if let Some(name) = name {
        let data = serde_json::to_vec(&(&name, apps(&name)?)).map_err(|e| e.to_string())?;
        let tmp = path.with_extension("tmp");
        fs::create_dir_all(path.parent().ok_or("Missing data folder")?)
            .and_then(|_| fs::write(&tmp,data))
            .and_then(|_| fs::rename(tmp,path)).map_err(|e| e.to_string())?;
    } else if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn workspace_apps(name: String) -> Result<Vec<String>,String> {
    Ok(apps(&name)?.into_iter().filter(|e| installed(e).is_some()).take(8).collect())
}

fn active(st: &StriderApp) -> Result<(),String> {
    if *lock(&st.paused) {
        return Err("Resume tiling to start a workspace.".into());
    }
    Ok(())
}

enum Extra {
    Site(String),
    Folder(PathBuf),
}

fn resource(raw:&str) -> Result<Extra,String> {
    let bad = "Choose an HTTPS website or an existing folder on a local drive.";
    if raw.len() > 2048 || raw.chars().any(|c| c.is_control() || c == '"') { return Err(bad.into()); }
    if raw.starts_with("https://") {
        let url = tauri::Url::parse(raw).map_err(|_|bad)?;
        if !url.has_host() || !url.username().is_empty() || url.password().is_some() || raw.contains('\\') {
            return Err(bad.into());
        }
        return Ok(Extra::Site(url.to_string()));
    }
    let bytes = raw.as_bytes();
    if bytes.len() < 3 || &bytes[1..3] != b":\\" || raw[3..].contains([':', '/', ','])
        || raw[3..].split('\\').any(|c| c.ends_with(['.', ' ']))
        || !strider_core::package::fixed_drive(bytes[0]) {
        return Err(bad.into());
    }
    let path = PathBuf::from(raw);
    for parent in path.ancestors().collect::<Vec<_>>().into_iter().rev() {
        use std::os::windows::fs::MetadataExt;
        let meta = parent.symlink_metadata().map_err(|_|bad)?;
        if !meta.is_dir() || meta.file_attributes() & 0x400 != 0 { return Err(bad.into()); }
    }
    Ok(Extra::Folder(path))
}

fn open_extra(extra:Extra) -> Result<(),String> {
    match extra {
        Extra::Site(url) => strider_core::package::open_workspace_site(&url),
        Extra::Folder(path) => {
            let root = std::env::var_os("SystemRoot").ok_or("Windows folder unavailable.")?;
            std::process::Command::new(PathBuf::from(root).join("explorer.exe")).arg(path)
                .spawn().map(|_|()).map_err(|_|"Could not open the folder.".into())
        }
    }
}

#[test]
fn start_rejects_shell_commands_credentials_unc_and_files() {
    for bad in [r"\\server\share",r"C:\Windows\System32\cmd.exe",r"C:\..\Windows",
        "file:///test", "https://user:secret@a.com", "http://example.org", "javascript:alert(1)", "https://a\nb"] {
        assert!(resource(bad).is_err());
    }
    assert!(resource("https://example.org/review?item=23").is_ok());
    assert!(resource(&std::env::var("SystemRoot").unwrap()).is_ok());
}

fn start(app: &AppHandle, name: String, extras:Vec<String>) -> Result<String,String> {
    let _guard = STARTING.try_lock().map_err(|_| "A workspace is already starting.")?;
    let st = app.state::<StriderApp>();
    active(&st)?;
    let expected = apps(&name)?;
    if extras.len() > 6 { return Err("Use up to six folders and websites.".into()); }
    let extras = extras.iter().map(|v| resource(v)).collect::<Result<Vec<_>,_>>()?;
    let current = st.core.ask(Command::Windows).ok_or_else(no_answer)?;
    let mut launched = Vec::new();
    let mut skipped = Vec::new();
    let limited = !only_from_args().is_empty();
    for exe in &expected {
        if current.iter().any(|w| w.exe.eq_ignore_ascii_case(exe)) { continue; }
        active(&st)?;
        if !limited && launched.len() < 8
            && let Some(path) = installed(exe)
            && let Some(dir) = path.parent()
            && std::process::Command::new(&path).current_dir(dir).spawn().is_ok() {
            launched.push(exe);
        } else {
            skipped.push(exe.as_str());
        }
    }
    let has_extras = !extras.is_empty();
    if !limited {
        for extra in extras { active(&st)?; open_extra(extra)?; }
    }
    if !launched.is_empty() || has_extras {
        // Wait for windows, not child processes (single-instance apps can hand off).
        let until = std::time::Instant::now() + Duration::from_secs(8);
        loop {
            thread::sleep(Duration::from_millis(250));
            active(&st)?;
            let strips = st.core.ask(Command::Strips).ok_or_else(no_answer)?;
            if launched.iter().all(|exe| strips.iter().flat_map(|s| &s.columns)
                .flat_map(|c| &c.windows).any(|w| w.exe.eq_ignore_ascii_case(exe))) { break; }
            if std::time::Instant::now() >= until { break; }
        }
    }
    active(&st)?;
    if apps(&name)? != expected { return Err("Workspace changed. Start again.".into()); }
    let n = st.core.ask(move |tx| Command::ApplyLayout(name,tx)).ok_or_else(no_answer)??;
    if n == 0 { return Err("No matching windows yet. Open the apps, then choose Apply.".into()); }
    let mut message = format!("Arranged {n} window{}", if n == 1 {""} else {"s"});
    if !skipped.is_empty() {
        message.push_str(&format!(" · Open manually: {}", skipped.join(", ")));
    } else if n < expected.len() { message.push_str(" · Still opening? Choose Apply again."); }
    Ok(message)
}

#[tauri::command]
pub async fn start_workspace(app: AppHandle, name: String, extras:Option<Vec<String>>) -> Result<String,String> {
    tauri::async_runtime::spawn_blocking(move || start(&app, name, extras.unwrap_or_default()))
        .await.map_err(|_| "Could not start the workspace.".to_string())?
}

#[tauri::command]
pub fn rewind(state: State<StriderApp>, display: String, id: u64) -> Result<bool,String> {
    state.core.ask(move |tx| Command::Rewind(display, id, tx)).ok_or_else(no_answer)
}

pub fn command_bar(app: &AppHandle) {
    if let Some(bar) = app.get_webview_window("commands") {
        let _ = bar.unminimize();
        let _ = bar.set_focus();
        return;
    }
    if WebviewWindowBuilder::new(app, "commands", WebviewUrl::App("index.html#command".into()))
        .title("Strider commands").inner_size(560.,400.).center().decorations(false)
        .theme(theme_of(app)).background_color(background_of(app))
        .resizable(false).always_on_top(true).skip_taskbar(true).visible(false).build().is_err() {
        open_settings_at(app, Some("command"));
    }
}

#[tauri::command]
pub async fn finish_bar(app: AppHandle, page: Option<String>) {
    if let Some(win) = app.get_webview_window("commands") {
        let _ = win.destroy();
    }
    if let Some(id) = page.filter(|p| !p.is_empty() && p.len() < 24 && p.chars().all(|c| c.is_ascii_lowercase())) {
        open_settings_at(&app, Some(&id));
    }
}

pub fn bind(app: AppHandle) {
    let (tx,rx) = std::sync::mpsc::channel();
    app.state::<StriderApp>().core.send(Command::DesktopActions(tx));
    thread::spawn(move || {
        for action in rx {
            match action {
                Action::CommandBar => command_bar(&app),
                Action::StartWorkspace => {
                    let Some(name) = pinned_workspace() else {
                        open_settings_at(&app,Some("workspaces"));
                        continue;
                    };
                    let handle = app.clone();
                    thread::spawn(move || {
                        let msg = start(&handle,name,Vec::new()).unwrap_or_else(|e| e);
                        handle.state::<StriderApp>().core.send(Command::Notify(msg));
                    });
                }
                _ => {}
            }
        }
    });
}

#[test]
fn executable_names_are_exact_and_never_commands() {
    for exe in ["", r"C:\Windows\notepad.exe", "../code.exe", "code.exe -r", "cmd.exe",
                "powershell.exe", "explorer.exe", "https://example.com", "notepad.exe "] {
        assert_eq!(installed(exe), None);
    }
    for (name,_,relative) in CATALOG {
        assert!(PathBuf::from(relative).file_name().unwrap().to_string_lossy().eq_ignore_ascii_case(name));
        assert!(!relative.contains(".."));
        assert!(name.ends_with(".exe"));
        assert!(!matches!(*name, "cmd.exe" | "powershell.exe" | "pwsh.exe" | "wscript.exe"
            | "cscript.exe" | "bash.exe" | "wsl.exe" | "rundll32.exe" | "mshta.exe"));
        assert!(!PathBuf::from(relative).is_absolute());
    }
}


#[tauri::command]
pub async fn export_layout(app: AppHandle, name: String) -> Result<Option<String>, String> {
    let text = layouts::export(&name)?;
    let file: String = name.chars().map(|c| if r#"<>:"/\|?*"#.contains(c) { '-' } else { c }).collect();
    backup::save_file(&app, &format!("{file}.json"), text).await
}

/// Enabled displays, the main one first.
pub fn monitors(state: &StriderApp) -> Result<Vec<String>, String> {
    let mut displays = state.core.ask(Command::Report).ok_or_else(no_answer)?.displays;
    displays.sort_by_key(|d| !d.primary);
    Ok(displays.into_iter().filter(|d| d.enabled).map(|d| d.name).collect())
}

/// `--layout-file <path>`: save a shared layout under its file name (once),
/// then arrange the open windows like it.
pub fn apply_file(app: &AppHandle, path: &std::path::Path) -> Result<String, String> {
    let (name, text) = backup::read_file(path)?;
    let state = app.state::<StriderApp>();
    active(&state)?;
    if layouts::load(&name).is_none() {
        layouts::import(&name, &text, &monitors(&state)?)?;
        let _ = refresh_layout_menu(app);
    }
    let label = name.clone();
    match state.core.ask(move |tx| Command::ApplyLayout(name, tx)).ok_or_else(no_answer)?? {
        0 => Err(format!("Open the apps in {label} and try again.")),
        _ => Ok(format!("Applied {label}")),
    }
}

#[tauri::command]
pub async fn import_layout(app: AppHandle) -> Result<Option<String>, String> {
    let Some((name, text)) = backup::open_file(&app).await? else { return Ok(None) };
    layouts::import(&name, &text, &monitors(&app.state::<StriderApp>())?)?;
    let _ = refresh_layout_menu(&app);
    Ok(Some(name))
}
