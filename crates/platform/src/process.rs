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

/// Run a command on its own, invisible Windows desktop and wait for it.
/// Windows, focus, hooks and shortcuts there are separate from the user's, so
/// tests can move real windows without touching anything they have open.
/// Returns the exit code, or an error if it didn't start or ran out of time.
///
/// `show` puts that desktop on screen while the command runs, because only
/// the desktop on screen gets real keys and mouse movement. The person's own
/// desktop comes back when the command ends or the time is up.
pub fn run_on_private_desktop(command: &[String], ms: u32, show: bool) -> Result<u32, String> {
    use windows::Win32::Foundation::{HANDLE_FLAG_INHERIT, SetHandleInformation, WAIT_OBJECT_0};
    use windows::Win32::System::Console::{GetStdHandle, STD_ERROR_HANDLE, STD_OUTPUT_HANDLE};
    use windows::Win32::System::StationsAndDesktops::{
        CloseDesktop, CreateDesktopW, DESKTOP_ACCESS_FLAGS, DESKTOP_CONTROL_FLAGS, OpenInputDesktop,
        SwitchDesktop,
    };
    use windows::Win32::System::Threading::{
        CreateProcessW, GetExitCodeProcess, PROCESS_CREATION_FLAGS, PROCESS_INFORMATION,
        STARTF_USESTDHANDLES, STARTUPINFOW, TerminateProcess,
    };
    use windows::core::{HSTRING, PWSTR};

    const GENERIC_ALL: u32 = 0x1000_0000;
    let name = format!("StriderTest{}", std::process::id());
    let mut desktop_name: Vec<u16> = name.encode_utf16().chain([0]).collect();
    let quoted: Vec<String> = command.iter().map(|a| format!("\"{a}\"")).collect();
    let mut line: Vec<u16> = quoted.join(" ").encode_utf16().chain([0]).collect();
    // SAFETY: every buffer outlives the call that uses it; the process,
    // thread and desktop handles are closed once, below.
    unsafe {
        let desktop = CreateDesktopW(
            &HSTRING::from(name.as_str()),
            None,
            None,
            DESKTOP_CONTROL_FLAGS(0),
            GENERIC_ALL,
            None,
        )
        .map_err(|e| format!("desktop: {e}"))?;
        let mut theirs = None;
        if show {
            let current = OpenInputDesktop(DESKTOP_CONTROL_FLAGS(0), false, DESKTOP_ACCESS_FLAGS(GENERIC_ALL));
            match current {
                Ok(d) if SwitchDesktop(desktop).is_ok() => theirs = Some(d),
                _ => {
                    let _ = CloseDesktop(desktop);
                    return Err("could not show the test desktop. Is the PC locked?".into());
                }
            }
        }
        let out = GetStdHandle(STD_OUTPUT_HANDLE).unwrap_or_default();
        let err = GetStdHandle(STD_ERROR_HANDLE).unwrap_or_default();
        for h in [out, err] {
            let _ = SetHandleInformation(h, HANDLE_FLAG_INHERIT.0, HANDLE_FLAG_INHERIT);
        }
        let startup = STARTUPINFOW {
            cb: size_of::<STARTUPINFOW>() as u32,
            lpDesktop: PWSTR(desktop_name.as_mut_ptr()),
            dwFlags: STARTF_USESTDHANDLES,
            hStdOutput: out,
            hStdError: err,
            ..Default::default()
        };
        let mut info = PROCESS_INFORMATION::default();
        let started = CreateProcessW(
            None,
            Some(PWSTR(line.as_mut_ptr())),
            None,
            None,
            true,
            PROCESS_CREATION_FLAGS(0),
            None,
            None,
            &startup,
            &mut info,
        );
        let result = match started {
            Err(e) => Err(format!("couldn't start it: {e}")),
            Ok(()) => {
                let result = if WaitForSingleObject(info.hProcess, ms) == WAIT_OBJECT_0 {
                    let mut code = 1;
                    let _ = GetExitCodeProcess(info.hProcess, &mut code);
                    Ok(code)
                } else {
                    let _ = TerminateProcess(info.hProcess, 1);
                    Err(format!("still running after {ms} ms"))
                };
                let _ = CloseHandle(info.hThread);
                let _ = CloseHandle(info.hProcess);
                result
            }
        };
        if let Some(theirs) = theirs {
            let _ = SwitchDesktop(theirs);
            let _ = CloseDesktop(theirs);
        }
        let _ = CloseDesktop(desktop);
        result
    }
}
