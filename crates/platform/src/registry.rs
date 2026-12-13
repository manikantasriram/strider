//! Read the current Windows accent for the optional accent theme.
use std::ffi::c_void;
use windows::core::HSTRING;
use windows::Win32::System::Registry::{HKEY_CURRENT_USER, RRF_RT_REG_DWORD, RegGetValueW};

/// The Windows accent colour (Settings > Personalization > Colours) as
/// 0xRRGGBB, if set.
pub fn accent_color() -> Option<u32> {
    let sk = HSTRING::from(r"Software\Microsoft\Windows\DWM");
    let nm = HSTRING::from("AccentColor");
    let mut v: u32 = 0;
    let mut len = 4u32;
    // SAFETY: reads one DWORD into `v`.
    let r = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            &sk,
            &nm,
            RRF_RT_REG_DWORD,
            None,
            Some(&mut v as *mut u32 as *mut c_void),
            Some(&mut len),
        )
    };
    // Stored as 0xAABBGGRR.
    r.is_ok()
        .then_some(((v & 0xFF) << 16) | (v & 0xFF00) | ((v >> 16) & 0xFF))
}
