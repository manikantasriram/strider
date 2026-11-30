//! Virtual desktops through the documented `IVirtualDesktopManager`
//! (DESIGN.md 8.6). Each desktop gets its own strip ("each Space gets a
//! strip of its own"). The undocumented internal interfaces are not used.

use windows::Win32::System::Com::{
    CLSCTX_ALL, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
};
use windows::Win32::UI::Shell::{IVirtualDesktopManager, VirtualDesktopManager};

use crate::WinId;
use crate::window::hwnd;

/// Initialise COM on the calling thread (the core thread). Safe to call twice.
pub fn init_com() {
    // SAFETY: per-thread COM init; a second call just returns S_FALSE.
    let _ = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
}

pub struct VirtualDesktops {
    mgr: IVirtualDesktopManager,
}

impl VirtualDesktops {
    /// `None` if the shell doesn't provide the manager (very old Windows).
    pub fn new() -> Option<VirtualDesktops> {
        // SAFETY: standard COM activation of a documented shell object.
        let mgr: IVirtualDesktopManager =
            unsafe { CoCreateInstance(&VirtualDesktopManager, None, CLSCTX_ALL) }.ok()?;
        Some(VirtualDesktops { mgr })
    }

    /// The desktop a window lives on, as a number (0 if unknown).
    pub fn desktop_of(&self, win: WinId) -> u128 {
        // SAFETY: plain query; fails for windows the shell doesn't track.
        unsafe { self.mgr.GetWindowDesktopId(hwnd(win)) }
            .map(|g| g.to_u128())
            .unwrap_or(0)
    }

    /// True if the window is on the desktop the user is looking at.
    pub fn is_on_current(&self, win: WinId) -> bool {
        // SAFETY: plain query.
        unsafe { self.mgr.IsWindowOnCurrentVirtualDesktop(hwnd(win)) }
            .map(|b| b.as_bool())
            .unwrap_or(true)
    }
}
