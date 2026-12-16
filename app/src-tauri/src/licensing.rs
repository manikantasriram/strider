// The window manager stays paused unless both the user and licence permit tiling.
// Network operations run off the Tauri loop. The clock never waits on WinHTTP.
use super::*;
use std::time::{Duration, Instant};
use strider_core::{License, LicenseState, license_now};

#[derive(Default)]
pub struct Pause {
    pub manual: bool,
    pub until: Option<Instant>,
}

impl Pause {
    fn effective(&mut self, now: Instant, allowed: bool) -> bool {
        if self.until.is_some_and(|t| t <= now) {
            *self = Self::default();
        }
        self.manual || !allowed
    }
}

#[test]
fn timed_pause_cannot_resume_an_expired_trial_or_reset_manual_pause() {
    let end = Instant::now() + Duration::from_secs(900);
    let mut pause = Pause { manual: true, until: Some(end) };
    assert!(pause.effective(Instant::now(), true));
    assert!(pause.effective(end, false));
    assert!(!pause.effective(end, true));
    pause.manual = true;
    assert!(pause.effective(end, true));
    assert!(pause.effective(end, false));
}

#[derive(Default)]
pub struct Meeting {
    detected: bool,
    pub ignore_until_end: bool,
}
impl Meeting {
    fn observe(&mut self, detected: bool) {
        self.detected = detected;
        if !detected { self.ignore_until_end = false; }
    }
    fn active(&self) -> bool { self.detected && !self.ignore_until_end }
}

#[test]
fn manual_resume_only_skips_current_meeting() {
    let mut m = Meeting::default();
    m.observe(true);
    assert!(m.active());
    m.ignore_until_end = true;
    m.observe(true);
    assert!(!m.active());
    m.observe(false);
    m.observe(true);
    assert!(m.active());
}

pub struct Access {
    pub meeting: Mutex<Meeting>,
    record: Mutex<License>,
    snapshot: Mutex<License>,
    pub status: Mutex<LicenseState>,
    pub pause: Mutex<Pause>,
}

impl Access {
    pub fn load() -> Self {
        let record = License::load();
        Self {
            status: Mutex::new(record.state()),
            snapshot: Mutex::new(record.clone()),
            record: Mutex::new(record),
            pause: Mutex::default(),
            meeting: Mutex::default(),
        }
    }
    pub fn allowed(&self) -> bool { lock(&self.status).allows_tiling() }
}

pub fn sync(app: &AppHandle) -> bool {
    let s = app.state::<StriderApp>();
    let mut paused = lock(&s.paused);
    let mut choice = lock(&s.access.pause);
    let status = lock(&s.access.snapshot).state();
    let mut previous = lock(&s.access.status);
    let changed = status != *previous;
    let allowed = status.allows_tiling();
    let was_allowed = previous.allows_tiling();
    *previous = status.clone();
    let next = choice.effective(Instant::now(), allowed) || lock(&s.access.meeting).active();
    let toggled = *paused != next;
    if toggled {
        *paused = next;
        s.core.send(if next { Command::Pause } else { Command::Resume });
    }
    drop(previous);
    drop(choice);
    drop(paused);
    if toggled || changed {
        let _ = s.pause_item.set_text(if !allowed { "Activate Strider…" } else if next { "Resume tiling" } else { "Pause tiling" });
        let _ = app.emit("paused-changed", next);
    }
    if changed {
        let _ = app.emit("license-changed", status);
        if was_allowed && !allowed {
            let _ = app.emit("open-page", "license");
            s.core.send(Command::Notify("Open Settings → Licence to continue tiling.".into()));
        }
    }
    next
}

pub fn watch(app: AppHandle) {
    // Keep scanning separate from the licence timer. A slow window must not delay expiry.
    let monitor = app.clone();
    std::thread::spawn(move || loop {
        let s = monitor.state::<StriderApp>();
        let enabled = lock(&s.settings).auto_meetings;
        let active = enabled && s.access.allowed() && strider_core::meeting_active();
        lock(&s.access.meeting).observe(active);
        std::thread::sleep(Duration::from_secs(5));
    });
    std::thread::spawn(move || {
        let mut tick = 0u32;
        loop {
            sync(&app);
            if tick % 60 == 0 {
                let handle = app.clone();
                std::thread::spawn(move || {
                    let s = handle.state::<StriderApp>();
                    if let Ok(mut record) = s.access.record.try_lock() {
                        if tick % 600 == 0 { record.touch(license_now()); }
                        record.revalidate();
                        *lock(&s.access.snapshot) = record.clone();
                    }
                });
            }
            tick = tick.wrapping_add(1);
            std::thread::sleep(Duration::from_secs(1));
        }
    });
}

#[tauri::command]
pub fn pause_for(app: AppHandle, minutes: u32) -> Result<bool, String> {
    if !matches!(minutes, 15 | 30 | 60) { return Err("Choose 15, 30 or 60 minutes.".into()); }
    *lock(&app.state::<StriderApp>().access.pause) = Pause {
        manual: true, until: Some(Instant::now() + Duration::from_secs(u64::from(minutes) * 60)),
    };
    Ok(sync(&app))
}

#[tauri::command]
pub async fn license_action(app: AppHandle, action: String, key: Option<String>) -> Result<LicenseState, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let s = app.state::<StriderApp>();
        let mut record = lock(&s.access.record);
        match action.as_str() {
            "activate" if matches!(record.state(), LicenseState::Trial { .. } | LicenseState::Expired) => {
                record.activate(key.as_deref().unwrap_or(""))?;
            }
            "refresh" => {
                if !record.revalidate_now() { return Err("Could not check the licence. Check your connection.".to_string()); }
            }
            "deactivate" => { record.deactivate()?; }
            _ => return Err("Licence action unavailable.".into()),
        }
        *lock(&s.access.snapshot) = record.clone();
        drop(record);
        sync(&app);
        let result = lock(&s.access.status).clone();
        Ok(result)
    }).await.map_err(|_| "Licence check interrupted.".to_string())?
}
