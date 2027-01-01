//! Strider's own on-screen overlays (ChainYourMac parity):
//! - [`Border`]: a coloured rounded ring around the focused window.
//! - [`Dims`]: a translucent dark layer over every inactive tiled window.
//! - [`Indicator`]: the strip scroller at the bottom of the screen. Click a
//!   block to jump there, drag a block to reorder.
//! - [`TabBars`]: the tab strip above a tabbed column. Click a tab to switch.
//!
//! All overlays are our own windows: tool windows (not in Alt-Tab or the
//! taskbar) that never take focus. Border and dims let clicks pass through
//! to the app underneath.

use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::c_void;

use windows::Win32::Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::Graphics::Gdi::{
    BeginPaint, CombineRgn, CreateFontW, CreatePen, CreateRectRgn, CreateRoundRectRgn,
    CreateSolidBrush, DT_CENTER, DT_END_ELLIPSIS, DT_SINGLELINE, DT_VCENTER, DeleteObject,
    DrawTextW, EndPaint, FillRect, GetStockObject, HGDIOBJ, InvalidateRect, NULL_BRUSH,
    PAINTSTRUCT, PS_SOLID, RGN_DIFF, RoundRect, SelectObject, SetBkMode, SetTextColor,
    SetWindowRgn, TRANSPARENT,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, ReleaseCapture, SetCapture, VK_CONTROL, VK_LBUTTON, VK_MENU, VK_SHIFT,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DI_NORMAL, DefWindowProcW, DestroyWindow, DrawIconEx, GCLP_HICONSM,
    GW_HWNDPREV, GWL_EXSTYLE, GetClassLongPtrW, GetWindow, GetWindowLongPtrW, HICON, HWND_TOP,
    HWND_TOPMOST, ICON_SMALL2, LWA_ALPHA, LWA_COLORKEY, RegisterClassW, SMTO_ABORTIFHUNG, SW_HIDE,
    SWP_NOACTIVATE, SWP_NOOWNERZORDER, SWP_SHOWWINDOW, SendMessageTimeoutW,
    SetLayeredWindowAttributes, SetWindowPos, ShowWindow, WM_GETICON, WM_LBUTTONDOWN, WM_LBUTTONUP,
    WM_MOUSEACTIVATE, WM_PAINT, WNDCLASSW, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
};
use windows::core::w;

use crate::host::{HostMsg, dispatch};
use crate::window::hwnd as to_hwnd;
use crate::{Insets, Rect, WinId};

/// Things the user did on an overlay, delivered to the core as `HostMsg::Overlay`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OverlayEvent {
    /// Clicked block `column` on the strip indicator.
    IndicatorClick { column: usize },
    /// Dragged block `from` and dropped it on block `to`.
    IndicatorDrag { from: usize, to: usize },
    /// Clicked tab `tab` of tabbed column `column`.
    TabClick { column: usize, tab: usize },
    /// Picked a window in the overview (or jump search).
    OverviewPick { win: WinId },
    /// Closed the overview (or jump search) without picking.
    OverviewClosed,
}

/// Magenta: painted pixels of this colour become fully transparent.
const KEY: u32 = 0x00FF00FF;
const MA_NOACTIVATE: isize = 3;

fn colorref(rgb: u32) -> COLORREF {
    // 0xRRGGBB -> COLORREF 0x00BBGGRR
    COLORREF(((rgb & 0xFF) << 16) | (rgb & 0xFF00) | ((rgb >> 16) & 0xFF))
}

#[derive(Clone, Debug)]
pub struct IndicatorBlock {
    pub x: i32,
    pub w: i32,
    pub focused: bool,
    pub pinned: bool,
    /// Window whose icon to draw (the column's active window).
    pub win: WinId,
}

#[derive(Clone, Debug, Default)]
pub struct IndicatorModel {
    /// Blocks in indicator coordinates (already scaled to fit).
    pub blocks: Vec<IndicatorBlock>,
    /// Visible part of the strip, in indicator coordinates.
    pub view_x: i32,
    pub view_w: i32,
    pub accent: u32,
    /// Draw app icons inside wide blocks (off = plain blocks, like ChainYourMac).
    pub icons: bool,
    /// Height of every block (blocks vary in width only).
    pub block_h: i32,
    pub block_radius: i32,
    pub bg_radius: i32,
    /// 0xRRGGBB.
    pub bg_color: u32,
    pub block_color: u32,
}

#[derive(Clone, Debug, Default)]
pub struct TabModel {
    pub column: usize,
    pub titles: Vec<String>,
    pub active: usize,
    pub accent: u32,
}

enum Paint {
    Solid(u32),
    Indicator(IndicatorModel, Option<usize>),
    Tabs(TabModel),
}

thread_local! {
    static PAINT: RefCell<HashMap<isize, Paint>> = RefCell::new(HashMap::new());
}

fn paint_of<R>(h: HWND, f: impl FnOnce(&mut Paint) -> R) -> Option<R> {
    PAINT.with(|p| p.borrow_mut().get_mut(&(h.0 as isize)).map(f))
}

pub(crate) fn small_icon(win: WinId) -> Option<HICON> {
    let h = to_hwnd(win);
    let mut out: usize = 0;
    // SAFETY: a timeout-guarded query; a hung app makes it give up after 30 ms.
    unsafe {
        let r = SendMessageTimeoutW(
            h,
            WM_GETICON,
            WPARAM(ICON_SMALL2 as usize),
            LPARAM(0),
            SMTO_ABORTIFHUNG,
            30,
            Some(&mut out),
        );
        if r.0 != 0 && out != 0 {
            return Some(HICON(out as *mut c_void));
        }
        let c = GetClassLongPtrW(h, GCLP_HICONSM);
        (c != 0).then_some(HICON(c as *mut c_void))
    }
}

unsafe extern "system" fn overlay_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    match msg {
        WM_MOUSEACTIVATE => return LRESULT(MA_NOACTIVATE),
        WM_PAINT => {
            let mut ps = PAINTSTRUCT::default();
            // SAFETY: standard paint cycle on our own window.
            let hdc = unsafe { BeginPaint(hwnd, &mut ps) };
            paint_of(hwnd, |p| unsafe { draw(hdc, &ps.rcPaint, p) });
            // SAFETY: matches BeginPaint.
            let _ = unsafe { EndPaint(hwnd, &ps) };
            return LRESULT(0);
        }
        WM_LBUTTONDOWN | WM_LBUTTONUP => {
            let x = (lp.0 & 0xFFFF) as i16 as i32;
            if std::env::var_os("STRIDER_DEBUG_OVERLAY").is_some() {
                eprintln!(
                    "overlay {} x={x}",
                    if msg == WM_LBUTTONDOWN { "down" } else { "up" }
                );
            }
            let event = paint_of(hwnd, |p| match p {
                Paint::Indicator(m, pressed) => {
                    let hit = m
                        .blocks
                        .iter()
                        .position(|b| x >= b.x && x < b.x + b.w.max(6));
                    if msg == WM_LBUTTONDOWN {
                        *pressed = hit;
                        None
                    } else {
                        let from = pressed.take();
                        match (from, hit) {
                            (Some(a), Some(b)) if a != b => {
                                Some(OverlayEvent::IndicatorDrag { from: a, to: b })
                            }
                            (_, Some(b)) => Some(OverlayEvent::IndicatorClick { column: b }),
                            _ => None,
                        }
                    }
                }
                Paint::Tabs(t) if msg == WM_LBUTTONUP && !t.titles.is_empty() => {
                    let mut rc = RECT::default();
                    // SAFETY: plain query of our own window.
                    let _ = unsafe {
                        windows::Win32::UI::WindowsAndMessaging::GetClientRect(hwnd, &mut rc)
                    };
                    let each = (rc.right / t.titles.len() as i32).max(1);
                    Some(OverlayEvent::TabClick {
                        column: t.column,
                        tab: ((x / each) as usize).min(t.titles.len() - 1),
                    })
                }
                _ => None,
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

/// Draw one overlay. All GDI objects created here are deleted here.
unsafe fn draw(hdc: windows::Win32::Graphics::Gdi::HDC, rc: &RECT, p: &Paint) {
    unsafe {
        match p {
            Paint::Solid(rgb) => {
                let b = CreateSolidBrush(colorref(*rgb));
                FillRect(hdc, rc, b);
                let _ = DeleteObject(HGDIOBJ(b.0));
            }
            Paint::Indicator(m, _) => {
                let key = CreateSolidBrush(COLORREF(KEY));
                FillRect(hdc, rc, key);
                let _ = DeleteObject(HGDIOBJ(key.0));
                let w = rc.right;
                let h = rc.bottom;
                // Sizes scale with the pill height (DPI-aware): ChainYourMac
                // look — dark pill, grey rounded blocks, the focused block in
                // the accent colour, a white rounded outline round the view.
                // Slim upright blocks of one fixed size (10x16 at 100 %),
                // centred — the ChainYourMac scroller look.
                let bh = if m.block_h > 0 {
                    m.block_h
                } else {
                    h * 16 / 28
                };
                let inset = ((h - bh) / 2).max(2);
                let r_pill = m.bg_radius.max(0);
                let r_block = m.block_radius.max(0);
                let bg = CreateSolidBrush(colorref(m.bg_color));
                let edge = CreatePen(PS_SOLID, 1, colorref(0x3C3C40));
                let ob = SelectObject(hdc, HGDIOBJ(bg.0));
                let op = SelectObject(hdc, HGDIOBJ(edge.0));
                let _ = RoundRect(hdc, 0, 0, w, h, r_pill * 2, r_pill * 2);
                for b in &m.blocks {
                    let fill = if b.focused { m.accent } else { m.block_color };
                    let br = CreateSolidBrush(colorref(fill));
                    let none = CreatePen(PS_SOLID, 1, colorref(fill));
                    SelectObject(hdc, HGDIOBJ(br.0));
                    SelectObject(hdc, HGDIOBJ(none.0));
                    let _ = RoundRect(
                        hdc,
                        b.x,
                        inset,
                        b.x + b.w.max(3),
                        h - inset,
                        r_block * 2,
                        r_block * 2,
                    );
                    SelectObject(hdc, HGDIOBJ(bg.0));
                    SelectObject(hdc, HGDIOBJ(edge.0));
                    let _ = DeleteObject(HGDIOBJ(br.0));
                    let _ = DeleteObject(HGDIOBJ(none.0));
                    if m.icons {
                        let size = (h - 2 * inset - 4).min(b.w - 4);
                        if size >= 12
                            && let Some(icon) = small_icon(b.win)
                        {
                            let _ = DrawIconEx(
                                hdc,
                                b.x + (b.w - size) / 2,
                                (h - size) / 2,
                                icon,
                                size,
                                size,
                                0,
                                None,
                                DI_NORMAL,
                            );
                        }
                    }
                }
                // Viewport: white rounded outline round the visible part.
                let stroke = (h / 14).max(2);
                let white = CreatePen(PS_SOLID, stroke, colorref(0xF2F2F2));
                SelectObject(hdc, GetStockObject(NULL_BRUSH));
                SelectObject(hdc, HGDIOBJ(white.0));
                let vi = (inset - stroke - 1).max(1);
                let _ = RoundRect(
                    hdc,
                    m.view_x,
                    vi,
                    m.view_x + m.view_w.max(8),
                    h - vi,
                    (r_block + 2) * 2,
                    (r_block + 2) * 2,
                );
                SelectObject(hdc, ob);
                SelectObject(hdc, op);
                let _ = DeleteObject(HGDIOBJ(white.0));
                let _ = DeleteObject(HGDIOBJ(bg.0));
                let _ = DeleteObject(HGDIOBJ(edge.0));
            }
            Paint::Tabs(t) => {
                let bg = CreateSolidBrush(colorref(0x202024));
                FillRect(hdc, rc, bg);
                let _ = DeleteObject(HGDIOBJ(bg.0));
                if t.titles.is_empty() {
                    return;
                }
                let font = CreateFontW(
                    -(rc.bottom * 45 / 100).max(10),
                    0,
                    0,
                    0,
                    500,
                    0,
                    0,
                    0,
                    windows::Win32::Graphics::Gdi::DEFAULT_CHARSET,
                    windows::Win32::Graphics::Gdi::OUT_DEFAULT_PRECIS,
                    windows::Win32::Graphics::Gdi::CLIP_DEFAULT_PRECIS,
                    windows::Win32::Graphics::Gdi::CLEARTYPE_QUALITY,
                    0,
                    w!("Segoe UI"),
                );
                let of = SelectObject(hdc, HGDIOBJ(font.0));
                SetBkMode(hdc, TRANSPARENT);
                let each = rc.right / t.titles.len() as i32;
                for (i, title) in t.titles.iter().enumerate() {
                    let mut cell = RECT {
                        left: i as i32 * each + 2,
                        top: 2,
                        right: (i as i32 + 1) * each - 2,
                        bottom: rc.bottom - 2,
                    };
                    if i == t.active {
                        let a = CreateSolidBrush(colorref(0x3A3A40));
                        FillRect(hdc, &cell, a);
                        let _ = DeleteObject(HGDIOBJ(a.0));
                        let line = CreateSolidBrush(colorref(t.accent));
                        FillRect(
                            hdc,
                            &RECT {
                                left: cell.left,
                                top: cell.bottom - 2,
                                right: cell.right,
                                bottom: cell.bottom,
                            },
                            line,
                        );
                        let _ = DeleteObject(HGDIOBJ(line.0));
                    }
                    SetTextColor(
                        hdc,
                        colorref(if i == t.active { 0xFFFFFF } else { 0xA8A8B0 }),
                    );
                    let mut text: Vec<u16> = title.encode_utf16().collect();
                    cell.left += 6;
                    cell.right -= 6;
                    DrawTextW(
                        hdc,
                        &mut text,
                        &mut cell,
                        DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS,
                    );
                }
                SelectObject(hdc, of);
                let _ = DeleteObject(HGDIOBJ(font.0));
            }
        }
    }
}

/// One overlay window.
struct OverlayWin {
    hwnd: HWND,
}

impl OverlayWin {
    fn new(click_through: bool, topmost: bool, paint: Paint) -> Option<OverlayWin> {
        // SAFETY: class registration (idempotent) and window creation.
        unsafe {
            let module = GetModuleHandleW(None).ok()?;
            let instance = HINSTANCE(module.0);
            let class = w!("StriderOverlay");
            let wc = WNDCLASSW {
                hCursor: crate::arrow_cursor(),
                lpfnWndProc: Some(overlay_proc),
                hInstance: instance,
                lpszClassName: class,
                ..Default::default()
            };
            RegisterClassW(&wc);
            let mut ex = WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
            if click_through {
                ex |= WS_EX_TRANSPARENT;
            }
            if topmost {
                ex |= WS_EX_TOPMOST;
            }
            let hwnd = CreateWindowExW(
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
            .ok()?;
            PAINT.with(|p| p.borrow_mut().insert(hwnd.0 as isize, paint));
            Some(OverlayWin { hwnd })
        }
    }

    fn set_alpha(&self, alpha: u8, color_key: bool) {
        let flags = if color_key {
            LWA_ALPHA | LWA_COLORKEY
        } else {
            LWA_ALPHA
        };
        // SAFETY: our own layered window.
        let _ = unsafe { SetLayeredWindowAttributes(self.hwnd, COLORREF(KEY), alpha, flags) };
    }

    /// Move/resize and show, placed just above `above` in z-order (or at the
    /// top of the non-topmost band, or topmost).
    fn place(&self, r: Rect, z: Option<HWND>) {
        // SAFETY: our own window; NOACTIVATE so focus never moves.
        unsafe {
            let flags = SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOOWNERZORDER;
            let _ = SetWindowPos(self.hwnd, z, r.x, r.y, r.w, r.h, flags);
        }
    }

    fn set_region(&self, outer: Rect, ring: Option<i32>, radius: i32) {
        // SAFETY: regions are created here; SetWindowRgn takes ownership of
        // the final one, and the temporary ones are deleted.
        unsafe {
            let rgn = CreateRoundRectRgn(0, 0, outer.w + 1, outer.h + 1, radius * 2, radius * 2);
            if let Some(t) = ring {
                let inner = CreateRoundRectRgn(
                    t,
                    t,
                    outer.w - t + 1,
                    outer.h - t + 1,
                    (radius - t).max(0) * 2,
                    (radius - t).max(0) * 2,
                );
                let ring_rgn = CreateRectRgn(0, 0, 0, 0);
                CombineRgn(Some(ring_rgn), Some(rgn), Some(inner), RGN_DIFF);
                let _ = DeleteObject(HGDIOBJ(rgn.0));
                let _ = DeleteObject(HGDIOBJ(inner.0));
                SetWindowRgn(self.hwnd, Some(ring_rgn), true);
            } else {
                SetWindowRgn(self.hwnd, Some(rgn), true);
            }
        }
    }

    fn set_paint(&self, paint: Paint) {
        PAINT.with(|p| p.borrow_mut().insert(self.hwnd.0 as isize, paint));
        // SAFETY: repaint our own window.
        let _ = unsafe { InvalidateRect(Some(self.hwnd), None, true) };
    }

    fn hide(&self) {
        // SAFETY: our own window.
        let _ = unsafe { ShowWindow(self.hwnd, SW_HIDE) };
    }
}

impl Drop for OverlayWin {
    fn drop(&mut self) {
        PAINT.with(|p| p.borrow_mut().remove(&(self.hwnd.0 as isize)));
        // SAFETY: our own window, destroyed once.
        let _ = unsafe { DestroyWindow(self.hwnd) };
    }
}

/// Z-order slot just above `target`, so an overlay covers its window but
/// stays under anything that is on top of that window.
fn just_above(target: WinId) -> Option<HWND> {
    // SAFETY: read-only z-order and style queries.
    unsafe {
        match GetWindow(to_hwnd(target), GW_HWNDPREV) {
            Ok(prev) if !prev.is_invalid() => {
                let ex = GetWindowLongPtrW(prev, GWL_EXSTYLE) as u32;
                if ex & WS_EX_TOPMOST.0 != 0 {
                    Some(HWND_TOP)
                } else {
                    Some(prev)
                }
            }
            _ => Some(HWND_TOP),
        }
    }
}

/// Coloured ring around the focused window (drawn just inside its frame, so
/// it also works with 0 px gaps).
#[derive(Default)]
pub struct Border {
    win: Option<OverlayWin>,
    shown: Option<(Rect, u32, i32, i32)>,
    glow: Vec<OverlayWin>,
    /// Size, colour and step the glow's shape was made for.
    glow_key: Option<(i32, i32, u32, i32)>,
}

/// Opacity of each glow ring, from the window outwards.
const GLOW: [u8; 5] = [120, 84, 54, 30, 12];

impl Border {
    /// Soft light around the ring: nested translucent rings, each `step`
    /// pixels thick. `step` 0 removes it. Call after [`Border::show`].
    pub fn set_glow(&mut self, step: i32) {
        let Some((frame, rgb, _, radius)) = self.shown.filter(|_| step > 0) else {
            self.glow.clear();
            return;
        };
        let fresh = self.glow.is_empty();
        if fresh {
            self.glow = GLOW
                .iter()
                .filter_map(|alpha| {
                    let w = OverlayWin::new(true, true, Paint::Solid(rgb))?;
                    w.set_alpha(*alpha, false);
                    Some(w)
                })
                .collect();
        }
        let key = (frame.w, frame.h, rgb, step);
        for (i, w) in self.glow.iter().enumerate() {
            let out = step * (i as i32 + 1);
            let r = frame.outset(Insets { left: out, top: out, right: out, bottom: out });
            if fresh || self.glow_key != Some(key) {
                w.set_paint(Paint::Solid(rgb));
                w.set_region(r, Some(step), radius + out);
            }
            w.place(r, Some(HWND_TOPMOST));
        }
        self.glow_key = Some(key);
    }

    pub fn show(&mut self, frame: Rect, rgb: u32, thickness: i32, radius: i32) {
        if self.win.is_none() {
            self.win = OverlayWin::new(true, true, Paint::Solid(rgb));
            if let Some(w) = &self.win {
                w.set_alpha(255, false);
            }
        }
        let Some(w) = &self.win else { return };
        let key = (frame, rgb, thickness, radius);
        if self.shown.map(|s| (s.0.w, s.0.h, s.1, s.2, s.3))
            != Some((frame.w, frame.h, rgb, thickness, radius))
        {
            w.set_paint(Paint::Solid(rgb));
            w.set_region(frame, Some(thickness), radius);
        }
        w.place(frame, Some(HWND_TOPMOST));
        self.shown = Some(key);
    }

    pub fn hide(&mut self) {
        if let Some(w) = &self.win {
            w.hide();
        }
        for w in &self.glow {
            w.hide();
        }
        self.shown = None;
    }

    pub fn is_shown(&self) -> bool {
        self.shown.is_some()
    }

    /// Where the ring is now (for tests and the CLI's status).
    pub fn rect(&self) -> Option<Rect> {
        self.shown.map(|s| s.0)
    }
}

/// What a ring was last drawn as: width, height, color, thickness.
type RingShape = (i32, i32, u32, i32);

/// Thin rings around the windows that don't have focus.
#[derive(Default)]
pub struct Outlines {
    wins: HashMap<WinId, (OverlayWin, Option<RingShape>)>,
}

impl Outlines {
    /// Outline exactly these windows (frame rects); remove all others.
    pub fn sync(&mut self, targets: &[(WinId, Rect)], rgb: u32, thickness: i32, radius: i32) {
        self.wins
            .retain(|id, _| targets.iter().any(|(t, _)| t == id));
        for (id, r) in targets {
            if !self.wins.contains_key(id)
                && let Some(w) = OverlayWin::new(true, false, Paint::Solid(rgb))
            {
                w.set_alpha(255, false);
                self.wins.insert(*id, (w, None));
            }
            if let Some((w, shape)) = self.wins.get_mut(id) {
                let key = Some((r.w, r.h, rgb, thickness));
                if *shape != key {
                    w.set_paint(Paint::Solid(rgb));
                    w.set_region(*r, Some(thickness), radius);
                    *shape = key;
                }
                w.place(*r, just_above(*id));
            }
        }
    }

    pub fn clear(&mut self) {
        self.wins.clear();
    }
}

/// Dark translucent layers over inactive windows.
#[derive(Default)]
pub struct Dims {
    wins: HashMap<WinId, OverlayWin>,
}

impl Dims {
    /// Cover exactly these windows (frame rects); remove all others.
    pub fn sync(&mut self, targets: &[(WinId, Rect)], alpha: u8, radius: i32) {
        self.wins
            .retain(|id, _| targets.iter().any(|(t, _)| t == id));
        for (id, r) in targets {
            if !self.wins.contains_key(id)
                && let Some(w) = OverlayWin::new(true, false, Paint::Solid(0x000000))
            {
                self.wins.insert(*id, w);
            }
            if let Some(w) = self.wins.get(id) {
                w.set_alpha(alpha, false);
                w.set_region(*r, None, radius);
                w.place(*r, just_above(*id));
            }
        }
    }

    pub fn clear(&mut self) {
        self.wins.clear();
    }

    pub fn count(&self) -> usize {
        self.wins.len()
    }
}

/// The strip scroller at the bottom of the screen.
#[derive(Default)]
pub struct Indicator {
    win: Option<OverlayWin>,
    visible: bool,
    at: Rect,
}

impl Indicator {
    pub fn show(&mut self, at: Rect, model: IndicatorModel) {
        if self.win.is_none() {
            self.win = OverlayWin::new(
                false,
                true,
                Paint::Indicator(IndicatorModel::default(), None),
            );
            if let Some(w) = &self.win {
                w.set_alpha(245, true);
            }
        }
        let Some(w) = &self.win else { return };
        // Keep a drag that's in progress (don't reset the pressed block).
        let pressed = paint_of(w.hwnd, |p| {
            if let Paint::Indicator(_, pr) = p {
                *pr
            } else {
                None
            }
        })
        .flatten();
        w.set_paint(Paint::Indicator(model, pressed));
        w.place(at, Some(HWND_TOPMOST));
        self.visible = true;
        self.at = at;
    }

    /// True while the mouse is over the indicator (it stays up then, so a
    /// slow click or drag never loses it).
    pub fn hovered(&self) -> bool {
        if !self.visible {
            return false;
        }
        let mut p = windows::Win32::Foundation::POINT::default();
        // SAFETY: plain out-param.
        if unsafe { windows::Win32::UI::WindowsAndMessaging::GetCursorPos(&mut p) }.is_err() {
            return false;
        }
        let r = self.at;
        p.x >= r.x && p.x < r.right() && p.y >= r.y && p.y < r.bottom()
    }

    pub fn hide(&mut self) {
        if let Some(w) = &self.win {
            w.hide();
        }
        self.visible = false;
    }

    pub fn is_visible(&self) -> bool {
        self.visible
    }
}

/// Tab strips above tabbed columns.
#[derive(Default)]
pub struct TabBars {
    wins: Vec<OverlayWin>,
}

impl TabBars {
    pub fn sync(&mut self, bars: &[(Rect, TabModel)]) {
        while self.wins.len() > bars.len() {
            self.wins.pop();
        }
        while self.wins.len() < bars.len() {
            match OverlayWin::new(false, true, Paint::Tabs(TabModel::default())) {
                Some(w) => {
                    w.set_alpha(255, false);
                    self.wins.push(w);
                }
                None => break,
            }
        }
        for (w, (r, model)) in self.wins.iter().zip(bars) {
            w.set_paint(Paint::Tabs(model.clone()));
            w.place(*r, Some(HWND_TOPMOST));
        }
    }

    pub fn count(&self) -> usize {
        self.wins.len()
    }
}

/// True while both Ctrl and Alt are held: the strip indicator stays up
/// (ChainYourMac: "hold ⌃⌥ to keep it up").
pub fn modifiers_held() -> bool {
    // SAFETY: plain key-state queries.
    unsafe { GetAsyncKeyState(VK_CONTROL.0 as i32) < 0 && GetAsyncKeyState(VK_MENU.0 as i32) < 0 }
}

/// True while the left mouse button is held down (for example while a
/// browser tab is being dragged out into a window of its own).
pub fn left_button_down() -> bool {
    // SAFETY: plain key-state query.
    unsafe { GetAsyncKeyState(VK_LBUTTON.0 as i32) < 0 }
}

/// True while Shift is held (Shift+drag shows the zone picker).
pub fn shift_held() -> bool {
    // SAFETY: plain key-state query.
    unsafe { GetAsyncKeyState(VK_SHIFT.0 as i32) < 0 }
}

/// True while any mouse button is held down.
pub fn any_button_down() -> bool {
    use windows::Win32::UI::Input::KeyboardAndMouse::{VK_MBUTTON, VK_RBUTTON};
    // SAFETY: plain key-state queries.
    unsafe {
        [VK_LBUTTON, VK_RBUTTON, VK_MBUTTON]
            .iter()
            .any(|k| GetAsyncKeyState(k.0 as i32) < 0)
    }
}

/// Move the mouse pointer (the "mouse follows focus" setting).
pub fn set_cursor_pos(x: i32, y: i32) -> bool {
    // SAFETY: plain call.
    unsafe { windows::Win32::UI::WindowsAndMessaging::SetCursorPos(x, y) }.is_ok()
}

/// The top-level window under a screen point.
pub fn window_at(x: i32, y: i32) -> Option<strider_layout::model::WinId> {
    use windows::Win32::UI::WindowsAndMessaging::{GA_ROOT, GetAncestor, WindowFromPoint};
    // SAFETY: both calls accept any point or window handle.
    let root = unsafe {
        let hit = WindowFromPoint(windows::Win32::Foundation::POINT { x, y });
        if hit.is_invalid() {
            return None;
        }
        GetAncestor(hit, GA_ROOT)
    };
    (!root.is_invalid()).then_some(strider_layout::model::WinId(root.0 as isize))
}

/// The mouse pointer, in screen coordinates.
pub fn cursor_pos() -> Option<(i32, i32)> {
    let mut p = windows::Win32::Foundation::POINT::default();
    // SAFETY: plain out-param.
    unsafe { windows::Win32::UI::WindowsAndMessaging::GetCursorPos(&mut p) }.ok()?;
    Some((p.x, p.y))
}
