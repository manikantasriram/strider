//! An app's icon as RGBA pixels, for the settings window.
//!
//! Prefers the icon inside the app's .exe (sharp at any size), then the
//! window's own large icon (UWP apps, which all run in one host .exe), then
//! the small one. The icon is drawn on black and on white: the difference
//! gives true transparency for every icon format, old or new.

use std::ffi::c_void;

use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
use windows::Win32::Graphics::Gdi::GdiFlush;
use windows::Win32::UI::Shell::SHDefExtractIconW;
use windows::Win32::UI::WindowsAndMessaging::{
    DI_NORMAL, DestroyIcon, DrawIconEx, GCLP_HICON, GetClassLongPtrW, GetWindowThreadProcessId,
    HICON, ICON_BIG, SMTO_ABORTIFHUNG, SendMessageTimeoutW, WM_GETICON,
};
use windows::core::HSTRING;

use crate::WinId;
use crate::island::Dib;

/// `size`×`size` RGBA pixels of the app's icon, or `None` if it has none.
pub fn app_icon_rgba(win: WinId, size: i32) -> Option<Vec<u8>> {
    let size = size.clamp(16, 256);
    let h = HWND(win.0 as *mut c_void);
    let mut pid = 0u32;
    // SAFETY: plain query on a window handle.
    unsafe { GetWindowThreadProcessId(h, Some(&mut pid)) };
    let path = crate::window::exe_path(pid);
    let hosted = path
        .as_deref()
        .is_some_and(|p| p.to_ascii_lowercase().ends_with("applicationframehost.exe"));
    // (icon, we own it and must destroy it)
    let from_exe = || -> Option<(HICON, bool)> {
        let p = HSTRING::from(path.as_deref()?);
        let mut large = HICON::default();
        // SAFETY: extracts one icon at `size` px into `large` (ours to destroy).
        let r = unsafe {
            SHDefExtractIconW(&p, 0, 0, Some(&mut large), None, (size as u32) | (16 << 16))
        };
        (r.is_ok() && !large.is_invalid()).then_some((large, true))
    };
    let from_window = || -> Option<(HICON, bool)> {
        let mut out = 0usize;
        // SAFETY: timeout-guarded query; a hung app gives up after 50 ms.
        let r = unsafe {
            SendMessageTimeoutW(
                h,
                WM_GETICON,
                WPARAM(ICON_BIG as usize),
                LPARAM(0),
                SMTO_ABORTIFHUNG,
                50,
                Some(&mut out),
            )
        };
        if r.0 != 0 && out != 0 {
            return Some((HICON(out as *mut c_void), false));
        }
        // SAFETY: reads the class's icon handle (not ours to destroy).
        let c = unsafe { GetClassLongPtrW(h, GCLP_HICON) };
        if c != 0 {
            return Some((HICON(c as *mut c_void), false));
        }
        crate::overlay::small_icon(win).map(|i| (i, false))
    };
    let (icon, owned) = if hosted {
        from_window().or_else(from_exe)?
    } else {
        from_exe().or_else(from_window)?
    };
    let pixels = render(icon, size);
    if owned {
        // SAFETY: we extracted this icon above.
        let _ = unsafe { DestroyIcon(icon) };
    }
    pixels
}

/// Draw `icon` on black and on white and recover colour plus alpha.
fn render(icon: HICON, size: i32) -> Option<Vec<u8>> {
    let n = (size * size) as usize;
    let draw = |fill: u32| -> Option<Vec<u32>> {
        let dib = Dib::new(size, size)?;
        // SAFETY: the DIB holds exactly size*size pixels and lives for this scope.
        let px = unsafe { std::slice::from_raw_parts_mut(dib.bits, n) };
        px.fill(fill);
        // SAFETY: draws into our own memory DC.
        unsafe {
            DrawIconEx(dib.dc, 0, 0, icon, size, size, 0, None, DI_NORMAL).ok()?;
            let _ = GdiFlush();
        }
        Some(px.to_vec())
    };
    let black = draw(0xFF00_0000)?;
    let white = draw(0xFFFF_FFFF)?;
    let mut out = Vec::with_capacity(n * 4);
    let mut any = false;
    for (b, w) in black.iter().zip(&white) {
        let ch = |v: u32, s: u32| ((v >> s) & 0xFF) as i32;
        // White minus black is 255 where fully clear, 0 where opaque.
        let diff = (ch(*w, 16) - ch(*b, 16) + ch(*w, 8) - ch(*b, 8) + ch(*w, 0) - ch(*b, 0)) / 3;
        let a = (255 - diff).clamp(0, 255);
        let un = |c: i32| {
            if a == 0 {
                0
            } else {
                (c * 255 / a).clamp(0, 255) as u8
            }
        };
        out.extend_from_slice(&[un(ch(*b, 16)), un(ch(*b, 8)), un(ch(*b, 0)), a as u8]);
        any |= a > 0;
    }
    any.then_some(out)
}
