//! The animator thread, T4 in DESIGN.md 3.1 and 5.2.
//!
//! While an animation runs, it waits for each screen refresh with `DwmFlush`
//! and posts one "frame" message to the core thread's hidden window. When
//! nothing animates, it sleeps on a condition variable and uses no CPU.
//!
//! Frames are coalesced: if the core hasn't handled the last frame yet, the
//! next one is skipped instead of piling up in the message queue.

use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
use windows::Win32::Graphics::Dwm::DwmFlush;
use windows::Win32::UI::WindowsAndMessaging::PostMessageW;

use crate::host::{FrameTarget, WM_APP_FRAME};

struct Shared {
    active: Mutex<bool>,
    wake: Condvar,
    frame_pending: AtomicBool,
}

/// Handle to the animator thread. Cheap to clone.
#[derive(Clone)]
pub struct Animator {
    shared: Arc<Shared>,
}

impl Animator {
    /// Start the thread. Frames go to `target` (the core's hidden window).
    pub fn start(target: FrameTarget) -> Animator {
        let shared = Arc::new(Shared {
            active: Mutex::new(false),
            wake: Condvar::new(),
            frame_pending: AtomicBool::new(false),
        });
        let s = Arc::clone(&shared);
        std::thread::Builder::new()
            .name("strider-animator".into())
            .spawn(move || run(s, target))
            .expect("spawn animator thread");
        Animator { shared }
    }

    /// Start or stop producing frames.
    pub fn set_active(&self, on: bool) {
        let mut a = self.shared.active.lock().unwrap_or_else(|e| e.into_inner());
        *a = on;
        if on {
            self.shared.wake.notify_one();
        }
    }

    /// The core calls this when it has handled a frame, allowing the next.
    pub fn frame_handled(&self) {
        self.shared.frame_pending.store(false, Ordering::SeqCst);
    }
}

fn run(s: Arc<Shared>, target: FrameTarget) {
    loop {
        {
            let mut a = s.active.lock().unwrap_or_else(|e| e.into_inner());
            while !*a {
                a = s.wake.wait(a).unwrap_or_else(|e| e.into_inner());
            }
        }
        let t0 = Instant::now();
        // SAFETY: plain call; blocks until DWM's next composition pass.
        let _ = unsafe { DwmFlush() };
        // If DWM had nothing to compose, DwmFlush can return at once. Don't spin.
        if t0.elapsed() < Duration::from_millis(2) {
            std::thread::sleep(Duration::from_millis(4));
        }
        if !s.frame_pending.swap(true, Ordering::SeqCst) {
            // SAFETY: PostMessage is thread-safe; fails harmlessly if the window is gone.
            let posted = unsafe {
                PostMessageW(
                    Some(HWND(target.0 as *mut c_void)),
                    WM_APP_FRAME,
                    WPARAM(0),
                    LPARAM(0),
                )
            };
            if posted.is_err() {
                s.frame_pending.store(false, Ordering::SeqCst);
            }
        }
    }
}
