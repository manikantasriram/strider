//! Strider desktop app (milestone M5, DESIGN.md 2.2 and 3.1).
//!
//! - Thread T1 (this one): Tauri's event loop, the tray icon and, when
//!   open, the React settings window.
//! - Thread T2: the window manager core, started with `strider_core::spawn`
//!   and driven through a `CoreHandle`.
//!
//! The settings window is created when needed and destroyed when closed, so
//! WebView2 costs nothing while you aren't looking at settings.

// Release builds have no console window; debug builds keep one for logs.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::BTreeMap;
use std::sync::Mutex;

use serde::Serialize;
use strider_core::{Action, Command, CoreHandle, Options, Report, Settings, key_names};
use tauri::menu::{MenuBuilder, MenuItem, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder, Wry};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

struct StriderApp {
    core: CoreHandle,
    settings: Mutex<Settings>,
    paused: Mutex<bool>,
    pause_item: MenuItem<Wry>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct StatePayload {
    settings: Settings,
    report: Report,
    /// Key names the hotkey editor offers ("Left", "A", "F1", ...).
    keys: Vec<String>,
    /// Action id -> default combo, for "Reset to defaults".
    defaults: BTreeMap<String, String>,
    autostart: bool,
    settings_path: String,
    version: String,
}

#[derive(Serialize)]
struct Applied {
    settings: Settings,
    report: Report,
}

fn no_answer() -> String {
    "Strider's window manager isn't responding".into()
}

#[tauri::command]
fn get_state(app: AppHandle, state: State<StriderApp>) -> Result<StatePayload, String> {
    let report = state.core.ask(Command::Report).ok_or_else(no_answer)?;
    // Border/dim can also be toggled by hotkey; keep the saved settings in step.
    let settings = {
        let mut s = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        if s.focus_border != report.focus_border || s.dim_inactive != report.dim_inactive {
            s.focus_border = report.focus_border;
            s.dim_inactive = report.dim_inactive;
            let _ = s.save();
        }
        s.clone()
    };
    Ok(StatePayload {
        settings,
        report,
        keys: key_names().into_iter().map(|(n, _)| n).collect(),
        defaults: Action::ALL
            .iter()
            .map(|a| (a.id().to_string(), a.default_combo().name()))
            .collect(),
        autostart: app.autolaunch().is_enabled().unwrap_or(false),
        settings_path: Settings::path().display().to_string(),
        version: env!("CARGO_PKG_VERSION").into(),
    })
}

/// Apply settings live, then save what is really in effect: a hotkey that
/// turned out to be taken keeps its previous combo and is not saved.
#[tauri::command]
fn apply_settings(state: State<StriderApp>, settings: Settings) -> Result<Applied, String> {
    let settings = settings.clamped();
    let sent = settings.clone();
    let report = state
        .core
        .ask(move |tx| Command::Apply(sent, tx))
        .ok_or_else(no_answer)?;
    let mut effective = settings;
    effective.hotkeys = report
        .hotkeys
        .iter()
        .filter(|h| !h.combo.is_empty())
        .map(|h| (h.action.to_string(), h.combo.clone()))
        .collect();
    effective
        .save()
        .map_err(|e| format!("couldn't save settings: {e}"))?;
    *state.settings.lock().unwrap_or_else(|e| e.into_inner()) = effective.clone();
    Ok(Applied {
        settings: effective,
        report,
    })
}

#[tauri::command]
fn set_paused(app: AppHandle, paused: bool) -> bool {
    set_pause_state(&app, paused);
    paused
}

#[tauri::command]
fn rescue(state: State<StriderApp>) -> Result<usize, String> {
    state.core.ask(Command::Rescue).ok_or_else(no_answer)
}

#[tauri::command]
fn set_autostart(app: AppHandle, enabled: bool) -> Result<bool, String> {
    let launcher = app.autolaunch();
    let result = if enabled {
        launcher.enable()
    } else {
        launcher.disable()
    };
    result.map_err(|e| format!("couldn't change start-at-sign-in: {e}"))?;
    Ok(launcher.is_enabled().unwrap_or(enabled))
}

fn set_pause_state(app: &AppHandle, paused: bool) {
    let state = app.state::<StriderApp>();
    *state.paused.lock().unwrap_or_else(|e| e.into_inner()) = paused;
    state.core.send(if paused {
        Command::Pause
    } else {
        Command::Resume
    });
    let _ = state.pause_item.set_text(if paused {
        "Resume tiling"
    } else {
        "Pause tiling"
    });
    let _ = app.emit("paused-changed", paused);
}

/// Show the settings window, creating it if it was closed.
fn open_settings(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    // Opens hidden; the page shows it after its first paint (no white
    // flash). If the page can't, it is shown anyway after a moment.
    let built = WebviewWindowBuilder::new(app, "settings", WebviewUrl::App("index.html".into()))
        .title("Strider settings")
        .inner_size(780.0, 640.0)
        .min_inner_size(640.0, 520.0)
        .center()
        // Opens maximized; the 780x640 size above is what "Restore down" uses.
        .maximized(true)
        .visible(false)
        .build();
    match built {
        Ok(w) => {
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(1500));
                if !w.is_visible().unwrap_or(true) {
                    let _ = w.show();
                    let _ = w.maximize();
                    let _ = w.set_focus();
                }
            });
        }
        Err(e) => eprintln!("couldn't open settings: {e}"),
    }
}

/// `--only <exe>` (repeatable), same as the terminal version: manage only
/// those apps. Used to try Strider safely on `strider-testwin.exe`.
fn only_from_args() -> Vec<String> {
    let args: Vec<String> = std::env::args().collect();
    args.windows(2)
        .filter(|w| w[0] == "--only")
        .map(|w| w[1].clone())
        .collect()
}

/// Automation (ChainYourMac: "a URL scheme and a CLI cover automation"):
/// `strider-app.exe --cmd stack-right` or `strider://stack-right`.
/// Returns the actions found in a command line.
fn actions_from_args(args: &[String]) -> Vec<Action> {
    let mut out = Vec::new();
    for (i, a) in args.iter().enumerate() {
        let (id, from_link) = if a == "--cmd" {
            (args.get(i + 1).map(|s| s.as_str()), false)
        } else {
            (
                a.strip_prefix("strider://")
                    .map(|s| s.trim_end_matches('/')),
                true,
            )
        };
        if let Some(action) = id.and_then(|s| Action::from_id(s.trim_start_matches("action/"))) {
            // Any web page can open a strider:// link, so links may only
            // rearrange windows: quitting Strider needs the CLI or a hotkey.
            if from_link && action == Action::Quit {
                eprintln!("ignored strider://quit: quitting isn't allowed from a link");
                continue;
            }
            out.push(action);
        }
    }
    out
}

/// A second launch: run its actions, or else open settings.
fn second_launch(app: &AppHandle, argv: Vec<String>) {
    let actions = actions_from_args(&argv);
    if actions.is_empty() {
        open_settings(app);
        return;
    }
    let state = app.state::<StriderApp>();
    for a in actions {
        state.core.send(Command::Run(a));
    }
}

/// The author's site, shown as "Built by Manikanta Sriram" in About.
const AUTHOR_URL: &str = "https://manikantasriram.vercel.app/";

/// Open the author's site in the default browser. Takes no input: the page
/// can only ever open this one fixed address.
#[tauri::command]
fn open_author_site() -> Result<(), String> {
    std::process::Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", AUTHOR_URL])
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("couldn't open the browser: {e}"))
}

#[tauri::command]
fn list_windows(state: State<StriderApp>) -> Result<Vec<strider_core::AppWindow>, String> {
    state.core.ask(Command::Windows).ok_or_else(no_answer)
}

fn main() {
    // `--rescue`: only bring back stranded windows, then exit (never start
    // a window manager).
    if std::env::args().any(|a| a == "--rescue") {
        let n = strider_core::rescue_offscreen(true);
        println!("Brought back {n} window(s).");
        return;
    }
    let built = tauri::Builder::default()
        // Must be first: a second launch opens settings in the running copy
        // instead of starting a second window manager.
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            second_launch(app, argv)
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .invoke_handler(tauri::generate_handler![
            open_author_site,
            get_state,
            apply_settings,
            set_paused,
            rescue,
            set_autostart,
            list_windows
        ])
        .setup(|app| {
            let mut settings = Settings::load();
            // First run: start with Windows by default, so Strider is just
            // there after sign-in. Once set, it is the user's switch alone.
            // (Test runs limited with --only never touch it.)
            if !settings.autostart_initialized && only_from_args().is_empty() {
                let enabled = app.autolaunch().enable().is_ok();
                settings.autostart_initialized = true;
                if let Err(e) = settings.save() {
                    eprintln!("couldn't save settings: {e}");
                }
                eprintln!(
                    "start with Windows: {}",
                    if enabled { "on" } else { "couldn't turn on" }
                );
            }
            let mut opts = Options::default();
            settings.apply_to(&mut opts);
            opts.only_exe = only_from_args();

            // When the core stops (quit hotkey or tray "Quit"), exit the app too.
            let handle = app.handle().clone();
            let core = strider_core::spawn(opts, move || handle.exit(0))
                .map_err(|e| -> Box<dyn std::error::Error> { e.into() })?;

            let settings_item = MenuItemBuilder::with_id("settings", "Settings…").build(app)?;
            let pause_item = MenuItemBuilder::with_id("pause", "Pause tiling").build(app)?;
            let rescue_item =
                MenuItemBuilder::with_id("rescue", "Bring back off-screen windows").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Quit Strider").build(app)?;
            let menu = MenuBuilder::new(app)
                .items(&[&settings_item, &pause_item, &rescue_item])
                .separator()
                .items(&[&quit_item])
                .build()?;

            let icon = app.default_window_icon().cloned().ok_or("no app icon")?;
            TrayIconBuilder::with_id("strider")
                .icon(icon)
                .tooltip(concat!("Strider ", env!("CARGO_PKG_VERSION")))
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "settings" => open_settings(app),
                    "pause" => {
                        let paused = *app
                            .state::<StriderApp>()
                            .paused
                            .lock()
                            .unwrap_or_else(|e| e.into_inner());
                        set_pause_state(app, !paused);
                    }
                    "rescue" => {
                        app.state::<StriderApp>()
                            .core
                            .send(Command::Rescue(std::sync::mpsc::channel().0));
                    }
                    "quit" => app.state::<StriderApp>().core.send(Command::Quit),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        open_settings(tray.app_handle());
                    }
                })
                .build(app)?;

            app.manage(StriderApp {
                core,
                settings: Mutex::new(settings),
                paused: Mutex::new(false),
                pause_item,
            });
            let args: Vec<String> = std::env::args().collect();
            if args.iter().any(|a| a == "--settings") {
                open_settings(app.handle());
            }
            // First launch with --cmd / strider:// also runs those actions.
            for a in actions_from_args(&args) {
                app.state::<StriderApp>().core.send(Command::Run(a));
            }
            Ok(())
        })
        .build(tauri::generate_context!());
    let app = match built {
        Ok(app) => app,
        Err(e) => {
            eprintln!("Strider couldn't start: {e}");
            std::process::exit(1);
        }
    };

    app.run(|_app, event| {
        // Closing the settings window must not quit Strider: it lives in the
        // tray. Only an explicit exit (tray "Quit", quit hotkey) ends it.
        if let RunEvent::ExitRequested { api, code, .. } = event
            && code.is_none()
        {
            api.prevent_exit();
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn links_and_cli_both_run_layout_actions() {
        assert_eq!(
            actions_from_args(&args(&["app", "strider://bento/"])),
            vec![Action::Bento]
        );
        assert_eq!(
            actions_from_args(&args(&["app", "--cmd", "pop-out-all"])),
            vec![Action::PopOutAll]
        );
    }

    #[test]
    fn a_link_cannot_quit_strider_but_the_cli_can() {
        assert!(actions_from_args(&args(&["app", "strider://quit"])).is_empty());
        assert!(actions_from_args(&args(&["app", "strider://action/quit"])).is_empty());
        assert_eq!(
            actions_from_args(&args(&["app", "--cmd", "quit"])),
            vec![Action::Quit]
        );
    }

    #[test]
    fn junk_and_unknown_actions_are_ignored() {
        for bad in [
            "strider://",
            "strider://rm -rf",
            "strider://../../etc",
            "--cmd",
            "strider://FOCUS-LEFT%00",
        ] {
            assert!(actions_from_args(&args(&["app", bad])).is_empty(), "{bad}");
        }
    }
}
