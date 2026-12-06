//! A short, non-interactive notice at the bottom of the screen ("this app
//! won't shrink to fit the stack, so it became tabs"). It fades in, stays a
//! few seconds, fades out, and never takes focus or clicks.
//!
//! Drawn like the dot island: a per-pixel-alpha bitmap with an anti-aliased
//! pill and GDI text.

use std::cell::RefCell;
use std::collections::HashMap;

use windows::Win32::Foundation::{
    COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM,
};
use windows::Win32::Graphics::Gdi::{
    AC_SRC_ALPHA, AC_SRC_OVER, BLENDFUNCTION, DT_CALCRECT, DT_CENTER, DT_END_ELLIPSIS, DT_NOPREFIX,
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

use crate::island::{Canvas, Dib, label_font, lighten};

const FADE_TIMER: usize = 1;
const HOLD_TIMER: usize = 2;

struct State {
    text: String,
    font_px: i32,
    bg: u32,
    accent: u32,
    origin: (i32, i32),
    size: (i32, i32),
    opacity: f32,
    target: f32,
}

thread_local! {
    static STATES: RefCell<HashMap<isize, State>> = RefCell::new(HashMap::new());
}

fn with_state<R>(h: HWND, f: impl FnOnce(&mut State) -> R) -> Option<R> {
    STATES.with(|s| s.borrow_mut().get_mut(&(h.0 as isize)).map(f))
}

/// The notice window. One is enough: a new notice replaces the old one.
#[derive(Default)]
pub struct Toast {
    hwnd: Option<HWND>,
}

impl Toast {
    /// Show `text` centred on `center_x`, its bottom edge at `bottom`, for
    /// `hold_ms` milliseconds. Sizes are physical pixels.
    #[allow(clippy::too_many_arguments)]
    pub fn show(
        &mut self,
        center_x: i32,
        bottom: i32,
        text: &str,
        font_px: i32,
        bg: u32,
        accent: u32,
        hold_ms: u32,
    ) {
        if self.hwnd.is_none() {
            self.hwnd = create_window();
        }
        let Some(h) = self.hwnd else { return };
        let (w, hgt) = measure(text, font_px);
        let origin = (center_x - w / 2, bottom - hgt);
        STATES.with(|s| {
            let mut map = s.borrow_mut();
            let opacity = map.get(&(h.0 as isize)).map_or(0.0, |st| st.opacity);
            map.insert(
                h.0 as isize,
                State {
                    text: text.to_string(),
                    font_px,
                    bg,
                    accent,
                    origin,
                    size: (w, hgt),
                    opacity,
                    target: 1.0,
                },
            );
        });
        // SAFETY: our own window and timers; NOACTIVATE so focus never moves.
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
            SetTimer(Some(h), FADE_TIMER, 16, None);
            SetTimer(Some(h), HOLD_TIMER, hold_ms.max(500), None);
        }
        render(h);
    }

    /// The text currently shown, if any.
    pub fn text(&self) -> Option<String> {
        let h = self.hwnd?;
        with_state(h, |st| (st.target > 0.0).then(|| st.text.clone())).flatten()
    }
}

impl Drop for Toast {
    fn drop(&mut self) {
        if let Some(h) = self.hwnd.take() {
            STATES.with(|s| s.borrow_mut().remove(&(h.0 as isize)));
            // SAFETY: our own window, destroyed once.
            let _ = unsafe { DestroyWindow(h) };
        }
    }
}

fn create_window() -> Option<HWND> {
    // SAFETY: class registration (idempotent) and window creation.
    unsafe {
        let module = GetModuleHandleW(None).ok()?;
        let instance = HINSTANCE(module.0);
        let class = w!("StriderToast");
        let wc = WNDCLASSW {
            hCursor: crate::arrow_cursor(),
            lpfnWndProc: Some(toast_proc),
            hInstance: instance,
            lpszClassName: class,
            ..Default::default()
        };
        RegisterClassW(&wc);
        // Click-through: a notice never gets in the way.
        let ex =
            WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST | WS_EX_TRANSPARENT;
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
    }
}

/// Size of the pill for `text`.
fn measure(text: &str, font_px: i32) -> (i32, i32) {
    let Some(dib) = Dib::new(4, 4) else {
        return (font_px * 20, font_px * 2);
    };
    let font = label_font(font_px);
    let mut buf: Vec<u16> = text.encode_utf16().collect();
    // SAFETY: GDI measuring on our own memory DC; the font is deleted here.
    let tw = unsafe {
        let of = SelectObject(dib.dc, HGDIOBJ(font.0));
        let mut r = RECT {
            left: 0,
            top: 0,
            right: 4000,
            bottom: font_px * 2,
        };
        DrawTextW(
            dib.dc,
            &mut buf,
            &mut r,
            DT_CALCRECT | DT_SINGLELINE | DT_NOPREFIX,
        );
        SelectObject(dib.dc, of);
        let _ = DeleteObject(HGDIOBJ(font.0));
        r.right - r.left
    };
    let pad = font_px * 3 / 2;
    (
        (tw + 2 * pad + font_px).min(font_px * 60),
        font_px * 2 + font_px / 2,
    )
}

fn render(h: HWND) {
    let Some((text, font_px, bg, accent, origin, (w, hgt), opacity)) = with_state(h, |st| {
        (
            st.text.clone(),
            st.font_px,
            st.bg,
            st.accent,
            st.origin,
            st.size,
            st.opacity,
        )
    }) else {
        return;
    };
    if w <= 0 || hgt <= 0 {
        return;
    }
    let Some(dib) = Dib::new(w, hgt) else { return };
    let n = (w * hgt) as usize;
    // SAFETY: the DIB holds exactly w*h pixels and outlives this slice.
    let px = unsafe { std::slice::from_raw_parts_mut(dib.bits, n) };
    px.fill(0);
    let mut c = Canvas { px, w, h: hgt };
    let r = hgt as f32 / 2.0;
    c.rrect(0.0, 0.0, w as f32, hgt as f32, r, lighten(bg, 0.16), 0.96);
    c.rrect(
        1.0,
        1.0,
        w as f32 - 2.0,
        hgt as f32 - 2.0,
        r - 1.0,
        bg,
        0.97,
    );
    // A small accent dot on the left marks it as Strider speaking.
    let dot = (font_px as f32 * 0.5).max(5.0);
    c.rrect(
        font_px as f32 * 0.9,
        (hgt as f32 - dot) / 2.0,
        dot,
        dot,
        dot / 2.0,
        accent,
        1.0,
    );
    let pad = font_px * 3 / 2;
    let mut tr = RECT {
        left: pad + font_px / 2,
        top: 0,
        right: w - pad / 2,
        bottom: hgt,
    };
    let mut buf: Vec<u16> = text.encode_utf16().collect();
    let font = label_font(font_px);
    // SAFETY: GDI text on our own memory DC; the font is deleted here.
    unsafe {
        let _ = GdiFlush();
        let of = SelectObject(dib.dc, HGDIOBJ(font.0));
        SetBkMode(dib.dc, TRANSPARENT);
        SetTextColor(dib.dc, COLORREF(0x00F2F2F2));
        DrawTextW(
            dib.dc,
            &mut buf,
            &mut tr,
            DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS | DT_NOPREFIX,
        );
        let _ = GdiFlush();
        SelectObject(dib.dc, of);
        let _ = DeleteObject(HGDIOBJ(font.0));
    }
    // GDI text clears the alpha of pixels it touches; the pill is opaque there.
    // SAFETY: same buffer; GDI is done with it.
    let px = unsafe { std::slice::from_raw_parts_mut(dib.bits, n) };
    for y in tr.top.max(0)..tr.bottom.min(hgt) {
        for x in tr.left.max(0)..tr.right.min(w) {
            if let Some(p) = px.get_mut((y * w + x) as usize) {
                *p |= 0xFF00_0000;
            }
        }
    }
    let blend = BLENDFUNCTION {
        BlendOp: AC_SRC_OVER as u8,
        BlendFlags: 0,
        SourceConstantAlpha: (opacity.clamp(0.0, 1.0) * 255.0).round() as u8,
        AlphaFormat: AC_SRC_ALPHA as u8,
    };
    let dst = POINT {
        x: origin.0,
        y: origin.1,
    };
    let size = SIZE { cx: w, cy: hgt };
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
}

unsafe extern "system" fn toast_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if msg == WM_TIMER {
        match wp.0 {
            HOLD_TIMER => {
                with_state(hwnd, |st| st.target = 0.0);
                // SAFETY: our own timers.
                unsafe {
                    let _ = KillTimer(Some(hwnd), HOLD_TIMER);
                    SetTimer(Some(hwnd), FADE_TIMER, 16, None);
                }
            }
            FADE_TIMER => {
                let (done, gone) = with_state(hwnd, |st| {
                    st.opacity = if st.target > st.opacity {
                        (st.opacity + 0.18).min(st.target)
                    } else {
                        (st.opacity - 0.12).max(st.target)
                    };
                    (
                        st.opacity == st.target,
                        st.target == 0.0 && st.opacity == 0.0,
                    )
                })
                .unwrap_or((true, true));
                if gone {
                    // SAFETY: our own window.
                    let _ = unsafe { ShowWindow(hwnd, SW_HIDE) };
                } else {
                    render(hwnd);
                }
                if done {
                    // SAFETY: our own timer.
                    let _ = unsafe { KillTimer(Some(hwnd), FADE_TIMER) };
                }
            }
            _ => {}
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
    fn longer_text_makes_a_wider_pill_but_never_huge() {
        let short = measure("Tabs", 12);
        let long = measure(
            "Explorer won't shrink to fit the stack, so it became tabs",
            12,
        );
        assert!(long.0 > short.0);
        assert!(long.0 <= 12 * 60);
        assert_eq!(short.1, long.1, "one line, same height");
    }
}
