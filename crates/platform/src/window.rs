//! Reading facts about top-level windows (DESIGN.md 4.2, 7.1, 8.2, 8.5).
//!
//! Nothing here moves windows yet. Moving arrives with the positioner in M1.

use std::ffi::c_void;
use std::path::Path;

use strider_layout::classify::{Verdict, WindowFacts, classify};
use windows::Win32::Foundation::{CloseHandle, HANDLE, HWND, LPARAM, RECT};
use windows::Win32::Graphics::Dwm::{
    DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS, DwmGetWindowAttribute,
};
use windows::Win32::Security::{GetTokenInformation, TOKEN_ELEVATION, TOKEN_QUERY, TokenElevation};
use windows::Win32::System::Threading::{
    GetCurrentProcessId, OpenProcess, OpenProcessToken, PROCESS_NAME_WIN32,
    PROCESS_QUERY_LIMITED_INFORMATION, QueryFullProcessImageNameW,
};
use windows::Win32::UI::HiDpi::GetDpiForWindow;
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GW_OWNER, GWL_EXSTYLE, GWL_STYLE, GetClassNameW, GetWindow, GetWindowLongPtrW,
    GetWindowRect, GetWindowThreadProcessId, InternalGetWindowText, IsIconic, IsWindowVisible,
    WS_CAPTION, WS_EX_APPWINDOW, WS_EX_DLGMODALFRAME, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    WS_EX_TOPMOST, WS_POPUP, WS_THICKFRAME,
};
use windows::core::{BOOL, PWSTR};

use crate::{Insets, Rect, WinId, rect_from};

pub(crate) fn hwnd(id: WinId) -> HWND {
    HWND(id.0 as *mut c_void)
}

pub(crate) fn win_id(h: HWND) -> WinId {
    WinId(h.0 as isize)
}

/// All top-level windows, front to back (Z-order).
pub fn top_level_windows() -> Vec<WinId> {
    unsafe extern "system" fn collect(h: HWND, lp: LPARAM) -> BOOL {
        // SAFETY: `lp` is the `&mut Vec` passed below; EnumWindows calls us
        // synchronously while it is alive.
        let list = unsafe { &mut *(lp.0 as *mut Vec<WinId>) };
        list.push(win_id(h));
        true.into()
    }
    let mut list: Vec<WinId> = Vec::new();
    // SAFETY: the callback only touches `list` through the pointer we pass.
    unsafe {
        let _ = EnumWindows(Some(collect), LPARAM(&mut list as *mut _ as isize));
    }
    list
}

/// The window that currently has keyboard focus.
pub fn desktop_window() -> Option<WinId> {
    // SAFETY: plain query.
    let h = unsafe { windows::Win32::UI::WindowsAndMessaging::GetShellWindow() };
    (!h.is_invalid()).then_some(WinId(h.0 as isize))
}

/// The window with keyboard focus, if any.
pub fn foreground() -> Option<WinId> {
    // SAFETY: read-only.
    let h = unsafe { windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow() };
    (!h.is_invalid()).then(|| win_id(h))
}

/// Class name, e.g. `Notepad`, `Chrome_WidgetWin_1`, `ApplicationFrameWindow`.
pub fn class_name(id: WinId) -> String {
    let mut buf = [0u16; 256];
    // SAFETY: writes at most buf.len() UTF-16 units.
    let n = unsafe { GetClassNameW(hwnd(id), &mut buf) };
    String::from_utf16_lossy(&buf[..n.max(0) as usize])
}

/// Window title. Uses `InternalGetWindowText`, which reads the cached title
/// without sending a message, so a hung app can never block us.
pub fn title(id: WinId) -> String {
    let mut buf = [0u16; 512];
    // SAFETY: writes at most buf.len() UTF-16 units.
    let n = unsafe { InternalGetWindowText(hwnd(id), &mut buf) };
    String::from_utf16_lossy(&buf[..n.max(0) as usize])
}

/// `GetWindowRect`: includes the invisible resize borders.
pub fn window_rect(id: WinId) -> Option<Rect> {
    let mut r = RECT::default();
    // SAFETY: plain out-param.
    unsafe { GetWindowRect(hwnd(id), &mut r) }.ok()?;
    Some(rect_from(r))
}

/// The part of the window you can actually see (DWM extended frame bounds).
pub fn frame_bounds(id: WinId) -> Option<Rect> {
    let mut r = RECT::default();
    // SAFETY: the buffer is a RECT and we pass its exact size.
    unsafe {
        DwmGetWindowAttribute(
            hwnd(id),
            DWMWA_EXTENDED_FRAME_BOUNDS,
            &mut r as *mut RECT as *mut c_void,
            size_of::<RECT>() as u32,
        )
    }
    .ok()?;
    Some(rect_from(r))
}

/// Nonzero when DWM hides the window: 1 = by its app, 2 = by the shell
/// (other virtual desktop), 4 = inherited from its owner.
pub fn cloaked(id: WinId) -> u32 {
    let mut v: u32 = 0;
    // SAFETY: the buffer is a u32 and we pass its exact size.
    let _ = unsafe {
        DwmGetWindowAttribute(
            hwnd(id),
            DWMWA_CLOAKED,
            &mut v as *mut u32 as *mut c_void,
            4,
        )
    };
    v
}

pub fn process_id(id: WinId) -> u32 {
    let mut pid = 0u32;
    // SAFETY: plain out-param.
    unsafe { GetWindowThreadProcessId(hwnd(id), Some(&mut pid)) };
    pid
}

/// Closes a process or token handle when dropped.
struct OwnedHandle(HANDLE);

impl Drop for OwnedHandle {
    fn drop(&mut self) {
        // SAFETY: we own this handle and close it exactly once.
        let _ = unsafe { CloseHandle(self.0) };
    }
}

fn open_process(pid: u32) -> Option<OwnedHandle> {
    // SAFETY: requests the least access that allows name and token queries.
    unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) }
        .ok()
        .map(OwnedHandle)
}

/// Full path of the process's executable.
pub fn exe_path(pid: u32) -> Option<String> {
    let process = open_process(pid)?;
    let mut buf = [0u16; 1024];
    let mut len = buf.len() as u32;
    // SAFETY: `len` holds the buffer size in UTF-16 units and gets the result length.
    unsafe {
        QueryFullProcessImageNameW(
            process.0,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut len,
        )
    }
    .ok()?;
    Some(String::from_utf16_lossy(&buf[..len as usize]))
}

/// `Some(true)` if the process runs elevated (as admin). `None` if Windows
/// won't tell us, which for a same-user process usually means elevated.
pub fn is_elevated(pid: u32) -> Option<bool> {
    let process = open_process(pid)?;
    let mut token = HANDLE::default();
    // SAFETY: plain out-param; the token is closed by OwnedHandle.
    unsafe { OpenProcessToken(process.0, TOKEN_QUERY, &mut token) }.ok()?;
    let token = OwnedHandle(token);
    let mut elevation = TOKEN_ELEVATION::default();
    let mut returned = 0u32;
    // SAFETY: the buffer is a TOKEN_ELEVATION and we pass its exact size.
    unsafe {
        GetTokenInformation(
            token.0,
            TokenElevation,
            Some(&mut elevation as *mut TOKEN_ELEVATION as *mut c_void),
            size_of::<TOKEN_ELEVATION>() as u32,
            &mut returned,
        )
    }
    .ok()?;
    Some(elevation.TokenIsElevated != 0)
}

/// Everything `strider-probe` prints about one window.
#[derive(Clone, Debug)]
pub struct WindowInfo {
    pub id: WinId,
    pub pid: u32,
    pub exe_path: Option<String>,
    pub class: String,
    pub title: String,
    pub style: u32,
    pub ex_style: u32,
    pub visible: bool,
    pub minimized: bool,
    pub cloaked: u32,
    pub window_rect: Option<Rect>,
    pub frame: Option<Rect>,
    pub dpi: u32,
    pub owner: Option<WinId>,
    pub owner_visible: Option<bool>,
    pub elevated: Option<bool>,
    pub own_process: bool,
}

fn has(bits: u32, flag: u32) -> bool {
    bits & flag == flag
}

impl WindowInfo {
    pub fn read(id: WinId) -> Self {
        let h = hwnd(id);
        let pid = process_id(id);
        // SAFETY: all of these only read state for a window handle; a stale
        // handle makes them fail or return 0, never crash.
        let (style, ex_style, visible, minimized, dpi, owner) = unsafe {
            (
                GetWindowLongPtrW(h, GWL_STYLE) as u32,
                GetWindowLongPtrW(h, GWL_EXSTYLE) as u32,
                IsWindowVisible(h).as_bool(),
                IsIconic(h).as_bool(),
                GetDpiForWindow(h),
                GetWindow(h, GW_OWNER)
                    .ok()
                    .filter(|o| !o.is_invalid())
                    .map(win_id),
            )
        };
        // SAFETY: as above.
        let owner_visible = owner.map(|o| unsafe { IsWindowVisible(hwnd(o)) }.as_bool());
        // SAFETY: plain call, no arguments.
        let own_pid = unsafe { GetCurrentProcessId() };
        Self {
            id,
            pid,
            exe_path: exe_path(pid),
            class: class_name(id),
            title: title(id),
            style,
            ex_style,
            visible,
            minimized,
            cloaked: cloaked(id),
            window_rect: window_rect(id),
            frame: frame_bounds(id),
            dpi,
            owner,
            owner_visible,
            elevated: is_elevated(pid),
            own_process: pid == own_pid,
        }
    }

    /// Just the file name, e.g. `Code.exe`. `?` if access was denied.
    pub fn exe_name(&self) -> &str {
        self.exe_path
            .as_deref()
            .and_then(|p| Path::new(p).file_name())
            .and_then(|n| n.to_str())
            .unwrap_or("?")
    }

    /// Invisible border around the visible frame (DESIGN.md 4.2).
    pub fn frame_insets(&self) -> Option<Insets> {
        Some(Insets::between(&self.window_rect?, &self.frame?))
    }

    pub fn facts(&self) -> WindowFacts {
        let size = self.frame.or(self.window_rect).unwrap_or_default();
        WindowFacts {
            class: self.class.clone(),
            title: self.title.clone(),
            visible: self.visible,
            minimized: self.minimized,
            cloaked: self.cloaked != 0,
            own_process: self.own_process,
            width: size.w,
            height: size.h,
            caption: has(self.style, WS_CAPTION.0),
            thick_frame: has(self.style, WS_THICKFRAME.0),
            popup: has(self.style, WS_POPUP.0),
            tool_window: has(self.ex_style, WS_EX_TOOLWINDOW.0),
            app_window: has(self.ex_style, WS_EX_APPWINDOW.0),
            no_activate: has(self.ex_style, WS_EX_NOACTIVATE.0),
            topmost: has(self.ex_style, WS_EX_TOPMOST.0),
            dlg_modal_frame: has(self.ex_style, WS_EX_DLGMODALFRAME.0),
            owner_visible: self.owner_visible,
            elevated: self.elevated,
        }
    }

    pub fn verdict(&self) -> Verdict {
        classify(&self.facts())
    }
}
