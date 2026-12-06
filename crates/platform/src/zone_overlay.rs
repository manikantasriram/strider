//! The zone picker shown while a window is dragged in zone mode (hold Shift,
//! FancyZones-style): every zone as a soft rounded panel, the one under the
//! pointer lit in the accent colour. Click-through, never takes focus, fades
//! in and out.

use std::cell::RefCell;
use std::collections::HashMap;

use windows::Win32::Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, POINT, SIZE, WPARAM};
use windows::Win32::Graphics::Gdi::{AC_SRC_ALPHA, AC_SRC_OVER, BLENDFUNCTION};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, HWND_TOPMOST, KillTimer, RegisterClassW,
    SW_HIDE, SWP_NOACTIVATE, SWP_NOOWNERZORDER, SWP_SHOWWINDOW, SetTimer, SetWindowPos, ShowWindow,
    ULW_ALPHA, UpdateLayeredWindow, WM_TIMER, WNDCLASSW, WS_EX_LAYERED, WS_EX_NOACTIVATE,
    WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
};
use windows::core::w;

use crate::Rect;
use crate::island::{Canvas, Dib, lighten};

const FADE_TIMER: usize = 1;

struct State {
    area: Rect,
    zones: Vec<Rect>,
    highlight: Option<usize>,
    accent: u32,
    bg: u32,
    radius: f32,
    opacity: f32,
    target: f32,
    /// The drawn picture. Fades only change the window's transparency over
    /// it, so a full-screen redraw happens only when the zones or the lit
    /// zone change, never per fade step.
    cache: Option<Dib>,
    dirty: bool,
}

thread_local! {
    static STATES: RefCell<HashMap<isize, State>> = RefCell::new(HashMap::new());
}

fn with_state<R>(h: HWND, f: impl FnOnce(&mut State) -> R) -> Option<R> {
    STATES.with(|s| s.borrow_mut().get_mut(&(h.0 as isize)).map(f))
}

/// The zone picker window (one per process is enough).
#[derive(Default)]
pub struct ZoneOverlay {
    hwnd: Option<HWND>,
    shown: bool,
}

impl ZoneOverlay {
    /// Show (or update) the picker over `area` (screen coordinates), with
    /// `zones` in screen coordinates and `highlight` lit.
    pub fn show(
        &mut self,
        area: Rect,
        zones: &[Rect],
        highlight: Option<usize>,
        accent: u32,
        bg: u32,
        radius: i32,
    ) {
        if self.hwnd.is_none() {
            self.hwnd = create_window();
        }
        let Some(h) = self.hwnd else { return };
        let (changed, fading) = STATES.with(|s| {
            let mut map = s.borrow_mut();
            let prev = map.remove(&(h.0 as isize));
            let same = prev.as_ref().is_some_and(|p| {
                p.area == area && p.zones == zones && p.highlight == highlight && p.accent == accent
            });
            let opacity = prev.as_ref().map_or(0.0, |p| p.opacity);
            let cache = prev.and_then(|p| p.cache);
            map.insert(
                h.0 as isize,
                State {
                    area,
                    zones: zones.to_vec(),
                    highlight,
                    accent,
                    bg,
                    radius: radius as f32,
                    opacity,
                    target: 1.0,
                    cache,
                    dirty: !same,
                },
            );
            (!same, opacity < 1.0)
        });
        if !self.shown {
            // SAFETY: our own window; NOACTIVATE so focus never moves.
            unsafe {
                let _ = SetWindowPos(
                    h,
                    Some(HWND_TOPMOST),
                    area.x,
                    area.y,
                    area.w,
                    area.h,
                    SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOOWNERZORDER,
                );
            }
            self.shown = true;
        }
        // Only (re)start the fade while it still has somewhere to go:
        // resetting a running timer on every drag update would stall it.
        if fading {
            // SAFETY: a timer on our own window drives the fade.
            unsafe { SetTimer(Some(h), FADE_TIMER, 16, None) };
        }
        if changed {
            render(h);
        }
    }

    /// Fade out and hide.
    pub fn hide(&mut self) {
        if let Some(h) = self.hwnd
            && self.shown
        {
            with_state(h, |st| st.target = 0.0);
            // SAFETY: a timer on our own window drives the fade.
            unsafe { SetTimer(Some(h), FADE_TIMER, 16, None) };
        }
        self.shown = false;
    }

    pub fn is_shown(&self) -> bool {
        self.shown
    }
}

impl Drop for ZoneOverlay {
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
        let class = w!("StriderZones");
        let wc = WNDCLASSW {
            hCursor: crate::arrow_cursor(),
            lpfnWndProc: Some(zones_proc),
            hInstance: instance,
            lpszClassName: class,
            ..Default::default()
        };
        RegisterClassW(&wc);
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

/// Draw the zones into `c`, relative to `area`.
fn paint(c: &mut Canvas, st: &State) {
    for (i, z) in st.zones.iter().enumerate() {
        let (x, y) = ((z.x - st.area.x) as f32, (z.y - st.area.y) as f32);
        let (w, h) = (z.w as f32, z.h as f32);
        let lit = st.highlight == Some(i);
        // Edge, then fill: the lit zone glows in the accent colour.
        let edge = if lit { st.accent } else { lighten(st.bg, 0.35) };
        c.rrect(x, y, w, h, st.radius, edge, if lit { 0.95 } else { 0.55 });
        let fill = if lit { st.accent } else { st.bg };
        c.rrect(
            x + 3.0,
            y + 3.0,
            w - 6.0,
            h - 6.0,
            (st.radius - 3.0).max(0.0),
            fill,
            if lit { 0.38 } else { 0.42 },
        );
    }
}

fn render(h: HWND) {
    STATES.with(|s| {
        let mut map = s.borrow_mut();
        let Some(st) = map.get_mut(&(h.0 as isize)) else {
            return;
        };
        let (w, hgt) = (st.area.w, st.area.h);
        if w <= 0 || hgt <= 0 {
            return;
        }
        if st.dirty || st.cache.is_none() {
            let Some(dib) = Dib::new(w, hgt) else { return };
            let n = (w * hgt) as usize;
            // SAFETY: the DIB holds exactly w*h pixels and outlives this slice.
            let px = unsafe { std::slice::from_raw_parts_mut(dib.bits, n) };
            px.fill(0);
            let mut c = Canvas { px, w, h: hgt };
            paint(&mut c, st);
            st.cache = Some(dib);
            st.dirty = false;
        }
        let Some(dib) = st.cache.as_ref() else { return };
        let blend = BLENDFUNCTION {
            BlendOp: AC_SRC_OVER as u8,
            BlendFlags: 0,
            SourceConstantAlpha: (st.opacity.clamp(0.0, 1.0) * 255.0).round() as u8,
            AlphaFormat: AC_SRC_ALPHA as u8,
        };
        let dst = POINT {
            x: st.area.x,
            y: st.area.y,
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
    });
}

unsafe extern "system" fn zones_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if msg == WM_TIMER && wp.0 == FADE_TIMER {
        let (done, gone) = with_state(hwnd, |st| {
            // Ease towards the target: quick in, a touch slower out.
            let k = if st.target > st.opacity { 0.32 } else { 0.24 };
            st.opacity += (st.target - st.opacity) * k;
            if (st.target - st.opacity).abs() < 0.02 {
                st.opacity = st.target;
            }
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
        return LRESULT(0);
    }
    // SAFETY: default handling.
    unsafe { DefWindowProcW(hwnd, msg, wp, lp) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_lit_zone_is_drawn_in_the_accent_colour() {
        let area = Rect::new(0, 0, 200, 100);
        let st = State {
            area,
            zones: vec![Rect::new(0, 0, 95, 100), Rect::new(105, 0, 95, 100)],
            highlight: Some(1),
            accent: 0x00FF0000,
            bg: 0x00101010,
            radius: 8.0,
            opacity: 1.0,
            target: 1.0,
            cache: None,
            dirty: true,
        };
        let mut px = vec![0u32; 200 * 100];
        let mut c = Canvas {
            px: &mut px,
            w: 200,
            h: 100,
        };
        paint(&mut c, &st);
        let red = |p: u32| (p >> 16) & 0xFF;
        let lit = px[50 * 200 + 150];
        let dim = px[50 * 200 + 50];
        assert!(red(lit) > red(dim) + 40, "lit {lit:08x} vs dim {dim:08x}");
        assert_eq!(
            px[50 * 200 + 100] >> 24,
            0,
            "the gap between zones stays clear"
        );
    }
}
