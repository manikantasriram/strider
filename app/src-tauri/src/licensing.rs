// The window manager stays paused unless both the user and licence permit tiling.
// Network operations run off the Tauri loop. The clock never waits on WinHTTP.
use super::*;
use std::time::{Duration, Instant};

#[derive(Default)]
pub struct Pause {
    pub manual: bool,
    pub until: Option<Instant>,
}

impl Pause {
    fn effective(&mut self, now: Instant) -> bool {
        if self.until.is_some_and(|t| t <= now) {
            *self = Self::default();
        }
        self.manual
    }
}

#[test]
fn timed_pause_respects_manual_pause() {
    let end = Instant::now() + Duration::from_secs(900);
    let mut pause = Pause { manual: true, until: Some(end) };
    assert!(pause.effective(Instant::now()));
    assert!(pause.effective(end));
    assert!(!pause.effective(end));
    pause.manual = true;
    assert!(pause.effective(end));
    assert!(pause.effective(end));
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
    pub pause: Mutex<Pause>,
}

impl Access {
    pub fn load() -> Self {
        Self {
            pause: Mutex::default(),
            meeting: Mutex::default(),
        }
    }
    pub fn allowed(&self) -> bool { true }
}

pub fn sync(app: &AppHandle) -> bool {
    let s = app.state::<StriderApp>();
    let mut paused = lock(&s.paused);
    let mut choice = lock(&s.access.pause);
    let next = choice.effective(Instant::now()) || lock(&s.access.meeting).active();
    let toggled = *paused != next;
    if toggled {
        *paused = next;
        s.core.send(if next { Command::Pause } else { Command::Resume });
    }
    drop(choice);
    drop(paused);
    if toggled {
        let _ = s.pause_item.set_text(if next { "Resume tiling" } else { "Pause tiling" });
        let _ = app.emit("paused-changed", next);
    }
    next
}

pub fn watch(app: AppHandle) {
    // Keep meeting detection independent of the retired licensing service.
    let monitor = app.clone();
    std::thread::spawn(move || loop {
        let s = monitor.state::<StriderApp>();
        let enabled = lock(&s.settings).auto_meetings;
        let active = enabled && s.access.allowed() && strider_core::meeting_active();
        lock(&s.access.meeting).observe(active);
        std::thread::sleep(Duration::from_secs(5));
    });
    // No recurring activation or online licence checks in the open-source edition.
    sync(&app);
}

#[tauri::command]
pub fn pause_for(app: AppHandle, minutes: u32) -> Result<bool, String> {
    if !matches!(minutes, 15 | 30 | 60) { return Err("Choose 15, 30 or 60 minutes.".into()); }
    *lock(&app.state::<StriderApp>().access.pause) = Pause {
        manual: true, until: Some(Instant::now() + Duration::from_secs(u64::from(minutes) * 60)),
    };
    Ok(sync(&app))
}

