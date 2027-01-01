//! Win32 access for Strider.
//!
//! Rule (DESIGN.md 10): `unsafe` appears only in this crate. Each wrapper is
//! small, says why it's sound, and returns plain Rust types, so the rest of
//! Strider is ordinary safe Rust.

pub mod animator;
pub mod cheatsheet;
pub mod console;
pub mod dpi;
pub mod events;
pub mod host;
pub mod icon;
pub mod input;
pub mod island;
pub mod monitor;
pub mod net;
pub mod overlay;
pub mod overview;
pub mod package;
pub mod position;
pub mod process;
pub mod registry;
pub mod search;
pub mod testing;
pub mod toast;
pub mod touchpad;
pub mod vdesk;
pub mod window;
pub mod zone_overlay;

pub use strider_layout::geom::{Insets, Rect};
pub use strider_layout::model::WinId;

use windows::Win32::Foundation::RECT;

fn rect_from(r: RECT) -> Rect {
    Rect::from_ltrb(r.left, r.top, r.right, r.bottom)
}

/// The normal arrow cursor, for every window class Strider registers. A class
/// without one leaves whatever cursor was showing last (e.g. the busy cursor).
pub(crate) fn arrow_cursor() -> windows::Win32::UI::WindowsAndMessaging::HCURSOR {
    // SAFETY: loads a shared system cursor; never freed.
    unsafe {
        windows::Win32::UI::WindowsAndMessaging::LoadCursorW(
            None,
            windows::Win32::UI::WindowsAndMessaging::IDC_ARROW,
        )
    }
    .unwrap_or_default()
}
