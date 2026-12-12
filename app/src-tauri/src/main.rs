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
use std::collections::BTreeMap;
use std::sync::Mutex;

use serde::Serialize;
use strider_core::{
    Action, Command, CoreHandle, License, LicenseState, Options, Report, SUPPORT_EMAIL, Settings,
    TRIAL_DAYS, key_names,
};
use tauri::menu::{MenuBuilder, MenuItem, MenuItemBuilder, Submenu, SubmenuBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder, Wry};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

struct StriderApp {
    core: CoreHandle,
    settings: Mutex<Settings>,
    paused: Mutex<bool>,
    pause_item: MenuItem<Wry>,
    license: Mutex<License>,
    /// Activation is required (or the licence needs a check): tiling stays
    /// paused until a key is entered.
    locked: Mutex<bool>,
    license_item: MenuItem<Wry>,
    layouts_menu: Submenu<Wry>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LicensePayload {
    status: LicenseState,
    allowed: bool,
    price: String,
    support_email: &'static str,
    trial_days: i64,
    /// "mock" until a real store is set up in config/license.json.
    provider: String,
}

fn settings_tour_done(state: &State<StriderApp>) -> bool {
    lock(&state.settings).tour_done
}

fn license_payload(l: &License) -> LicensePayload {
    let status = l.state();
    LicensePayload {
        allowed: status.allows_tiling(),
        status,
        price: l.config.price.clone(),
        support_email: SUPPORT_EMAIL,
        trial_days: TRIAL_DAYS,
        provider: if l.config.is_mock() {
            "mock".into()
        } else {
            l.config.provider.clone()
        },
    }
}

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// Tray text for the licence item and the tooltip.
fn license_labels(state: &LicenseState) -> (String, String) {
    let v = env!("CARGO_PKG_VERSION");
    match state {
        LicenseState::Trial { days_left } => (
            format!("Buy Strider ({days_left} day(s) of trial left)…"),
            format!("Strider {v} · trial, {days_left} day(s) left"),
        ),
        LicenseState::Expired => (
            "Buy Strider / enter licence key…".into(),
            format!("Strider {v} · activation required"),
        ),
        LicenseState::CheckOverdue { .. } => (
            "Licence needs a check…".into(),
            format!("Strider {v} · licence needs a check"),
        ),
        LicenseState::Licensed { .. } => ("Licence…".into(), format!("Strider {v}")),
    }
}

/// Apply the licence state: when it no longer allows tiling, put every
/// window back (pause), keep the tray icon, and show the licence page. When
/// it allows tiling again (a key was entered), resume.
fn enforce(app: &AppHandle) {
    let st = app.state::<StriderApp>();
    let payload = license_payload(&lock(&st.license));
    let (item, tip) = license_labels(&payload.status);
    let _ = st.license_item.set_text(item);
    if let Some(tray) = app.tray_by_id("strider") {
        let _ = tray.set_tooltip(Some(tip));
    }
    let allowed = payload.allowed;
    let was_locked = std::mem::replace(&mut *lock(&st.locked), !allowed);
    if !allowed && !was_locked {
        set_pause_state(app, true);
        open_settings_at(app, Some("license"));
    } else if allowed && was_locked {
        set_pause_state(app, false);
    }
    let _ = app.emit("license-changed", payload);
}

/// Check for expiry each second. Persist time once per minute and refresh
/// active licences when a daily online check is due.
fn start_license_watch(app: AppHandle) {
    std::thread::Builder::new()
        .name("strider-licence".into())
        .spawn(move || {
            let tick = std::time::Duration::from_millis(license_tick_ms());
            let mut last_save = std::time::Instant::now();
            let mut last_attempt = None::<std::time::Instant>;
            let mut previous = None;
            loop {
                let st = app.state::<StriderApp>();
                let state = lock(&st.license).state();
                if previous.as_ref() != Some(&state) {
                    enforce(&app);
                    previous = Some(state);
                }
                if last_attempt.is_none_or(|then| then.elapsed().as_secs() >= 60) {
                    let changed = lock(&st.license).revalidate();
                    if changed {
                        enforce(&app);
                    }
                    last_attempt = Some(std::time::Instant::now());
                }
                if last_save.elapsed().as_secs() >= 60 {
                    lock(&st.license).touch(strider_core::license_now());
                    last_save = std::time::Instant::now();
                }
                std::thread::sleep(tick);
            }
        })
        .ok();
}

/// How often the licence watch runs. Debug builds let tests speed it up.
fn license_tick_ms() -> u64 {
    #[cfg(debug_assertions)]
    if let Some(ms) = std::env::var("STRIDER_LICENSE_TICK_MS")
        .ok()
        .and_then(|v| v.parse().ok())
    {
        return ms;
    }
    1_000
}

#[tauri::command]
fn license_status(state: State<StriderApp>) -> LicensePayload {
    license_payload(&lock(&state.license))
}

/// Activate a key. The network call runs without holding the lock.
#[tauri::command]
async fn license_activate(app: AppHandle, key: String) -> Result<LicensePayload, String> {
    let worker = app.clone();
    let payload = tauri::async_runtime::spawn_blocking(move || {
        let st = worker.state::<StriderApp>();
        let mut licence = lock(&st.license);
        licence.activate(&key)?;
        Ok::<_, String>(license_payload(&licence))
    })
    .await
    .map_err(|e| e.to_string())??;
    enforce(&app);
    Ok(payload)
}

/// Check the licence online now (the "Check now" button).
#[tauri::command]
async fn license_refresh(app: AppHandle) -> Result<LicensePayload, String> {
    let worker = app.clone();
    let payload = tauri::async_runtime::spawn_blocking(move || {
        let st = worker.state::<StriderApp>();
        let mut licence = lock(&st.license);
        licence.revalidate_now();
        Ok::<_, String>(license_payload(&licence))
    })
    .await
    .map_err(|e| e.to_string())??;
    enforce(&app);
    Ok(payload)
}

/// Release this PC's activation so the key can be used on another PC.
#[tauri::command]
async fn license_deactivate(app: AppHandle) -> Result<LicensePayload, String> {
    let worker = app.clone();
    let payload = tauri::async_runtime::spawn_blocking(move || {
        let st = worker.state::<StriderApp>();
        let mut licence = lock(&st.license);
        licence.deactivate()?;
        Ok::<_, String>(license_payload(&licence))
    })
    .await
    .map_err(|e| e.to_string())??;
    enforce(&app);
    Ok(payload)
}

/// Open a fixed address in the default browser (or mail app).
fn open_external(url: &str) -> Result<(), String> {
    std::process::Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", url])
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("couldn't open the browser: {e}"))
}

/// Open the store's checkout page (from config/license.json, compiled in).
#[tauri::command]
fn open_checkout(state: State<StriderApp>) -> Result<(), String> {
    let url = lock(&state.license).config.checkout_url.clone();
    if !url.starts_with("https://") {
        return Err("no checkout page is set up yet".into());
    }
    open_external(&url)
}

/// Write to support. `topic` picks the subject line; nothing else from the
/// page goes into the link.
#[tauri::command]
fn open_support(topic: String) -> Result<(), String> {
    let subject = match topic.as_str() {
        "licence" => "Strider%20licence",
        "bug" => "Strider%20bug%20report",
        _ => "Strider%20feedback",
    };
    open_external(&format!(
        "mailto:{SUPPORT_EMAIL}?subject={subject}%20({})",
        env!("CARGO_PKG_VERSION")
    ))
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
    /// CapsLock + key shortcuts: (key, what it does).
    caps_keys: Vec<(String, String)>,
    /// Show the first-run tour (never in test runs limited with --only).
    show_tour: bool,
    /// The Windows accent colour, "#RRGGBB".
    system_accent: Option<String>,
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
        show_tour: !settings_tour_done(&state) && only_from_args().is_empty(),
        system_accent: strider_core::system_accent(),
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

/// Pause or resume; returns whether Strider is paused afterwards. Resuming
/// is refused while activation is required: the licence page opens instead.
fn set_pause_state(app: &AppHandle, paused: bool) -> bool {
    let state = app.state::<StriderApp>();
    if !paused && *lock(&state.locked) {
        open_settings_at(app, Some("license"));
        return true;
    }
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
    paused
}

/// Show the settings window, creating it if it was closed.
fn open_settings(app: &AppHandle) {
    open_settings_at(app, None)
}

/// Show the settings window on `page` (e.g. "license").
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
        .title("Strider settings")
        .inner_size(960.0, 700.0)
        .min_inner_size(420.0, 400.0)
        .center()
        // Keep the first-run tour compact so other windows are visible behind it.
        .maximized(maximized)
        // Windows 11 Mica behind the page: the sidebar shows it through,
        // like macOS vibrancy. Older Windows just gets the solid colour.
        .transparent(true)
        .effects(
            tauri::window::EffectsBuilder::new()
                .effect(tauri::window::Effect::Mica)
                .build(),
        )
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
    open_external("ms-settings:devices-touchpad")
}

/// Actions the Windows page may run on one window.
const WINDOW_ACTIONS: &[&str] = &[
    "focus-mode",
    "pin-left",
    "pin-right",
    "toggle-full",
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
        "width" => strider_core::WinOp::Width(value.unwrap_or(50.0).clamp(10.0, 200.0) / 100.0),
        a if WINDOW_ACTIONS.contains(&a) => {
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
fn list_windows(state: State<StriderApp>) -> Result<Vec<strider_core::AppWindow>, String> {
    state.core.ask(Command::Windows).ok_or_else(no_answer)
}

/// Debug builds only, for the licensing tests: `--license status`,
/// `--license activate <key>`, `--license check`, `--license deactivate`.
/// Prints `<state json>` or `error: <message>` and exits. Never in release.
#[cfg(debug_assertions)]
fn license_cli(args: &[String]) -> bool {
    let Some(i) = args.iter().position(|a| a == "--license") else {
        return false;
    };
    let mut l = License::load();
    let cmd = args.get(i + 1).map(String::as_str).unwrap_or("status");
    let result = match cmd {
        "activate" => l
            .activate(args.get(i + 2).map(String::as_str).unwrap_or(""))
            .map(|_| ()),
        "check" => {
            l.revalidate_now();
            Ok(())
        }
        "deactivate" => l.deactivate().map(|_| ()),
        _ => Ok(()),
    };
    match result {
        Ok(()) => println!("{}", serde_json::to_string(&l.state()).unwrap_or_default()),
        Err(e) => println!("error: {e}"),
    }
    true
}

fn main() {
    #[cfg(debug_assertions)]
    if license_cli(&std::env::args().collect::<Vec<_>>()) {
        return;
    }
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
            get_state,
            apply_settings,
            set_paused,
            rescue,
            set_autostart,
            list_windows,
            get_strips,
            layouts_list,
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
            license_status,
            license_activate,
            license_refresh,
            license_deactivate,
            open_checkout,
            open_support
        ])
        .setup(|app| {
            let mut settings = Settings::load();
            // First run: start with Windows by default, so Strider is just
            // there after sign-in. Once set, it is the user's switch alone.
            // (Test runs limited with --only never touch it.)
            // (The Store build's startup task is on by default from its manifest.)
            if !settings.autostart_initialized
                && only_from_args().is_empty()
                && !strider_core::package::packaged()
            {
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
            // First run: open settings so the tour shows (not in test runs).
            let first_run = !settings.tour_done && only_from_args().is_empty();
            let mut opts = Options::default();
            settings.apply_to(&mut opts);
            opts.only_exe = only_from_args();
            // Activation required: start without touching any window.
            let license = License::load();
            let allowed = license.state().allows_tiling();
            opts.start_paused = !allowed;

            // When the core stops (quit hotkey or tray "Quit"), exit the app too.
            let handle = app.handle().clone();
            let core = strider_core::spawn(opts, move || handle.exit(0))
                .map_err(|e| -> Box<dyn std::error::Error> { e.into() })?;

            let settings_item = MenuItemBuilder::with_id("settings", "Settings…").build(app)?;
            let commands = MenuItemBuilder::with_id("commands", "Command bar…").build(app)?;
            let pause_item = MenuItemBuilder::with_id("pause", "Pause tiling").build(app)?;
            let rescue_item =
                MenuItemBuilder::with_id("rescue", "Bring back off-screen windows").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Quit Strider").build(app)?;
            let license_item = MenuItemBuilder::with_id("license", "Licence…").build(app)?;
            let layouts_menu = SubmenuBuilder::new(app, "Saved layouts").build()?;
            let menu = MenuBuilder::new(app)
                .items(&[&settings_item, &commands, &pause_item, &rescue_item, &layouts_menu])
                .separator()
                .items(&[&license_item])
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
                    "commands" => workspaces::command_bar(app),
                    "settings" => open_settings(app),
                    "license" => open_settings_at(app, Some("license")),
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
                paused: Mutex::new(!allowed),
                pause_item,
                license: Mutex::new(license),
                // Not locked yet: the first watch tick locks it (and opens
                // the licence page) if activation is required.
                locked: Mutex::new(false),
                license_item,
                layouts_menu,
            });
            workspaces::bind(app.handle().clone());
            refresh_layout_menu(app.handle())?;
            start_license_watch(app.handle().clone());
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
            if first_run && allowed {
                open_settings_at(app.handle(), Some("general"));
            }
            let args: Vec<String> = std::env::args().collect();
            if args.iter().any(|a| a == "--settings") {
                open_settings_at(app.handle(), page_from_args(&args).as_deref());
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
