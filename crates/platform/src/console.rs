//! Ctrl+C and console-close handling, so quitting from a terminal always
//! puts windows back first (DESIGN.md 4.3, "Never lose a window").

use std::sync::OnceLock;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use windows::Win32::System::Console::SetConsoleCtrlHandler;
use windows::core::BOOL;

use crate::host::QuitHandle;

static QUIT: OnceLock<QuitHandle> = OnceLock::new();
static DONE: AtomicBool = AtomicBool::new(false);

// Console control events (wincon.h).
const CTRL_CLOSE_EVENT: u32 = 2;
const CTRL_LOGOFF_EVENT: u32 = 5;
const CTRL_SHUTDOWN_EVENT: u32 = 6;

/// Runs on a thread Windows creates for us, not the core thread.
unsafe extern "system" fn on_ctrl(kind: u32) -> BOOL {
    if let Some(q) = QUIT.get() {
        q.post();
    }
    // For close/logoff/shutdown Windows kills the process as soon as we
    // return, so wait (briefly) for the core thread to finish restoring.
    if matches!(
        kind,
        CTRL_CLOSE_EVENT | CTRL_LOGOFF_EVENT | CTRL_SHUTDOWN_EVENT
    ) {
        let start = Instant::now();
        while !DONE.load(Ordering::SeqCst) && start.elapsed() < Duration::from_secs(4) {
            std::thread::sleep(Duration::from_millis(20));
        }
    }
    true.into() // handled: don't run the default "terminate now"
}

/// Turn Ctrl+C / closing the console into a clean quit request.
pub fn install_ctrl_handler(quit: QuitHandle) {
    let _ = QUIT.set(quit);
    // SAFETY: `on_ctrl` is a valid handler for the life of the process.
    let _ = unsafe { SetConsoleCtrlHandler(Some(on_ctrl), true) };
}

/// Call once windows have been restored, so a pending close can finish.
pub fn mark_shutdown_done() {
    DONE.store(true, Ordering::SeqCst);
}
