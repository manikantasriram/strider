//! Session restore (DESIGN.md 9; ChainYourMac: "column order and stacks come
//! back after a restart, without a reshuffle").
//!
//! Saved to `%LOCALAPPDATA%\Strider\session.json` after every change
//! (debounced). On start, saved windows are matched to live ones: same
//! handle first (Strider restarted, apps still open), then same app +
//! class + title, then same app + class (after a reboot).

use std::path::PathBuf;

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Session {
    pub screens: Vec<SavedScreen>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SavedScreen {
    /// Monitor device name, e.g. `\\.\DISPLAY1`.
    pub monitor: String,
    /// Virtual desktop id as hex (0 = unknown).
    pub desktop: String,
    pub columns: Vec<SavedColumn>,
    pub focused: Option<usize>,
    /// Numbered workspace on that display (1-9). Files from before
    /// workspaces have neither field: everything is on workspace 1.
    #[serde(default = "first_workspace")]
    pub workspace: u8,
    /// Was this the workspace showing?
    #[serde(default = "yes")]
    pub showing: bool,
}

fn first_workspace() -> u8 {
    1
}

fn yes() -> bool {
    true
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SavedColumn {
    pub tiles: Vec<SavedTile>,
    pub active: usize,
    pub tabbed: bool,
    /// Width as a fraction (> 0) or pixels (< 0, negated).
    pub width: f32,
    pub pinned: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SavedTile {
    pub hwnd: isize,
    pub exe: String,
    pub class: String,
    pub title: String,
    pub weight: f32,
}

/// A window that is open now, as seen at startup.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct LiveWin {
    pub hwnd: isize,
    pub exe: String,
    pub class: String,
    pub title: String,
}

impl Session {
    pub fn path() -> PathBuf {
        if let Some(home) = std::env::var_os("STRIDER_HOME") {
            return PathBuf::from(home).join("session.json");
        }
        let base = std::env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("."));
        base.join("Strider").join("session.json")
    }

    pub fn load() -> Session {
        std::fs::read_to_string(Self::path())
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default()
    }

    pub fn save(&self) -> std::io::Result<()> {
        let path = Self::path();
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let tmp = path.with_extension("json.tmp");
        let text = serde_json::to_string_pretty(self).map_err(std::io::Error::other)?;
        std::fs::write(&tmp, text)?;
        std::fs::rename(tmp, path)
    }
}

/// For each saved tile, the index in `live` it matches (each live window is
/// used at most once). Passes, best first: same handle and app; same app,
/// class and title; same app and class.
/// One matching rule: does this saved tile describe this live window?
type MatchPass<'a> = &'a dyn Fn(&SavedTile, &LiveWin) -> bool;

pub(crate) fn match_windows(saved: &[SavedTile], live: &[LiveWin]) -> Vec<Option<usize>> {
    let mut used = vec![false; live.len()];
    let mut out = vec![None; saved.len()];
    let passes: [MatchPass; 4] = [
        &|s, l| s.hwnd == l.hwnd && s.exe.eq_ignore_ascii_case(&l.exe),
        &|s, l| s.exe.eq_ignore_ascii_case(&l.exe) && s.class == l.class && s.title == l.title,
        &|s, l| s.exe.eq_ignore_ascii_case(&l.exe) && s.class == l.class,
        // Portable layouts intentionally have no handles or window class names.
        &|s, l| s.hwnd == 0 && s.class.is_empty() && s.exe.eq_ignore_ascii_case(&l.exe),
    ];
    for pass in passes {
        for (i, s) in saved.iter().enumerate() {
            if out[i].is_some() {
                continue;
            }
            if let Some(j) = live
                .iter()
                .enumerate()
                .position(|(j, l)| !used[j] && pass(s, l))
            {
                used[j] = true;
                out[i] = Some(j);
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn saved(hwnd: isize, exe: &str, class: &str, title: &str) -> SavedTile {
        SavedTile {
            hwnd,
            exe: exe.into(),
            class: class.into(),
            title: title.into(),
            weight: 1.0,
        }
    }

    fn live(hwnd: isize, exe: &str, class: &str, title: &str) -> LiveWin {
        LiveWin {
            hwnd,
            exe: exe.into(),
            class: class.into(),
            title: title.into(),
        }
    }

    #[test]
    fn same_handle_wins_after_a_strider_restart() {
        let s = [
            saved(10, "Code.exe", "Chrome_WidgetWin_1", "a"),
            saved(20, "Code.exe", "Chrome_WidgetWin_1", "b"),
        ];
        let l = [
            live(20, "Code.exe", "Chrome_WidgetWin_1", "b (edited)"),
            live(10, "Code.exe", "Chrome_WidgetWin_1", "a"),
        ];
        assert_eq!(match_windows(&s, &l), vec![Some(1), Some(0)]);
    }

    #[test]
    fn after_a_reboot_titles_then_classes_match() {
        let s = [
            saved(1, "notepad.exe", "Notepad", "todo.txt"),
            saved(2, "notepad.exe", "Notepad", "notes.txt"),
            saved(3, "mspaint.exe", "MSPaintApp", "x"),
        ];
        let l = [
            live(91, "Notepad.exe", "Notepad", "notes.txt"),
            live(92, "notepad.exe", "Notepad", "other.txt"),
            live(93, "chrome.exe", "Chrome_WidgetWin_1", "x"),
        ];
        let m = match_windows(&s, &l);
        assert_eq!(m[1], Some(0), "exact title match first");
        assert_eq!(m[0], Some(1), "then same app + class");
        assert_eq!(m[2], None, "no paint window open");
    }

    #[test]
    fn each_live_window_is_used_once() {
        let s = [saved(1, "a.exe", "C", "t"), saved(2, "a.exe", "C", "t")];
        let l = [live(5, "a.exe", "C", "t")];
        assert_eq!(match_windows(&s, &l), vec![Some(0), None]);
    }

    #[test]
    fn session_round_trips_through_json() {
        let s = Session {
            screens: vec![SavedScreen {
                monitor: r"\\.\DISPLAY1".into(),
                desktop: "0".into(),
                columns: vec![SavedColumn {
                    tiles: vec![saved(1, "a.exe", "C", "t")],
                    active: 0,
                    tabbed: true,
                    width: 0.5,
                    pinned: Some("left".into()),
                }],
                focused: Some(0),
                workspace: 3,
                showing: false,
            }],
        };
        let json = serde_json::to_string(&s).unwrap();
        assert_eq!(serde_json::from_str::<Session>(&json).unwrap(), s);
    }

    #[test]
    fn a_session_from_version_1_0_opens_on_workspace_one() {
        let old = r#"{"screens":[{"monitor":"A","desktop":"0","columns":[],"focused":null}]}"#;
        let s: Session = serde_json::from_str(old).unwrap();
        assert_eq!((s.screens[0].workspace, s.screens[0].showing), (1, true));
    }
}
