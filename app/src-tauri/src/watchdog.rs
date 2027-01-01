//! Restarts Strider if its window manager stops answering.
//!
//! The core thread is asked for a sign of life every few seconds. After
//! several misses in a row every window is put back where it was, and a fresh
//! copy takes over once this one has exited. If that copy gets stuck soon
//! after, it puts the windows back and closes instead of looping.
use super::*;
use std::time::{Duration, Instant};

const PING_EVERY: Duration = Duration::from_secs(8);
/// Misses in a row before acting (each one is a 3 s wait for an answer).
const MISSES: u32 = 4;
/// A copy that was itself a restart must last this long to earn another.
const SETTLED: Duration = Duration::from_secs(600);
const FLAG: &str = "--restarted";

#[derive(Default)]
struct Health {
    misses: u32,
}

impl Health {
    /// Record one answer (or none). True when the core counts as stuck.
    fn observe(&mut self, answered: bool) -> bool {
        self.misses = if answered { 0 } else { self.misses + 1 };
        self.misses >= MISSES
    }
}

fn may_restart(was_restarted: bool, uptime: Duration) -> bool {
    !was_restarted || uptime >= SETTLED
}

/// The process a restarted copy has to wait for.
fn replaced_pid(args: &[String]) -> Option<u32> {
    args.windows(2)
        .find(|w| w[0] == FLAG)
        .and_then(|w| w[1].parse().ok())
}

/// Arguments for the next copy: who to wait for, and any `--only` limits.
/// One-off commands must not run a second time.
fn restart_args(pid: u32, args: &[String]) -> Vec<String> {
    let mut out = vec![FLAG.to_string(), pid.to_string()];
    for w in args.windows(2).filter(|w| w[0] == "--only") {
        out.extend_from_slice(w);
    }
    out
}

/// Call before anything else starts: the old copy still holds the
/// single-instance lock and the shortcuts until it is gone.
pub fn wait_for_previous() {
    let args: Vec<String> = std::env::args().collect();
    if let Some(pid) = replaced_pid(&args) {
        strider_platform::process::wait_for_exit(pid, 10_000);
    }
}

pub fn watch(core: strider_core::CoreHandle) {
    let started = Instant::now();
    std::thread::spawn(move || {
        let args: Vec<String> = std::env::args().collect();
        let mut health = Health::default();
        loop {
            std::thread::sleep(PING_EVERY);
            if !health.observe(core.ask(Command::Ping).is_some()) {
                continue;
            }
            eprintln!("the window manager stopped answering");
            if may_restart(replaced_pid(&args).is_some(), started.elapsed())
                && let Ok(exe) = std::env::current_exe()
            {
                let _ = std::process::Command::new(exe)
                    .args(restart_args(std::process::id(), &args))
                    .spawn();
            }
            strider_core::finish_removal();
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_misses_in_a_row_count_as_stuck() {
        let mut h = Health::default();
        for _ in 0..MISSES - 1 {
            assert!(!h.observe(false));
        }
        assert!(!h.observe(true));
        for _ in 0..MISSES - 1 {
            assert!(!h.observe(false));
        }
        assert!(h.observe(false));
    }

    #[test]
    fn a_copy_that_gets_stuck_again_at_once_is_not_restarted() {
        assert!(may_restart(false, Duration::from_secs(1)));
        assert!(!may_restart(true, Duration::from_secs(60)));
        assert!(may_restart(true, SETTLED));
    }

    #[test]
    fn a_restart_keeps_limits_and_drops_one_off_commands() {
        let args: Vec<String> = ["app", "--only", "a.exe", "--cmd", "bento", FLAG, "9"]
            .map(String::from)
            .to_vec();
        assert_eq!(replaced_pid(&args), Some(9));
        assert_eq!(restart_args(7, &args), [FLAG, "7", "--only", "a.exe"]);
        assert_eq!(replaced_pid(&args[..6]), None);
    }
}
