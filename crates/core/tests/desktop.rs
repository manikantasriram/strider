//! The window manager moving real windows.
//!
//! Every test here is ignored by `cargo test`, because it opens windows. Run
//! them with `node scripts/test-desktop.mjs`, which gives each one its own
//! process on its own invisible Windows desktop and its own settings folder.

use std::process::{Child, Command as Process};
use std::time::{Duration, Instant};

use strider_core::{Action, Command, CoreHandle, Options, Settings, StripView, WinOp};
use strider_platform::window::{self, WindowInfo};
use strider_platform::{Rect, WinId, monitor};

const APP: &str = "strider-testwin.exe";

struct Rig {
    core: CoreHandle,
    app: Child,
    wins: Vec<WinId>,
}

fn test_windows() -> Vec<WinId> {
    let mut wins: Vec<WinId> = window::top_level_windows()
        .into_iter()
        .filter(|w| {
            let i = WindowInfo::read(*w);
            i.exe_name().eq_ignore_ascii_case(APP) && i.visible && !i.title.is_empty()
        })
        .collect();
    wins.sort_by_key(|w| window::title(*w));
    wins
}

fn wait(what: &str, mut ok: impl FnMut() -> bool) {
    let t = Instant::now();
    while !ok() {
        assert!(t.elapsed() < Duration::from_secs(8), "timed out: {what}");
        std::thread::sleep(Duration::from_millis(40));
    }
}

fn frame(w: WinId) -> Rect {
    window::frame_bounds(w).expect("window has a frame")
}

/// How much of the window is on a monitor, in pixels.
fn on_screen(w: WinId) -> i32 {
    let f = frame(w);
    monitor::monitors()
        .iter()
        .map(|m| {
            let x = f.right().min(m.rect.right()) - f.x.max(m.rect.x);
            let y = f.bottom().min(m.rect.bottom()) - f.y.max(m.rect.y);
            x.max(0) * y.max(0)
        })
        .sum()
}

fn hidden(w: WinId) -> bool {
    let f = frame(w);
    on_screen(w) * 20 < f.w * f.h
}

impl Rig {
    fn new(n: usize, settings: Settings) -> Rig {
        assert!(
            std::env::var_os("STRIDER_HOME").is_some(),
            "run this through scripts/test-desktop.mjs"
        );
        strider_platform::dpi::set_per_monitor_v2();
        let exe = std::env::var("STRIDER_TESTWIN").expect("STRIDER_TESTWIN");
        let app = Process::new(exe).arg(n.to_string()).spawn().unwrap();
        wait("test windows open", || test_windows().len() == n);
        let wins = test_windows();
        let core = start(&settings);
        let rig = Rig { core, app, wins };
        rig.until("windows are tiled", |v| tiled(v) == n);
        rig
    }

    fn views(&self) -> Vec<StripView> {
        self.core.ask(Command::Strips).expect("the core answers")
    }

    fn until(&self, what: &str, ok: impl Fn(&[StripView]) -> bool) {
        wait(what, || ok(&self.views()));
    }

    fn run(&self, a: Action) {
        self.core.send(Command::Run(a));
    }

    fn focus(&self, w: WinId) {
        let ok = self.core.ask(|tx| Command::WindowOp(w.0, WinOp::Focus, tx));
        assert_eq!(ok, Some(true), "focus a tiled window");
    }

    fn quit(mut self) {
        self.core.send(Command::Quit);
        let wins = self.wins.clone();
        wait("every window is back on screen", || {
            wins.iter().all(|w| !hidden(*w))
        });
        let _ = self.app.kill();
        let _ = self.app.wait();
    }
}

fn start(settings: &Settings) -> CoreHandle {
    let mut opts = Options::default();
    settings.apply_to(&mut opts);
    opts.only_exe = vec![APP.into()];
    strider_core::spawn(opts, || {}).expect("the window manager starts")
}

/// Windows in every workspace.
fn tiled(views: &[StripView]) -> usize {
    spaces(views).iter().map(|w| w.1).sum()
}

/// Workspaces that hold windows, and how many each has.
fn spaces(views: &[StripView]) -> Vec<(u8, usize)> {
    views.iter().flat_map(|v| v.workspaces.clone()).collect()
}

fn quick() -> Settings {
    Settings {
        anim_ms: 0,
        hint_shown: true,
        ..Settings::default()
    }
}

#[test]
#[ignore = "opens windows"]
fn workspaces_hide_show_and_give_every_window_back() {
    let rig = Rig::new(3, quick());
    let moved = rig.wins[2];
    rig.focus(moved);
    rig.run(Action::SendToWorkspace(4));
    rig.until("one window is on workspace 4", |v| spaces(v) == [(1, 2), (4, 1)]);
    wait("it left the screen", || hidden(moved));
    assert!(!hidden(rig.wins[0]) || !hidden(rig.wins[1]));

    rig.run(Action::Workspace(4));
    rig.until("workspace 4 is showing", |v| v.iter().any(|v| v.workspace == 4));
    wait("its window is back", || !hidden(moved));
    wait("the others left", || hidden(rig.wins[0]) && hidden(rig.wins[1]));

    // An empty workspace is fine, and so is coming back from it.
    rig.run(Action::Workspace(9));
    wait("nothing is showing", || rig.wins.iter().all(|w| hidden(*w)));
    rig.run(Action::Workspace(1));
    wait("workspace 1 is back", || {
        hidden(moved) && (!hidden(rig.wins[0]) || !hidden(rig.wins[1]))
    });

    // Going to a window goes to its workspace.
    rig.focus(moved);
    wait("its workspace is showing", || !hidden(moved) && hidden(rig.wins[0]));
    assert_eq!(rig.core.ask(|tx| Command::FocusApp("strider-testwin".into(), tx)), Some(true));
    assert_eq!(rig.core.ask(|tx| Command::FocusApp("not-open".into(), tx)), Some(false));

    // The settings page switches by display, also to an empty workspace.
    let display = rig.core.ask(Command::Strips).unwrap()[0].display.clone();
    let show = |d: String, ws| rig.core.ask(move |tx| Command::ShowWorkspace(d, ws, tx));
    assert_eq!(show(display.clone(), 7), Some(true));
    wait("the empty workspace is showing", || rig.wins.iter().all(|w| hidden(*w)));
    assert_eq!((show(display.clone(), 10), show("no such display".into(), 1)), (Some(false), Some(false)));
    assert_eq!(show(display, 1), Some(true));
    wait("workspace 1 is back again", || !hidden(rig.wins[0]) || !hidden(rig.wins[1]));
    rig.quit();
}

#[test]
#[ignore = "opens windows"]
fn pausing_brings_hidden_workspaces_back() {
    let rig = Rig::new(2, quick());
    rig.focus(rig.wins[1]);
    rig.run(Action::SendToWorkspace(2));
    wait("it left the screen", || hidden(rig.wins[1]));
    rig.core.send(Command::Pause);
    wait("both are on screen", || rig.wins.iter().all(|w| !hidden(*w)));
    rig.core.send(Command::Resume);
    rig.until("both are tiled again", |v| tiled(v) == 2);
    rig.quit();
}

#[test]
#[ignore = "opens windows"]
fn a_restart_remembers_workspaces() {
    let mut rig = Rig::new(3, quick());
    rig.focus(rig.wins[0]);
    rig.run(Action::SendToWorkspace(3));
    rig.until("sent", |v| spaces(v) == [(1, 2), (3, 1)]);
    rig.core.send(Command::Quit);
    let wins = rig.wins.clone();
    wait("windows are back", || wins.iter().all(|w| !hidden(*w)));
    std::thread::sleep(Duration::from_millis(500));
    rig.core = start(&quick());
    rig.until("the same workspaces", |v| spaces(v) == [(1, 2), (3, 1)]);
    rig.quit();
}

#[test]
#[ignore = "opens windows"]
fn fill_wider_and_narrower_change_real_widths() {
    let rig = Rig::new(4, quick());
    let work = monitor::monitors()
        .iter()
        .find(|m| m.primary)
        .unwrap()
        .work_area;
    rig.focus(rig.wins[0]);
    rig.run(Action::Fill);
    wait("two windows share the screen", || {
        let shown: Vec<Rect> = rig
            .wins
            .iter()
            .filter(|w| !hidden(**w))
            .map(|w| frame(*w))
            .collect();
        shown.len() == 2 && shown.iter().all(|f| (f.w * 2 - work.w).abs() < 80)
    });
    let widths = || -> Vec<i32> { rig.wins.iter().map(|w| frame(*w).w).collect() };
    let before = widths();
    rig.run(Action::Narrower);
    wait("narrower", || {
        widths().iter().zip(&before).any(|(a, b)| *a < b - work.w / 40)
    });
    rig.run(Action::Wider);
    wait("wider", || {
        widths().iter().zip(&before).all(|(a, b)| (a - b).abs() <= 3)
    });
    rig.quit();
}

#[test]
#[ignore = "opens windows"]
fn reserved_edges_stay_free() {
    let mut s = quick();
    s.reserved_edges.top = 100;
    s.reserved_edges.left = 60;
    let rig = Rig::new(2, s);
    let m = monitor::monitors().into_iter().find(|m| m.primary).unwrap();
    let px = |dip: i32| dip * m.dpi as i32 / 96;
    wait("windows keep clear of the edges", || {
        rig.wins.iter().filter(|w| !hidden(**w)).all(|w| {
            let f = frame(*w);
            f.y >= m.work_area.y + px(100) - 1 && f.x >= m.work_area.x + px(60) - 1
        })
    });
    rig.quit();
}

#[test]
#[ignore = "opens windows"]
fn outlines_come_and_go() {
    let overlays = || {
        window::top_level_windows()
            .into_iter()
            .map(WindowInfo::read)
            .filter(|i| i.class == "StriderOverlay" && i.visible)
            .count()
    };
    let rig = Rig::new(3, quick());
    std::thread::sleep(Duration::from_millis(400));
    let plain = overlays();
    let mut s = quick();
    s.outline_others = true;
    rig.core.ask(|tx| Command::Apply(s, tx)).unwrap();
    wait("outlines appear", || overlays() > plain);
    rig.core.ask(|tx| Command::Apply(quick(), tx)).unwrap();
    wait("outlines are gone", || overlays() == plain);
    rig.quit();
}

#[test]
#[ignore = "opens windows"]
fn the_scratchpad_leaves_the_strip_and_comes_back() {
    let rig = Rig::new(3, quick());
    let pad = rig.wins[1];
    rig.focus(pad);
    rig.run(Action::SetScratchpad);
    rig.until("two windows stay tiled", |v| tiled(v) == 2);
    wait("it is out of sight", || hidden(pad));
    rig.run(Action::Scratchpad);
    wait("it is showing", || !hidden(pad));
    // From the app's window: hides even though another window has focus.
    rig.focus(rig.wins[0]);
    rig.core.send(Command::ShowScratchpad(false));
    wait("it is out of sight again", || hidden(pad));
    rig.core.send(Command::ShowScratchpad(true));
    wait("it is back", || !hidden(pad));
    // Choosing another window gives the first one back.
    rig.focus(rig.wins[0]);
    rig.run(Action::SetScratchpad);
    wait("the new one is out of sight", || hidden(rig.wins[0]));
    rig.until("the first is tiled again", |v| {
        v.iter().flat_map(|v| &v.columns).flat_map(|c| &c.windows).any(|w| w.id == pad.0.to_string())
    });
    // Quitting while it is hidden must bring it back (checked by `quit`).
    rig.quit();
}

#[test]
#[ignore = "opens windows"]
fn a_layout_can_minimize_everything_else() {
    let mut s = quick();
    s.layout_hides_others = true;
    let rig = Rig::new(3, s);
    rig.run(Action::Workspace(2));
    rig.run(Action::Workspace(1));
    rig.focus(rig.wins[0]);
    rig.run(Action::SendToWorkspace(2));
    rig.until("two windows here", |v| spaces(v) == [(1, 2), (2, 1)]);
    let saved = rig.core.ask(|tx| Command::SaveLayout("pair".into(), tx));
    assert_eq!(saved, Some(Ok(2)));
    // Bring the third window here, then ask for the pair.
    rig.run(Action::Workspace(2));
    rig.until("on workspace 2", |v| v.iter().any(|v| v.workspace == 2));
    rig.run(Action::SendToWorkspace(1));
    rig.until("all on workspace 1", |v| spaces(v) == [(1, 3)]);
    rig.run(Action::Workspace(1));
    let placed = rig.core.ask(|tx| Command::ApplyLayout("pair".into(), tx));
    assert_eq!(placed, Some(Ok(2)));
    wait("one window is minimized", || {
        rig.wins.iter().filter(|w| WindowInfo::read(**w).minimized).count() == 1
    });
    rig.core.send(Command::Quit);
    let mut app = rig.app;
    let _ = app.kill();
    let _ = app.wait();
}

#[link(name = "user32")]
unsafe extern "system" {
    fn PostMessageW(hwnd: isize, msg: u32, wp: usize, lp: isize) -> i32;
    fn SetWindowPos(hwnd: isize, after: isize, x: i32, y: i32, w: i32, h: i32, flags: u32) -> i32;
}

/// The messages Windows sends around sleep. Windows often shuffles windows
/// while it wakes up, so this does too.
#[test]
#[ignore = "opens windows"]
fn waking_up_puts_every_window_back() {
    const WM_POWERBROADCAST: u32 = 0x0218;
    let rig = Rig::new(4, quick());
    rig.focus(rig.wins[3]);
    rig.run(Action::SendToWorkspace(2));
    rig.until("two workspaces", |v| spaces(v) == [(1, 3), (2, 1)]);
    rig.focus(rig.wins[1]);
    std::thread::sleep(Duration::from_millis(500));
    let frames = || -> Vec<Rect> { rig.wins.iter().map(|w| frame(*w)).collect() };
    let before = frames();
    let host = window::top_level_windows()
        .into_iter()
        .find(|w| window::process_id(*w) == std::process::id() && window::title(*w) == "Strider")
        .expect("Strider's hidden window");
    for cycle in 0..3 {
        // SAFETY: plain calls with windows of this test.
        unsafe { PostMessageW(host.0, WM_POWERBROADCAST, 0x4, 0) };
        for (i, w) in rig.wins.iter().enumerate() {
            let at = 40 * (i as i32 + 1);
            // SAFETY: as above. It returns once the window has moved.
            assert_ne!(unsafe { SetWindowPos(w.0, 0, at, at, 500, 400, 0x0014) }, 0);
        }
        unsafe {
            PostMessageW(host.0, WM_POWERBROADCAST, 0x12, 0);
            PostMessageW(host.0, WM_POWERBROADCAST, 0x7, 0);
        }
        wait(&format!("every window is back after waking ({cycle})"), || frames() == before);
        assert_eq!(spaces(&rig.views()), [(1, 3), (2, 1)]);
    }
    rig.quit();
}

/// Needs a second display. With one display it says so and checks nothing.
#[test]
#[ignore = "opens windows"]
fn two_displays_keep_their_own_strips() {
    strider_platform::dpi::set_per_monitor_v2();
    let screens = monitor::monitors();
    if screens.len() < 2 {
        println!("SKIPPED: connect a second display to run this test");
        return;
    }
    let rig = Rig::new(4, quick());
    // The display a window is on, and whether it fits that display's height.
    let home = |w: WinId| {
        let f = frame(w);
        let (x, y) = (f.x + f.w / 2, f.y + f.h / 2);
        screens.iter().position(|m| {
            x >= m.rect.x && x < m.rect.right() && y >= m.rect.y && y < m.rect.bottom()
        })
    };
    let fits = |w: WinId| {
        home(w).is_some_and(|i| {
            let (f, area) = (frame(w), screens[i].work_area);
            f.y >= area.y && f.bottom() <= area.bottom() + 1 && f.h > area.h * 9 / 10
        })
    };
    let count = || -> Vec<usize> { rig.views().iter().map(tiled_on).collect() };
    let moved = rig.wins[0];
    rig.focus(moved);
    wait("it is on a display", || home(moved).is_some() && fits(moved));
    let first = home(moved).unwrap();

    // There: the window takes the other display's size and scaling.
    rig.run(Action::NextDisplay);
    wait("it moved to the other display and fits it", || {
        home(moved).is_some_and(|i| i != first) && fits(moved)
    });
    let mut split = count();
    split.sort();
    assert_eq!(split, [1, 3]);

    // Each display has its own workspaces, and commands go to the display in
    // use. Windows reports no foreground window on an invisible desktop, so
    // which display changes is what shows where the focus is.
    let other = home(moved).unwrap();
    let rest_shown = || rig.wins[1..].iter().any(|w| !hidden(*w) && home(*w) == Some(first));
    // Without a foreground window Strider can't tell late focus news from new,
    // so let it arrive before the next command.
    let focus_other = || {
        rig.run(Action::FocusDisplay);
        std::thread::sleep(Duration::from_millis(250));
    };
    rig.run(Action::Workspace(5));
    wait("focus followed the window: only its display changed", || hidden(moved) && rest_shown());
    rig.run(Action::Workspace(1));
    wait("its window is back", || !hidden(moved) && home(moved) == Some(other));
    focus_other();
    rig.run(Action::Workspace(6));
    wait("focus went to the first display", || !rest_shown() && !hidden(moved));
    rig.run(Action::Workspace(1));
    wait("the first display is back", rest_shown);
    focus_other();
    rig.run(Action::Workspace(5));
    wait("focus came back", || hidden(moved) && rest_shown());
    rig.run(Action::Workspace(1));
    wait("everything is showing again", || !hidden(moved) && rest_shown());

    // Nothing that is parked on one display shows up on the other.
    for w in &rig.wins[1..] {
        assert!(home(*w) != Some(other), "{} is on the wrong display", window::title(*w));
    }

    // And back.
    rig.focus(moved);
    rig.run(Action::NextDisplay);
    wait("it is back on the first display and fits it", || home(moved) == Some(first) && fits(moved));
    let mut all = count();
    all.sort();
    assert_eq!(all, [0, 4]);
    rig.quit();
}

fn tiled_on(v: &StripView) -> usize {
    v.workspaces.iter().map(|w| w.1).sum()
}

#[test]
#[ignore = "opens windows"]
fn random_actions_never_lose_a_window() {
    let rig = Rig::new(5, quick());
    let skip = [Action::Quit, Action::JumpSearch, Action::Overview];
    let mut seed: u32 = 20_270_101;
    for step in 0..300 {
        seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        let a = Action::ALL[(seed >> 8) as usize % Action::ALL.len()];
        if !skip.contains(&a) {
            rig.run(a);
        }
        if step % 25 == 24 {
            assert!(rig.core.ask(Command::Ping).is_some(), "alive after {a:?}");
        }
    }
    for w in &rig.wins {
        assert!(WindowInfo::read(*w).visible, "{} is gone", window::title(*w));
    }
    rig.quit();
}
