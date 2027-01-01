//! Strider's window manager core.
//!
//! Two ways to run it (DESIGN.md 3.1):
//! - [`run`]: on the calling thread until quit (the terminal `strider.exe`).
//! - [`spawn`]: on its own thread (T2), controlled through a [`CoreHandle`]
//!   by the settings app (T1).

mod anim;
pub mod layouts;
pub mod updates;
mod rescue;
mod session;
mod settings;
mod wm;

use std::cell::{Cell, RefCell};
use std::collections::VecDeque;
use std::sync::mpsc::{self, Receiver, Sender, SyncSender};
use std::time::Duration;

use strider_platform::host::{Host, QuitHandle};
use strider_platform::{console, dpi, events};

pub use anim::AnimMode;
pub fn unix_now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64
}
pub use strider_platform::package::{Destination, SUPPORT_EMAIL};
pub use rescue::rescue_offscreen;
pub use settings::{Combo, Rule, Settings, key_names};
pub use strider_layout::layout::Align;
pub use wm::{
    Action, AppIcon, AppWindow, BINDINGS, CAPS_LAYER, ColumnView, Command, DisplayInfo,
    HotkeyStatus, Options, Report, StripView, WinOp, WinView, combo_name,
};
use wm::{Input, Wm};

thread_local! {
    static WM: RefCell<Option<Wm>> = const { RefCell::new(None) };
    static QUEUE: RefCell<VecDeque<Input>> = const { RefCell::new(VecDeque::new()) };
    static BUSY: Cell<bool> = const { Cell::new(false) };
}

/// Every hook event and hidden-window message comes through here.
///
/// Handling one input can cause Windows to deliver another before we're
/// done (re-entrancy). Instead of touching the WM twice at once, nested
/// inputs are queued and handled right after, in order.
fn feed(input: Input) {
    QUEUE.with(|q| q.borrow_mut().push_back(input));
    drain_pending();
}

/// Process queued callbacks only when the window manager is not already
/// borrowed. Windows can synchronously dispatch hooks during startup.
fn drain_pending() {
    if BUSY.with(|b| b.replace(true)) {
        return;
    }
    struct ResetBusy;
    impl Drop for ResetBusy {
        fn drop(&mut self) {
            BUSY.with(|b| b.set(false));
        }
    }
    let _reset = ResetBusy;
    loop {
        let next = QUEUE.with(|q| q.borrow_mut().pop_front());
        let Some(input) = next else { break };
        WM.with(|w| {
            if let Some(wm) = w.borrow_mut().as_mut() {
                wm.handle(input);
            }
        });
    }
}

/// On a panic, put windows back before the process dies, and record what
/// happened in `crash.log` next to the settings (release builds have no
/// console, so without it the message would be lost).
fn install_panic_hook() {
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let n = rescue::restore_all();
        eprintln!("Strider crashed; restored {n} windows.");
        write_crash_log(info);
        previous(info);
    }));
}

/// Appends one entry to `crash.log`. Best effort: a failure here must not
/// stop the windows being restored or the process ending.
fn write_crash_log(info: &std::panic::PanicHookInfo<'_>) {
    use std::io::Write;
    let path = settings::Settings::path().with_file_name("crash.log");
    let when = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    let thread = std::thread::current();
    let entry = format!(
        "unix time {when}, Strider {}, thread {}: {info}\n{}\n\n",
        env!("CARGO_PKG_VERSION"),
        thread.name().unwrap_or("unnamed"),
        std::backtrace::Backtrace::force_capture(),
    );
    if let Ok(mut f) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
    {
        let _ = f.write_all(entry.as_bytes());
    }
}

/// The shared loop behind [`run`] and [`spawn`].
fn run_inner(
    opts: Options,
    commands: Option<Receiver<Command>>,
    ready: Option<SyncSender<Result<QuitHandle, String>>>,
) -> Result<(), String> {
    install_panic_hook();
    dpi::set_per_monitor_v2();
    // COM for the virtual-desktop manager, on this (the core) thread.
    strider_platform::vdesk::init_com();

    let n = if opts.start_paused { 0 } else { rescue_offscreen(true) };
    if n > 0 {
        println!("Brought back {n} window(s) left off-screen by an earlier run.");
    }

    let host = Host::create(|m| feed(Input::Host(m))).map_err(|e| format!("hidden window: {e}"))?;
    let quit = host.quit_handle();
    strider_platform::input::set_scroll_enabled(opts.scroll_pan);
    strider_platform::input::start_scroll_hook(host.frame_target());
    console::install_ctrl_handler(quit);

    let paused = opts.start_paused;
    let mut wm = Wm::new(opts, host)?;
    if !paused { wm.register_hotkeys(); }
    println!("Hotkeys:");
    for h in wm.hotkey_statuses() {
        let combo = if h.combo.is_empty() {
            &h.requested
        } else {
            &h.combo
        };
        let note = match (&h.note, h.ok) {
            (Some(n), true) => format!("  ({n})"),
            (Some(n), false) => format!("  <- {n}"),
            (None, _) => String::new(),
        };
        println!("  {combo:<24} {}{note}", h.label);
    }
    println!("Ctrl+C also quits and puts windows back.\n");
    if let Some(rx) = commands {
        wm.set_commands(rx);
    }

    WM.with(|w| *w.borrow_mut() = Some(wm));
    let hooks = events::install_hooks(true, |ev| feed(Input::Win(ev)));
    // Startup can synchronously invoke the WinEvent hook while WM is borrowed.
    // Queue those events until begin() releases the mutable borrow.
    BUSY.with(|b| b.set(true));
    WM.with(|w| {
        if let Some(wm) = w.borrow_mut().as_mut() {
            wm.set_hooks(hooks);
            wm.begin();
        }
    });
    BUSY.with(|b| b.set(false));
    drain_pending();
    if let Some(ready) = ready {
        let _ = ready.send(Ok(quit));
    }

    events::run_message_loop();
    WM.with(|w| w.borrow_mut().take());
    Ok(())
}

/// Is a precision touchpad connected (for 3/4-finger swipes)?
pub fn touchpad_present() -> bool {
    strider_platform::touchpad::present()
}

/// MSIX (Store) build: start with Windows through the package's startup
/// task instead of the registry Run key. See `strider_platform::package`.
pub mod package {
    pub use strider_platform::package::{fixed_drive, open_workspace_site, packaged, signal_ready, set_startup, startup_enabled, watch_removal};
}

/// The Windows accent colour as "#RRGGBB", if set.
pub fn system_accent() -> Option<String> {
    strider_platform::registry::accent_color().map(|c| format!("#{c:06X}"))
}

/// Windows is set to light apps.
pub fn apps_use_light_theme() -> bool {
    strider_platform::registry::apps_use_light_theme()
}

/// Run the window manager on this thread until the user quits.
pub fn run(opts: Options) -> Result<(), String> {
    run_inner(opts, None, None)
}

/// A handle to a core running on its own thread (from [`spawn`]).
/// Cheap to clone and safe to use from any thread.
#[derive(Clone)]
pub struct CoreHandle {
    tx: Sender<Command>,
    wake: QuitHandle,
}

impl CoreHandle {
    /// Send a command; the core handles it on its own thread.
    pub fn send(&self, cmd: Command) {
        if self.tx.send(cmd).is_ok() {
            self.wake.wake();
        }
    }

    /// Send a command that replies, and wait (up to 3 s) for the answer.
    pub fn ask<T>(&self, make: impl FnOnce(Sender<T>) -> Command) -> Option<T> {
        let (tx, rx) = mpsc::channel();
        self.send(make(tx));
        rx.recv_timeout(Duration::from_secs(3)).ok()
    }
}

/// Start the window manager on its own thread (DESIGN.md 3.1, T2).
///
/// Returns once it's up. `on_exit` runs on the core thread when it stops
/// (for example after the quit hotkey), so the app can exit too.
pub fn spawn(opts: Options, on_exit: impl FnOnce() + Send + 'static) -> Result<CoreHandle, String> {
    let (tx, rx) = mpsc::channel();
    let (ready_tx, ready_rx) = mpsc::sync_channel(1);
    std::thread::Builder::new()
        .name("strider-core".into())
        .spawn(move || {
            let err_tx = ready_tx.clone();
            if let Err(e) = run_inner(opts, Some(rx), Some(ready_tx)) {
                let _ = err_tx.send(Err(e));
            }
            on_exit();
        })
        .map_err(|e| format!("core thread: {e}"))?;
    match ready_rx.recv_timeout(Duration::from_secs(10)) {
        Ok(Ok(wake)) => Ok(CoreHandle { tx, wake }),
        Ok(Err(e)) => Err(e),
        Err(_) => Err("the window manager didn't start in time".into()),
    }
}


/// Programs that also move and resize windows, so they fight with Strider.
const OTHER_MANAGERS: [(&str, &str); 7] = [
    ("PowerToys.FancyZones.exe", "FancyZones"),
    ("glazewm.exe", "GlazeWM"),
    ("komorebi.exe", "komorebi"),
    ("workspacer.exe", "workspacer"),
    ("seelen-ui.exe", "Seelen UI"),
    ("AquaSnap.Daemon.exe", "AquaSnap"),
    ("FancyWM.exe", "FancyWM"),
];

/// Names of other window managers running now.
pub fn other_window_managers() -> Vec<String> {
    other_managers_in(&strider_platform::process::running())
}

fn other_managers_in(running: &[String]) -> Vec<String> {
    OTHER_MANAGERS
        .iter()
        .filter(|(exe, _)| running.iter().any(|r| r.eq_ignore_ascii_case(exe)))
        .map(|(_, name)| name.to_string())
        .collect()
}

#[test]
fn other_window_managers_are_recognised_by_process_name() {
    let running = ["explorer.exe", "GLAZEWM.EXE", "PowerToys.exe"].map(String::from);
    assert_eq!(other_managers_in(&running), ["GlazeWM"]);
}

/// Put every window back and end this process, without the core's help: for a
/// core that stopped answering, or a stalled tray during package removal.
pub fn finish_removal() -> ! {
    rescue::restore_all();
    std::process::exit(0)
}


/// Local, opt-in detection. Do not persist meeting names or inspect media.
pub fn meeting_active() -> bool {
    use strider_platform::window::{top_level_windows, WindowInfo};
    top_level_windows().into_iter().map(WindowInfo::read).any(|w|
        !w.own_process && w.visible && w.cloaked == 0 && meeting_title(w.exe_name(), &w.title))
}

fn meeting_title(exe: &str, title: &str) -> bool {
    let title = title.to_lowercase();
    match exe.to_ascii_lowercase().as_str() {
        "zoom.exe" => title == "zoom meeting" || title.starts_with("zoom meeting - ") || title == "zoom webinar",
        "ms-teams.exe" | "teams.exe" => title.starts_with("meeting with ")
            || title.starts_with("meeting in ") || title.contains(" | meeting | microsoft teams"),
        "chrome.exe" | "msedge.exe" | "firefox.exe" | "brave.exe" => title.starts_with("meet - ") && title.len() > 7,
        "powerpnt.exe" => title.starts_with("powerpoint slide show"),
        _ => false,
    }
}

#[test]
fn meeting_detection_does_not_match_idle_apps_or_unrelated_documents() {
    assert!(meeting_title("Zoom.exe", "Zoom Meeting"));
    assert!(meeting_title("MS-TEAMS.EXE", "Meeting with Finance"));
    assert!(meeting_title("chrome.exe", "Meet - abc-defg-hij - Google Chrome"));
    assert!(meeting_title("powerpnt.exe", "PowerPoint Slide Show - [Deck]"));
    assert!(!meeting_title("zoom.exe", "Zoom Workplace"));
    assert!(!meeting_title("ms-teams.exe", "Chat | Microsoft Teams"));
    assert!(!meeting_title("notepad.exe", "Zoom Meeting"));
}
