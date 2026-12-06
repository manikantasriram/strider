//! Thread T3 (DESIGN.md 6.2): a low-level mouse hook that turns
//! Ctrl+Alt + mouse wheel (or two-finger touchpad scroll) into strip panning.
//! The hook only reads input and posts one message per wheel event to the
//! core's hidden window, so it never slows the mouse down.

use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, AtomicIsize, AtomicU64, Ordering};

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

use crate::host::{FrameTarget, WM_APP_LAYER, WM_APP_MODS, WM_APP_SCROLL};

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

// ---- CapsLock as the Strider key ------------------------------------------
//
// With the layer on, holding CapsLock (without Shift) and pressing one more
// key runs a Strider action: two keys for everything, and no clash with any
// app, because CapsLock isn't a shortcut key anywhere. Both keys are
// swallowed, so apps never see them. Shift+CapsLock still toggles Caps Lock.

const VK_CAPITAL: u32 = 0x14;
static LAYER_ON: AtomicBool = AtomicBool::new(true);
static LAYER_HELD: AtomicBool = AtomicBool::new(false);
/// Keys whose key-down we swallowed, so their key-up is swallowed too (even
/// if CapsLock is let go first). One bit per virtual-key code.
static SWALLOWED: [AtomicU64; 4] = [const { AtomicU64::new(0) }; 4];

fn swallow_mark(vk: u32, on: bool) {
    let (i, bit) = ((vk as usize / 64) % 4, 1u64 << (vk % 64));
    if on {
        SWALLOWED[i].fetch_or(bit, Ordering::Relaxed);
    } else {
        SWALLOWED[i].fetch_and(!bit, Ordering::Relaxed);
    }
}

fn swallowed(vk: u32) -> bool {
    let (i, bit) = ((vk as usize / 64) % 4, 1u64 << (vk % 64));
    SWALLOWED[i].load(Ordering::Relaxed) & bit != 0
}

fn is_modifier(vk: u32) -> bool {
    matches!(
        vk,
        0x10 | 0x11 | 0x12 | 0x5B | 0x5C | 0xA0..=0xA5 | VK_CAPITAL
    )
}

fn post_layer_key(vk: u32) {
    let target = TARGET.load(Ordering::Relaxed);
    // SAFETY: thread-safe post to the core's window.
    let _ = unsafe {
        PostMessageW(
            Some(HWND(target as *mut c_void)),
            WM_APP_LAYER,
            WPARAM(vk as usize),
            LPARAM(0),
        )
    };
}

/// Turn the CapsLock layer on or off (Settings).
pub fn set_caps_layer(on: bool) {
    LAYER_ON.store(on, Ordering::Relaxed);
    if !on {
        LAYER_HELD.store(false, Ordering::Relaxed);
    }
}

/// Is CapsLock held as the Strider key right now?
pub fn layer_held() -> bool {
    LAYER_HELD.load(Ordering::Relaxed)
}

/// The CapsLock layer: returns true if the key was Strider's (swallow it).
fn caps_layer(vk: u32, down: bool, up: bool) -> bool {
    if !LAYER_ON.load(Ordering::Relaxed) {
        return false;
    }
    if vk == VK_CAPITAL {
        // SAFETY: plain key-state query.
        let shift = unsafe { GetAsyncKeyState(0x10) } < 0;
        if down && !shift {
            if !LAYER_HELD.swap(true, Ordering::Relaxed) {
                post_mods(true); // holding it alone shows the cheat sheet
            }
            return true;
        }
        if up && LAYER_HELD.swap(false, Ordering::Relaxed) {
            post_mods(false);
            return true;
        }
        return false; // Shift+CapsLock: the normal Caps Lock toggle
    }
    if down && LAYER_HELD.load(Ordering::Relaxed) && !is_modifier(vk) {
        swallow_mark(vk, true);
        post_mods(false); // a key was pressed: not a cheat-sheet hold
        post_layer_key(vk);
        return true;
    }
    if up && swallowed(vk) {
        swallow_mark(vk, false);
        return true;
    }
    false
}

/// Watches key presses to notice "Ctrl+Alt held on their own", and runs the
/// CapsLock layer. Every other key is passed on untouched.
unsafe extern "system" fn key_proc(code: i32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if code >= 0 {
        // SAFETY: for WH_KEYBOARD_LL, lParam points to a KBDLLHOOKSTRUCT.
        let info = unsafe { &*(lp.0 as *const KBDLLHOOKSTRUCT) };
        let vk = info.vkCode;
        let down = matches!(wp.0 as u32, WM_KEYDOWN | WM_SYSKEYDOWN);
        let up = matches!(wp.0 as u32, WM_KEYUP | WM_SYSKEYUP);
        if caps_layer(vk, down, up) {
            return LRESULT(1);
        }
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
