//! Running from an MSIX package (the Microsoft Store build).
//!
//! A packaged app can't rely on the `HKCU\...\Run` key to start with
//! Windows; the Store way is a `StartupTask` declared in the package
//! manifest (`packaging/msix/AppxManifest.xml`, task id `StriderStartup`),
//! which the user can switch on and off here or in Task Manager.

use windows::ApplicationModel::{StartupTask, StartupTaskState};
use windows::Win32::Storage::Packaging::Appx::GetCurrentPackageFullName;
use windows::core::HSTRING;

/// The startup task id in the package manifest.
pub const STARTUP_TASK_ID: &str = "StriderStartup";

/// Is Strider running from an MSIX package?
pub fn packaged() -> bool {
    let mut len = 0u32;
    // SAFETY: a length query only; APPMODEL_ERROR_NO_PACKAGE (15700) means
    // "not packaged".
    let r = unsafe { GetCurrentPackageFullName(&mut len, None) };
    r.0 != 15700
}

fn task() -> Option<StartupTask> {
    StartupTask::GetAsync(&HSTRING::from(STARTUP_TASK_ID))
        .ok()?
        .join()
        .ok()
}

/// Is the startup task on? `None` when not packaged.
pub fn startup_enabled() -> Option<bool> {
    if !packaged() {
        return None;
    }
    let state = task()?.State().ok()?;
    Some(state == StartupTaskState::Enabled || state == StartupTaskState::EnabledByPolicy)
}

/// Turn the startup task on or off; returns whether it is on afterwards.
/// Turning it on can be refused when the user switched it off in Task
/// Manager (only they can turn it back on there).
pub fn set_startup(on: bool) -> Result<bool, String> {
    let t = task().ok_or("the startup task isn't in this package")?;
    if on {
        let state = t
            .RequestEnableAsync()
            .and_then(|op| op.join())
            .map_err(|e| e.message().to_string())?;
        match state {
            StartupTaskState::Enabled | StartupTaskState::EnabledByPolicy => Ok(true),
            StartupTaskState::DisabledByUser => Err(
                "Windows has Strider's startup turned off. Turn it on in Task Manager > Startup apps."
                    .into(),
            ),
            _ => Ok(false),
        }
    } else {
        t.Disable().map_err(|e| e.message().to_string())?;
        Ok(false)
    }
}
