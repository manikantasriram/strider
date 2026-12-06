//! The overview: the whole strip zoomed out, every window shown live (DWM
//! thumbnails, not screenshots). Arrows, typing or a click pick a window;
//! Esc, a click on empty space or switching away closes it.
//!
//! Thumbnails glide from where each window really is into the zoomed-out
//! layout (and the picked one glides back), with an ease that settles like a
//! spring. The backdrop fades with it. Picking or closing is reported to the
//! core as [`OverlayEvent::OverviewPick`] / [`OverlayEvent::OverviewClosed`].

use std::cell::RefCell;
use std::collections::HashMap;
use std::time::Instant;

use windows::Win32::Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::Graphics::Dwm::{
    DWM_THUMBNAIL_PROPERTIES, DWM_TNP_OPACITY, DWM_TNP_RECTDESTINATION,
    DWM_TNP_SOURCECLIENTAREAONLY, DWM_TNP_VISIBLE, DwmRegisterThumbnail, DwmUnregisterThumbnail,
    DwmUpdateThumbnailProperties,
};
use windows::Win32::Graphics::Gdi::{
    BeginPaint, CLEARTYPE_QUALITY, CLIP_DEFAULT_PRECIS, CreateFontW, CreatePen, CreateSolidBrush,
    DEFAULT_CHARSET, DT_CENTER, DT_END_ELLIPSIS, DT_NOPREFIX, DT_SINGLELINE, DT_VCENTER,
    DeleteObject, DrawTextW, EndPaint, FillRect, GetStockObject, HGDIOBJ, InvalidateRect,
    NULL_BRUSH, OUT_DEFAULT_PRECIS, PAINTSTRUCT, PS_SOLID, RoundRect, SelectObject, SetBkMode,
    SetTextColor, TRANSPARENT,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    VK_BACK, VK_DOWN, VK_ESCAPE, VK_LEFT, VK_RETURN, VK_RIGHT, VK_TAB, VK_UP,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, HWND_TOPMOST, KillTimer, LWA_ALPHA,
    RegisterClassW, SW_SHOW, SWP_SHOWWINDOW, SetLayeredWindowAttributes, SetTimer, SetWindowPos,
    ShowWindow, WA_INACTIVE, WM_ACTIVATE, WM_CHAR, WM_ERASEBKGND, WM_KEYDOWN, WM_LBUTTONUP,
    WM_MOUSEMOVE, WM_PAINT, WM_TIMER, WNDCLASSW, WS_EX_LAYERED, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
    WS_POPUP,
};
use windows::core::{BOOL, w};

use crate::host::{HostMsg, dispatch};
use crate::overlay::OverlayEvent;
use crate::{Rect, WinId};
use strider_layout::overview::{Dir, best_score, step_selection};

const TICK: usize = 1;
/// Opening and closing take this long; the ease settles inside it.
const OPEN_MS: f32 = 260.0;
const CLOSE_MS: f32 = 190.0;
const BACKDROP: u32 = 0x00141210; // 0x00BBGGRR: a deep blue-black

/// One window in the overview.
#[derive(Clone, Debug)]
pub struct OverviewItem {
    pub win: WinId,
    pub title: String,
    pub app: String,
    /// Where the window really is now (screen coordinates).
    pub from: Rect,
    /// Its tile in the overview (screen coordinates).
    pub to: Rect,
}

#[derive(Clone, Copy, PartialEq)]
enum Phase {
    Opening,
    Open,
    /// Closing; `Some` picks that window when done.
    Closing(Option<WinId>),
}

struct State {
    screen: Rect,
    items: Vec<OverviewItem>,
    thumbs: Vec<isize>,
    matches: Vec<bool>,
    selected: usize,
    filter: String,
    phase: Phase,
    t0: Instant,
    accent: u32,
    font_px: i32,
}

thread_local! {
    static STATES: RefCell<HashMap<isize, State>> = RefCell::new(HashMap::new());
}

fn with_state<R>(h: HWND, f: impl FnOnce(&mut State) -> R) -> Option<R> {
    STATES.with(|s| s.borrow_mut().get_mut(&(h.0 as isize)).map(f))
}

/// The overview window. Open with [`Overview::open`]; it closes itself.
#[derive(Default)]
pub struct Overview {
    hwnd: Option<HWND>,
}

impl Overview {
    /// Open over `screen` with `items`, `selected` highlighted. Returns false
    /// if the window could not be made.
    pub fn open(
        &mut self,
        screen: Rect,
        items: Vec<OverviewItem>,
        selected: usize,
        accent: u32,
        font_px: i32,
    ) -> bool {
        self.discard();
        // SAFETY: class registration (idempotent) and window creation.
        let hwnd = unsafe {
            let Ok(module) = GetModuleHandleW(None) else {
                return false;
            };
            let instance = HINSTANCE(module.0);
            let class = w!("StriderOverview");
            let wc = WNDCLASSW {
                hCursor: crate::arrow_cursor(),
                lpfnWndProc: Some(overview_proc),
                hInstance: instance,
                lpszClassName: class,
                ..Default::default()
            };
            RegisterClassW(&wc);
            let ex = WS_EX_TOOLWINDOW | WS_EX_TOPMOST | WS_EX_LAYERED;
            match CreateWindowExW(
                ex,
                class,
                w!("Strider overview"),
                WS_POPUP,
                screen.x,
                screen.y,
                screen.w,
                screen.h,
                None,
                None,
                Some(instance),
                None,
            ) {
                Ok(h) => h,
                Err(_) => return false,
            }
        };
        let mut thumbs = Vec::with_capacity(items.len());
        for it in &items {
            // SAFETY: registering a live thumbnail of another top-level window
            // onto our own; unregistered when the overview goes.
            let t = unsafe { DwmRegisterThumbnail(hwnd, crate::window::hwnd(it.win)) }.unwrap_or(0);
            thumbs.push(t);
        }
        let n = items.len();
        STATES.with(|s| {
            s.borrow_mut().insert(
                hwnd.0 as isize,
                State {
                    screen,
                    items,
                    thumbs,
                    matches: vec![true; n],
                    selected: selected.min(n.saturating_sub(1)),
                    filter: String::new(),
                    phase: Phase::Opening,
                    t0: Instant::now(),
                    accent,
                    font_px,
                },
            )
        });
        // SAFETY: our own window: start transparent, show topmost, take focus
        // (keys go to the overview), start the animation timer.
        unsafe {
            let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 0, LWA_ALPHA);
            let _ = SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                screen.x,
                screen.y,
                screen.w,
                screen.h,
                SWP_SHOWWINDOW,
            );
            let _ = ShowWindow(hwnd, SW_SHOW);
            SetTimer(Some(hwnd), TICK, 8, None);
        }
        crate::position::focus(WinId(hwnd.0 as isize));
        step(hwnd);
        self.hwnd = Some(hwnd);
        true
    }

    /// Close (animated) without picking.
    pub fn close(&mut self) {
        if let Some(h) = self.hwnd {
            begin_close(h, None);
        }
    }

    /// True while the overview is on screen (opening, open or closing).
    pub fn is_open(&self) -> bool {
        self.hwnd.is_some_and(|h| with_state(h, |_| ()).is_some())
    }

    /// The selected window (for tests and logs).
    pub fn selected(&self) -> Option<WinId> {
        let h = self.hwnd?;
        with_state(h, |st| st.items.get(st.selected).map(|i| i.win)).flatten()
    }

    /// Forget a window that has finished closing (or tear it down now).
    fn discard(&mut self) {
        if let Some(h) = self.hwnd.take() {
            teardown(h);
        }
    }
}

impl Drop for Overview {
    fn drop(&mut self) {
        self.discard();
    }
}

fn teardown(h: HWND) {
    let thumbs = STATES
        .with(|s| s.borrow_mut().remove(&(h.0 as isize)))
        .map(|st| st.thumbs)
        .unwrap_or_default();
    for t in thumbs {
        if t != 0 {
            // SAFETY: thumbnails we registered.
            let _ = unsafe { DwmUnregisterThumbnail(t) };
        }
    }
    // SAFETY: our own window, destroyed once.
    let _ = unsafe { DestroyWindow(h) };
}

/// Fast start, gentle stop, with a hint of spring at the end.
fn ease(p: f32) -> f32 {
    let p = p.clamp(0.0, 1.0);
    let base = 1.0 - (1.0 - p).powi(3);
    base + (p * std::f32::consts::PI).sin() * 0.04 * (1.0 - p)
}

fn lerp_rect(a: Rect, b: Rect, t: f32) -> Rect {
    let l = |x: i32, y: i32| (x as f32 + (y - x) as f32 * t).round() as i32;
    Rect::new(
        l(a.x, b.x),
        l(a.y, b.y),
        l(a.w, b.w).max(1),
        l(a.h, b.h).max(1),
    )
}

fn set_thumb(t: isize, r: Rect, origin: Rect, opacity: u8) {
    if t == 0 {
        return;
    }
    let props = DWM_THUMBNAIL_PROPERTIES {
        dwFlags: DWM_TNP_RECTDESTINATION
            | DWM_TNP_VISIBLE
            | DWM_TNP_OPACITY
            | DWM_TNP_SOURCECLIENTAREAONLY,
        rcDestination: RECT {
            left: r.x - origin.x,
            top: r.y - origin.y,
            right: r.x - origin.x + r.w,
            bottom: r.y - origin.y + r.h,
        },
        opacity,
        fVisible: BOOL(1),
        fSourceClientAreaOnly: BOOL(0),
        ..Default::default()
    };
    // SAFETY: a thumbnail we registered.
    let _ = unsafe { DwmUpdateThumbnailProperties(t, &props) };
}

/// One animation step; returns false when nothing is moving any more.
fn step(h: HWND) -> bool {
    let Some((phase, p, alpha, done_pick)) = with_state(h, |st| {
        let ms = st.t0.elapsed().as_secs_f32() * 1000.0;
        match st.phase {
            Phase::Opening => {
                let p = (ms / OPEN_MS).min(1.0);
                let e = ease(p);
                for (i, it) in st.items.iter().enumerate() {
                    let op = if st.matches[i] { 255 } else { 90 };
                    set_thumb(st.thumbs[i], lerp_rect(it.from, it.to, e), st.screen, op);
                }
                if p >= 1.0 {
                    st.phase = Phase::Open;
                }
                (Phase::Opening, p, (244.0 * p.min(1.0)) as u8, None)
            }
            Phase::Open => (Phase::Open, 1.0, 244, None),
            Phase::Closing(pick) => {
                let p = (ms / CLOSE_MS).min(1.0);
                let e = ease(p);
                for (i, it) in st.items.iter().enumerate() {
                    let back = Some(it.win) == pick;
                    let r = if back {
                        lerp_rect(it.to, it.from, e)
                    } else {
                        it.to
                    };
                    let op = if back { 255 } else { (255.0 * (1.0 - p)) as u8 };
                    set_thumb(st.thumbs[i], r, st.screen, op);
                }
                (
                    Phase::Closing(pick),
                    p,
                    (244.0 * (1.0 - p)) as u8,
                    if p >= 1.0 { Some(pick) } else { None },
                )
            }
        }
    }) else {
        return false;
    };
    // SAFETY: our own layered window.
    unsafe {
        let _ = SetLayeredWindowAttributes(h, COLORREF(0), alpha, LWA_ALPHA);
    }
    if phase == Phase::Opening && p >= 1.0 {
        // Settled: draw titles, the selection ring and the filter line.
        // SAFETY: repaint our own window.
        let _ = unsafe { InvalidateRect(Some(h), None, true) };
    }
    if let Some(pick) = done_pick {
        teardown(h);
        dispatch(HostMsg::Overlay(match pick {
            Some(win) => OverlayEvent::OverviewPick { win },
            None => OverlayEvent::OverviewClosed,
        }));
        return false;
    }
    !matches!(phase, Phase::Open)
}

fn begin_close(h: HWND, pick: Option<WinId>) {
    let started = with_state(h, |st| {
        if matches!(st.phase, Phase::Closing(_)) {
            return false;
        }
        st.phase = Phase::Closing(pick);
        st.t0 = Instant::now();
        true
    });
    if started == Some(true) {
        // SAFETY: repaint (drop the labels) and run the closing animation.
        unsafe {
            let _ = InvalidateRect(Some(h), None, true);
            SetTimer(Some(h), TICK, 8, None);
        }
    }
}

/// Recompute which items match the filter and select the best match.
fn refilter(st: &mut State) {
    let mut best: Option<(i32, usize)> = None;
    for (i, it) in st.items.iter().enumerate() {
        let score = best_score(&st.filter, &[&it.title, &it.app]);
        st.matches[i] = score.is_some();
        if let Some(sc) = score
            && best.is_none_or(|(b, _)| sc > b)
        {
            best = Some((sc, i));
        }
    }
    if !st.filter.is_empty()
        && let Some((_, i)) = best
    {
        st.selected = i;
    }
    for (i, it) in st.items.iter().enumerate() {
        set_thumb(
            st.thumbs[i],
            it.to,
            st.screen,
            if st.matches[i] { 255 } else { 70 },
        );
    }
}

fn font(px: i32, weight: i32) -> windows::Win32::Graphics::Gdi::HFONT {
    // SAFETY: plain font creation; the caller deletes it.
    unsafe {
        CreateFontW(
            -px.max(9),
            0,
            0,
            0,
            weight,
            0,
            0,
            0,
            DEFAULT_CHARSET,
            OUT_DEFAULT_PRECIS,
            CLIP_DEFAULT_PRECIS,
            CLEARTYPE_QUALITY,
            0,
            w!("Segoe UI Variable Text"),
        )
    }
}

fn colorref(rgb: u32) -> COLORREF {
    COLORREF(((rgb & 0xFF) << 16) | (rgb & 0xFF00) | ((rgb >> 16) & 0xFF))
}

fn paint(h: HWND) {
    let mut ps = PAINTSTRUCT::default();
    // SAFETY: standard paint cycle on our own window; every GDI object made
    // here is deleted here.
    unsafe {
        let hdc = BeginPaint(h, &mut ps);
        let bg = CreateSolidBrush(COLORREF(BACKDROP));
        FillRect(hdc, &ps.rcPaint, bg);
        let _ = DeleteObject(HGDIOBJ(bg.0));
        with_state(h, |st| {
            if st.phase != Phase::Open {
                return;
            }
            SetBkMode(hdc, TRANSPARENT);
            let o = st.screen;
            // Filter line at the top.
            let big = font(st.font_px * 3 / 2, 500);
            let ob = SelectObject(hdc, HGDIOBJ(big.0));
            SetTextColor(hdc, COLORREF(0x00F2F2F2));
            let line = if st.filter.is_empty() {
                "Type to find a window · arrows to move · Enter to open · Esc to close".to_string()
            } else {
                let n = st.matches.iter().filter(|m| **m).count();
                format!(
                    "“{}” · {n} match{}",
                    st.filter,
                    if n == 1 { "" } else { "es" }
                )
            };
            let mut text: Vec<u16> = line.encode_utf16().collect();
            let mut r = RECT {
                left: 0,
                top: st.font_px * 2,
                right: o.w,
                bottom: st.font_px * 5,
            };
            DrawTextW(
                hdc,
                &mut text,
                &mut r,
                DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_NOPREFIX,
            );
            SelectObject(hdc, ob);
            let _ = DeleteObject(HGDIOBJ(big.0));
            // Titles under the tiles.
            let small = font(st.font_px, 500);
            let os = SelectObject(hdc, HGDIOBJ(small.0));
            for (i, it) in st.items.iter().enumerate() {
                let tr = it.to;
                SetTextColor(
                    hdc,
                    if st.matches[i] {
                        COLORREF(0x00E8E8E8)
                    } else {
                        COLORREF(0x00606060)
                    },
                );
                let label = if it.title.is_empty() {
                    it.app.clone()
                } else {
                    it.title.clone()
                };
                let mut text: Vec<u16> = label.encode_utf16().collect();
                let mut r = RECT {
                    left: tr.x - o.x,
                    top: tr.y - o.y + tr.h + st.font_px / 2,
                    right: tr.x - o.x + tr.w,
                    bottom: tr.y - o.y + tr.h + st.font_px * 2,
                };
                DrawTextW(
                    hdc,
                    &mut text,
                    &mut r,
                    DT_CENTER | DT_SINGLELINE | DT_END_ELLIPSIS | DT_NOPREFIX,
                );
            }
            SelectObject(hdc, os);
            let _ = DeleteObject(HGDIOBJ(small.0));
            // Selection ring.
            if let Some(it) = st.items.get(st.selected) {
                let t = (st.font_px / 4).max(3);
                let pen = CreatePen(PS_SOLID, t, colorref(st.accent));
                let op = SelectObject(hdc, HGDIOBJ(pen.0));
                let obr = SelectObject(hdc, GetStockObject(NULL_BRUSH));
                let r = it.to;
                let pad = t + 2;
                let _ = RoundRect(
                    hdc,
                    r.x - o.x - pad,
                    r.y - o.y - pad,
                    r.x - o.x + r.w + pad,
                    r.y - o.y + r.h + pad,
                    st.font_px,
                    st.font_px,
                );
                SelectObject(hdc, op);
                SelectObject(hdc, obr);
                let _ = DeleteObject(HGDIOBJ(pen.0));
            }
        });
        let _ = EndPaint(h, &ps);
    }
}

fn hit(st: &State, x: i32, y: i32) -> Option<usize> {
    let (sx, sy) = (x + st.screen.x, y + st.screen.y);
    st.items.iter().position(|it| {
        sx >= it.to.x && sx < it.to.x + it.to.w && sy >= it.to.y && sy < it.to.y + it.to.h
    })
}

unsafe extern "system" fn overview_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    match msg {
        WM_TIMER if wp.0 == TICK => {
            if !step(hwnd) && with_state(hwnd, |_| ()).is_some() {
                // SAFETY: our own timer.
                let _ = unsafe { KillTimer(Some(hwnd), TICK) };
            }
            return LRESULT(0);
        }
        WM_ERASEBKGND => return LRESULT(1),
        WM_PAINT => {
            paint(hwnd);
            return LRESULT(0);
        }
        WM_KEYDOWN => {
            let vk = wp.0 as u16;
            let action = with_state(hwnd, |st| {
                if st.phase != Phase::Open {
                    return (false, None, false);
                }
                let dir = match vk {
                    x if x == VK_LEFT.0 => Some(Dir::Left),
                    x if x == VK_RIGHT.0 => Some(Dir::Right),
                    x if x == VK_UP.0 => Some(Dir::Up),
                    x if x == VK_DOWN.0 => Some(Dir::Down),
                    _ => None,
                };
                if let Some(d) = dir {
                    let rects: Vec<Rect> = st.items.iter().map(|i| i.to).collect();
                    let m = st.matches.clone();
                    st.selected = step_selection(&rects, st.selected, d, |i| m[i]);
                    return (true, None, false);
                }
                if vk == VK_TAB.0 {
                    let n = st.items.len();
                    for k in 1..=n {
                        let i = (st.selected + k) % n;
                        if st.matches[i] {
                            st.selected = i;
                            break;
                        }
                    }
                    return (true, None, false);
                }
                if vk == VK_RETURN.0 {
                    let pick = st
                        .items
                        .get(st.selected)
                        .filter(|_| st.matches[st.selected])
                        .map(|i| i.win);
                    return (false, pick, pick.is_some());
                }
                if vk == VK_ESCAPE.0 {
                    if !st.filter.is_empty() {
                        st.filter.clear();
                        refilter(st);
                        return (true, None, false);
                    }
                    return (false, None, true);
                }
                if vk == VK_BACK.0 {
                    st.filter.pop();
                    refilter(st);
                    return (true, None, false);
                }
                (false, None, false)
            })
            .unwrap_or((false, None, false));
            match action {
                (true, _, _) => {
                    // SAFETY: repaint our own window.
                    let _ = unsafe { InvalidateRect(Some(hwnd), None, true) };
                }
                (_, pick, true) => begin_close(hwnd, pick),
                _ => {}
            }
            return LRESULT(0);
        }
        WM_CHAR => {
            let c = char::from_u32(wp.0 as u32).unwrap_or('\0');
            if !c.is_control() {
                let changed = with_state(hwnd, |st| {
                    if st.phase != Phase::Open {
                        return false;
                    }
                    st.filter.push(c);
                    refilter(st);
                    true
                });
                if changed == Some(true) {
                    // SAFETY: repaint our own window.
                    let _ = unsafe { InvalidateRect(Some(hwnd), None, true) };
                }
            }
            return LRESULT(0);
        }
        WM_MOUSEMOVE => {
            let (x, y) = (
                (lp.0 & 0xFFFF) as i16 as i32,
                ((lp.0 >> 16) & 0xFFFF) as i16 as i32,
            );
            let moved = with_state(hwnd, |st| match hit(st, x, y) {
                Some(i) if st.phase == Phase::Open && i != st.selected && st.matches[i] => {
                    st.selected = i;
                    true
                }
                _ => false,
            });
            if moved == Some(true) {
                // SAFETY: repaint our own window.
                let _ = unsafe { InvalidateRect(Some(hwnd), None, true) };
            }
            return LRESULT(0);
        }
        WM_LBUTTONUP => {
            let (x, y) = (
                (lp.0 & 0xFFFF) as i16 as i32,
                ((lp.0 >> 16) & 0xFFFF) as i16 as i32,
            );
            let pick = with_state(hwnd, |st| hit(st, x, y).map(|i| st.items[i].win)).flatten();
            begin_close(hwnd, pick);
            return LRESULT(0);
        }
        WM_ACTIVATE if (wp.0 & 0xFFFF) as u32 == WA_INACTIVE => {
            // Switched away (Alt-Tab, a click elsewhere): close quietly.
            begin_close(hwnd, None);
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

    #[test]
    fn ease_starts_at_zero_ends_at_one_and_never_runs_wild() {
        assert!(ease(0.0).abs() < 1e-6);
        assert!((ease(1.0) - 1.0).abs() < 1e-6);
        for i in 0..=100 {
            let e = ease(i as f32 / 100.0);
            assert!((-0.01..=1.06).contains(&e), "{e}");
        }
    }

    #[test]
    fn lerp_rect_goes_from_start_to_end() {
        let a = Rect::new(0, 0, 100, 100);
        let b = Rect::new(200, 100, 50, 50);
        assert_eq!(lerp_rect(a, b, 0.0), a);
        assert_eq!(lerp_rect(a, b, 1.0), b);
        assert_eq!(lerp_rect(a, b, 0.5), Rect::new(100, 50, 75, 75));
    }
}
