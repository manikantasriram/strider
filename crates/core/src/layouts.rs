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


// Portable layouts are data only. Titles, paths, device names, handles, links,
// shortcuts, licence state and launch instructions never cross this boundary.
#[derive(Serialize,Deserialize)]
#[serde(deny_unknown_fields)]
struct Portable {
    v: u8,
    columns: Vec<SharedColumn>,
}

#[derive(Serialize,Deserialize)]
#[serde(deny_unknown_fields)]
struct SharedColumn {
    screen: usize,
    apps: Vec<String>,
    width: f32,
    tabs: bool,
    active: usize,
    pin: Option<String>,
    weights: Vec<f32>,
}

fn portable(session: &Session) -> Portable {
    Portable { v: 1, columns: session.screens.iter().enumerate().flat_map(|(screen,s)|
        s.columns.iter().map(move |c| SharedColumn {
            screen, width:c.width, tabs:c.tabbed, active:c.active, pin:c.pinned.clone(),
            apps:c.tiles.iter().map(|t| t.exe.clone()).collect(),
            weights:c.tiles.iter().map(|t| t.weight).collect(),
        })).collect() }
}

fn decode(text: &str, monitors: &[String]) -> Result<Session,String> {
    use crate::session::{SavedTile,SavedColumn,SavedScreen};
    if text.len() > 16384 || monitors.is_empty() { return Err("Use a layout under 16 KB with an enabled display.".into()); }
    let data: Portable = serde_json::from_str(text).map_err(|_| "Paste a complete Strider layout.")?;
    if data.v != 1 || !(1..=32).contains(&data.columns.len()) ||
        data.columns.iter().map(|c| c.apps.len()).sum::<usize>() > 64 {
        return Err("Expected format 1 with up to 32 columns and 64 windows.".into());
    }
    let mut session = Session::default();
    for c in data.columns {
        if c.screen >= 16 || c.apps.is_empty() || c.active >= c.apps.len() ||
            c.weights.len() != c.apps.len() || !c.weights.iter().all(|w| (0.001..=1000.).contains(w)) ||
            !((0.01..=3.).contains(&c.width) || (-32768.0..=-1.0).contains(&c.width)) ||
            !matches!(c.pin.as_deref(),None | Some("left" | "right")) ||
            !c.apps.iter().all(|e| (5..=160).contains(&e.len()) && e.to_ascii_lowercase().ends_with(".exe")
                && !e.contains("..") && e.chars().all(|x| x.is_alphanumeric() || " ._-()+".contains(x))) {
            return Err("Invalid column or app name. Only plain .exe names are accepted.".into());
        }
        let monitor = monitors.get(c.screen).unwrap_or(&monitors[0]);
        let i = session.screens.iter().position(|s| &s.monitor == monitor).unwrap_or_else(|| {
            session.screens.push(SavedScreen { monitor: monitor.clone(), desktop:"0".into(), focused:None, columns:vec![], workspace:1, showing:true });
            session.screens.len()-1
        });
        session.screens[i].columns.push(SavedColumn {
            tiles:c.apps.into_iter().zip(c.weights).map(|(exe,weight)| SavedTile {
                hwnd:0, exe, class:String::new(), title:String::new(), weight
            }).collect(), width:c.width, active:c.active, tabbed:c.tabs, pinned:c.pin
        });
    }
    Ok(session)
}

pub fn export(name:&str) -> Result<String,String> {
    let layout = load(name).filter(|l| l.name == name).ok_or("Open a saved workspace first.")?;
    let text = serde_json::to_string(&portable(&layout.session)).map_err(|e|e.to_string())?;
    decode(&text, &["local".into()])?;
    Ok(text)
}

pub fn import(name:&str, text:&str, monitors:&[String]) -> Result<(),String> {
    use std::io::Write;
    let session = decode(text,monitors)?;
    let path = file_for(name)?;
    std::fs::create_dir_all(dir()).map_err(|_|"Cannot create the layouts folder.")?;
    let layout = SavedLayout {name:name.trim().into(), saved_at:crate::unix_now(), session};
    let bytes = serde_json::to_vec_pretty(&layout).map_err(|e|e.to_string())?;
    let mut file = std::fs::File::create_new(&path).map_err(|_|"Choose an unused workspace name.")?;
    if file.write_all(&bytes).and_then(|_|file.sync_all()).is_err() {
        drop(file);
        let _ = std::fs::remove_file(path);
        return Err("Could not save the layout.".into());
    }
    Ok(())
}

#[test]
fn portable_data_stays_private_and_cannot_launch_files() {
    let text = r#"{"v":1,"columns":[{"screen":1,"apps":["Code.exe","Code.exe"],"width":0.5,"tabs":true,"active":1,"weights":[1,1]}]}"#;
    let monitors = ["personal-monitor".to_string()];
    let mut layout = decode(text,&monitors).unwrap();
    let col = &mut layout.screens[0].columns[0];
    assert!(col.tabbed && col.active == 1);
    col.tiles[0].title = "secret.txt".into();
    col.tiles[0].hwnd = 1234567;
    let output = serde_json::to_string(&portable(&layout)).unwrap();
    assert!(!output.contains("secret") && !output.contains("personal") && !output.contains("1234567"));
    for input in [text.replace("Code.exe","../bad.exe"), text.replace("Code.exe","https://a.exe"),
        text.replace("0.5","0"), text.replace("\"v\":1","\"v\":1,\"launch\":true"), text.repeat(200)] {
        assert!(decode(&input,&monitors).is_err());
    }
    let layout = decode(&output,&monitors).unwrap();
    let live = crate::session::LiveWin{hwnd:7, exe:"code.exe".into(), class:"Chrome".into(), title:"Report".into()};
    let saved = &layout.screens[0].columns[0].tiles;
    assert_eq!(crate::session::match_windows(saved,&[live]), vec![Some(0),None]);
}
