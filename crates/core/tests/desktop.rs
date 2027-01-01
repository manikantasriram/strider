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
