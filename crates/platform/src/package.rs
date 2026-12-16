//! Running from an MSIX package (the Microsoft Store build).
//!
//! A packaged app can't rely on the `HKCU\...\Run` key to start with
//! Windows; the Store way is a `StartupTask` declared in the package
//! manifest (`packaging/msix/AppxManifest.xml`, task id `StriderStartup`),
//! which the user can switch on and off here or in Task Manager.

use windows::ApplicationModel::{StartupTask, StartupTaskState};
use windows::Win32::Storage::Packaging::Appx::{
    GetCurrentPackageFamilyName, GetCurrentPackageFullName, GetPackagesByPackageFamily,
};
use windows::Win32::Foundation::{ERROR_INSUFFICIENT_BUFFER, ERROR_SUCCESS};
use windows::core::{PCWSTR, PWSTR};
use windows::core::HSTRING;

/// Fixed help, support and purchase links.
#[derive(Clone, Copy)]
pub enum Destination {
    ReleaseNotes,
    Purchase,
    Privacy,
    Touchpad,
    ReportBug,
    Feedback,
}
pub const SUPPORT_EMAIL: &str = "strider.support@gmail.com";

impl Destination {
    fn url(self) -> String {
        match self {
            Self::Purchase => "https://striderwm.vercel.app/#pricing".into(),
            Self::ReleaseNotes => "https://striderwm.vercel.app/release-notes/".into(),
            Self::Privacy => "https://striderwm.vercel.app/privacy/".into(),
            Self::Touchpad => "ms-settings:devices-touchpad".into(),
            Self::ReportBug | Self::Feedback => {
                let topic = if matches!(self, Self::ReportBug) {
                    "Strider%20bug%20report"
                } else {
                    "Strider%20feedback"
                };
                format!("mailto:{SUPPORT_EMAIL}?subject={topic}%20({})", env!("CARGO_PKG_VERSION"))
            }
        }
    }

    pub fn open(self) -> Result<(), String> {
        open_link(&self.url())
    }
}

/// A canonical HTTPS URL checked by the workspace command.
pub fn open_workspace_site(url: &str) -> Result<(),String> {
    if !url.starts_with("https://") || url.chars().any(char::is_control) {
        return Err("Use an HTTPS website.".into());
    }
    open_link(url)
}

pub fn fixed_drive(letter: u8) -> bool {
    if !letter.is_ascii_alphabetic() { return false; }
    #[link(name="kernel32")]
    unsafe extern "system" { fn GetDriveTypeW(root: *const u16) -> u32; }
    let root = [letter as u16,58,92,0];
    // SAFETY: root is a terminated drive root. DRIVE_FIXED is 3.
    unsafe { GetDriveTypeW(root.as_ptr()) == 3 }
}

fn open_link(target: &str) -> Result<(), String> {
        use windows::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};
        use windows::core::w;
        let url = HSTRING::from(target);
        // SAFETY: both UTF-16 strings live through this synchronous call.
        // No parameters, verb from the webview, or command interpreter.
        let status = unsafe {
            ShellExecuteW(None, w!("open"), &url, PCWSTR::null(), PCWSTR::null(), SW_SHOWNORMAL)
        };
        if status.0 as isize > 32 {
            Ok(())
        } else {
            Err("Windows could not open this link. Check your default apps.".into())
        }
}

#[test]
fn destinations_are_fixed_windows_links() {
    use Destination::*;
    assert_eq!(Purchase.url(), "https://striderwm.vercel.app/#pricing");
    assert_eq!(Privacy.url(), "https://striderwm.vercel.app/privacy/");
    assert_eq!(ReleaseNotes.url(), "https://striderwm.vercel.app/release-notes/");
    assert_eq!(Touchpad.url(), "ms-settings:devices-touchpad");
    for dest in [ReportBug, Feedback] {
        let url = dest.url();
        assert!(url.starts_with("mailto:strider.support@gmail.com?subject=Strider%20"));
        assert!(url.ends_with(&format!("({})", env!("CARGO_PKG_VERSION"))));
        assert!(!url.contains('&'));
    }
    assert_ne!(ReportBug.url(), Feedback.url());
}

/// The startup task id in the package manifest.
pub const STARTUP_TASK_ID: &str = "StriderStartup";

/// Is Strider running from an MSIX package?
pub fn packaged() -> bool {
    let mut len = 0u32;
    // SAFETY: a length query only; APPMODEL_ERROR_NO_PACKAGE (15700) means
    // "not packaged".
    let r = unsafe { GetCurrentPackageFullName(&mut len, None) };
    r == ERROR_INSUFFICIENT_BUFFER && len > 1
}

/// A full-trust tray process can outlive MSIX deregistration. Its process
/// identity stays valid, so check the *user's* registration independently.
fn current_family() -> Option<Vec<u16>> {
    let mut len = 0;
    // SAFETY: the first call only asks for the UTF-16 length incl. NUL.
    if unsafe { GetCurrentPackageFamilyName(&mut len, None) } != ERROR_INSUFFICIENT_BUFFER
        || !(2..=256).contains(&len)
    {
        return None;
    }
    let mut family = vec![0u16; len as usize];
    // SAFETY: this buffer contains exactly len writable UTF-16 units.
    let result = unsafe { GetCurrentPackageFamilyName(&mut len, Some(PWSTR(family.as_mut_ptr()))) };
    (result == ERROR_SUCCESS && family.last() == Some(&0)).then_some(family)
}

fn registered(family: &[u16]) -> Option<bool> {
    if family.last() != Some(&0) {
        return None;
    }
    let (mut count, mut length) = (0, 0);
    // SAFETY: family is NUL terminated and lives through this size-only query.
    // Both optional output arrays are null with their capacities set to zero.
    let result = unsafe {
        GetPackagesByPackageFamily(PCWSTR(family.as_ptr()), &mut count, None, &mut length, None)
    };
    if result == ERROR_SUCCESS {
        Some(count > 0)
    } else if result == ERROR_INSUFFICIENT_BUFFER && count > 0 {
        Some(true)
    } else {
        None // An API failure must not close a working session.
    }
}

#[derive(Default)]
struct Registration {
    seen: bool,
    misses: u8,
}
impl Registration {
    fn removed(&mut self, value: Option<bool>) -> bool {
        match value {
            Some(true) => {
                self.seen = true;
                self.misses = 0;
            }
            Some(false) => self.misses = self.misses.saturating_add(1),
            // An unavailable sample is neither absence nor a reinstall.
            None => return false,
        }
        // The family is only available to a packaged process. Removal can
        // race startup before our very first positive query. Give a new
        // registration one extra sample to settle, never count API errors.
        self.misses >= if self.seen { 2 } else { 3 }
    }
}

/// Do not depend on a settings window being open to clean up the strip.
/// The check only queries this package family. It never inspects other apps.
pub fn watch_removal(quit: impl FnOnce() + Send + 'static) -> std::io::Result<()> {
    if !packaged() {
        // A per-session event lets setup request the normal tray shutdown even
        // while the settings UI is busy. No second WebView or process launch.
        std::thread::Builder::new().name("strider-setup".into()).spawn(move || {
            use windows::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
            use windows::Win32::System::Threading::{CreateEventW, WaitForSingleObject, INFINITE};
            use windows::core::w;
            // SAFETY: the static name lives for the call, default security is
            // used and this thread owns the handle until the wait completes.
            let Ok(signal) = (unsafe {
                CreateEventW(None, false, false, w!("Local\\app.strider.wm.CloseForSetup"))
            }) else { return }; // Older setup can still use --cmd quit.
            let result = unsafe { WaitForSingleObject(signal, INFINITE) };
            let _ = unsafe { CloseHandle(signal) };
            if result == WAIT_OBJECT_0 {
                quit();
            }
        })?;
        return Ok(());
    }
    let family = current_family()
        .ok_or_else(|| std::io::Error::other("Could not read the Strider package identity"))?;
    std::thread::Builder::new().name("strider-package".into()).spawn(move || {
        let mut state = Registration::default();
        loop {
            if state.removed(registered(&family)) {
                quit();
                break;
            }
            std::thread::sleep(std::time::Duration::from_secs(4));
        }
    })?;
    Ok(())
}

#[test]
fn removal_survives_intermittent_registration_errors() {
    let mut state = Registration::default();
    for value in [Some(true), Some(false), None, None] {
        assert!(!state.removed(value));
    }
    assert!(state.removed(Some(false)));
}

#[test]
fn registration_ignores_errors_and_resets_on_reinstall() {
    let mut state = Registration::default();
    for value in [None, Some(false), Some(false), Some(true), Some(false), None,
                  Some(true), Some(false)] {
        assert!(!state.removed(value));
    }
    assert!(state.removed(Some(false)));
    assert_eq!(registered(&[]), None);
}

#[test]
fn uninstall_before_the_first_poll_cannot_orphan_the_tray() {
    let mut startup = Registration::default();
    for value in [None, Some(false), Some(false), None, None] {
        assert!(!startup.removed(value));
    }
    assert!(startup.removed(Some(false)));

    let mut delayed = Registration::default();
    for value in [Some(false), Some(false), Some(true), Some(false), Some(true)] {
        assert!(!delayed.removed(value));
    }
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


pub fn signal_ready() {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{OpenEventW, SetEvent, EVENT_MODIFY_STATE};
    use windows::core::w;
    // SAFETY: open only the existing setup event in this session.
    unsafe {
        if let Ok(handle) = OpenEventW(EVENT_MODIFY_STATE, false, w!("Local\\app.strider.wm.UpdateReady")) {
            let _ = SetEvent(handle);
            let _ = CloseHandle(handle);
        }
    }
}
