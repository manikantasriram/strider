//! Looking at other processes: who is running, and waiting for one to end.

use windows::Win32::Foundation::CloseHandle;
use windows::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS,
};
use windows::Win32::System::Threading::{OpenProcess, PROCESS_SYNCHRONIZE, WaitForSingleObject};

/// Executable names of every running process (no paths).
pub fn running() -> Vec<String> {
    let mut out = Vec::new();
    // SAFETY: the snapshot handle is closed below; `entry` has dwSize set as
    // the API requires, and the name it returns is null-terminated.
    unsafe {
        let Ok(snapshot) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return out;
        };
        let mut entry = PROCESSENTRY32W {
            dwSize: size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let mut more = Process32FirstW(snapshot, &mut entry).is_ok();
        while more {
            let name = &entry.szExeFile;
            let len = name.iter().position(|c| *c == 0).unwrap_or(name.len());
            out.push(String::from_utf16_lossy(&name[..len]));
            more = Process32NextW(snapshot, &mut entry).is_ok();
        }
        let _ = CloseHandle(snapshot);
    }
    out
}

/// Wait until process `pid` has ended, at most `ms`. Returns at once if it
/// is already gone.
pub fn wait_for_exit(pid: u32, ms: u32) {
    // SAFETY: a wait-only handle, closed after use.
    unsafe {
        if let Ok(process) = OpenProcess(PROCESS_SYNCHRONIZE, false, pid) {
            WaitForSingleObject(process, ms);
            let _ = CloseHandle(process);
        }
    }
}

#[test]
fn the_running_list_includes_this_test() {
    let me = std::env::current_exe().unwrap();
    let me = me.file_name().unwrap().to_string_lossy().to_string();
    assert!(running().iter().any(|p| p.eq_ignore_ascii_case(&me)));
}

#[test]
fn waiting_for_a_process_ends_when_it_does() {
    let mut child = std::process::Command::new("cmd").args(["/c", "exit"]).spawn().unwrap();
    let t = std::time::Instant::now();
    wait_for_exit(child.id(), 20_000);
    assert!(t.elapsed().as_secs() < 15);
    assert!(child.try_wait().unwrap().is_some());
}
