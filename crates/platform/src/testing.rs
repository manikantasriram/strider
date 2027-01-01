//! Helpers for the test tools only: real input, and freezing a thread.

use windows::Win32::Foundation::CloseHandle;
use windows::Win32::System::SystemInformation::GetTickCount;
use windows::Win32::System::Threading::{OpenThread, SuspendThread, THREAD_SUSPEND_RESUME};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetLastInputInfo, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBD_EVENT_FLAGS, KEYBDINPUT,
    KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, LASTINPUTINFO, SendInput, VIRTUAL_KEY,
};
use windows::Win32::UI::WindowsAndMessaging::{FindWindowW, GetWindowThreadProcessId, SetCursorPos};
use windows::core::HSTRING;

/// Seconds since the person last touched the keyboard or mouse.
pub fn idle_seconds() -> u32 {
    let mut info = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    // SAFETY: `info` has its size set, as the call requires.
    unsafe {
        if !GetLastInputInfo(&mut info).as_bool() {
            return 0;
        }
        GetTickCount().wrapping_sub(info.dwTime) / 1000
    }
}

/// Hold the first keys, tap the last one, then let go: `[0x14, 0x27]` is CapsLock+Right.
/// Goes to whichever desktop is on screen.
pub fn press(keys: &[u16]) -> Result<(), String> {
    let key = |vk: u16, up: bool| {
        // Arrows, Home, End, Insert and the Windows key are "extended" keys.
        let mut flags = KEYBD_EVENT_FLAGS(0);
        if matches!(vk, 0x21..=0x28 | 0x2D | 0x5B) {
            flags |= KEYEVENTF_EXTENDEDKEY;
        }
        if up {
            flags |= KEYEVENTF_KEYUP;
        }
        INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(vk), dwFlags: flags, ..Default::default() } },
        }
    };
    let order = keys.iter().map(|k| (*k, false)).chain(keys.iter().rev().map(|k| (*k, true)));
    for (vk, up) in order {
        // SAFETY: one well-formed keyboard input.
        if unsafe { SendInput(&[key(vk, up)], size_of::<INPUT>() as i32) } != 1 {
            return Err("Windows refused the key. Is this desktop on screen?".into());
        }
        std::thread::sleep(std::time::Duration::from_millis(25));
    }
    Ok(())
}

pub fn move_mouse(x: i32, y: i32) -> Result<(), String> {
    // SAFETY: no pointers involved.
    unsafe { SetCursorPos(x, y) }.map_err(|e| e.message().to_string())
}

/// Stop the thread that owns a window of this class, as if it had hung.
pub fn freeze(class: &str) -> Result<(), String> {
    // SAFETY: the class name outlives the call; the thread handle is closed once.
    unsafe {
        let window = FindWindowW(&HSTRING::from(class), None).map_err(|e| e.message().to_string())?;
        let id = GetWindowThreadProcessId(window, None);
        let thread = OpenThread(THREAD_SUSPEND_RESUME, false, id).map_err(|e| e.message().to_string())?;
        let before = SuspendThread(thread);
        let _ = CloseHandle(thread);
        if before == u32::MAX { Err("could not stop the thread".into()) } else { Ok(()) }
    }
}
