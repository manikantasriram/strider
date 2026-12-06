//! The strip indicator: a small "dot island" at the bottom of the screen.
//!
//! One dot per column. The focused column's dot stretches into a pill in
//! the accent colour; dots for columns that are off screen are dimmer.
//! Hovering a dot shows that window's title above the island, clicking a dot
//! jumps there, and dragging one dot onto another reorders the strip.
//!
//! Drawing is our own: a per-pixel-alpha bitmap (`UpdateLayeredWindow`)
//! with anti-aliased rounded shapes, so edges are smooth at any DPI and the
//! whole island can fade. Every dot's position, width and colour follow a
//! spring, ticked by a window timer while anything is still moving, so focus
//! changes glide instead of jumping. Pixels outside the island are fully
//! transparent, so clicks there pass through to the apps underneath.

use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::c_void;
use std::time::Instant;

use windows::Win32::Foundation::{
    COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM,
};
use windows::Win32::Graphics::Gdi::{
    AC_SRC_ALPHA, AC_SRC_OVER, ANTIALIASED_QUALITY, BI_RGB, BITMAPINFO, BITMAPINFOHEADER,
    BLENDFUNCTION, CLIP_DEFAULT_PRECIS, CreateCompatibleDC, CreateDIBSection, CreateFontW,
    DEFAULT_CHARSET, DIB_RGB_COLORS, DT_CALCRECT, DT_CENTER, DT_END_ELLIPSIS, DT_NOPREFIX,
    DT_SINGLELINE, DT_VCENTER, DeleteDC, DeleteObject, DrawTextW, GdiFlush, HBITMAP, HDC, HFONT,
    HGDIOBJ, OUT_DEFAULT_PRECIS, SelectObject, SetBkMode, SetTextColor, TRANSPARENT,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    ReleaseCapture, SetCapture, TME_LEAVE, TRACKMOUSEEVENT, TrackMouseEvent,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, GetCursorPos, HWND_TOPMOST, KillTimer,
    RegisterClassW, SW_HIDE, SWP_NOACTIVATE, SWP_NOOWNERZORDER, SWP_SHOWWINDOW, SetTimer,
    SetWindowPos, ShowWindow, ULW_ALPHA, UpdateLayeredWindow, WM_LBUTTONDOWN, WM_LBUTTONUP,
    WM_MOUSEACTIVATE, WM_MOUSEMOVE, WM_TIMER, WNDCLASSW, WS_EX_LAYERED, WS_EX_NOACTIVATE,
    WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP,
};
use windows::core::w;

use crate::Rect;
use crate::host::{HostMsg, dispatch};
use crate::overlay::OverlayEvent;

const MA_NOACTIVATE: isize = 3;
const WM_MOUSELEAVE: u32 = 0x02A3;
const TICK_TIMER: usize = 1;
/// Timer interval while animating. Windows clamps to about 10 ms.
const TICK_MS: u32 = 8;

/// One column of the strip.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct IslandDot {
    pub focused: bool,
    /// At least half of the column is on screen.
    pub on_screen: bool,
    /// Shown above the island while the dot is hovered.
    pub title: String,
    /// The window flashed for attention (a message, a finished download):
    /// drawn in the attention colour with a halo.
    pub attention: bool,
}

/// The colour of a dot asking for attention (macOS system red).
const ATTENTION: u32 = 0xFF453A;

/// What to draw. Sizes are physical pixels (the caller applies DPI).
#[derive(Clone, Debug, Default, PartialEq)]
pub struct IslandModel {
    pub dots: Vec<IslandDot>,
    /// Plain dot width and height.
    pub dot_w: i32,
    pub dot_h: i32,
    /// Width of the focused dot.
    pub focus_w: i32,
    /// Space between dots.
    pub gap: i32,
    /// Corner radius of a dot (capped at half its height: a pill).
    pub dot_radius: i32,
    /// Corner radius of the island itself (capped: a pill).
    pub bg_radius: i32,
    /// Padding round the dots, horizontally and vertically.
    pub pad_x: i32,
    pub pad_y: i32,
    /// Title label text height.
    pub font_px: i32,
    /// 0xRRGGBB.
    pub accent: u32,
    pub bg_color: u32,
    pub dot_color: u32,
}

impl IslandModel {
    fn body_w(&self) -> i32 {
        let n = self.dots.len() as i32;
        if n == 0 {
            return 2 * self.pad_x + self.dot_w;
        }
        2 * self.pad_x + (n - 1) * (self.dot_w + self.gap) + self.focus_w.max(self.dot_w)
    }

    fn body_h(&self) -> i32 {
        self.dot_h + 2 * self.pad_y
    }

    fn label_h(&self) -> i32 {
        self.font_px + self.font_px * 3 / 4
    }

    fn label_gap(&self) -> i32 {
        (self.font_px / 2).max(4)
    }

    /// Target left edge and width of each dot, relative to the body.
    fn targets(&self) -> Vec<(f32, f32)> {
        let mut x = self.pad_x;
        self.dots
            .iter()
            .map(|d| {
                let w = if d.focused {
                    self.focus_w.max(self.dot_w)
                } else {
                    self.dot_w
                };
                let t = (x as f32, w as f32);
                x += w + self.gap;
                t
            })
            .collect()
    }
}

/// A value that follows its target like a lightly damped spring.
#[derive(Clone, Copy, Debug)]
struct Spring {
    x: f32,
    v: f32,
    target: f32,
}

impl Spring {
    fn at(x: f32) -> Spring {
        Spring {
            x,
            v: 0.0,
            target: x,
        }
    }

    /// Advance by `dt` seconds. Stiffness/damping give a quick glide with a
    /// barely visible settle (damping ratio about 0.82).
    fn step(&mut self, dt: f32) {
        const K: f32 = 520.0;
        const C: f32 = 37.0;
        let a = K * (self.target - self.x) - C * self.v;
        self.v += a * dt;
        self.x += self.v * dt;
    }

    fn settled(&self, eps: f32) -> bool {
        (self.target - self.x).abs() < eps && self.v.abs() < eps * 10.0
    }

    fn snap(&mut self) {
        self.x = self.target;
        self.v = 0.0;
    }
}

#[derive(Clone, Copy, Debug)]
struct DotAnim {
    x: Spring,
    w: Spring,
    /// 0 = plain colour, 1 = accent.
    focus: Spring,
    /// 0 = off screen (dim), 1 = on screen.
    seen: Spring,
}

struct State {
    model: IslandModel,
    dots: Vec<DotAnim>,
    body_w: Spring,
    /// Whole-island opacity, 0..1, and a small lift as it appears.
    opacity: Spring,
    lift: Spring,
    /// Size of the window (and bitmap).
    size: (i32, i32),
    /// Screen position of the window.
    origin: (i32, i32),
    hover: Option<usize>,
    pressed: Option<usize>,
    tracking: bool,
    last: Instant,
    ticking: bool,
}

thread_local! {
    static STATES: RefCell<HashMap<isize, State>> = RefCell::new(HashMap::new());
}

fn with_state<R>(h: HWND, f: impl FnOnce(&mut State) -> R) -> Option<R> {
    STATES.with(|s| s.borrow_mut().get_mut(&(h.0 as isize)).map(f))
}

/// The strip indicator window.
#[derive(Default)]
pub struct Island {
    hwnd: Option<HWND>,
    visible: bool,
    /// Screen rect of the island body (for hover tests).
    body: Rect,
}

impl Island {
    /// Show (or update) the island, centred on `center_x` with its bottom
    /// edge at `bottom`.
    pub fn show(&mut self, center_x: i32, bottom: i32, model: IslandModel) {
        if self.hwnd.is_none() {
            self.hwnd = create_window();
        }
        let Some(h) = self.hwnd else { return };
        let body_w = model.body_w();
        let body_h = model.body_h();
        let label_room = model.label_h() + model.label_gap();
        let dot_h = model.dot_h;
        let win_w = body_w.max(model.font_px * 30).max(1);
        let win_h = (body_h + label_room + model.dot_h).max(1);
        let origin = (center_x - win_w / 2, bottom - win_h);
        let appearing = !self.visible;
        let targets = model.targets();
        let now = Instant::now();
        let fresh = with_state(h, |_| ()).is_none();
        if fresh {
            STATES.with(|s| {
                s.borrow_mut().insert(
                    h.0 as isize,
                    State {
                        model: IslandModel::default(),
                        dots: Vec::new(),
                        body_w: Spring::at(body_w as f32),
                        opacity: Spring::at(0.0),
                        lift: Spring::at(0.0),
                        size: (win_w, win_h),
                        origin,
                        hover: None,
                        pressed: None,
                        tracking: false,
                        last: now,
                        ticking: false,
                    },
                )
            });
        }
        with_state(h, |st| {
            // Dots: keep the moving ones, add new ones grown from nothing at
            // their place, drop ones that are gone.
            let old = std::mem::take(&mut st.dots);
            st.dots = targets
                .iter()
                .enumerate()
                .map(|(i, &(x, w))| {
                    let on = model.dots.get(i).is_some_and(|d| d.on_screen);
                    let foc = model.dots.get(i).is_some_and(|d| d.focused);
                    let mut a = old.get(i).copied().unwrap_or(DotAnim {
                        x: Spring::at(x + w / 2.0),
                        w: Spring::at(0.0),
                        focus: Spring::at(0.0),
                        seen: Spring::at(if on { 1.0 } else { 0.0 }),
                    });
                    a.x.target = x;
                    a.w.target = w;
                    a.focus.target = if foc { 1.0 } else { 0.0 };
                    a.seen.target = if on { 1.0 } else { 0.0 };
                    a
                })
                .collect();
            st.body_w.target = body_w as f32;
            if appearing {
                // A fresh appearance: everything starts in place, the island
                // just fades in and lifts by a few pixels.
                for a in &mut st.dots {
                    a.x.snap();
                    a.w.snap();
                    a.focus.snap();
                    a.seen.snap();
                }
                st.body_w.snap();
                st.lift = Spring {
                    x: model.dot_h as f32,
                    v: 0.0,
                    target: 0.0,
                };
            }
            st.opacity.target = 1.0;
            st.model = model;
            st.size = (win_w, win_h);
            st.origin = origin;
            if st.hover.is_some_and(|i| i >= st.dots.len()) {
                st.hover = None;
            }
        });
        // SAFETY: our own window; NOACTIVATE so focus never moves.
        unsafe {
            let _ = SetWindowPos(
                h,
                Some(HWND_TOPMOST),
                origin.0,
                origin.1,
                win_w,
                win_h,
                SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOOWNERZORDER,
            );
        }
        render(h);
        start_ticking(h);
        self.visible = true;
        self.body = Rect::new(
            origin.0 + (win_w - body_w) / 2,
            origin.1 + win_h - body_h - dot_h / 2,
            body_w,
            body_h,
        );
    }

    /// True while the mouse is over the island (it stays up then).
    pub fn hovered(&self) -> bool {
        if !self.visible {
            return false;
        }
        let mut p = POINT::default();
        // SAFETY: plain out-param.
        if unsafe { GetCursorPos(&mut p) }.is_err() {
            return false;
        }
        let r = self.body;
        p.x >= r.x && p.x < r.right() && p.y >= r.y && p.y < r.bottom()
    }

    /// Screen rect of the island body (where the dots are).
    pub fn body_rect(&self) -> Option<Rect> {
        self.visible.then_some(self.body)
    }

    /// Fade out, then hide.
    pub fn hide(&mut self) {
        if let Some(h) = self.hwnd {
            with_state(h, |st| st.opacity.target = 0.0);
            start_ticking(h);
        }
        self.visible = false;
    }

    pub fn is_visible(&self) -> bool {
        self.visible
    }
}

impl Drop for Island {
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
        let class = w!("StriderIsland");
        let wc = WNDCLASSW {
            hCursor: crate::arrow_cursor(),
            lpfnWndProc: Some(island_proc),
            hInstance: instance,
            lpszClassName: class,
            ..Default::default()
        };
        RegisterClassW(&wc);
        let ex = WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST;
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

fn start_ticking(h: HWND) {
    let start = with_state(h, |st| {
        let was = st.ticking;
        st.ticking = true;
        if !was {
            st.last = Instant::now();
        }
        !was
    });
    if start == Some(true) {
        // SAFETY: a timer on our own window.
        unsafe { SetTimer(Some(h), TICK_TIMER, TICK_MS, None) };
    }
}

/// One animation step. Returns false once everything has settled.
fn tick(h: HWND) -> bool {
    let (moving, gone) = with_state(h, |st| {
        let now = Instant::now();
        let dt = (now - st.last).as_secs_f32().min(0.05);
        st.last = now;
        // Small fixed sub-steps keep the spring stable on slow ticks.
        let steps = ((dt / 0.004).ceil() as usize).max(1);
        let sub = dt / steps as f32;
        for _ in 0..steps {
            for a in &mut st.dots {
                a.x.step(sub);
                a.w.step(sub);
                a.focus.step(sub);
                a.seen.step(sub);
            }
            st.body_w.step(sub);
            st.lift.step(sub);
        }
        // Opacity eases (no overshoot): about 120 ms in, 160 ms out.
        let rate = if st.opacity.target > st.opacity.x {
            9.0
        } else {
            7.0
        };
        st.opacity.x += (st.opacity.target - st.opacity.x) * (1.0 - (-rate * dt * 3.0).exp());
        if (st.opacity.target - st.opacity.x).abs() < 0.01 {
            st.opacity.snap();
        }
        let moving = st.dots.iter().any(|a| {
            !a.x.settled(0.3)
                || !a.w.settled(0.3)
                || !a.focus.settled(0.01)
                || !a.seen.settled(0.01)
        }) || !st.body_w.settled(0.3)
            || !st.lift.settled(0.3)
            || st.opacity.x != st.opacity.target;
        if !moving {
            for a in &mut st.dots {
                a.x.snap();
                a.w.snap();
                a.focus.snap();
                a.seen.snap();
            }
            st.body_w.snap();
            st.lift.snap();
        }
        (moving, st.opacity.target == 0.0 && st.opacity.x == 0.0)
    })
    .unwrap_or((false, false));
    if gone {
        // SAFETY: our own window.
        let _ = unsafe { ShowWindow(h, SW_HIDE) };
    } else {
        render(h);
    }
    moving
}

// ------------------------------------------------------------------ drawing

/// Premultiplied BGRA pixel buffer.
pub(crate) struct Canvas<'a> {
    pub(crate) px: &'a mut [u32],
    pub(crate) w: i32,
    pub(crate) h: i32,
}

impl Canvas<'_> {
    /// Fill a rounded rectangle with anti-aliased edges.
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn rrect(&mut self, x: f32, y: f32, w: f32, h: f32, r: f32, rgb: u32, alpha: f32) {
        if w <= 0.0 || h <= 0.0 || alpha <= 0.0 {
            return;
        }
        let r = r.min(w / 2.0).min(h / 2.0).max(0.0);
        let (cx, cy) = (x + w / 2.0, y + h / 2.0);
        let (hx, hy) = (w / 2.0 - r, h / 2.0 - r);
        let x0 = (x.floor() as i32).max(0);
        let x1 = ((x + w).ceil() as i32).min(self.w);
        let y0 = (y.floor() as i32).max(0);
        let y1 = ((y + h).ceil() as i32).min(self.h);
        let (sr, sg, sb) = (
            ((rgb >> 16) & 0xFF) as f32,
            ((rgb >> 8) & 0xFF) as f32,
            (rgb & 0xFF) as f32,
        );
        for py in y0..y1 {
            let dy = ((py as f32 + 0.5 - cy).abs() - hy).max(0.0);
            let row = (py * self.w) as usize;
            for px in x0..x1 {
                let dx = ((px as f32 + 0.5 - cx).abs() - hx).max(0.0);
                // Inside the straight part of the shape: fully covered, no
                // square root needed (the vast majority of pixels).
                let d = if dx == 0.0 && dy == 0.0 {
                    -r
                } else {
                    (dx * dx + dy * dy).sqrt() - r
                };
                let cov = (0.5 - d).clamp(0.0, 1.0);
                if cov <= 0.0 {
                    continue;
                }
                let a = alpha * cov;
                let i = row + px as usize;
                let Some(dst) = self.px.get(i).copied() else {
                    continue;
                };
                let inv = 1.0 - a;
                let da = ((dst >> 24) & 0xFF) as f32;
                let dr = ((dst >> 16) & 0xFF) as f32;
                let dg = ((dst >> 8) & 0xFF) as f32;
                let db = (dst & 0xFF) as f32;
                let oa = (255.0 * a + da * inv).round() as u32;
                let or = (sr * a + dr * inv).round() as u32;
                let og = (sg * a + dg * inv).round() as u32;
                let ob = (sb * a + db * inv).round() as u32;
                self.px[i] =
                    (oa.min(255) << 24) | (or.min(255) << 16) | (og.min(255) << 8) | ob.min(255);
            }
        }
    }
}

fn mix(a: u32, b: u32, t: f32) -> u32 {
    let t = t.clamp(0.0, 1.0);
    let ch = |s: u32| {
        let x = ((a >> s) & 0xFF) as f32;
        let y = ((b >> s) & 0xFF) as f32;
        ((x + (y - x) * t).round() as u32).min(255) << s
    };
    ch(16) | ch(8) | ch(0)
}

/// Lighter version of a colour, for the island's hairline edge.
pub(crate) fn lighten(rgb: u32, by: f32) -> u32 {
    mix(rgb, 0xFFFFFF, by)
}

pub(crate) struct Dib {
    pub(crate) dc: HDC,
    bmp: HBITMAP,
    old: HGDIOBJ,
    pub(crate) bits: *mut u32,
}

impl Dib {
    pub(crate) fn new(w: i32, h: i32) -> Option<Dib> {
        // SAFETY: a top-down 32-bit DIB section selected into a memory DC;
        // both are released in Drop.
        unsafe {
            let dc = CreateCompatibleDC(None);
            if dc.is_invalid() {
                return None;
            }
            let bi = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: w,
                    biHeight: -h,
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB.0,
                    ..Default::default()
                },
                ..Default::default()
            };
            let mut bits: *mut c_void = std::ptr::null_mut();
            let Ok(bmp) = CreateDIBSection(Some(dc), &bi, DIB_RGB_COLORS, &mut bits, None, 0)
            else {
                let _ = DeleteDC(dc);
                return None;
            };
            if bits.is_null() {
                let _ = DeleteObject(HGDIOBJ(bmp.0));
                let _ = DeleteDC(dc);
                return None;
            }
            let old = SelectObject(dc, HGDIOBJ(bmp.0));
            Some(Dib {
                dc,
                bmp,
                old,
                bits: bits.cast(),
            })
        }
    }
}

impl Drop for Dib {
    fn drop(&mut self) {
        // SAFETY: undo `new` in reverse order.
        unsafe {
            SelectObject(self.dc, self.old);
            let _ = DeleteObject(HGDIOBJ(self.bmp.0));
            let _ = DeleteDC(self.dc);
        }
    }
}

pub(crate) fn label_font(px: i32) -> HFONT {
    // SAFETY: plain font creation; the caller deletes it.
    unsafe {
        CreateFontW(
            -px.max(9),
            0,
            0,
            0,
            500,
            0,
            0,
            0,
            DEFAULT_CHARSET,
            OUT_DEFAULT_PRECIS,
            CLIP_DEFAULT_PRECIS,
            ANTIALIASED_QUALITY,
            0,
            w!("Segoe UI Variable Text"),
        )
    }
}

/// Where the island body sits inside the window: left, top.
fn body_origin(m: &IslandModel, size: (i32, i32), body_w: f32, lift: f32) -> (f32, f32) {
    let bx = (size.0 as f32 - body_w) / 2.0;
    let by = size.1 as f32 - m.body_h() as f32 - m.dot_h as f32 / 2.0 + lift;
    (bx, by)
}

fn render(h: HWND) {
    let Some(snapshot) = with_state(h, |st| {
        (
            st.model.clone(),
            st.dots.clone(),
            st.body_w.x,
            st.opacity.x,
            st.lift.x,
            st.size,
            st.origin,
            st.hover,
        )
    }) else {
        return;
    };
    let (m, dots, body_w, opacity, lift, (w, hgt), origin, hover) = snapshot;
    if w <= 0 || hgt <= 0 {
        return;
    }
    let Some(dib) = Dib::new(w, hgt) else { return };
    let n = (w * hgt) as usize;
    // SAFETY: the DIB section holds exactly w*h 32-bit pixels and lives
    // until `dib` is dropped at the end of this function.
    let px = unsafe { std::slice::from_raw_parts_mut(dib.bits, n) };
    px.fill(0);
    let mut c = Canvas { px, w, h: hgt };
    let body_h = m.body_h() as f32;
    let (bx, by) = body_origin(&m, (w, hgt), body_w, lift);
    let bg_r = (m.bg_radius as f32).min(body_h / 2.0);
    // Island: a hairline edge, then the fill.
    c.rrect(
        bx,
        by,
        body_w,
        body_h,
        bg_r,
        lighten(m.bg_color, 0.14),
        0.95,
    );
    c.rrect(
        bx + 1.0,
        by + 1.0,
        body_w - 2.0,
        body_h - 2.0,
        (bg_r - 1.0).max(0.0),
        m.bg_color,
        0.94,
    );
    // Dots. Their x is relative to a body of target width; centre it in
    // the animated body so a growing island stays balanced.
    let shift = bx + (body_w - m.body_w() as f32) / 2.0;
    let dim = mix(m.dot_color, m.bg_color, 0.55);
    let dy = by + m.pad_y as f32;
    for (i, a) in dots.iter().enumerate() {
        let base = mix(dim, m.dot_color, a.seen.x);
        let mut col = mix(base, m.accent, a.focus.x);
        let dw = a.w.x.max(0.0);
        let r = (m.dot_radius as f32).min(m.dot_h as f32 / 2.0);
        if m.dots.get(i).is_some_and(|d| d.attention) {
            // A soft halo round it, then the dot itself in the attention colour.
            let halo = (m.dot_h as f32 * 0.45).max(2.0);
            c.rrect(
                shift + a.x.x - halo,
                dy - halo,
                dw + 2.0 * halo,
                m.dot_h as f32 + 2.0 * halo,
                r + halo,
                ATTENTION,
                0.32,
            );
            col = ATTENTION;
        }
        c.rrect(shift + a.x.x, dy, dw, m.dot_h as f32, r, col, 1.0);
    }
    // Hover label: the window title in a small pill above the island.
    let mut text_box: Option<RECT> = None;
    if let Some(i) = hover
        && let (Some(a), Some(d)) = (dots.get(i), m.dots.get(i))
        && !d.title.is_empty()
    {
        let mut text: Vec<u16> = d.title.encode_utf16().collect();
        let font = label_font(m.font_px);
        let pad = m.font_px * 3 / 4;
        let lh = m.label_h();
        // SAFETY: GDI text measuring on our own memory DC.
        let measured = unsafe {
            let of = SelectObject(dib.dc, HGDIOBJ(font.0));
            let mut calc = RECT {
                left: 0,
                top: 0,
                right: w,
                bottom: lh,
            };
            DrawTextW(
                dib.dc,
                &mut text,
                &mut calc,
                DT_CALCRECT | DT_SINGLELINE | DT_NOPREFIX,
            );
            SelectObject(dib.dc, of);
            calc.right - calc.left
        };
        let lw = (measured + 2 * pad).min(w - 4).max(m.font_px * 3);
        let cx = (shift + a.x.x + a.w.x / 2.0) as i32;
        let lx = (cx - lw / 2).clamp(2, (w - lw - 2).max(2));
        let ly = (by as i32 - m.label_gap() - lh).max(0);
        c.rrect(
            lx as f32,
            ly as f32,
            lw as f32,
            lh as f32,
            lh as f32 / 2.0,
            lighten(m.bg_color, 0.14),
            0.95,
        );
        c.rrect(
            lx as f32 + 1.0,
            ly as f32 + 1.0,
            lw as f32 - 2.0,
            lh as f32 - 2.0,
            lh as f32 / 2.0 - 1.0,
            m.bg_color,
            1.0,
        );
        let mut r = RECT {
            left: lx + pad,
            top: ly,
            right: lx + lw - pad,
            bottom: ly + lh,
        };
        // SAFETY: GDI text on our own memory DC; the font is deleted here.
        unsafe {
            let _ = GdiFlush();
            let of = SelectObject(dib.dc, HGDIOBJ(font.0));
            SetBkMode(dib.dc, TRANSPARENT);
            SetTextColor(dib.dc, COLORREF(0x00F2F2F2));
            DrawTextW(
                dib.dc,
                &mut text,
                &mut r,
                DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS | DT_NOPREFIX,
            );
            let _ = GdiFlush();
            SelectObject(dib.dc, of);
            let _ = DeleteObject(HGDIOBJ(font.0));
        }
        text_box = Some(r);
    } else {
        // Nothing to measure; nothing to free.
    }
    // GDI text clears the alpha byte of the pixels it touches; the label is
    // opaque there, so put the alpha back.
    if let Some(r) = text_box {
        // SAFETY: same buffer as above, GDI is done with it (GdiFlush).
        let px = unsafe { std::slice::from_raw_parts_mut(dib.bits, n) };
        for y in r.top.max(0)..r.bottom.min(hgt) {
            for x in r.left.max(0)..r.right.min(w) {
                if let Some(p) = px.get_mut((y * w + x) as usize) {
                    *p |= 0xFF00_0000;
                }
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

// -------------------------------------------------------------------- input

/// Dot under `x, y` (window coordinates); clicks in a gap pick the nearer dot.
fn hit(st: &State, x: i32, y: i32) -> Option<usize> {
    let m = &st.model;
    if st.dots.is_empty() {
        return None;
    }
    let (bx, by) = body_origin(m, st.size, st.body_w.x, 0.0);
    let body_h = m.body_h() as f32;
    let (fx, fy) = (x as f32, y as f32);
    if fy < by - 2.0 || fy > by + body_h + 2.0 || fx < bx - 2.0 || fx > bx + st.body_w.x + 2.0 {
        return None;
    }
    let shift = bx + (st.body_w.x - m.body_w() as f32) / 2.0;
    let rel = fx - shift;
    let half_gap = m.gap as f32 / 2.0;
    let mut best = 0;
    for (i, a) in st.dots.iter().enumerate() {
        if rel >= a.x.target - half_gap {
            best = i;
        }
        if rel < a.x.target + a.w.target + half_gap {
            break;
        }
    }
    Some(best)
}

unsafe extern "system" fn island_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    let x = (lp.0 & 0xFFFF) as i16 as i32;
    let y = ((lp.0 >> 16) & 0xFFFF) as i16 as i32;
    match msg {
        WM_MOUSEACTIVATE => return LRESULT(MA_NOACTIVATE),
        WM_TIMER if wp.0 == TICK_TIMER => {
            if !tick(hwnd) {
                with_state(hwnd, |st| st.ticking = false);
                // SAFETY: our own timer.
                let _ = unsafe { KillTimer(Some(hwnd), TICK_TIMER) };
            }
            return LRESULT(0);
        }
        WM_MOUSEMOVE => {
            let (changed, track) = with_state(hwnd, |st| {
                let h = hit(st, x, y);
                let changed = h != st.hover;
                st.hover = h;
                let track = !st.tracking;
                st.tracking = true;
                (changed, track)
            })
            .unwrap_or((false, false));
            if track {
                let mut t = TRACKMOUSEEVENT {
                    cbSize: size_of::<TRACKMOUSEEVENT>() as u32,
                    dwFlags: TME_LEAVE,
                    hwndTrack: hwnd,
                    dwHoverTime: 0,
                };
                // SAFETY: plain call on our own window.
                let _ = unsafe { TrackMouseEvent(&mut t) };
            }
            if changed {
                render(hwnd);
            }
            return LRESULT(0);
        }
        WM_MOUSELEAVE => {
            let changed = with_state(hwnd, |st| {
                st.tracking = false;
                st.hover.take().is_some()
            });
            if changed == Some(true) {
                render(hwnd);
            }
            return LRESULT(0);
        }
        WM_LBUTTONDOWN | WM_LBUTTONUP => {
            if std::env::var_os("STRIDER_DEBUG_OVERLAY").is_some() {
                eprintln!(
                    "island {} x={x} y={y}",
                    if msg == WM_LBUTTONDOWN { "down" } else { "up" }
                );
            }
            let event = with_state(hwnd, |st| {
                let h = hit(st, x, y);
                if msg == WM_LBUTTONDOWN {
                    st.pressed = h;
                    None
                } else {
                    match (st.pressed.take(), h) {
                        (Some(a), Some(b)) if a != b => {
                            Some(OverlayEvent::IndicatorDrag { from: a, to: b })
                        }
                        (_, Some(b)) => Some(OverlayEvent::IndicatorClick { column: b }),
                        _ => None,
                    }
                }
            })
            .flatten();
            // SAFETY: capture so a drag that ends outside still reports.
            unsafe {
                if msg == WM_LBUTTONDOWN {
                    SetCapture(hwnd);
                } else {
                    let _ = ReleaseCapture();
                }
            }
            if let Some(e) = event {
                dispatch(HostMsg::Overlay(e));
            }
            return LRESULT(0);
        }
        _ => {}
    }
    // SAFETY: default handling.
    unsafe { DefWindowProcW(hwnd, msg, wp, lp) }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn model(n: usize, focused: usize) -> IslandModel {
        IslandModel {
            dots: (0..n)
                .map(|i| IslandDot {
                    focused: i == focused,
                    on_screen: true,
                    title: format!("w{i}"),
                    attention: false,
                })
                .collect(),
            dot_w: 8,
            dot_h: 8,
            focus_w: 28,
            gap: 6,
            dot_radius: 4,
            bg_radius: 12,
            pad_x: 10,
            pad_y: 7,
            font_px: 12,
            accent: 0xF59E0B,
            bg_color: 0x1C1C1E,
            dot_color: 0x5C5C60,
        }
    }

    #[test]
    fn body_width_is_the_same_whichever_dot_is_focused() {
        assert_eq!(model(5, 0).body_w(), model(5, 4).body_w());
        assert_eq!(model(5, 0).body_w(), 20 + 4 * 14 + 28);
    }

    #[test]
    fn focused_dot_is_wider_and_dots_do_not_overlap() {
        let t = model(4, 2).targets();
        assert_eq!(t[2].1, 28.0);
        for w in t.windows(2) {
            assert!(w[0].0 + w[0].1 + 6.0 <= w[1].0 + 0.01);
        }
    }

    #[test]
    fn spring_settles_on_target_with_little_overshoot() {
        let mut s = Spring {
            x: 0.0,
            v: 0.0,
            target: 100.0,
        };
        let mut over = 0.0f32;
        for _ in 0..200 {
            s.step(0.004);
            over = over.max(s.x - 100.0);
        }
        assert!(s.settled(0.3), "x={} v={}", s.x, s.v);
        assert!(over < 3.0, "overshoot {over}");
    }

    #[test]
    fn rrect_is_opaque_inside_and_soft_at_the_corner() {
        let mut px = vec![0u32; 40 * 20];
        let mut c = Canvas {
            px: &mut px,
            w: 40,
            h: 20,
        };
        c.rrect(5.0, 5.0, 30.0, 10.0, 5.0, 0xFF0000, 1.0);
        assert_eq!(px[10 * 40 + 20] >> 24, 255);
        assert_eq!(px[0], 0);
        let corner = px[5 * 40 + 5] >> 24;
        assert!(corner < 255, "corner alpha {corner}");
    }

    #[test]
    fn mix_blends_channels() {
        assert_eq!(mix(0x000000, 0xFFFFFF, 0.0), 0x000000);
        assert_eq!(mix(0x000000, 0xFFFFFF, 1.0), 0xFFFFFF);
        assert_eq!(mix(0x000000, 0xFF0000, 0.5) >> 16, 128);
    }

    #[test]
    fn hit_picks_the_dot_under_the_pointer_and_the_nearer_one_in_gaps() {
        let m = model(3, 1);
        let size = (400, 60);
        let targets = m.targets();
        let st = State {
            dots: targets
                .iter()
                .map(|&(x, w)| DotAnim {
                    x: Spring::at(x),
                    w: Spring::at(w),
                    focus: Spring::at(0.0),
                    seen: Spring::at(1.0),
                })
                .collect(),
            body_w: Spring::at(m.body_w() as f32),
            opacity: Spring::at(1.0),
            lift: Spring::at(0.0),
            size,
            origin: (0, 0),
            hover: None,
            pressed: None,
            tracking: false,
            last: Instant::now(),
            ticking: false,
            model: m.clone(),
        };
        let (bx, by) = body_origin(&m, size, m.body_w() as f32, 0.0);
        let y = (by + m.body_h() as f32 / 2.0) as i32;
        let at = |rel: f32| hit(&st, (bx + rel) as i32, y);
        assert_eq!(at(targets[0].0 + 2.0), Some(0));
        assert_eq!(at(targets[1].0 + 10.0), Some(1));
        assert_eq!(at(targets[2].0 + 2.0), Some(2));
        // Above the island: nothing.
        assert_eq!(hit(&st, (bx + targets[0].0) as i32, 0), None);
    }
}
