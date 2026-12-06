//! Jump search (Ctrl+Alt+Space): a small palette in the middle of the
//! screen. Type part of a window's title or app name (fuzzy), Up/Down to
//! choose, Enter to jump there, Esc to close. Every window Strider manages is
//! listed, on every display, including hidden tabs and zone members.
//!
//! Picking reports [`OverlayEvent::OverviewPick`], closing
//! [`OverlayEvent::OverviewClosed`] (the same events as the overview).

use std::cell::RefCell;
use std::collections::HashMap;

use windows::Win32::Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::Graphics::Dwm::{
    DWMWA_USE_IMMERSIVE_DARK_MODE, DWMWA_WINDOW_CORNER_PREFERENCE, DwmSetWindowAttribute,
};
use windows::Win32::Graphics::Gdi::{
    BeginPaint, BitBlt, CLEARTYPE_QUALITY, CLIP_DEFAULT_PRECIS, CreateCompatibleBitmap,
    CreateCompatibleDC, CreateFontW, CreateSolidBrush, DEFAULT_CHARSET, DT_BOTTOM, DT_CENTER,
    DT_END_ELLIPSIS, DT_LEFT, DT_NOPREFIX, DT_RIGHT, DT_SINGLELINE, DT_VCENTER, DeleteDC,
    DeleteObject, DrawTextW, EndPaint, FillRect, HDC, HGDIOBJ, InvalidateRect, OUT_DEFAULT_PRECIS,
    PAINTSTRUCT, SRCCOPY, SelectObject, SetBkMode, SetTextColor, TRANSPARENT,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    VK_BACK, VK_DOWN, VK_ESCAPE, VK_RETURN, VK_TAB, VK_UP,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DI_NORMAL, DefWindowProcW, DestroyWindow, DrawIconEx, HWND_TOPMOST,
    RegisterClassW, SW_SHOW, SWP_SHOWWINDOW, SetWindowPos, ShowWindow, WA_INACTIVE, WM_ACTIVATE,
    WM_CHAR, WM_ERASEBKGND, WM_KEYDOWN, WM_LBUTTONUP, WM_PAINT, WNDCLASSW, WS_EX_TOOLWINDOW,
    WS_EX_TOPMOST, WS_POPUP,
};
use windows::core::w;

use crate::host::{HostMsg, dispatch};
use crate::overlay::OverlayEvent;
use crate::{Rect, WinId};
use strider_layout::overview::best_score;

const ROWS: usize = 9;

/// One window to search.
#[derive(Clone, Debug)]
pub struct SearchItem {
    pub win: WinId,
    pub title: String,
    pub app: String,
    /// Shown on the right ("Display 2", "Tab", ...); may be empty.
    pub note: String,
}

struct State {
    items: Vec<SearchItem>,
    /// Indices into `items`, best match first.
    shown: Vec<usize>,
    selected: usize,
    query: String,
    accent: u32,
    font_px: i32,
    size: (i32, i32),
    done: bool,
}

thread_local! {
    static STATES: RefCell<HashMap<isize, State>> = RefCell::new(HashMap::new());
}

fn with_state<R>(h: HWND, f: impl FnOnce(&mut State) -> R) -> Option<R> {
    STATES.with(|s| s.borrow_mut().get_mut(&(h.0 as isize)).map(f))
}

/// The jump-search palette.
#[derive(Default)]
pub struct Search {
    hwnd: Option<HWND>,
}

impl Search {
    /// Open the palette centred on `screen` with `items` (most recent
    /// first). Returns false if the window could not be made.
    pub fn open(
        &mut self,
        screen: Rect,
        items: Vec<SearchItem>,
        accent: u32,
        font_px: i32,
    ) -> bool {
        self.close_now();
        let w = (font_px * 50).min(screen.w - 80);
        let row_h = font_px * 3;
        let h = font_px * 5 + row_h * ROWS as i32 + font_px * 2;
        let (x, y) = (screen.x + (screen.w - w) / 2, screen.y + screen.h / 5);
        // SAFETY: class registration (idempotent) and window creation.
        let hwnd = unsafe {
            let Ok(module) = GetModuleHandleW(None) else {
                return false;
            };
            let instance = HINSTANCE(module.0);
            let class = w!("StriderSearch");
            let wc = WNDCLASSW {
                hCursor: crate::arrow_cursor(),
                lpfnWndProc: Some(search_proc),
                hInstance: instance,
                lpszClassName: class,
                ..Default::default()
            };
            RegisterClassW(&wc);
            match CreateWindowExW(
                WS_EX_TOOLWINDOW | WS_EX_TOPMOST,
                class,
                w!("Strider jump search"),
                WS_POPUP,
                x,
                y,
                w,
                h,
                None,
                None,
                Some(instance),
                None,
            ) {
                Ok(h) => h,
                Err(_) => return false,
            }
        };
        // SAFETY: Windows 11 rounded corners and a dark frame for our window.
        unsafe {
            let round: u32 = 2; // DWMWCP_ROUND
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &round as *const u32 as *const _,
                4,
            );
            let dark: u32 = 1;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                &dark as *const u32 as *const _,
                4,
            );
        }
        let shown = (0..items.len()).collect();
        STATES.with(|s| {
            s.borrow_mut().insert(
                hwnd.0 as isize,
                State {
                    items,
                    shown,
                    selected: 0,
                    query: String::new(),
                    accent,
                    font_px,
                    size: (w, h),
                    done: false,
                },
            )
        });
        // SAFETY: show topmost and take focus so typing goes here.
        unsafe {
            let _ = SetWindowPos(hwnd, Some(HWND_TOPMOST), x, y, w, h, SWP_SHOWWINDOW);
            let _ = ShowWindow(hwnd, SW_SHOW);
        }
        crate::position::focus(WinId(hwnd.0 as isize));
        self.hwnd = Some(hwnd);
        true
    }

    pub fn is_open(&self) -> bool {
        self.hwnd
            .is_some_and(|h| with_state(h, |st| !st.done).unwrap_or(false))
    }

    /// Close without picking.
    pub fn close(&mut self) {
        if let Some(h) = self.hwnd {
            finish(h, None);
        }
        self.hwnd = None;
    }

    fn close_now(&mut self) {
        if let Some(h) = self.hwnd.take() {
            STATES.with(|s| s.borrow_mut().remove(&(h.0 as isize)));
            // SAFETY: our own window.
            let _ = unsafe { DestroyWindow(h) };
        }
    }
}

impl Drop for Search {
    fn drop(&mut self) {
        self.close_now();
    }
}

/// Close the palette and report the pick (or nothing).
fn finish(h: HWND, pick: Option<WinId>) {
    let first = with_state(h, |st| {
        let was = st.done;
        st.done = true;
        !was
    });
    if first != Some(true) {
        return;
    }
    STATES.with(|s| s.borrow_mut().remove(&(h.0 as isize)));
    // SAFETY: our own window, destroyed once.
    let _ = unsafe { DestroyWindow(h) };
    dispatch(HostMsg::Overlay(match pick {
        Some(win) => OverlayEvent::OverviewPick { win },
        None => OverlayEvent::OverviewClosed,
    }));
}

/// Re-rank the items for the current query.
fn rerank(st: &mut State) {
    let mut scored: Vec<(i32, usize)> = st
        .items
        .iter()
        .enumerate()
        .filter_map(|(i, it)| best_score(&st.query, &[&it.title, &it.app]).map(|s| (s, i)))
        .collect();
    if !st.query.is_empty() {
        // Best first; equal scores keep the recent-first order.
        scored.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
    }
    st.shown = scored.into_iter().map(|(_, i)| i).collect();
    st.selected = 0;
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

/// Draw everything into `dc` (a memory DC the size of the window).
fn draw(dc: HDC, st: &State) {
    let (w, h) = st.size;
    let fp = st.font_px;
    // SAFETY: GDI drawing on a memory DC; every object made here is deleted here.
    unsafe {
        let bg = CreateSolidBrush(colorref(0x1F1F23));
        FillRect(
            dc,
            &RECT {
                left: 0,
                top: 0,
                right: w,
                bottom: h,
            },
            bg,
        );
        let _ = DeleteObject(HGDIOBJ(bg.0));
        SetBkMode(dc, TRANSPARENT);
        // Query box.
        let qb = CreateSolidBrush(colorref(0x2B2B30));
        let qr = RECT {
            left: fp,
            top: fp,
            right: w - fp,
            bottom: fp * 4,
        };
        FillRect(dc, &qr, qb);
        let _ = DeleteObject(HGDIOBJ(qb.0));
        let accent = CreateSolidBrush(colorref(st.accent));
        FillRect(
            dc,
            &RECT {
                left: fp,
                top: fp * 4 - 2,
                right: w - fp,
                bottom: fp * 4,
            },
            accent,
        );
        let big = font(fp * 3 / 2, 400);
        let ob = SelectObject(dc, HGDIOBJ(big.0));
        let (text, color) = if st.query.is_empty() {
            (
                "Jump to a window: type its title or app".to_string(),
                0x8A8A90,
            )
        } else {
            (format!("{}▏", st.query), 0xF4F4F4)
        };
        SetTextColor(dc, colorref(color));
        let mut t: Vec<u16> = text.encode_utf16().collect();
        let mut r = RECT {
            left: fp * 2,
            top: fp,
            right: w - fp * 2,
            bottom: fp * 4,
        };
        DrawTextW(
            dc,
            &mut t,
            &mut r,
            DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS | DT_NOPREFIX,
        );
        SelectObject(dc, ob);
        let _ = DeleteObject(HGDIOBJ(big.0));
        // Results.
        let row_h = fp * 3;
        let top = fp * 5;
        let title_f = font(fp + fp / 6, 500);
        let sub_f = font(fp - fp / 8, 400);
        let first = st.selected.saturating_sub(ROWS - 1);
        for (row, &i) in st.shown.iter().skip(first).take(ROWS).enumerate() {
            let it = &st.items[i];
            let y = top + row as i32 * row_h;
            if first + row == st.selected {
                let sel = CreateSolidBrush(colorref(0x34343B));
                FillRect(
                    dc,
                    &RECT {
                        left: fp / 2,
                        top: y,
                        right: w - fp / 2,
                        bottom: y + row_h - 2,
                    },
                    sel,
                );
                let _ = DeleteObject(HGDIOBJ(sel.0));
                FillRect(
                    dc,
                    &RECT {
                        left: fp / 2,
                        top: y + fp / 2,
                        right: fp / 2 + 3,
                        bottom: y + row_h - fp / 2,
                    },
                    accent,
                );
            }
            let icon = fp * 2;
            if let Some(ic) = crate::overlay::small_icon(it.win) {
                let _ = DrawIconEx(
                    dc,
                    fp * 3 / 2,
                    y + (row_h - icon) / 2,
                    ic,
                    icon,
                    icon,
                    0,
                    None,
                    DI_NORMAL,
                );
            }
            let tx = fp * 4 + fp / 2;
            let o1 = SelectObject(dc, HGDIOBJ(title_f.0));
            SetTextColor(dc, colorref(0xF0F0F0));
            let label = if it.title.is_empty() {
                it.app.clone()
            } else {
                it.title.clone()
            };
            let mut t: Vec<u16> = label.encode_utf16().collect();
            let mut r = RECT {
                left: tx,
                top: y,
                right: w - fp * 9,
                bottom: y + row_h * 3 / 5,
            };
            DrawTextW(
                dc,
                &mut t,
                &mut r,
                DT_LEFT | DT_SINGLELINE | DT_END_ELLIPSIS | DT_NOPREFIX | DT_BOTTOM,
            );
            SelectObject(dc, o1);
            let o2 = SelectObject(dc, HGDIOBJ(sub_f.0));
            SetTextColor(dc, colorref(0x9A9AA2));
            let mut t: Vec<u16> = it.app.encode_utf16().collect();
            let mut r = RECT {
                left: tx,
                top: y + row_h * 3 / 5,
                right: w - fp * 9,
                bottom: y + row_h - 2,
            };
            DrawTextW(
                dc,
                &mut t,
                &mut r,
                DT_LEFT | DT_SINGLELINE | DT_END_ELLIPSIS | DT_NOPREFIX,
            );
            if !it.note.is_empty() {
                let mut t: Vec<u16> = it.note.encode_utf16().collect();
                let mut r = RECT {
                    left: w - fp * 9,
                    top: y,
                    right: w - fp * 3 / 2,
                    bottom: y + row_h,
                };
                DrawTextW(
                    dc,
                    &mut t,
                    &mut r,
                    DT_RIGHT | DT_VCENTER | DT_SINGLELINE | DT_NOPREFIX,
                );
            }
            SelectObject(dc, o2);
        }
        if st.shown.is_empty() {
            let o = SelectObject(dc, HGDIOBJ(sub_f.0));
            SetTextColor(dc, colorref(0x9A9AA2));
            let mut t: Vec<u16> = "No window matches".encode_utf16().collect();
            let mut r = RECT {
                left: 0,
                top,
                right: w,
                bottom: top + row_h,
            };
            DrawTextW(dc, &mut t, &mut r, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
            SelectObject(dc, o);
        }
        // Footer.
        let o = SelectObject(dc, HGDIOBJ(sub_f.0));
        SetTextColor(dc, colorref(0x6E6E76));
        let foot = format!(
            "{} window{} · ↑↓ choose · Enter jump · Esc close",
            st.shown.len(),
            if st.shown.len() == 1 { "" } else { "s" }
        );
        let mut t: Vec<u16> = foot.encode_utf16().collect();
        let mut r = RECT {
            left: fp * 3 / 2,
            top: h - fp * 2,
            right: w - fp,
            bottom: h - fp / 3,
        };
        DrawTextW(
            dc,
            &mut t,
            &mut r,
            DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_NOPREFIX,
        );
        SelectObject(dc, o);
        let _ = DeleteObject(HGDIOBJ(title_f.0));
        let _ = DeleteObject(HGDIOBJ(sub_f.0));
        let _ = DeleteObject(HGDIOBJ(accent.0));
    }
}

fn paint(h: HWND) {
    let mut ps = PAINTSTRUCT::default();
    // SAFETY: standard paint cycle; drawn off-screen first so typing never
    // flickers; the buffer is freed here.
    unsafe {
        let hdc = BeginPaint(h, &mut ps);
        with_state(h, |st| {
            let (w, hh) = st.size;
            let mem = CreateCompatibleDC(Some(hdc));
            let bmp = CreateCompatibleBitmap(hdc, w, hh);
            let old = SelectObject(mem, HGDIOBJ(bmp.0));
            draw(mem, st);
            let _ = BitBlt(hdc, 0, 0, w, hh, Some(mem), 0, 0, SRCCOPY);
            SelectObject(mem, old);
            let _ = DeleteObject(HGDIOBJ(bmp.0));
            let _ = DeleteDC(mem);
        });
        let _ = EndPaint(h, &ps);
    }
}

unsafe extern "system" fn search_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    let redraw = |h: HWND| {
        // SAFETY: repaint our own window.
        let _ = unsafe { InvalidateRect(Some(h), None, false) };
    };
    match msg {
        WM_ERASEBKGND => return LRESULT(1),
        WM_PAINT => {
            paint(hwnd);
            return LRESULT(0);
        }
        WM_KEYDOWN => {
            let vk = wp.0 as u16;
            let out = with_state(hwnd, |st| {
                let n = st.shown.len();
                if vk == VK_DOWN.0 || vk == VK_TAB.0 {
                    if n > 0 {
                        st.selected = (st.selected + 1) % n;
                    }
                    (true, None, false)
                } else if vk == VK_UP.0 {
                    if n > 0 {
                        st.selected = (st.selected + n - 1) % n;
                    }
                    (true, None, false)
                } else if vk == VK_RETURN.0 {
                    let pick = st.shown.get(st.selected).map(|&i| st.items[i].win);
                    (false, pick, pick.is_some())
                } else if vk == VK_ESCAPE.0 {
                    if st.query.is_empty() {
                        (false, None, true)
                    } else {
                        st.query.clear();
                        rerank(st);
                        (true, None, false)
                    }
                } else if vk == VK_BACK.0 {
                    st.query.pop();
                    rerank(st);
                    (true, None, false)
                } else {
                    (false, None, false)
                }
            })
            .unwrap_or((false, None, false));
            match out {
                (true, _, _) => redraw(hwnd),
                (_, pick, true) => finish(hwnd, pick),
                _ => {}
            }
            return LRESULT(0);
        }
        WM_CHAR => {
            let c = char::from_u32(wp.0 as u32).unwrap_or('\0');
            if !c.is_control() {
                with_state(hwnd, |st| {
                    st.query.push(c);
                    rerank(st);
                });
                redraw(hwnd);
            }
            return LRESULT(0);
        }
        WM_LBUTTONUP => {
            let y = ((lp.0 >> 16) & 0xFFFF) as i16 as i32;
            let pick = with_state(hwnd, |st| {
                let fp = st.font_px;
                let row = (y - fp * 5).div_euclid(fp * 3);
                let first = st.selected.saturating_sub(ROWS - 1);
                (row >= 0)
                    .then(|| st.shown.get(first + row as usize).map(|&i| st.items[i].win))
                    .flatten()
            })
            .flatten();
            if pick.is_some() {
                finish(hwnd, pick);
            }
            return LRESULT(0);
        }
        WM_ACTIVATE if (wp.0 & 0xFFFF) as u32 == WA_INACTIVE => {
            finish(hwnd, None);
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

    fn st(titles: &[(&str, &str)]) -> State {
        State {
            items: titles
                .iter()
                .enumerate()
                .map(|(i, (t, a))| SearchItem {
                    win: WinId(i as isize + 1),
                    title: t.to_string(),
                    app: a.to_string(),
                    note: String::new(),
                })
                .collect(),
            shown: (0..titles.len()).collect(),
            selected: 0,
            query: String::new(),
            accent: 0,
            font_px: 13,
            size: (600, 400),
            done: false,
        }
    }

    #[test]
    fn typing_ranks_the_best_match_first_and_hides_non_matches() {
        let mut s = st(&[
            ("Inbox - Outlook", "OUTLOOK"),
            ("strider — Visual Studio Code", "Code"),
            ("New Tab", "chrome"),
        ]);
        s.query = "vsc".into();
        rerank(&mut s);
        assert_eq!(s.shown, vec![1]);
        s.query = "o".into();
        rerank(&mut s);
        assert_eq!(s.shown.len(), 3, "every title has an o");
        s.query.clear();
        rerank(&mut s);
        assert_eq!(
            s.shown,
            vec![0, 1, 2],
            "empty query keeps the recent-first order"
        );
    }
}
