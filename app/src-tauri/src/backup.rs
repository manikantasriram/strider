//! Every setting and saved layout in one file, to move to another PC or to
//! keep as a backup. Layouts travel in the portable format: app names and
//! sizes only, never window titles or paths.
use super::*;
use serde::Deserialize;
use strider_core::layouts;
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder, FilePath};

const FORMAT: &str = "strider-backup-1";
const MAX_BYTES: usize = 1 << 20;

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Backup {
    format: String,
    settings: serde_json::Value,
    layouts: Vec<BackupLayout>,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct BackupLayout {
    name: String,
    layout: String,
}

#[derive(Serialize)]
pub struct Restored {
    settings: Settings,
    report: Report,
    layouts: usize,
    /// Layouts left alone: one with that name exists here already.
    skipped: Vec<String>,
}

fn read(text: &str, current: &Settings) -> Result<(Settings, Vec<BackupLayout>), String> {
    let bad = "Choose a Strider backup file.";
    if text.len() > MAX_BYTES {
        return Err(bad.into());
    }
    let b: Backup = serde_json::from_str(text).map_err(|_| bad)?;
    if b.format != FORMAT || !b.settings.is_object() || b.layouts.len() > 100 {
        return Err(bad.into());
    }
    let mut s = serde_json::from_value::<Settings>(b.settings).map_err(|_| bad)?.upgraded();
    // What this PC has already shown or set up is not part of a backup.
    s.tour_done = current.tour_done;
    s.hint_shown = current.hint_shown;
    s.autostart_initialized = current.autostart_initialized;
    s.conflicts_told = current.conflicts_told.clone();
    s.settings_version = current.settings_version;
    Ok((s.clamped(), b.layouts))
}

fn write(settings: &Settings) -> Result<String, String> {
    let layouts = layouts::list()
        .into_iter()
        .filter_map(|l| {
            let layout = layouts::export(&l.name).ok()?;
            Some(BackupLayout { name: l.name, layout })
        })
        .collect();
    let settings = serde_json::to_value(settings).map_err(|e| e.to_string())?;
    serde_json::to_string_pretty(&Backup { format: FORMAT.into(), settings, layouts })
        .map_err(|e| e.to_string())
}

fn dialog(app: &AppHandle) -> FileDialogBuilder<tauri::Wry> {
    let dialog = app.dialog().file().add_filter("Strider file", &["json"]);
    match app.get_webview_window("settings") {
        Some(w) => dialog.set_parent(&w),
        None => dialog,
    }
}

/// Windows shows no file dialogs on the invisible desktop that
/// `scripts/test-app.mjs` uses, so debug builds read the path from a file
/// next to the test settings. Release builds always ask.
fn test_path() -> Option<FilePath> {
    if !cfg!(debug_assertions) {
        return None;
    }
    let home = std::path::PathBuf::from(std::env::var_os("STRIDER_HOME")?);
    let path = std::fs::read_to_string(home.join("next-file.txt")).ok()?;
    Some(FilePath::Path(path.into()))
}

/// Ask where to save, then write. Replies with the file name, or nothing if
/// the dialog was cancelled. Async: the dialog must not block the app.
pub async fn save_file(app: &AppHandle, name: &str, text: String) -> Result<Option<String>, String> {
    let app = app.clone();
    let name = name.to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = test_path().or_else(|| dialog(&app).set_file_name(name).blocking_save_file()) else {
            return Ok(None);
        };
        let path = path.into_path().map_err(|_| "Choose a folder on this PC.")?;
        std::fs::write(&path, text).map_err(|e| format!("Couldn't save the file: {e}"))?;
        Ok(path.file_name().map(|n| n.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|_| "Couldn't save the file.".to_string())?
}

/// Ask for a file and read it: its name without the extension, and the text.
pub async fn open_file(app: &AppHandle) -> Result<Option<(String, String)>, String> {
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = test_path().or_else(|| dialog(&app).blocking_pick_file()) else { return Ok(None) };
        read_file(&path.into_path().map_err(|_| "Choose a file on this PC.")?).map(Some)
    })
    .await
    .map_err(|_| "Couldn't open the file.".to_string())?
}

pub fn read_file(path: &std::path::Path) -> Result<(String, String), String> {
    let size = std::fs::metadata(path).map_err(|_| "Couldn't open the file.")?.len();
    if size > MAX_BYTES as u64 {
        return Err("This file is too large to be a Strider file.".into());
    }
    let text = std::fs::read_to_string(path).map_err(|_| "Couldn't read the file.")?;
    let name = path.file_stem().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    Ok((name, text))
}

#[tauri::command]
pub async fn export_settings(app: AppHandle) -> Result<Option<String>, String> {
    let text = write(&lock(&app.state::<StriderApp>().settings).clone())?;
    save_file(&app, "Strider backup.json", text).await
}

/// Nothing changes until the file has been read and checked in full.
#[tauri::command]
pub async fn import_settings(app: AppHandle) -> Result<Option<Restored>, String> {
    let Some((_, text)) = open_file(&app).await? else { return Ok(None) };
    let state = app.state::<StriderApp>();
    let (settings, saved) = read(&text, &lock(&state.settings))?;
    let monitors = workspaces::monitors(&state)?;
    let mut layouts = 0;
    let mut skipped = Vec::new();
    for l in saved {
        match layouts::import(&l.name, &l.layout, &monitors) {
            Ok(()) => layouts += 1,
            Err(_) => skipped.push(l.name),
        }
    }
    let _ = refresh_layout_menu(&app);
    let applied = apply(&app, settings)?;
    Ok(Some(Restored { settings: applied.settings, report: applied.report, layouts, skipped }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(settings: &str) -> String {
        format!(r#"{{"format":"{FORMAT}","settings":{settings},"layouts":[]}}"#)
    }

    #[test]
    fn a_backup_restores_choices_but_not_this_pcs_history() {
        let here = Settings { tour_done: true, hint_shown: true, ..Settings::default() };
        let text = file(r#"{"innerGap":9999,"borderGlow":true,"tourDone":false}"#);
        let (s, _) = read(&text, &here).unwrap();
        assert_eq!((s.inner_gap, s.border_glow), (200, true));
        assert!(s.tour_done && s.hint_shown);
    }

    #[test]
    fn a_full_round_trip_keeps_every_setting() {
        let mut s = Settings { inner_gap: 3, focus_follows_mouse: true, ..Settings::default() };
        s.reserved_edges.top = 40;
        s.hotkeys.insert("bento".into(), "Ctrl+Alt+J".into());
        let json = serde_json::to_string(&s).unwrap();
        let (back, _) = read(&file(&json), &s).unwrap();
        assert_eq!(serde_json::to_value(back).unwrap(), serde_json::to_value(s.clamped()).unwrap());
    }

    #[test]
    fn a_backup_from_an_older_version_is_brought_up_to_date() {
        let (s, _) = read(&file(r##"{"settingsVersion":3,"borderColor":"#F59E0B"}"##), &Settings::default()).unwrap();
        assert_eq!(s.border_color, Settings::default().border_color);
    }

    #[test]
    fn other_files_are_refused() {
        let s = Settings::default();
        for bad in ["", "{}", "[]", r#"{"format":"x","settings":{},"layouts":[]}"#, &file("[]"),
            &file(r#"{"innerGap":"wide"}"#), &format!("{}{}", file("{}"), " ".repeat(MAX_BYTES))] {
            assert!(read(bad, &s).is_err());
        }
    }
}
