//! The shortcut cheat sheet: hold Ctrl+Alt for about a second and every
//! shortcut appears in a panel in the middle of the screen; let go and it
//! goes. Click-through, never takes focus, fades in.

use std::cell::RefCell;
use std::collections::HashMap;

use windows::Win32::Foundation::{
    COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM,
};
use windows::Win32::Graphics::Gdi::{
    AC_SRC_ALPHA, AC_SRC_OVER, BLENDFUNCTION, DT_END_ELLIPSIS, DT_LEFT, DT_NOPREFIX, DT_RIGHT,
    DT_SINGLELINE, DT_VCENTER, DeleteObject, DrawTextW, GdiFlush, HGDIOBJ, SelectObject, SetBkMode,
    SetTextColor, TRANSPARENT,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, HWND_TOPMOST, KillTimer, RegisterClassW,
    SW_HIDE, SWP_NOACTIVATE, SWP_NOOWNERZORDER, SWP_SHOWWINDOW, SetTimer, SetWindowPos, ShowWindow,
    ULW_ALPHA, UpdateLayeredWindow, WM_TIMER, WNDCLASSW, WS_EX_LAYERED, WS_EX_NOACTIVATE,
    WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
};
use windows::core::w;

use crate::Rect;
use crate::island::{Canvas, Dib, label_font, lighten};

const FADE: usize = 1;

struct State {
    origin: (i32, i32),
    size: (i32, i32),
    cache: Option<Dib>,
    opacity: f32,
    target: f32,
}

thread_local! {
    static STATES: RefCell<HashMap<isize, State>> = RefCell::new(HashMap::new());
}

/// The cheat sheet window.
#[derive(Default)]
pub struct CheatSheet {
    hwnd: Option<HWND>,
    shown: bool,
}

/// How many entries go in each column for `n` entries.
fn per_column(n: usize) -> usize {
    let cols = if n > 30 {
        3
    } else if n > 12 {
        2
    } else {
        1
    };
    n.div_ceil(cols).max(1)
}

impl CheatSheet {
    /// Show `entries` (keys, what they do) centred on `screen`.
    pub fn show(
        &mut self,
        screen: Rect,
        title: &str,
        entries: &[(String, String)],
        accent: u32,
        bg: u32,
        font_px: i32,
    ) {
        if self.shown {
            return;
        }
        if self.hwnd.is_none() {
            // SAFETY: class registration (idempotent) and window creation.
            self.hwnd = unsafe {
                let Ok(module) = GetModuleHandleW(None) else {
                    return;
                };
                let instance = HINSTANCE(module.0);
                let class = w!("StriderCheatSheet");
                let wc = WNDCLASSW {
                    hCursor: crate::arrow_cursor(),
                    lpfnWndProc: Some(sheet_proc),
                    hInstance: instance,
                    lpszClassName: class,
                    ..Default::default()
                };
                RegisterClassW(&wc);
                let ex = WS_EX_LAYERED
                    | WS_EX_TOOLWINDOW
                    | WS_EX_NOACTIVATE
                    | WS_EX_TOPMOST
                    | WS_EX_TRANSPARENT;
                CreateWindowExW(
                    ex,
                    class,
                    w!(""),
                    WS_POPUP,
                    0,
                    0,
                    1,
                    1,
                    None,
                    None,
                    Some(instance),
                    None,
                )
                .ok()
            };
        }
        let Some(h) = self.hwnd else { return };
        let fp = font_px;
        let rows = per_column(entries.len());
        let cols = entries.len().div_ceil(rows).max(1);
        let col_w = fp * 26;
        let row_h = fp * 2;
        let w = (cols as i32 * col_w + fp * 4).min(screen.w - fp * 4);
        let hgt = (rows as i32 * row_h + fp * 7).min(screen.h - fp * 4);
        let origin = (
            screen.x + (screen.w - w) / 2,
            screen.y + (screen.h - hgt) / 2,
        );
        let Some(dib) = Dib::new(w, hgt) else { return };
        let n = (w * hgt) as usize;
        // SAFETY: the DIB holds exactly w*h pixels and outlives this slice.
        let px = unsafe { std::slice::from_raw_parts_mut(dib.bits, n) };
        px.fill(0);
        let r = (fp as f32 * 1.2).max(10.0);
        {
            let mut c = Canvas {
                px: &mut *px,
                w,
                h: hgt,
            };
            c.rrect(0.0, 0.0, w as f32, hgt as f32, r, lighten(bg, 0.16), 0.97);
            c.rrect(
                1.0,
                1.0,
                w as f32 - 2.0,
                hgt as f32 - 2.0,
                r - 1.0,
                bg,
                0.97,
            );
        }
        let head = label_font(fp * 3 / 2);
        let body = label_font(fp);
        // SAFETY: GDI text on our own memory DC; fonts deleted here.
        unsafe {
            let _ = GdiFlush();
            SetBkMode(dib.dc, TRANSPARENT);
            let o = SelectObject(dib.dc, HGDIOBJ(head.0));
            SetTextColor(dib.dc, COLORREF(0x00F4F4F4));
            let mut t: Vec<u16> = title.encode_utf16().collect();
            let mut tr = RECT {
                left: fp * 2,
                top: fp,
                right: w - fp * 2,
                bottom: fp * 4,
            };
            DrawTextW(
                dib.dc,
                &mut t,
                &mut tr,
                DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_NOPREFIX,
            );
            SelectObject(dib.dc, HGDIOBJ(body.0));
            let accent_ref =
                COLORREF(((accent & 0xFF) << 16) | (accent & 0xFF00) | ((accent >> 16) & 0xFF));
            for (i, (keys, what)) in entries.iter().enumerate() {
                let (c, rr) = ((i / rows) as i32, (i % rows) as i32);
                let x = fp * 2 + c * col_w;
                let y = fp * 5 + rr * row_h;
                SetTextColor(dib.dc, accent_ref);
                let mut k: Vec<u16> = keys.encode_utf16().collect();
                let mut kr = RECT {
                    left: x,
                    top: y,
                    right: x + fp * 10,
                    bottom: y + row_h,
                };
                DrawTextW(
                    dib.dc,
                    &mut k,
                    &mut kr,
                    DT_RIGHT | DT_VCENTER | DT_SINGLELINE | DT_NOPREFIX,
                );
                SetTextColor(dib.dc, COLORREF(0x00D8D8DC));
                let mut l: Vec<u16> = what.encode_utf16().collect();
                let mut lr = RECT {
                    left: x + fp * 11,
                    top: y,
                    right: x + col_w - fp,
                    bottom: y + row_h,
                };
                DrawTextW(
                    dib.dc,
                    &mut l,
                    &mut lr,
                    DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS | DT_NOPREFIX,
                );
            }
            let _ = GdiFlush();
            SelectObject(dib.dc, o);
            let _ = DeleteObject(HGDIOBJ(head.0));
            let _ = DeleteObject(HGDIOBJ(body.0));
        }
        // GDI text clears alpha; the panel is opaque inside its corners.
        let ri = r as i32;
        for y in ri..hgt - ri {
            for x in 2..w - 2 {
                px[(y * w + x) as usize] |= 0xFF00_0000;
            }
        }
        STATES.with(|s| {
            s.borrow_mut().insert(
                h.0 as isize,
                State {
                    origin,
                    size: (w, hgt),
                    cache: Some(dib),
                    opacity: 0.0,
                    target: 1.0,
                },
            )
        });
        // SAFETY: our own window: place, show and fade in.
        unsafe {
            let _ = SetWindowPos(
                h,
                Some(HWND_TOPMOST),
                origin.0,
                origin.1,
                w,
                hgt,
                SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOOWNERZORDER,
            );
            SetTimer(Some(h), FADE, 16, None);
        }
        blit(h);
        self.shown = true;
    }

    pub fn hide(&mut self) {
        if let Some(h) = self.hwnd
            && self.shown
        {
            STATES.with(|s| {
                if let Some(st) = s.borrow_mut().get_mut(&(h.0 as isize)) {
                    st.target = 0.0;
                }
            });
            // SAFETY: our own timer drives the fade.
            unsafe { SetTimer(Some(h), FADE, 16, None) };
        }
        self.shown = false;
    }

    pub fn is_shown(&self) -> bool {
        self.shown
    }
}

impl Drop for CheatSheet {
    fn drop(&mut self) {
        if let Some(h) = self.hwnd.take() {
            STATES.with(|s| s.borrow_mut().remove(&(h.0 as isize)));
            // SAFETY: our own window, destroyed once.
            let _ = unsafe { DestroyWindow(h) };
        }
    }
}

fn blit(h: HWND) {
    STATES.with(|s| {
        let map = s.borrow();
        let Some(st) = map.get(&(h.0 as isize)) else {
            return;
        };
        let Some(dib) = st.cache.as_ref() else { return };
        let blend = BLENDFUNCTION {
            BlendOp: AC_SRC_OVER as u8,
            BlendFlags: 0,
            SourceConstantAlpha: (st.opacity.clamp(0.0, 1.0) * 255.0).round() as u8,
            AlphaFormat: AC_SRC_ALPHA as u8,
        };
        let dst = POINT {
            x: st.origin.0,
            y: st.origin.1,
        };
        let size = SIZE {
            cx: st.size.0,
            cy: st.size.1,
        };
        let src = POINT { x: 0, y: 0 };
        // SAFETY: our own layered window and a valid memory DC.
        unsafe {
            let _ = UpdateLayeredWindow(
                h,
                None,
                Some(&dst),
                Some(&size),
                Some(dib.dc),
                Some(&src),
                COLORREF(0),
                Some(&blend),
                ULW_ALPHA,
            );
        }
    });
}

unsafe extern "system" fn sheet_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if msg == WM_TIMER && wp.0 == FADE {
        let (done, gone) = STATES
            .with(|s| {
                let mut map = s.borrow_mut();
                let st = map.get_mut(&(hwnd.0 as isize))?;
                st.opacity += (st.target - st.opacity) * 0.3;
                if (st.target - st.opacity).abs() < 0.02 {
                    st.opacity = st.target;
                }
                Some((
                    st.opacity == st.target,
                    st.target == 0.0 && st.opacity == 0.0,
                ))
            })
            .unwrap_or((true, true));
        if gone {
            // SAFETY: our own window.
            let _ = unsafe { ShowWindow(hwnd, SW_HIDE) };
        } else {
            blit(hwnd);
        }
        if done {
            // SAFETY: our own timer.
            let _ = unsafe { KillTimer(Some(hwnd), FADE) };
        }
        return LRESULT(0);
    }
    // SAFETY: default handling.
    unsafe { DefWindowProcW(hwnd, msg, wp, lp) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn entries_split_into_balanced_columns() {
        assert_eq!(per_column(8), 8);
        assert_eq!(per_column(20), 10);
        assert_eq!(per_column(45), 15);
        assert_eq!(per_column(0), 1);
    }
}
