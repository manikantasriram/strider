//! Moving windows and giving them focus (DESIGN.md 5.1, 6.5).
//!
//! The only place Strider moves other apps' windows.

use windows::Win32::Foundation::{POINT, RECT};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromWindow,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    INPUT, INPUT_0, INPUT_KEYBOARD, KEYBD_EVENT_FLAGS, KEYBDINPUT, KEYEVENTF_KEYUP, SendInput,
    VK_MENU,
};
use windows::Win32::UI::WindowsAndMessaging::{
    BeginDeferWindowPos, DeferWindowPos, EndDeferWindowPos, GetWindowPlacement, IsHungAppWindow,
    IsIconic, IsWindow, IsZoomed, SET_WINDOW_POS_FLAGS, SW_MAXIMIZE, SW_SHOWNOACTIVATE,
    SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOOWNERZORDER, SWP_NOSIZE, SWP_NOZORDER,
    SetForegroundWindow, SetWindowPlacement, SetWindowPos, ShowWindowAsync, WINDOWPLACEMENT,
};

use crate::window::{frame_bounds, hwnd, window_rect};
use crate::{Insets, Rect, WinId};

pub fn is_window(id: WinId) -> bool {
    // SAFETY: read-only check of a handle.
    unsafe { IsWindow(Some(hwnd(id))) }.as_bool()
}

pub fn is_minimized(id: WinId) -> bool {
    // SAFETY: read-only.
    unsafe { IsIconic(hwnd(id)) }.as_bool()
}

pub fn is_maximized(id: WinId) -> bool {
    // SAFETY: read-only.
    unsafe { IsZoomed(hwnd(id)) }.as_bool()
}

/// Maximize without waiting on the app (used when restoring on quit).
pub fn maximize(id: WinId) {
    // SAFETY: async show; returns immediately.
    let _ = unsafe { ShowWindowAsync(hwnd(id), SW_MAXIMIZE) };
}

/// Minimize without waiting on the app.
pub fn minimize(id: WinId) {
    use windows::Win32::UI::WindowsAndMessaging::SW_MINIMIZE;
    // SAFETY: async show; returns immediately.
    let _ = unsafe { ShowWindowAsync(hwnd(id), SW_MINIMIZE) };
}

/// The app hasn't answered messages for about 5 s.
pub fn is_hung(id: WinId) -> bool {
    // SAFETY: read-only.
    unsafe { IsHungAppWindow(hwnd(id)) }.as_bool()
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Placed {
    /// The move was requested (it lands asynchronously).
    Requested,
    /// Skipped: the app is hung, and waiting on it would freeze us.
    Hung,
    /// Windows refused (e.g. an elevated window; DESIGN.md 8.2).
    Failed,
}

/// Move a window's raw window rect (including invisible borders).
///
/// `SWP_ASYNCWINDOWPOS` posts the request to the app's thread instead of
/// waiting for it, so a slow app can never block Strider (DESIGN.md 5.1).
pub fn set_window_rect(id: WinId, r: Rect) -> Placed {
    if is_hung(id) {
        return Placed::Hung;
    }
    let flags = SWP_ASYNCWINDOWPOS | SWP_NOACTIVATE | SWP_NOZORDER | SWP_NOOWNERZORDER;
    // SAFETY: plain call; async flag means no waiting on the target thread.
    match unsafe { SetWindowPos(hwnd(id), None, r.x, r.y, r.w, r.h, flags) } {
        Ok(()) => Placed::Requested,
        Err(_) => Placed::Failed,
    }
}

/// The window's invisible-border insets right now (DESIGN.md 4.2).
pub fn insets(id: WinId) -> Insets {
    match (window_rect(id), frame_bounds(id)) {
        (Some(w), Some(f)) => Insets::between(&w, &f),
        _ => Insets::default(),
    }
}

const ANIM_FLAGS: SET_WINDOW_POS_FLAGS =
    SET_WINDOW_POS_FLAGS(SWP_NOACTIVATE.0 | SWP_NOZORDER.0 | SWP_NOOWNERZORDER.0);

/// Animation frame, one window at a time: move only (`SWP_NOSIZE`), never
/// wait for the app (`SWP_ASYNCWINDOWPOS`). `x, y` are the raw window rect's
/// top-left (visible frame minus insets). DESIGN.md 5.1 rules 1 and 2.
pub fn move_window(id: WinId, x: i32, y: i32) -> Placed {
    if is_hung(id) {
        return Placed::Hung;
    }
    let flags = ANIM_FLAGS | SWP_NOSIZE | SWP_ASYNCWINDOWPOS;
    // SAFETY: plain call; async flag means no waiting on the target thread.
    match unsafe { SetWindowPos(hwnd(id), None, x, y, 0, 0, flags) } {
        Ok(()) => Placed::Requested,
        Err(_) => Placed::Failed,
    }
}

/// Animation frame, all windows at once: one `DeferWindowPos` batch that
/// Windows commits together (DESIGN.md 5.1 rule 3). Hung windows are left
/// out, because one hung window can stall the whole batch. Returns how many
/// windows were moved, or `None` if Windows rejected the batch.
pub fn move_windows_batched(moves: &[(WinId, i32, i32)]) -> Option<usize> {
    let live: Vec<_> = moves.iter().filter(|(id, ..)| !is_hung(*id)).collect();
    if live.is_empty() {
        return Some(0);
    }
    // SAFETY: standard Begin/Defer/End sequence; each Defer returns the
    // (possibly reallocated) handle to use next, and End consumes it.
    unsafe {
        let mut hdwp = BeginDeferWindowPos(live.len() as i32).ok()?;
        for (id, x, y) in &live {
            hdwp = DeferWindowPos(hdwp, hwnd(*id), None, *x, *y, 0, 0, ANIM_FLAGS | SWP_NOSIZE)
                .ok()?;
        }
        EndDeferWindowPos(hdwp).ok()?;
    }
    Some(live.len())
}

/// Like [`set_window_rect`], but also for hung apps.
///
/// With `SWP_ASYNCWINDOWPOS` the request is only *posted* to the app, so it
/// can't block us even if the app is frozen; the app applies it when it
/// recovers. Used on quit, so a window frozen at that moment still goes home.
pub fn request_window_rect(id: WinId, r: Rect) -> Placed {
    let flags = SWP_ASYNCWINDOWPOS | SWP_NOACTIVATE | SWP_NOZORDER | SWP_NOOWNERZORDER;
    // SAFETY: plain call; async flag means no waiting on the target thread.
    match unsafe { SetWindowPos(hwnd(id), None, r.x, r.y, r.w, r.h, flags) } {
        Ok(()) => Placed::Requested,
        Err(_) => Placed::Failed,
    }
}

/// Put a window's **visible frame** exactly at `frame` (DESIGN.md 4.2).
///
/// Adds the window's invisible-border insets back on before moving.
/// Maximized windows are restored first (moving a maximized window behaves
/// oddly); their insets change when they restore, which the caller's settle
/// pass corrects a moment later.
pub fn place_frame(id: WinId, frame: Rect) -> Placed {
    if is_maximized(id) {
        // SAFETY: async show; returns immediately.
        let _ = unsafe { ShowWindowAsync(hwnd(id), SW_SHOWNOACTIVATE) };
    }
    let insets = match (window_rect(id), frame_bounds(id)) {
        (Some(w), Some(f)) => Insets::between(&w, &f),
        _ => Insets::default(),
    };
    set_window_rect(id, frame.outset(insets))
}

/// Offset between screen coordinates and "workspace" coordinates, which
/// `WINDOWPLACEMENT` uses (they start at the work area, not the screen).
fn workspace_offset(id: WinId) -> (i32, i32) {
    // SAFETY: read-only monitor queries; `mi` has cbSize set.
    unsafe {
        let m = MonitorFromWindow(hwnd(id), MONITOR_DEFAULTTONEAREST);
        let mut mi = MONITORINFO {
            cbSize: size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(m, &mut mi).as_bool() {
            (
                mi.rcWork.left - mi.rcMonitor.left,
                mi.rcWork.top - mi.rcMonitor.top,
            )
        } else {
            (0, 0)
        }
    }
}

fn placement(id: WinId) -> Option<WINDOWPLACEMENT> {
    let mut wp = WINDOWPLACEMENT {
        length: size_of::<WINDOWPLACEMENT>() as u32,
        ..Default::default()
    };
    // SAFETY: `wp.length` is set as the API requires.
    unsafe { GetWindowPlacement(hwnd(id), &mut wp) }.ok()?;
    Some(wp)
}

/// Where a minimized window will appear when restored (screen coordinates).
pub fn restore_rect(id: WinId) -> Option<Rect> {
    let wp = placement(id)?;
    let (dx, dy) = workspace_offset(id);
    let r = wp.rcNormalPosition;
    Some(Rect::from_ltrb(
        r.left + dx,
        r.top + dy,
        r.right + dx,
        r.bottom + dy,
    ))
}

/// Change where a minimized window will appear when restored, without
/// restoring it.
pub fn set_restore_rect(id: WinId, r: Rect) -> bool {
    if is_hung(id) {
        return false;
    }
    let Some(mut wp) = placement(id) else {
        return false;
    };
    let (dx, dy) = workspace_offset(id);
    wp.rcNormalPosition = RECT {
        left: r.x - dx,
        top: r.y - dy,
        right: r.right() - dx,
        bottom: r.bottom() - dy,
    };
    wp.ptMinPosition = POINT { x: -1, y: -1 };
    // SAFETY: we pass back a placement Windows gave us, with one field changed.
    unsafe { SetWindowPlacement(hwnd(id), &wp) }.is_ok()
}

fn alt_tap() {
    let key = |flags: KEYBD_EVENT_FLAGS| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: VK_MENU,
                wScan: 0,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };
    let inputs = [key(KEYBD_EVENT_FLAGS(0)), key(KEYEVENTF_KEYUP)];
    // SAFETY: two well-formed keyboard inputs.
    unsafe { SendInput(&inputs, size_of::<INPUT>() as i32) };
}

/// Bring a window to the front and give it keyboard focus.
///
/// Windows limits which processes may do this. Right after a hotkey we
/// normally may; if not, a synthetic Alt tap makes us count as "the process
/// that got the last input" and we retry once (DESIGN.md 6.5).
pub fn focus(id: WinId) -> bool {
    // SAFETY: plain calls.
    unsafe {
        if SetForegroundWindow(hwnd(id)).as_bool() {
            return true;
        }
        alt_tap();
        SetForegroundWindow(hwnd(id)).as_bool()
    }
}


/// A temporary topmost window. Releasing it leaves geometry to the tiler.
pub fn set_mini(id: WinId, bounds: Option<Rect>) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::{HWND_NOTOPMOST, HWND_TOPMOST, SWP_NOMOVE};
    let mut flags = SWP_ASYNCWINDOWPOS | SWP_NOACTIVATE | SWP_NOOWNERZORDER;
    let order = if bounds.is_some() { HWND_TOPMOST } else {
        flags |= SWP_NOMOVE | SWP_NOSIZE;
        HWND_NOTOPMOST
    };
    let r = bounds.unwrap_or(Rect::new(0, 0, 0, 0));
    // SAFETY: the caller supplies a managed window. No pointers cross processes.
    unsafe { SetWindowPos(hwnd(id), Some(order), r.x, r.y, r.w, r.h, flags) }.is_ok()
}
