//! Tiny registry helpers for licensing: the machine's own ID (read-only)
//! and one small value under `HKCU\Software\Strider`.

use std::ffi::c_void;

use windows::Win32::System::Registry::{
    HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, REG_SZ, RRF_RT_REG_SZ, RRF_SUBKEY_WOW6464KEY,
    RegGetValueW, RegSetKeyValueW,
};
use windows::core::HSTRING;

fn get_sz(
    root: windows::Win32::System::Registry::HKEY,
    subkey: &str,
    name: &str,
    wow64: bool,
) -> Option<String> {
    let sk = HSTRING::from(subkey);
    let nm = HSTRING::from(name);
    let mut flags = RRF_RT_REG_SZ;
    if wow64 {
        flags |= RRF_SUBKEY_WOW6464KEY;
    }
    let mut buf = [0u16; 512];
    let mut len = (buf.len() * 2) as u32;
    // SAFETY: reads at most `len` bytes into `buf`.
    let r = unsafe {
        RegGetValueW(
            root,
            &sk,
            &nm,
            flags,
            None,
            Some(buf.as_mut_ptr() as *mut c_void),
            Some(&mut len),
        )
    };
    if r.is_err() {
        return None;
    }
    let n = (len as usize / 2).saturating_sub(1).min(buf.len());
    Some(String::from_utf16_lossy(&buf[..n]))
}

/// Windows' per-install machine ID (`HKLM\SOFTWARE\Microsoft\Cryptography\MachineGuid`).
pub fn machine_guid() -> Option<String> {
    get_sz(
        HKEY_LOCAL_MACHINE,
        r"SOFTWARE\Microsoft\Cryptography",
        "MachineGuid",
        true,
    )
    .filter(|s| !s.is_empty())
}

/// Read `HKCU\Software\Strider\{name}`.
pub fn read_user(name: &str) -> Option<String> {
    get_sz(HKEY_CURRENT_USER, r"Software\Strider", name, false)
}

/// Write `HKCU\Software\Strider\{name}` (creating the key if needed).
pub fn write_user(name: &str, value: &str) -> bool {
    let sk = HSTRING::from(r"Software\Strider");
    let nm = HSTRING::from(name);
    let data: Vec<u16> = value.encode_utf16().chain(std::iter::once(0)).collect();
    // SAFETY: writes our own value; `data` outlives the call.
    unsafe {
        RegSetKeyValueW(
            HKEY_CURRENT_USER,
            &sk,
            &nm,
            REG_SZ.0,
            Some(data.as_ptr() as *const c_void),
            (data.len() * 2) as u32,
        )
        .is_ok()
    }
}
