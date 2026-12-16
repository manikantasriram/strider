//! Tiny registry helpers for licensing: the machine's own ID (read-only)
//! and one small value under `HKCU\Software\Strider`.

use std::ffi::c_void;

use windows::Win32::System::Registry::{
    HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, REG_SZ, RRF_RT_REG_DWORD, RRF_RT_REG_SZ,
    RRF_SUBKEY_WOW6464KEY, RegGetValueW, RegSetKeyValueW,
};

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

/// Normalize the board UUID, CPU ID, and Windows system disk serial. Some
/// firmware leaves a field blank; keep its position in the fingerprint.
pub fn hardware_identifiers() -> Option<String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    let root = get_sz(
        HKEY_LOCAL_MACHINE,
        r"SOFTWARE\Microsoft\Windows NT\CurrentVersion",
        "SystemRoot",
        true,
    )?;
    let executable =
        std::path::Path::new(&root).join(r"System32\WindowsPowerShell\v1.0\powershell.exe");
    let script = r#"
        $board = (Get-CimInstance Win32_ComputerSystemProduct).UUID
        $cpu = ((Get-CimInstance Win32_Processor).ProcessorId | Sort-Object) -join ','
        $letter = (Get-CimInstance Win32_OperatingSystem).SystemDrive.TrimEnd(':')
        $disk = (Get-Partition -DriveLetter $letter | Get-Disk).SerialNumber
        [Console]::WriteLine(([string]$board).Trim() + "|" + ([string]$cpu).Trim() + "|" + ([string]$disk).Trim())
    "#;
    let output = Command::new(executable)
        .args([
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            script,
        ])
        .creation_flags(0x08000000) // CREATE_NO_WINDOW
        .output()
        .ok()?;
    let values = String::from_utf8(output.stdout)
        .ok()?
        .trim()
        .to_ascii_lowercase();
    let fields: Vec<_> = values.split('|').collect();
    (output.status.success() && fields.len() == 3 && fields.iter().any(|value| !value.is_empty()))
        .then_some(values)
}

#[cfg(test)]
mod tests {
    #[test]
    fn machine_identity_is_available_for_licensing() {
        assert!(super::machine_guid().is_some(), "Windows MachineGuid is unavailable");
        assert!(
            super::hardware_identifiers().is_some(),
            "Windows hardware identification did not return a fingerprint"
        );
    }
}
