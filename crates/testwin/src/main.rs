//! `--hang-after S` freezes the whole process after S seconds (it stops
//! answering messages), to check a hung app can never freeze Strider.
//!
//! `strider-testwin [N] [--min-width PX] [--hang-after S]`: opens N (default 3) plain,
//! resizable, coloured windows titled "Strider test 1..N". Closing the last
//! one exits.
//!
//! `--min-width PX` gives the **last** window (the one that starts focused)
//! a minimum width, like a real app that refuses to get narrower. Used to
//! test that Strider accepts an app's own size instead of fighting it.
//!
//! `--min-height PX` gives the last window a minimum height (an app that
//! won't get shorter, so it can't fit in a stack).
//!
//! `--fullscreen-after S` makes the first window go borderless fullscreen
//! after S seconds (like a game or F11); `--fullscreen-for S` makes it come
//! back after another S seconds.
//!
//! Pair it with `strider --only strider-testwin.exe` to watch Strider tile
//! windows without it touching any of your real apps.

use std::sync::atomic::{AtomicI32, AtomicIsize, AtomicUsize, Ordering};

use windows::Win32::Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::Graphics::Gdi::{
    CreateSolidBrush, GetMonitorInfoW, HBRUSH, MONITOR_DEFAULTTONEAREST, MONITORINFO,
    MonitorFromWindow,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::HiDpi::{
    DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, SetProcessDpiAwarenessContext,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CW_USEDEFAULT, CreateWindowExW, DefWindowProcW, DispatchMessageW, GWL_STYLE, GetMessageW,
    HWND_TOP, KillTimer, MINMAXINFO, MSG, PostQuitMessage, RegisterClassW, SW_SHOW,
    SWP_FRAMECHANGED, SWP_NOZORDER, SWP_SHOWWINDOW, SetTimer, SetWindowLongPtrW, SetWindowPos,
    ShowWindow, TranslateMessage, WINDOW_EX_STYLE, WM_DESTROY, WM_GETMINMAXINFO, WM_TIMER,
    WNDCLASSW, WS_OVERLAPPEDWINDOW, WS_POPUP, WS_VISIBLE,
};
use windows::core::{HSTRING, PCWSTR};

static OPEN: AtomicUsize = AtomicUsize::new(0);
const HANG_TIMER: usize = 7;
// 8 and 9 are the fullscreen timers below.
const FLASH_TIMER: usize = 10;
/// The window with a minimum width (0 = none) and that width in pixels.
static MIN_HWND: AtomicIsize = AtomicIsize::new(0);
static MIN_WIDTH: AtomicI32 = AtomicI32::new(0);
static MIN_H_HWND: AtomicIsize = AtomicIsize::new(0);
static MIN_HEIGHT: AtomicI32 = AtomicI32::new(0);
const FULLSCREEN_TIMER: usize = 8;
const WINDOWED_TIMER: usize = 9;
static FULLSCREEN_FOR_S: AtomicI32 = AtomicI32::new(0);

/// Pleasant, easy-to-tell-apart colours (0x00BBGGRR).
const COLOURS: [u32; 6] = [
    0x00C88A3B, 0x0060B060, 0x003C8CE0, 0x00A060C0, 0x0040A0A0, 0x007070D0,
];

unsafe extern "system" fn wndproc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if msg == WM_TIMER && wp.0 == FLASH_TIMER {
        // `--flash-after`: flash the taskbar button, like an app with news.
        let _ =
            unsafe { windows::Win32::UI::WindowsAndMessaging::KillTimer(Some(hwnd), FLASH_TIMER) };
        let info = windows::Win32::UI::WindowsAndMessaging::FLASHWINFO {
            cbSize: std::mem::size_of::<windows::Win32::UI::WindowsAndMessaging::FLASHWINFO>()
                as u32,
            hwnd,
            dwFlags: windows::Win32::UI::WindowsAndMessaging::FLASHW_TRAY,
            uCount: 3,
            dwTimeout: 0,
        };
        let _ = unsafe { windows::Win32::UI::WindowsAndMessaging::FlashWindowEx(&info) };
        return LRESULT(0);
    }
    if msg == WM_TIMER && wp.0 == HANG_TIMER {
        // `--hang-after`: stop answering messages forever, like a frozen app.
        loop {
            std::thread::sleep(std::time::Duration::from_secs(3600));
        }
    }
    if msg == WM_GETMINMAXINFO {
        let h = hwnd.0 as isize;
        if h == MIN_HWND.load(Ordering::SeqCst) || h == MIN_H_HWND.load(Ordering::SeqCst) {
            // SAFETY: for WM_GETMINMAXINFO, lParam points to a MINMAXINFO.
            let info = unsafe { &mut *(lp.0 as *mut MINMAXINFO) };
            if h == MIN_HWND.load(Ordering::SeqCst) {
                info.ptMinTrackSize.x = MIN_WIDTH.load(Ordering::SeqCst);
            }
            if h == MIN_H_HWND.load(Ordering::SeqCst) {
                info.ptMinTrackSize.y = MIN_HEIGHT.load(Ordering::SeqCst);
            }
            return LRESULT(0);
        }
    }
    if msg == WM_TIMER && (wp.0 == FULLSCREEN_TIMER || wp.0 == WINDOWED_TIMER) {
        // SAFETY: our own window: change its style and size.
        unsafe {
            let _ = KillTimer(Some(hwnd), wp.0);
            if wp.0 == FULLSCREEN_TIMER {
                let mon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
                let mut mi = MONITORINFO {
                    cbSize: size_of::<MONITORINFO>() as u32,
                    ..Default::default()
                };
                let _ = GetMonitorInfoW(mon, &mut mi);
                let r = mi.rcMonitor;
                SetWindowLongPtrW(hwnd, GWL_STYLE, (WS_POPUP.0 | WS_VISIBLE.0) as isize);
                let _ = SetWindowPos(
                    hwnd,
                    Some(HWND_TOP),
                    r.left,
                    r.top,
                    r.right - r.left,
                    r.bottom - r.top,
                    SWP_FRAMECHANGED | SWP_SHOWWINDOW,
                );
                let back = FULLSCREEN_FOR_S.load(Ordering::SeqCst);
                if back > 0 {
                    SetTimer(Some(hwnd), WINDOWED_TIMER, back as u32 * 1000, None);
                }
            } else {
                SetWindowLongPtrW(
                    hwnd,
                    GWL_STYLE,
                    (WS_OVERLAPPEDWINDOW.0 | WS_VISIBLE.0) as isize,
                );
                let _ = SetWindowPos(
                    hwnd,
                    None,
                    200,
                    150,
                    800,
                    600,
                    SWP_FRAMECHANGED | SWP_SHOWWINDOW | SWP_NOZORDER,
                );
            }
        }
        return LRESULT(0);
    }
    if msg == WM_DESTROY && OPEN.fetch_sub(1, Ordering::SeqCst) == 1 {
        // SAFETY: ends this thread's message loop.
        unsafe { PostQuitMessage(0) };
    }
    // SAFETY: default handling.
    unsafe { DefWindowProcW(hwnd, msg, wp, lp) }
}

fn main() -> windows::core::Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let n: usize = args
        .first()
        .and_then(|a| a.parse().ok())
        .unwrap_or(3)
        .clamp(1, 12);
    let min_width: i32 = args
        .iter()
        .position(|a| a == "--min-width")
        .and_then(|i| args.get(i + 1))
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    let width: i32 = args
        .iter()
        .position(|a| a == "--w")
        .and_then(|i| args.get(i + 1))
        .and_then(|v| v.parse().ok())
        .unwrap_or(800);
    let arg = |name: &str| -> i32 {
        args.iter()
            .position(|a| a == name)
            .and_then(|i| args.get(i + 1))
            .and_then(|v| v.parse().ok())
            .unwrap_or(0)
    };
    let min_height = arg("--min-height");
    let fullscreen_after = arg("--fullscreen-after");
    FULLSCREEN_FOR_S.store(arg("--fullscreen-for"), Ordering::SeqCst);
    let flash_after_s: u32 = args
        .iter()
        .position(|a| a == "--flash-after")
        .and_then(|i| args.get(i + 1))
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    let hang_after_s: u32 = args
        .iter()
        .position(|a| a == "--hang-after")
        .and_then(|i| args.get(i + 1))
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);

    // SAFETY: standard DPI setup, class registration, window creation and loop.
    unsafe {
        // Physical pixels, like Strider, so sizes in logs match.
        let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let instance = HINSTANCE(GetModuleHandleW(None)?.0);
        for i in 0..n {
            // One class per colour, so each window paints its own background.
            let class = HSTRING::from(format!("StriderTestWin{i}"));
            let wc = WNDCLASSW {
                // The normal arrow, like a real app (cursor tests rely on it).
                hCursor: windows::Win32::UI::WindowsAndMessaging::LoadCursorW(
                    None,
                    windows::Win32::UI::WindowsAndMessaging::IDC_ARROW,
                )
                .unwrap_or_default(),
                lpfnWndProc: Some(wndproc),
                hInstance: instance,
                lpszClassName: PCWSTR(class.as_ptr()),
                hbrBackground: HBRUSH(CreateSolidBrush(COLORREF(COLOURS[i % COLOURS.len()])).0),
                ..Default::default()
            };
            RegisterClassW(&wc);
            let is_min = min_width > 0 && i == n - 1;
            let title = if is_min {
                HSTRING::from(format!("Strider test {} (min {min_width}px)", i + 1))
            } else if min_height > 0 && i == n - 1 {
                HSTRING::from(format!("Strider test {} (min h {min_height}px)", i + 1))
            } else {
                HSTRING::from(format!("Strider test {}", i + 1))
            };
            let hwnd = CreateWindowExW(
                WINDOW_EX_STYLE(0),
                PCWSTR(class.as_ptr()),
                PCWSTR(title.as_ptr()),
                WS_OVERLAPPEDWINDOW,
                CW_USEDEFAULT,
                CW_USEDEFAULT,
                width,
                600,
                None,
                None,
                Some(instance),
                None,
            )?;
            if is_min {
                MIN_WIDTH.store(min_width, Ordering::SeqCst);
                MIN_HWND.store(hwnd.0 as isize, Ordering::SeqCst);
            }
            OPEN.fetch_add(1, Ordering::SeqCst);
            let _ = ShowWindow(hwnd, SW_SHOW);
            if min_height > 0 && i == n - 1 {
                MIN_HEIGHT.store(min_height, Ordering::SeqCst);
                MIN_H_HWND.store(hwnd.0 as isize, Ordering::SeqCst);
            }
            if fullscreen_after > 0 && i == 0 {
                SetTimer(
                    Some(hwnd),
                    FULLSCREEN_TIMER,
                    fullscreen_after as u32 * 1000,
                    None,
                );
            }
            if flash_after_s > 0 && i == 0 {
                SetTimer(Some(hwnd), FLASH_TIMER, flash_after_s * 1000, None);
            }
            if hang_after_s > 0 && i == 0 {
                // All windows share one thread, so the whole process freezes.
                SetTimer(Some(hwnd), HANG_TIMER, hang_after_s * 1000, None);
            }
        }
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
    Ok(())
}
