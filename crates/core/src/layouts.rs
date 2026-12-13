//! Saved layouts: named arrangements you can bring back later ("coding",
//! "meetings"...). One JSON file per layout in a `layouts` folder next to the
//! settings, in the same format as the session (DESIGN.md 9), so applying
//! one matches windows the same way a restart does.

use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::session::Session;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedLayout {
    pub name: String,
    /// Unix seconds.
    pub saved_at: i64,
    pub session: Session,
}

/// What the settings app lists.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutInfo {
    pub name: String,
    pub saved_at: i64,
    pub windows: usize,
    pub displays: usize,
    /// App names in the layout, e.g. "Code, chrome".
    pub apps: String,
}

fn dir() -> PathBuf {
    crate::settings::Settings::path().with_file_name("layouts")
}

/// A safe file name for `name`, or an error a person can act on.
fn file_for(name: &str) -> Result<PathBuf, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("Give the layout a name.".into());
    }
    if name.chars().count() > 40 {
        return Err("Keep the name under 40 characters.".into());
    }
    let stem: String = name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '-' || c == '_' {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect();
    let stem = stem.trim_matches('-').to_string();
    if stem.is_empty() {
        return Err("Use at least one letter or number in the name.".into());
    }
    Ok(dir().join(format!("{stem}.json")))
}

fn window_count(s: &Session) -> usize {
    s.screens
        .iter()
        .map(|sc| sc.columns.iter().map(|c| c.tiles.len()).sum::<usize>())
        .sum()
}

/// Save (or replace) a layout.
pub fn save(name: &str, session: &Session) -> Result<(), String> {
    let path = file_for(name)?;
    let layout = SavedLayout {
        name: name.trim().to_string(),
        saved_at: std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs() as i64,
        session: session.clone(),
    };
    std::fs::create_dir_all(dir()).map_err(|e| format!("couldn't save the layout: {e}"))?;
    let text = serde_json::to_string_pretty(&layout).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, text)
        .and_then(|_| std::fs::rename(&tmp, &path))
        .map_err(|e| format!("couldn't save the layout: {e}"))
}

pub fn load(name: &str) -> Option<SavedLayout> {
    let path = file_for(name).ok()?;
    serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()
}

pub fn delete(name: &str) -> Result<(), String> {
    let path = file_for(name)?;
    std::fs::remove_file(path).map_err(|e| format!("couldn't delete the layout: {e}"))
}

/// Every saved layout, newest first.
pub fn list() -> Vec<LayoutInfo> {
    let Ok(entries) = std::fs::read_dir(dir()) else {
        return Vec::new();
    };
    let mut out: Vec<LayoutInfo> = entries
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
        .filter_map(|e| {
            serde_json::from_str::<SavedLayout>(&std::fs::read_to_string(e.path()).ok()?).ok()
        })
        .map(|l| {
            let mut apps: Vec<String> = l
                .session
                .screens
                .iter()
                .flat_map(|s| s.columns.iter().flat_map(|c| c.tiles.iter()))
                .map(|t| t.exe.trim_end_matches(".exe").to_string())
                .filter(|a| !a.is_empty())
                .collect();
            apps.sort();
            apps.dedup();
            LayoutInfo {
                windows: window_count(&l.session),
                displays: l.session.screens.len(),
                apps: apps.join(", "),
                name: l.name,
                saved_at: l.saved_at,
            }
        })
        .collect();
    out.sort_by_key(|l| std::cmp::Reverse(l.saved_at));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_become_safe_file_names() {
        assert!(file_for("Coding").unwrap().ends_with("coding.json"));
        assert!(
            file_for("Deep work / music")
                .unwrap()
                .ends_with("deep-work---music.json")
        );
        assert!(file_for("..\\..\\evil").unwrap().ends_with("evil.json"));
        assert!(file_for("   ").is_err());
        assert!(file_for("???").is_err());
        assert!(file_for(&"x".repeat(41)).is_err());
    }
}
