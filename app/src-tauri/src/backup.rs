//! Every setting and saved layout in one file, to move to another PC or to
//! keep as a backup. Layouts travel in the portable format: app names and
//! sizes only, never window titles or paths.
use super::*;
use serde::Deserialize;
use strider_core::layouts;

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
    let mut s: Settings = serde_json::from_value(b.settings).map_err(|_| bad)?;
    // What this PC has already shown or set up is not part of a backup.
    s.tour_done = current.tour_done;
    s.hint_shown = current.hint_shown;
    s.autostart_initialized = current.autostart_initialized;
    s.conflicts_told = current.conflicts_told.clone();
    s.settings_version = current.settings_version;
    Ok((s.clamped(), b.layouts))
}

#[tauri::command]
pub fn export_settings(state: State<StriderApp>) -> Result<String, String> {
    let layouts = layouts::list()
        .into_iter()
        .filter_map(|l| {
            let layout = layouts::export(&l.name).ok()?;
            Some(BackupLayout { name: l.name, layout })
        })
        .collect();
    let settings = serde_json::to_value(&*lock(&state.settings)).map_err(|e| e.to_string())?;
    serde_json::to_string_pretty(&Backup { format: FORMAT.into(), settings, layouts })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn import_settings(
    app: AppHandle,
    state: State<StriderApp>,
    text: String,
) -> Result<Restored, String> {
    let (settings, saved) = read(&text, &lock(&state.settings))?;
    let mut displays = state.core.ask(Command::Report).ok_or_else(no_answer)?.displays;
    displays.sort_by_key(|d| !d.primary);
    let monitors: Vec<String> = displays.into_iter().map(|d| d.name).collect();
    let mut layouts = 0;
    let mut skipped = Vec::new();
    for l in saved {
        match layouts::import(&l.name, &l.layout, &monitors) {
            Ok(()) => layouts += 1,
            Err(_) => skipped.push(l.name),
        }
    }
    let _ = refresh_layout_menu(&app);
    let applied = apply_settings(state, settings)?;
    Ok(Restored { settings: applied.settings, report: applied.report, layouts, skipped })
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
    fn other_files_are_refused() {
        let s = Settings::default();
        for bad in ["", "{}", "[]", r#"{"format":"x","settings":{},"layouts":[]}"#, &file("[]"),
            &file(r#"{"innerGap":"wide"}"#), &format!("{}{}", file("{}"), " ".repeat(MAX_BYTES))] {
            assert!(read(bad, &s).is_err());
        }
    }
}
