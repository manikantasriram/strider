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

mod workspaces;
mod backup;
mod pause;
mod updater;
mod watchdog;
use std::collections::BTreeMap;
use std::sync::Mutex;

use serde::Serialize;
use strider_core::{
    Action, Command, CoreHandle, Options, Report, Destination, Settings,
    key_names,
};
use tauri::menu::{MenuBuilder, MenuItem, MenuItemBuilder, Submenu, SubmenuBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder, Wry};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

struct StriderApp {
    core: CoreHandle,
    settings: Mutex<Settings>,
    paused: Mutex<bool>,
    pausing: pause::PauseState,
    pause_item: MenuItem<Wry>,
    layouts_menu: Submenu<Wry>,
}

fn settings_tour_done(state: &State<StriderApp>) -> bool {
    lock(&state.settings).tour_done
}

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// Only known links can leave the WebView.
#[tauri::command]
fn open_release_help(page: String) -> Result<(), String> {
    match page.as_str() {
        "updates" => Destination::ReleaseNotes.open(),
        "privacy" => Destination::Privacy.open(),
        _ => Err("Unknown destination.".into()),
    }
}

/// Write to support. `topic` picks the subject line; nothing else from the
/// page goes into the link.
#[tauri::command]
fn open_support(topic: String) -> Result<(), String> {
    match topic.as_str() {
        "bug" => Destination::ReportBug.open(),
        _ => Destination::Feedback.open(),
    }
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
    packaged: bool,
    /// CapsLock + key shortcuts: (key, what it does).
    caps_keys: Vec<(String, String)>,
    /// Show the first-run tour (never in test runs limited with --only).
    show_tour: bool,
    /// The Windows accent colour, "#RRGGBB".
    system_accent: Option<String>,
    /// Other window managers running now.
    conflicts: Vec<String>,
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
        autostart: strider_core::package::startup_enabled()
            .unwrap_or_else(|| app.autolaunch().is_enabled().unwrap_or(false)),
        settings_path: Settings::path().display().to_string(),
        version: env!("CARGO_PKG_VERSION").into(),
        packaged: strider_core::package::packaged(),
        show_tour: !settings_tour_done(&state) && only_from_args().is_empty(),
        system_accent: strider_core::system_accent(),
        conflicts: strider_core::other_window_managers(),
        caps_keys: strider_core::CAPS_LAYER
            .iter()
            .map(|(_, k, a)| {
                let what = if *a == Action::Bento {
                    "bento grid / pop out all".to_string()
                } else {
                    a.label().to_string()
                };
                (k.to_string(), what)
            })
            .collect(),
    })
}

/// Apply settings live, then save what is really in effect: a hotkey that
/// turned out to be taken keeps its previous combo and is not saved.
#[tauri::command]
fn apply_settings(app: AppHandle, settings: Settings) -> Result<Applied, String> {
    apply(&app, settings)
}

/// The title bar follows the theme; `None` follows Windows.
fn theme_of(app: &AppHandle) -> Option<tauri::Theme> {
    match lock(&app.state::<StriderApp>().settings).theme.as_str() {
        "light" => Some(tauri::Theme::Light),
        "dark" => Some(tauri::Theme::Dark),
        _ => None,
    }
}

/// What shows before the page has painted (same as the page's own colour).
fn background_of(app: &AppHandle) -> tauri::window::Color {
    let light = match theme_of(app) {
        Some(t) => t == tauri::Theme::Light,
        None => strider_core::apps_use_light_theme(),
    };
    if light { tauri::window::Color(244, 245, 248, 255) } else { tauri::window::Color(21, 22, 25, 255) }
}

fn apply(app: &AppHandle, settings: Settings) -> Result<Applied, String> {
    let state = app.state::<StriderApp>();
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
    for w in app.webview_windows().values() {
        let _ = w.set_theme(theme_of(app));
        let _ = w.set_background_color(Some(background_of(app)));
    }
    Ok(Applied {
        settings: effective,
        report,
    })
}

#[tauri::command]
fn set_paused(app: AppHandle, paused: bool) -> bool {
    set_pause_state(&app, paused)
}

#[tauri::command]
fn rescue(state: State<StriderApp>) -> Result<usize, String> {
    state.core.ask(Command::Rescue).ok_or_else(no_answer)
}

#[tauri::command]
fn set_autostart(app: AppHandle, enabled: bool) -> Result<bool, String> {
    // The Store (MSIX) build starts with Windows through its startup task.
    if strider_core::package::packaged() {
        return strider_core::package::set_startup(enabled);
    }
    let launcher = app.autolaunch();
    let result = if enabled {
        launcher.enable()
    } else {
        launcher.disable()
    };
    result.map_err(|e| format!("couldn't change start-at-sign-in: {e}"))?;
    Ok(launcher.is_enabled().unwrap_or(enabled))
}

fn set_pause_state(app: &AppHandle, paused: bool) -> bool {
    let state = app.state::<StriderApp>();
    if !paused { lock(&state.pausing.meeting).ignore_until_end = true; }
    *lock(&state.pausing.pause) = pause::Pause { manual: paused, until: None };
    pause::sync(app)
}

#[tauri::command]
fn quit_strider(app: AppHandle) {
    updater::user_quit(&app);
}

/// Show the settings window, creating it if it was closed.
fn open_settings(app: &AppHandle) {
    open_settings_at(app, None)
}

/// Show the settings window on `page` (e.g. "about").
fn open_settings_at(app: &AppHandle, page: Option<&str>) {
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        if let Some(p) = page {
            let _ = app.emit("open-page", p);
        }
        return;
    }
    let url = match page {
        Some(p) => format!("index.html#{p}"),
        None => "index.html".into(),
    };
    // Opens hidden; the page shows it after its first paint (no white
    // flash). If the page can't, it is shown anyway after a moment.
    // Use the available work area after onboarding. The tour stays compact.
    let maximized = settings_tour_done(&app.state::<StriderApp>()) || !only_from_args().is_empty();
    let built = WebviewWindowBuilder::new(app, "settings", WebviewUrl::App(url.into()))
        .title("Strider")
        .inner_size(1120.0, 760.0)
        .min_inner_size(420.0, 400.0)
        .center()
        // Keep the first-run tour compact so other windows are visible behind it.
        .maximized(maximized)
        .theme(theme_of(app))
        .background_color(background_of(app))
        .visible(false)
        .build();
    match built {
        Ok(w) => {
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(1500));
                if !w.is_visible().unwrap_or(true) {
                    let _ = w.show();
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
            if action == Action::StartWorkspace || (from_link && action == Action::CommandBar) {
                continue;
            }
            if from_link && action == Action::Quit {
                eprintln!("ignored strider://quit: quitting isn't allowed from a link");
                continue;
            }
            out.push(action);
        }
    }
    out
}

/// `--page <id>`: which settings page to open (e.g. `--page windows`).
/// Only plain page ids are accepted.
fn page_from_args(args: &[String]) -> Option<String> {
    args.windows(2)
        .find(|w| w[0] == "--page")
        .map(|w| w[1].clone())
        .filter(|p| !p.is_empty() && p.len() < 24 && p.chars().all(|c| c.is_ascii_lowercase()))
}

/// A second launch: run its actions, or else open settings.
fn second_launch(app: &AppHandle, argv: Vec<String>) {
    // `--layout <name>` / `--layout-save <name>`: saved layouts from a
    // script, a launcher or a shortcut.
    let value = |flag: &str| argv.windows(2).find(|w| w[0] == flag).map(|w| w[1].clone());
    if let Some(name) = value("--layout-save") {
        let core = app.state::<StriderApp>().core.clone();
        let app = app.clone();
        std::thread::spawn(move || {
            if core.ask(move |tx| Command::SaveLayout(name, tx)).is_some_and(|result| result.is_ok()) {
                let _ = refresh_layout_menu(&app);
            }
        });
        return;
    }
    if let Some(name) = value("--layout") {
        let core = app.state::<StriderApp>().core.clone();
        std::thread::spawn(move || {
            core.ask(move |tx| Command::ApplyLayout(name, tx));
        });
        return;
    }
    if let Some(path) = value("--layout-file") {
        let app = app.clone();
        std::thread::spawn(move || {
            let message = workspaces::apply_file(&app, std::path::Path::new(&path)).unwrap_or_else(|e| e);
            app.state::<StriderApp>().core.send(Command::Notify(message));
        });
        return;
    }
    // `--focus <app>` goes to that app's window; `--notify <text>` shows a
    // short notice. For scripts and launchers, never from links.
    if let Some(name) = value("--focus") {
        let core = app.state::<StriderApp>().core.clone();
        std::thread::spawn(move || {
            core.ask(move |tx| Command::FocusApp(name, tx));
        });
        return;
    }
    if let Some(text) = value("--notify") {
        let text: String = text.chars().filter(|c| !c.is_control()).take(200).collect();
        app.state::<StriderApp>().core.send(Command::Notify(text));
        return;
    }
    let actions = actions_from_args(&argv);
    if actions.is_empty() {
        open_settings_at(app, page_from_args(&argv).as_deref());
        return;
    }
    let state = app.state::<StriderApp>();
    for a in actions {
        state.core.send(Command::Run(a));
    }
}

#[tauri::command]
fn layouts_list() -> Vec<strider_core::layouts::LayoutInfo> {
    strider_core::layouts::list()
}

const SAVED_LAYOUT_ACTION: &str = "saved-layout/";

fn refresh_layout_menu(app: &AppHandle) -> tauri::Result<()> {
    let state = app.state::<StriderApp>();
    let submenu = &state.layouts_menu;
    while submenu.remove_at(0)?.is_some() {}
    let manage = MenuItemBuilder::with_id("manage-layouts", "Manage saved layouts…").build(app)?;
    submenu.append(&manage)?;
    for layout in strider_core::layouts::list().into_iter().take(10) {
        let id = format!("{SAVED_LAYOUT_ACTION}{}", layout.name);
        let item = MenuItemBuilder::with_id(id, layout.name.replace('&', "&&")).build(app)?;
        submenu.append(&item)?;
    }
    Ok(())
}

#[tauri::command]
fn layout_save(app: AppHandle, state: State<StriderApp>, name: String) -> Result<usize, String> {
    let windows = state
        .core
        .ask(move |tx| Command::SaveLayout(name, tx))
        .ok_or_else(no_answer)??;
    let _ = refresh_layout_menu(&app);
    Ok(windows)
}

#[tauri::command]
fn layout_apply(state: State<StriderApp>, name: String) -> Result<usize, String> {
    state
        .core
        .ask(move |tx| Command::ApplyLayout(name, tx))
        .ok_or_else(no_answer)?
}

#[tauri::command]
fn save_display_profile(state: State<StriderApp>) -> Result<String, String> {
    state
        .core
        .ask(Command::SaveDisplayProfile)
        .ok_or_else(no_answer)?
}

#[tauri::command]
fn layout_delete(app: AppHandle, name: String) -> Result<(), String> {
    if workspaces::pinned_workspace().as_ref() == Some(&name) {
        workspaces::pin_workspace(None)?;
    }
    strider_core::layouts::delete(&name)?;
    let _ = refresh_layout_menu(&app);
    Ok(())
}

#[tauri::command]
fn list_minis(state: State<StriderApp>) -> Result<Vec<(String,String)>, String> {
    Ok(state.core.ask(Command::Report).ok_or_else(no_answer)?.mini_ids)
}

#[tauri::command]
fn get_strips(state: State<StriderApp>) -> Result<Vec<strider_core::StripView>, String> {
    state.core.ask(Command::Strips).ok_or_else(no_answer)
}

/// App icons for these windows (ids as text), one per app.
#[tauri::command]
fn get_icons(
    state: State<StriderApp>,
    ids: Vec<String>,
) -> Result<Vec<strider_core::AppIcon>, String> {
    let ids: Vec<isize> = ids.iter().filter_map(|s| s.parse().ok()).take(64).collect();
    state
        .core
        .ask(move |tx| Command::Icons(ids, tx))
        .ok_or_else(no_answer)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TouchpadStatus {
    /// A precision touchpad is connected.
    present: bool,
}

#[tauri::command]
fn touchpad_status() -> TouchpadStatus {
    TouchpadStatus {
        present: strider_core::touchpad_present(),
    }
}

/// Open Settings > Bluetooth & devices > Touchpad, where Windows' own
/// three- and four-finger swipes can be set to "Nothing".
#[tauri::command]
fn open_touchpad_settings() -> Result<(), String> {
    Destination::Touchpad.open()
}

/// Actions the Windows page may run on one window.
const WINDOW_ACTIONS: &[&str] = &[
    "focus-mode",
    "pin-left",
    "pin-right",
    "toggle-full",
    "fill",
    "wider",
    "narrower",
    "toggle-float",
    "set-scratchpad",
    "overview",
    "pop-out-all",
    "equalize-heights",
    "center",
    "move-left",
    "move-right",
    "stack-left",
    "stack-right",
    "pop-out",
    "toggle-tabs",
    "next-display",
    "bento",
    "undo",
];

/// Act on one window from the Windows page: `op` is "focus", "width"
/// (with `value` in percent) or one of [`WINDOW_ACTIONS`].
#[tauri::command]
fn window_op(
    state: State<StriderApp>,
    id: String,
    op: String,
    value: Option<f32>,
) -> Result<bool, String> {
    let win: isize = id.parse().map_err(|_| "unknown window".to_string())?;
    let op = match op.as_str() {
        "focus" => strider_core::WinOp::Focus,
        "mini" => strider_core::WinOp::Mini,
        "width" => strider_core::WinOp::Width(value.unwrap_or(50.0).clamp(10.0, 200.0) / 100.0),
        a if WINDOW_ACTIONS.contains(&a) || a.starts_with("send-to-workspace-") => {
            strider_core::WinOp::Run(Action::from_id(a).ok_or("unknown action")?)
        }
        _ => return Err("unknown action".into()),
    };
    state
        .core
        .ask(move |tx| Command::WindowOp(win, op, tx))
        .ok_or_else(no_answer)
}

#[tauri::command]
fn show_workspace(state: State<StriderApp>, display: String, workspace: u8) -> Result<bool, String> {
    state
        .core
        .ask(move |tx| Command::ShowWorkspace(display, workspace, tx))
        .ok_or_else(no_answer)
}

/// Show or hide the scratchpad window.
#[tauri::command]
fn show_scratchpad(state: State<StriderApp>, show: bool) {
    state.core.send(Command::ShowScratchpad(show));
}

#[tauri::command]
fn pair_windows(
    state: State<StriderApp>,
    left: String,
    right: String,
    percent: u8,
) -> Result<bool, String> {
    let left: isize = left.parse().map_err(|_| "Unknown left window")?;
    let right: isize = right.parse().map_err(|_| "Unknown right window")?;
    if left == right || !(25..=75).contains(&percent) {
        return Err("Choose different windows and a split between 25% and 75%.".into());
    }
    let op = strider_core::WinOp::Pair { right, percent };
    state
        .core
        .ask(move |tx| Command::WindowOp(left, op, tx))
        .ok_or_else(no_answer)
}

#[tauri::command]
fn recover_selected(state: State<StriderApp>, apps: Vec<String>) -> Result<usize,String> {
    state.core.ask(move |tx| Command::RecoverSelected(apps, tx)).ok_or_else(no_answer)
}

#[tauri::command]
fn list_windows(state: State<StriderApp>) -> Result<Vec<strider_core::AppWindow>, String> {
    state.core.ask(Command::Windows).ok_or_else(no_answer)
}

// Read-only snapshot: verdict means eligibility, not successful placement.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DiagnosticWindow {
    app: String,
    class: String,
    verdict: &'static str,
    reason: &'static str,
    monitor: String,
    dpi: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DiagnosticMonitor {
    name: String,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
    dpi: u32,
    scale_percent: u32,
    primary: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct WindowDiagnostics {
    monitors: Vec<DiagnosticMonitor>,
    windows: Vec<DiagnosticWindow>,
}

#[tauri::command]
fn window_diagnostics() -> WindowDiagnostics {
    use strider_platform::{monitor, window};
    let monitors = monitor::monitors();
    let windows = window::top_level_windows().into_iter().map(|id| {
        let info = window::WindowInfo::read(id);
        let verdict = info.verdict();
        let status = match verdict.label() {
            "TILE" => "tile",
            "float" => "float",
            _ => "ignore",
        };
        let reason = verdict.reason();
        // Match the largest intersection; coordinates may be negative.
        let monitor_name = info.window_rect.as_ref().and_then(|r| {
            monitors.iter().map(|m| {
                let left = r.x.max(m.rect.x);
                let top = r.y.max(m.rect.y);
                let right = (r.x + r.w).min(m.rect.x + m.rect.w);
                let bottom = (r.y + r.h).min(m.rect.y + m.rect.h);
                let area = i64::from((right - left).max(0)) * i64::from((bottom - top).max(0));
                (area, &m.name)
            }).filter(|(area, _)| *area > 0).max_by_key(|(area, _)| *area)
                .map(|(_, name)| name.clone())
        }).unwrap_or_else(|| "Outside detected displays".to_string());
        DiagnosticWindow {
            app: info.exe_name().to_string(),
            class: info.class,
            verdict: status,
            reason,
            monitor: monitor_name,
            dpi: info.dpi,
        }
    }).collect();
    WindowDiagnostics {
        monitors: monitors.into_iter().map(|m| {
            let scale_percent = m.scale_percent();
            DiagnosticMonitor {
                name: m.name, x: m.rect.x, y: m.rect.y,
                width: m.rect.w, height: m.rect.h, dpi: m.dpi,
                scale_percent, primary: m.primary,
            }
        }).collect(),
        windows,
    }
}

/// The tray's hover text, e.g. "Strider · 3 of 8 · Workspace 2".
fn tray_text(strips: &[strider_core::StripView]) -> String {
    let Some(s) = strips.iter().find(|s| s.primary).or(strips.first()) else {
        return "Strider".into();
    };
    let place = match s.focused {
        Some(i) if !s.columns.is_empty() => format!("{} of {}", i + 1, s.columns.len()),
        _ => "No windows".into(),
    };
    if s.workspace == 1 && s.workspaces.iter().all(|w| w.0 == 1) {
        format!("Strider · {place}")
    } else {
        format!("Strider · {place} · Workspace {}", s.workspace)
    }
}

/// Another window manager moves the same windows: say so, once per program.
fn warn_about_conflicts(app: AppHandle) {
    if !only_from_args().is_empty() {
        return;
    }
    std::thread::spawn(move || {
        // Let programs that start at sign-in come up, and the tip fade.
        std::thread::sleep(std::time::Duration::from_secs(12));
        let running = strider_core::other_window_managers();
        let state = app.state::<StriderApp>();
        let mut s = lock(&state.settings);
        let new: Vec<String> = running
            .into_iter()
            .filter(|n| !s.conflicts_told.contains(n))
            .collect();
        if new.is_empty() {
            return;
        }
        state.core.send(Command::Notify(format!(
            "{} is also arranging windows. Use one at a time, or they will fight.",
            new.join(" and ")
        )));
        s.conflicts_told.extend(new);
        let _ = s.save();
    });
}

fn main() {
    // `--rescue`: only bring back stranded windows, then exit (never start
    // a window manager).
    if std::env::args().any(|a| a == "--rescue") {
        let n = strider_core::rescue_offscreen(true);
        println!("Brought back {n} window(s).");
        return;
    }
    watchdog::wait_for_previous();
    let built = tauri::Builder::default()
        // Must be first: a second launch opens settings in the running copy
        // instead of starting a second window manager.
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            second_launch(app, argv)
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .invoke_handler(tauri::generate_handler![
            get_state,
            pause::pause_for,
            updater::update_options,
            updater::check_updates,
            updater::update_status,
            quit_strider,
            apply_settings,
            set_paused,
            rescue,
            set_autostart,
            list_windows,
            window_diagnostics,
            recover_selected,
            get_strips,
            list_minis,
            layouts_list,
            backup::export_settings,
            backup::import_settings,
            workspaces::export_layout,
            workspaces::import_layout,
            workspaces::workspace_apps,
            workspaces::pinned_workspace,
            workspaces::pin_workspace,
            workspaces::start_workspace,
            workspaces::finish_bar,
            workspaces::rewind,
            layout_save,
            layout_apply,
            layout_delete,
            save_display_profile,
            get_icons,
            touchpad_status,
            open_touchpad_settings,
            window_op,
            pair_windows,
            show_workspace,
            show_scratchpad,
            open_release_help,
            open_support
        ])
        .setup(|app| {
            // The single-instance plugin already forwarded a quit request if a tray exists.
            // A standalone quit must never start a fresh window manager.
            if std::env::args().skip(1).eq(["--cmd", "quit"]) {
                app.handle().exit(0);
                return Ok(());
            }
            let probing = std::env::args().skip(1).eq(["--updated","--probe"]);
            let settings = Settings::load();
            // First run: open settings so the tour shows (not in test runs).
            let first_run = !settings.tour_done && only_from_args().is_empty();
            let mut opts = Options::default();
            settings.apply_to(&mut opts);
            opts.only_exe = only_from_args();
            opts.start_paused = probing;
            // When the core stops (quit hotkey or tray "Quit"), exit the app too.
            let handle = app.handle().clone();
            let core = strider_core::spawn(opts, move || handle.exit(0))
                .map_err(|e| -> Box<dyn std::error::Error> { e.into() })?;

            // Reuse the normal tray Quit path so windows are restored before exit.
            let tray_core = core.clone();
            if let Err(error) = strider_core::package::watch_removal(&app.config().identifier, move || {
                tray_core.send(Command::Quit);
                // The message pump can hang after restoring external windows.
                // End only our own process, and only after giving normal shutdown time.
                std::thread::sleep(std::time::Duration::from_secs(12));
                strider_core::finish_removal();
            }) {
                // Never leave a tiling core running if tray monitoring cannot start.
                core.send(Command::Quit);
                return Err(error.into());
            }

            let settings_item = MenuItemBuilder::with_id("settings", "Settings…").build(app)?;
            let commands = MenuItemBuilder::with_id("commands", "Command bar…").build(app)?;
            let pause_item = MenuItemBuilder::with_id("pause", "Pause tiling").build(app)?;
            let rescue_item =
                MenuItemBuilder::with_id("rescue", "Bring back off-screen windows").build(app)?;
            let updates_item = MenuItemBuilder::with_id("updates", "Updates…").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Quit Strider").build(app)?;
            let layouts_menu = SubmenuBuilder::new(app, "Saved layouts").build()?;
            let menu = MenuBuilder::new(app)
                .items(&[&settings_item, &commands, &pause_item, &rescue_item, &layouts_menu])
                .separator()
                .items(&[&updates_item, &quit_item])
                .build()?;

            let icon = app.default_window_icon().cloned().ok_or("no app icon")?;
            TrayIconBuilder::with_id("strider")
                .icon(icon)
                .tooltip(concat!("Strider ", env!("CARGO_PKG_VERSION")))
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "commands" => workspaces::command_bar(app),
                    "settings" => open_settings(app),
                    "manage-layouts" => open_settings_at(app, Some("workspaces")),
                    id if id.starts_with(SAVED_LAYOUT_ACTION) => {
                        let name = id[SAVED_LAYOUT_ACTION.len()..].to_string();
                        let core = app.state::<StriderApp>().core.clone();
                        std::thread::spawn(move || {
                            let message = match core.ask({
                                let name = name.clone();
                                move |tx| Command::ApplyLayout(name, tx)
                            }) {
                                Some(Ok(0)) => format!("Open the apps in {name} and try again."),
                                Some(Ok(_)) => format!("Applied {name}"),
                                Some(Err(error)) => error,
                                None => no_answer(),
                            };
                            core.send(Command::Notify(message));
                        });
                    }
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
                    "updates" => open_settings_at(app, Some("about")),
                    "quit" => updater::user_quit(app),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Enter { .. } = event {
                        let tray = tray.clone();
                        std::thread::spawn(move || {
                            let core = tray.app_handle().state::<StriderApp>().core.clone();
                            let strips = core.ask(Command::Strips).unwrap_or_default();
                            let _ = tray.set_tooltip(Some(tray_text(&strips)));
                        });
                    }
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
                paused: Mutex::new(probing),
                pausing: Default::default(),
                pause_item,
                layouts_menu,
            });
            if probing {
                strider_core::package::signal_ready(&app.config().identifier);
                app.state::<StriderApp>().core.send(Command::Quit);
                return Ok(());
            }
            updater::start(app.handle());
            watchdog::watch(app.state::<StriderApp>().core.clone());
            warn_about_conflicts(app.handle().clone());
            pause::watch(app.handle().clone());
            workspaces::bind(app.handle().clone());
            refresh_layout_menu(app.handle())?;
            // One-time tip: where to find every shortcut.
            {
                let st = app.state::<StriderApp>();
                let mut s = lock(&st.settings);
                if !s.hint_shown && only_from_args().is_empty() {
                    let key = if s.caps_layer { "CapsLock" } else { "Ctrl+Alt" };
                    st.core.send(Command::Notify(format!(
                        "Tip: hold {key} for a second to see every Strider shortcut"
                    )));
                    s.hint_shown = true;
                    let _ = s.save();
                }
            }
            if first_run {
                open_settings_at(app.handle(), Some("general"));
            }
            let args: Vec<String> = std::env::args().collect();
            if args.iter().any(|a| a == "--settings") {
                open_settings_at(app.handle(), page_from_args(&args).as_deref());
            }
            if args.iter().any(|s|s=="--updated") {
                strider_core::package::signal_ready(&app.config().identifier);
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
    fn tray_text_says_where_you_are() {
        let mut s = strider_core::StripView {
            history: vec![],
            focusing: false,
            display: "A".into(),
            primary: true,
            mode: "strip",
            focused: None,
            columns: vec![],
            workspace: 1,
            workspaces: vec![],
        };
        assert_eq!(tray_text(&[]), "Strider");
        assert_eq!(tray_text(std::slice::from_ref(&s)), "Strider · No windows");
        s.workspace = 2;
        s.workspaces = vec![(1, 3)];
        assert_eq!(tray_text(&[s]), "Strider · No windows · Workspace 2");
    }

    #[test]
    fn reject_unknown_windows_links() {
        for page in ["", "https://example.org", "updates?x", "file:example", "privacy\0"] {
            assert!(open_release_help(page.into()).is_err());
        }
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
            "strider://start-workspace",
            "strider://action/start-workspace",
            "strider://command-bar",
            "strider://rm -rf",
            "strider://../../etc",
            "--cmd",
            "strider://FOCUS-LEFT%00",
        ] {
            assert!(actions_from_args(&args(&["app", bad])).is_empty(), "{bad}");
        }
    }
}
