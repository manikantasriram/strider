//! Monitors and their work areas.

use windows::Win32::Foundation::{LPARAM, RECT};
use windows::Win32::Graphics::Gdi::{
    EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFO, MONITORINFOEXW,
};
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
use windows::core::BOOL;

use crate::{Rect, rect_from};

/// `MONITORINFO.dwFlags` bit for the primary monitor (winuser.h). Defined here
/// because windows 0.62 exposes it under a different module.
const MONITORINFOF_PRIMARY: u32 = 1;

#[derive(Clone, Debug, PartialEq)]
pub struct MonitorInfo {
    /// Only valid until the display configuration changes.
    pub handle: isize,
    /// Stable-ish device name, e.g. `\\.\DISPLAY1`. Used to remember
    /// per-display settings ("turn Strider off for this display").
    pub name: String,
    pub rect: Rect,
    /// Screen minus the taskbar.
    pub work_area: Rect,
    pub dpi: u32,
    pub primary: bool,
}

impl MonitorInfo {
    /// Scale factor in percent (96 DPI = 100 %).
    pub fn scale_percent(&self) -> u32 {
        self.dpi * 100 / 96
    }
}

/// All monitors, primary first, then left to right.
pub fn monitors() -> Vec<MonitorInfo> {
    unsafe extern "system" fn collect(m: HMONITOR, _: HDC, _: *mut RECT, lp: LPARAM) -> BOOL {
        // SAFETY: `lp` is the `&mut Vec` passed below, alive for the whole
        // EnumDisplayMonitors call, which runs this callback synchronously.
        let list = unsafe { &mut *(lp.0 as *mut Vec<MonitorInfo>) };
        let mut mi = MONITORINFOEXW::default();
        mi.monitorInfo.cbSize = size_of::<MONITORINFOEXW>() as u32;
        // SAFETY: `m` comes from the enumeration; cbSize says it's the EX struct.
        if unsafe { GetMonitorInfoW(m, &mut mi as *mut MONITORINFOEXW as *mut MONITORINFO) }
            .as_bool()
        {
            let (mut dx, mut dy) = (96u32, 96u32);
            // SAFETY: plain out-params.
            let _ = unsafe { GetDpiForMonitor(m, MDT_EFFECTIVE_DPI, &mut dx, &mut dy) };
            let len = mi
                .szDevice
                .iter()
                .position(|c| *c == 0)
                .unwrap_or(mi.szDevice.len());
            list.push(MonitorInfo {
                handle: m.0 as isize,
                name: String::from_utf16_lossy(&mi.szDevice[..len]),
                rect: rect_from(mi.monitorInfo.rcMonitor),
                work_area: rect_from(mi.monitorInfo.rcWork),
                dpi: dx,
                primary: mi.monitorInfo.dwFlags & MONITORINFOF_PRIMARY != 0,
            });
        }
        true.into()
    }

    let mut list: Vec<MonitorInfo> = Vec::new();
    // SAFETY: the callback only touches `list` through the pointer we pass.
    unsafe {
        let _ = EnumDisplayMonitors(
            None,
            None,
            Some(collect),
            LPARAM(&mut list as *mut _ as isize),
        );
    }
    list.sort_by_key(|m| (!m.primary, m.rect.x, m.rect.y));
    list
}
