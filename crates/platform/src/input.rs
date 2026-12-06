//! Thread T3 (DESIGN.md 6.2): a low-level mouse hook that turns
//! Ctrl+Alt + mouse wheel (or two-finger touchpad scroll) into strip panning.
//! The hook only reads input and posts one message per wheel event to the
//! core's hidden window, so it never slows the mouse down.

use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};

use windows::Win32::UI::WindowsAndMessaging::{
    KBDLLHOOKSTRUCT, WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP,
};

use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_CONTROL, VK_MENU};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, DispatchMessageW, GetMessageW, HHOOK, MSG, MSLLHOOKSTRUCT, PostMessageW,
    SetWindowsHookExW, TranslateMessage, WH_MOUSE_LL, WM_MOUSEHWHEEL, WM_MOUSEWHEEL,
};

use crate::host::{FrameTarget, WM_APP_MODS, WM_APP_SCROLL};

static TARGET: AtomicIsize = AtomicIsize::new(0);
static ENABLED: AtomicBool = AtomicBool::new(true);
static CTRL: AtomicBool = AtomicBool::new(false);
static ALT: AtomicBool = AtomicBool::new(false);
/// Ctrl+Alt are down with nothing else pressed since (the cheat sheet hold).
static ARMED: AtomicBool = AtomicBool::new(false);

fn post_mods(on: bool) {
    let target = TARGET.load(Ordering::Relaxed);
    // SAFETY: thread-safe post to the core's window.
    let _ = unsafe {
        PostMessageW(
            Some(HWND(target as *mut c_void)),
            WM_APP_MODS,
            WPARAM(on as usize),
            LPARAM(0),
        )
    };
}

/// Watches key presses only to notice "Ctrl+Alt held on their own"; every
/// key is passed on untouched.
unsafe extern "system" fn key_proc(code: i32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if code >= 0 {
        // SAFETY: for WH_KEYBOARD_LL, lParam points to a KBDLLHOOKSTRUCT.
        let info = unsafe { &*(lp.0 as *const KBDLLHOOKSTRUCT) };
        let vk = info.vkCode;
        let down = matches!(wp.0 as u32, WM_KEYDOWN | WM_SYSKEYDOWN);
        let up = matches!(wp.0 as u32, WM_KEYUP | WM_SYSKEYUP);
        let is_ctrl = matches!(vk, 0x11 | 0xA2 | 0xA3);
        let is_alt = matches!(vk, 0x12 | 0xA4 | 0xA5);
        if is_ctrl || is_alt {
            let flag = if is_ctrl { &CTRL } else { &ALT };
            if down {
                flag.store(true, Ordering::Relaxed);
                if CTRL.load(Ordering::Relaxed)
                    && ALT.load(Ordering::Relaxed)
                    && !ARMED.swap(true, Ordering::Relaxed)
                {
                    post_mods(true);
                }
            } else if up {
                flag.store(false, Ordering::Relaxed);
                if ARMED.swap(false, Ordering::Relaxed) {
                    post_mods(false);
                }
            }
        } else if down && ARMED.swap(false, Ordering::Relaxed) {
            // Any other key: it's a shortcut, not a hold.
            post_mods(false);
        }
    }
    // SAFETY: pass every key on.
    unsafe { CallNextHookEx(Some(HHOOK::default()), code, wp, lp) }
}

unsafe extern "system" fn mouse_proc(code: i32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    let msg = wp.0 as u32;
    if code >= 0
        && (msg == WM_MOUSEWHEEL || msg == WM_MOUSEHWHEEL)
        && ENABLED.load(Ordering::Relaxed)
    {
        // SAFETY: plain key-state queries.
        let held = unsafe {
            GetAsyncKeyState(VK_CONTROL.0 as i32) < 0 && GetAsyncKeyState(VK_MENU.0 as i32) < 0
        };
        if held {
            // SAFETY: for WH_MOUSE_LL, lParam points to an MSLLHOOKSTRUCT.
            let info = unsafe { &*(lp.0 as *const MSLLHOOKSTRUCT) };
            let delta = (info.mouseData >> 16) as i16 as isize;
            // Wheel up / swipe left pans left; horizontal wheel right pans right.
            let units = if msg == WM_MOUSEHWHEEL { delta } else { -delta };
            let target = TARGET.load(Ordering::Relaxed);
            // SAFETY: thread-safe post to the core's window.
            let _ = unsafe {
                PostMessageW(
                    Some(HWND(target as *mut c_void)),
                    WM_APP_SCROLL,
                    WPARAM(units as usize),
                    LPARAM(0),
                )
            };
            return LRESULT(1); // swallow: the app under the mouse doesn't scroll
        }
    }
    // SAFETY: pass everything else on.
    unsafe { CallNextHookEx(Some(HHOOK::default()), code, wp, lp) }
}

/// Start the hook thread. Wheel events go to `target` as `HostMsg::Scroll`.
pub fn start_scroll_hook(target: FrameTarget) {
    TARGET.store(target.0, Ordering::Relaxed);
    let _ = std::thread::Builder::new()
        .name("strider-input".into())
        .spawn(|| {
            // SAFETY: standard LL hook install plus a message loop on this thread
            // (LL hooks are called on the installing thread while it pumps).
            unsafe {
                let module = GetModuleHandleW(None).ok();
                let _hook =
                    SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), module.map(|m| m.into()), 0);
                let _keys =
                    SetWindowsHookExW(WH_KEYBOARD_LL, Some(key_proc), module.map(|m| m.into()), 0);
                let mut msg = MSG::default();
                while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                    let _ = TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            }
        });
}

/// Turn Ctrl+Alt + scroll panning on or off (Settings).
pub fn set_scroll_enabled(on: bool) {
    ENABLED.store(on, Ordering::Relaxed);
}
