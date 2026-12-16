//! "Never lose a window" (DESIGN.md 4.3).
//!
//! - Every window Strider adopts is remembered with its original position.
//! - On quit, Ctrl+C, console close or panic: [`restore_all`] puts them back.
//! - On startup and with `--rescue`: [`rescue_offscreen`] finds windows left
//!   off every monitor (e.g. after Strider was force-killed) and brings them back.
//!
//! The list lives in a global `Mutex` (not inside the WM) so the panic hook
//! can reach it even if the WM itself is what panicked.

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, MutexGuard};

use strider_layout::classify::Verdict;
use strider_layout::geom::Rect;
use strider_layout::model::WinId;
use strider_layout::parking::is_off_all_monitors;
use strider_platform::monitor;
use strider_platform::position::{self, Placed};
use strider_platform::window::{self, WindowInfo};

#[derive(Clone, Copy, Debug)]
struct Original {
    /// Raw window rect (with invisible borders) when we adopted it.
    rect: Rect,
    maximized: bool,
    pid: u32,
    mini: bool,
}

static ORIGINALS: LazyLock<Mutex<HashMap<WinId, Original>>> = LazyLock::new(Default::default);

fn originals() -> MutexGuard<'static, HashMap<WinId, Original>> {
    // A panic elsewhere can "poison" the lock; the data is still fine.
    ORIGINALS.lock().unwrap_or_else(|e| e.into_inner())
}

/// Remember where a window was before Strider first touched it.
pub(crate) fn remember(win: WinId, rect: Rect, maximized: bool) {
    let pid = window::process_id(win);
    let mut all = originals();
    if !all.get(&win).is_some_and(|saved| saved.pid == pid) {
        all.insert(win, Original { rect, maximized, pid, mini:false });
    }
}

pub(crate) fn mark_mini(win: WinId, mini: bool) {
    if let Some(saved) = originals().get_mut(&win) { saved.mini = mini; }
}

pub(crate) fn is_known(win: WinId) -> bool {
    originals().contains_key(&win)
}

pub(crate) fn forget(win: WinId) {
    originals().remove(&win);
}

fn monitor_rects() -> (Vec<Rect>, Rect) {
    let ms = monitor::monitors();
    let primary = ms
        .iter()
        .find(|m| m.primary)
        .or(ms.first())
        .map(|m| m.work_area)
        .unwrap_or(Rect::new(0, 0, 1280, 720));
    (ms.iter().map(|m| m.rect).collect(), primary)
}

/// `r` if it's on some monitor; otherwise the same size centered on `work`.
fn safe_spot(r: Rect, monitors: &[Rect], work: Rect) -> Rect {
    if !is_off_all_monitors(&r, monitors) {
        return r;
    }
    let w = r.w.min(work.w);
    let h = r.h.min(work.h);
    Rect::new(work.x + (work.w - w) / 2, work.y + (work.h - h) / 2, w, h)
}

/// Put one window back where it was before Strider and stop tracking it
/// (used when Strider is turned off for that window's display).
pub(crate) fn restore_one(win: WinId) -> bool {
    let Some(orig) = originals().remove(&win) else {
        return false;
    };
    if window::process_id(win) != orig.pid { return false; }
    if orig.mini { position::set_mini(win, None); }
    let (monitors, work) = monitor_rects();
    let target = safe_spot(orig.rect, &monitors, work);
    let ok = position::request_window_rect(win, target) == Placed::Requested;
    if ok && orig.maximized {
        position::maximize(win);
    }
    ok
}

/// Put every adopted window back where it was. Returns how many.
pub(crate) fn restore_all() -> usize {
    let (monitors, work) = monitor_rects();
    let list: Vec<(WinId, Original)> = originals().iter().map(|(k, v)| (*k, *v)).collect();
    let mut restored = 0;
    for (win, orig) in list {
        if !position::is_window(win) || window::process_id(win) != orig.pid {
            continue;
        }
        if orig.mini { position::set_mini(win, None); }
        let target = safe_spot(orig.rect, &monitors, work);
        if position::is_minimized(win) {
            // Don't pop it open; just fix where it will appear when restored.
            if position::set_restore_rect(win, target) {
                restored += 1;
            }
        } else if position::request_window_rect(win, target) == Placed::Requested {
            // (Also queued for frozen apps: they move home once they recover.)
            if orig.maximized {
                position::maximize(win);
            }
            restored += 1;
        }
    }
    restored
}

/// Bring back app windows stranded off every monitor. Returns how many.
pub fn rescue_offscreen(verbose: bool) -> usize {
    let (monitors, work) = monitor_rects();
    let mut rescued = 0;
    for id in window::top_level_windows() {
        let info = WindowInfo::read(id);
        let v = info.verdict();
        let minimized_app = matches!(v, Verdict::Ignore(r) if r.starts_with("minimized"));
        if !(matches!(v, Verdict::Tile | Verdict::Float(_)) || minimized_app) {
            continue;
        }
        let fixed = if info.minimized {
            // Minimized windows live at (-32000, -32000); check where they
            // will *restore* to instead.
            match position::restore_rect(id) {
                Some(r) if is_off_all_monitors(&r, &monitors) => {
                    position::set_restore_rect(id, safe_spot(r, &monitors, work))
                }
                _ => false,
            }
        } else {
            match info.window_rect {
                Some(r) if is_off_all_monitors(&r, &monitors) => {
                    position::set_window_rect(id, safe_spot(r, &monitors, work))
                        == Placed::Requested
                }
                _ => false,
            }
        };
        if fixed {
            rescued += 1;
            if verbose {
                println!("  rescued {} \"{}\"", info.exe_name(), info.title);
            }
        }
    }
    rescued
}
