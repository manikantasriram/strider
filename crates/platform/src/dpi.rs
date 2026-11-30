//! DPI awareness (DESIGN.md 4.1, 8.4).

use windows::Win32::UI::HiDpi::{
    DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, SetProcessDpiAwarenessContext,
};

/// Make every coordinate we read or write physical pixels.
///
/// Must run before any window is created. The final app sets this in its
/// manifest instead. Returns false if it was already set (e.g. by a manifest),
/// which is fine.
pub fn set_per_monitor_v2() -> bool {
    // SAFETY: takes a constant, touches only process-wide DPI state.
    unsafe { SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2).is_ok() }
}
